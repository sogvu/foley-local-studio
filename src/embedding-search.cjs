'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { normalize, cosineSimilarity, atomicJson, ensureCacheDir, loadCache, saveCache } = require('./utils.cjs');

const EMBEDDING_CACHE_DIR = 'embeddings';
const EMBEDDING_MODEL = 'nomic-embed-text';
const OLLAMA_EMBED_URL = 'http://127.0.0.1:11434/api/embeddings';

function embeddingCacheKey(text, model = EMBEDDING_MODEL) {
  return crypto.createHash('sha256').update(`${model}:${text}`).digest('hex');
}

async function loadCachedEmbedding(dataDir, text, model) {
  const dir = await ensureCacheDir(dataDir, EMBEDDING_CACHE_DIR);
  const key = embeddingCacheKey(text, model);
  const file = path.join(dir, `${key}.json`);
  // The cache file holds {model, text, embedding, at}; callers need the vector itself.
  const cached = await loadCache(file);
  const vector = Array.isArray(cached) ? cached : cached?.embedding;
  return Array.isArray(vector) && vector.length > 0 && vector.every(Number.isFinite) && (cached?.model ?? model) === model ? vector : null;
}

async function saveCachedEmbedding(dataDir, text, model, embedding) {
  const dir = await ensureCacheDir(dataDir, EMBEDDING_CACHE_DIR);
  const key = embeddingCacheKey(text, model);
  const file = path.join(dir, `${key}.json`);
  await saveCache(file, { model, text, embedding, at: new Date().toISOString() });
}

