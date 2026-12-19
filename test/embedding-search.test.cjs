'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const {
  cosineSimilarity,
  hierarchyWeight,
  naturalFilter,
  embeddingCacheKey,
  cacheDir,
  EMBEDDING_MODEL
} = require('../src/embedding-search.cjs');

test('embedding-search: cosineSimilarity computes correctly', () => {
  // Identical vectors
  assert.strictEqual(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);

  // Orthogonal vectors
  assert.strictEqual(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);

  // Opposite vectors
  assert.strictEqual(cosineSimilarity([1, 0, 0], [-1, 0, 0]), -1);

  // Different lengths
  assert.strictEqual(cosineSimilarity([1, 2], [1, 2, 3]), 0);

  // Null/undefined
  assert.strictEqual(cosineSimilarity(null, [1, 2, 3]), 0);
  assert.strictEqual(cosineSimilarity([1, 2, 3], null), 0);

  // Normalized vectors
  const v1 = [3, 4]; // magnitude 5
  const v2 = [6, 8]; // magnitude 10, same direction
  assert.strictEqual(cosineSimilarity(v1, v2), 1);
});

test('embedding-search: hierarchyWeight scores action > subject > material > surface', () => {
  const queryTerms = ['footstep', 'on', 'wet', 'wood'];

  // Asset with matching action (footstep) - highest
  const asset1Terms = ['footstep', 'wood', 'floor'];
  const score1 = hierarchyWeight(queryTerms, asset1Terms);

  // Asset with matching material but not action
  const asset2Terms = ['impact', 'wood', 'table'];
  const score2 = hierarchyWeight(queryTerms, asset2Terms);

  // Asset with only surface match
  const asset3Terms = ['ambience', 'forest', 'wet'];
  const score3 = hierarchyWeight(queryTerms, asset3Terms);

  assert.ok(score1 > score2, 'Action match should score higher than material match');
  assert.ok(score2 > score3, 'Material match should score higher than surface only');
});

test('embedding-search: naturalFilter excludes cartoon/meme/ambience', () => {
  const assets = [
    { id: '1', name: 'footstep-wood-01', tags: 'footstep,wood', path: '/lib/footstep-wood-01.wav' },
    { id: '2', name: 'cartoon-boing', tags: 'cartoon,boing', path: '/lib/cartoon-boing.wav' },
    { id: '3', name: 'meme-sound', tags: 'meme,funny', path: '/lib/meme-sound.wav' },
    { id: '4', name: 'ambient-forest', tags: 'ambience,forest', path: '/lib/ambient-forest.wav' },
    { id: '5', name: 'wind-howling', tags: 'wind,nature', path: '/lib/wind-howling.wav' },
    { id: '6', name: 'whoosh-swoosh', tags: 'whoosh,swish', path: '/lib/whoosh-swoosh.wav' },
    { id: '7', name: 'metal-clang', tags: 'impact,metal', path: '/lib/metal-clang.wav' }
  ];

  const filtered = naturalFilter(assets);

  assert.strictEqual(filtered.length, 2, 'Should keep only natural foley sounds');
  assert.ok(filtered.some(a => a.id === '1'), 'Should keep footstep-wood');
  assert.ok(filtered.some(a => a.id === '7'), 'Should keep metal-clang');
  assert.ok(!filtered.some(a => a.id === '2'), 'Should exclude cartoon');
  assert.ok(!filtered.some(a => a.id === '3'), 'Should exclude meme');
  assert.ok(!filtered.some(a => a.id === '4'), 'Should exclude ambience');
  assert.ok(!filtered.some(a => a.id === '5'), 'Should exclude wind');
  assert.ok(!filtered.some(a => a.id === '6'), 'Should exclude whoosh/swish');
});

test('embedding-search: embeddingCacheKey generates consistent keys', () => {
  const key1 = embeddingCacheKey('footstep on wood');
  const key2 = embeddingCacheKey('footstep on wood');
  const key3 = embeddingCacheKey('different query');

  assert.strictEqual(key1, key2, 'Same query should produce same key');
  assert.notStrictEqual(key1, key3, 'Different query should produce different key');
  assert.ok(key1.length === 64, 'Key should be 64-char hex');
});

test('embedding-search: cacheDir returns correct path', () => {
  const dir = cacheDir('/data/dir');
  assert.ok(dir.endsWith(path.join('cache', 'embeddings')), 'Cache dir should end with cache/embeddings');
});

test('embedding-search: EMBEDDING_MODEL is nomic-embed-text', () => {
  assert.strictEqual(EMBEDDING_MODEL, 'nomic-embed-text');
});