async function embedQuery(text, fetcher = fetch, signal) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;

  try {
    const response = await fetcher(OLLAMA_EMBED_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: combinedSignal,
      body: JSON.stringify({ model: EMBEDDING_MODEL, prompt: text })
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const err = await response.text().catch(() => '');
      throw new Error(`Ollama embedding HTTP ${response.status}: ${err}`);
    }

    const data = await response.json();
    if (!data.embedding || !Array.isArray(data.embedding)) {
      throw new Error('Invalid embedding response from Ollama');
    }
    return data.embedding;
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

async function embedAssets(engine, assets, fetcher = fetch, signal) {
  const results = new Map();
  const batchSize = 10;

  for (let i = 0; i < assets.length; i += batchSize) {
    if (signal?.aborted) throw new Error('Đã hủy nhúng embedding.');
    const batch = assets.slice(i, i + batchSize);

    for (const asset of batch) {
      const cacheKey = `${asset.id}:${asset.mtimeMs}:${asset.size}`;
      let embedding = await loadCachedEmbedding(engine.dataDir, cacheKey, EMBEDDING_MODEL);

      if (!embedding) {
        // Create text representation from asset metadata
        const text = `${asset.name} ${asset.tags || ''} ${path.basename(asset.path, path.extname(asset.path))}`;
        embedding = await embedQuery(text, fetcher, signal);
        await saveCachedEmbedding(engine.dataDir, cacheKey, EMBEDDING_MODEL, embedding);
      }

      results.set(asset.id, embedding);

      if (engine.onProgress) {
        engine.onProgress({ message: `Embedding ${i + 1}/${assets.length}: ${asset.name}`, percent: (i + 1) * 100 / assets.length });
      }
    }
  }

  return results;
}

function hierarchyWeight(queryTerms, assetTerms) {
  // Action → Subject → Material → Surface hierarchy
  const actionTerms = ['footstep', 'step', 'walk', 'run', 'impact', 'hit', 'thud', 'tap', 'splash', 'splat', 'rustle', 'crunch', 'snap', 'scrape', 'drag', 'click', 'clack', 'slam', 'knock', 'squeak', 'creak', 'flap', 'roll', 'rattle', 'scratch', 'slap', 'bang', 'thump', 'clunk', 'bump', 'pat', 'grind', 'crush', 'pop', 'clang', 'ding'];
  const subjectTerms = ['foot', 'feet', 'hand', 'fist', 'door', 'window', 'car', 'vehicle', 'glass', 'wood', 'metal', 'stone', 'paper', 'cloth', 'water', 'gravel', 'body', 'head'];
  const materialTerms = ['wood', 'metal', 'steel', 'iron', 'glass', 'stone', 'rock', 'concrete', 'ceramic', 'plastic', 'rubber', 'paper', 'cardboard', 'cloth', 'fabric', 'leather', 'flesh', 'skin', 'water', 'liquid', 'gravel', 'sand', 'dirt', 'grass'];
  const surfaceTerms = ['floor', 'ground', 'table', 'wall', 'window', 'door', 'car', 'pipe', 'rock', 'path', 'road', 'grass', 'carpet', 'rug', 'tiles', 'concrete', 'asphalt', 'wet', 'dry', 'smooth', 'rough'];

  const queryLower = queryTerms.join(' ').toLowerCase();
  const assetLower = assetTerms.join(' ').toLowerCase();

  let score = 0;

  // Action match (highest weight)
  for (const term of actionTerms) {
    if (queryLower.includes(term) && assetLower.includes(term)) score += 10;
  }

  // Subject match
  for (const term of subjectTerms) {
    if (queryLower.includes(term) && assetLower.includes(term)) score += 7;
  }

  // Material match
  for (const term of materialTerms) {
    if (queryLower.includes(term) && assetLower.includes(term)) score += 5;
  }

  // Surface match
  for (const term of surfaceTerms) {
    if (queryLower.includes(term) && assetLower.includes(term)) score += 3;
  }

  return score;
}

function naturalFilter(assets) {
  // Filter out cartoon, meme, ambience, designed sounds
  const excludePatterns = [
    /cartoon/i, /meme/i, /ambien/i, /atmospher/i, /wind/i,
    /boing/i, /bonk/i, /whoosh/i, /swish/i, /chirp/i,
    /bark/i, /meow/i, /vocal/i, /speech/i, /laugh/i,
    /designed/i, /synth/i, /electronic/i, /8-bit/i, /chiptune/i
  ];

  return assets.filter(asset => {
    const searchable = `${asset.name || ''} ${asset.tags || ''} ${asset.path || ''}`.toLowerCase();
    return !excludePatterns.some(pattern => pattern.test(searchable));
  });
}

async function semanticSearch(query, assets, topK = 10, options = {}) {
  const { fetcher = fetch, signal, embeddings, engine } = options;

  if (!assets.length) return [];

  // Apply natural filter first
  const filteredAssets = naturalFilter(assets);
  if (!filteredAssets.length) return [];

  // Get query embedding
  let queryEmbedding;
  const cached = await loadCachedEmbedding(engine?.dataDir || '.', query, EMBEDDING_MODEL);
  if (cached) {
    queryEmbedding = cached;
  } else {
    queryEmbedding = await embedQuery(query, fetcher, signal);
    if (engine?.dataDir) {
      await saveCachedEmbedding(engine.dataDir, query, EMBEDDING_MODEL, queryEmbedding);
    }
  }

  // Score assets
  const queryTerms = normalize(query).split(/\s+/).filter(t => t.length > 1);
  const scored = [];

  for (const asset of filteredAssets) {
    let embedding = embeddings?.get(asset.id) || engine?.embeddings?.get(assetEmbeddingKey(asset));

    if (!embedding && engine && !engine.embeddings) {
      // Try to load from cache
      const cacheKey = `${asset.id}:${asset.mtimeMs}:${asset.size}`;
      embedding = await loadCachedEmbedding(engine.dataDir, cacheKey, EMBEDDING_MODEL);
    }

    let score = 0;

    // Semantic similarity (embedding-based) - weight 0.6
    if (embedding) {
      const semanticScore = cosineSimilarity(queryEmbedding, embedding);
      score += semanticScore * 0.6;
    }

    // Hierarchy-based metadata matching - weight 0.4
    const assetTerms = [
      asset.name || '',
      asset.tags || '',
      path.basename(asset.path, path.extname(asset.path))
    ].join(' ').toLowerCase().split(/\s+/).filter(t => t.length > 1);

    const hierarchyScore = hierarchyWeight(queryTerms, assetTerms) / 100; // Normalize
    score += Math.min(hierarchyScore, 1) * 0.4;

    scored.push({ asset, score, metadataScore: hierarchyScore, semanticScore: embedding ? cosineSimilarity(queryEmbedding, embedding) : 0 });
  }

  // Sort by combined score descending
  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map(({ asset, score, metadataScore, semanticScore }) => ({
    asset,
    score,
    metadataScore,
    semanticScore
  }));
}

function assetEmbeddingKey(asset) { return `${asset.id}:${asset.mtimeMs}:${asset.size}`; }
function assetEmbeddingText(asset) { return `${asset.name} ${asset.tags || ''} ${path.basename(asset.path, path.extname(asset.path))}`; }

/**
 * Incremental, sequential, cancellable embedding index for the SFX library.
 * Uses the same cache key and text as embedAssets(), so files embedded before are never sent again;
 * only new or changed files (id/mtime/size) call Ollama. Keeps vectors in engine.embeddings for search.
 */
async function indexLibraryEmbeddings(engine, { fetcher = fetch, signal, eligible = () => true } = {}) {
  const assets = engine.library.filter(asset => asset && asset.id && eligible(asset));
  const index = engine.embeddings instanceof Map ? engine.embeddings : new Map();
  let embedded = 0, cached = 0;
  for (let i = 0; i < assets.length; i++) {
    if (engine.cancelled || signal?.aborted) throw new Error('Đã hủy lập chỉ mục embedding SFX.');
    const asset = assets[i], key = assetEmbeddingKey(asset);
    if (index.has(key)) { cached++; continue; }
    let embedding = await loadCachedEmbedding(engine.dataDir, key, EMBEDDING_MODEL);
    if (embedding) cached++;
    else {
      embedding = await embedQuery(assetEmbeddingText(asset), fetcher, signal);
      await saveCachedEmbedding(engine.dataDir, key, EMBEDDING_MODEL, embedding);
      embedded++;
    }
    index.set(key, embedding);
    if (engine.progress && (i % 50 === 0 || i === assets.length - 1)) engine.progress(`Embedding SFX ${i + 1}/${assets.length}`, (i + 1) * 100 / assets.length);
  }
  // Publish only a complete index; a partial run keeps its cache files for the next attempt.
  engine.embeddings = index;
  return { total: assets.length, embedded, cached };
}

module.exports = {
  assetEmbeddingKey,
  indexLibraryEmbeddings,
  EMBEDDING_MODEL,
  EMBEDDING_CACHE_DIR,
  embedQuery,
  embedAssets,
  cosineSimilarity,
  hierarchyWeight,
  naturalFilter,
  semanticSearch,
  loadCachedEmbedding,
  saveCachedEmbedding,
  embeddingCacheKey,
  cacheDir: (dataDir) => path.join(dataDir, 'cache', EMBEDDING_CACHE_DIR)
};