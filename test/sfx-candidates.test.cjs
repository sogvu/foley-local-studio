'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
const policy = require('../src/sfx-policy.cjs'), auto = require('../src/autosound.cjs'), emb = require('../src/embedding-search.cjs');

const asset = (name, folder = 'sfx', extra = {}) => ({ id: (folder + '/' + name).replace(/\W+/g, '-'), name, relative: folder + '/' + name, path: 'C:/fixture/' + folder + '/' + name, duration: 1.2, size: 100, mtimeMs: 1, tags: '', ...extra });
async function tempDir(t) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-sfx-candidates-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); return dir; }

test('music tracks, meme/voice clips and music folders are not Foley; SFX folders inside them are', () => {
  for (const [name, folder] of [
    ['ES_Pass This On - Jerry Lacey.mp3', 'nhạc/Nhạc 1/funny'], ['ES_Footsteps Wood - Some Artist.mp3', 'sfx'],
    ['Marching, Walking Heavy, Elephant, Musical, Military.mp3', 'sfx'], ['Car Sound With Mouth Meme.mp3', 'sfx'],
    ['footsteps wood.wav', 'nhạc/Nhạc 2/Nhạc nền'], ['wood impact.wav', 'music/library'], ['door slam.wav', 'memes'], ['knock.wav', 'voices']
  ]) assert.equal(policy.natural(asset(name, folder)), false, folder + '/' + name);
  for (const [name, folder] of [
    ['ES_Footsteps, Wood - Epidemic Sound.mp3', 'Sound Epid'], ['slap-sound-effect-free.mp3', 'nhạc/Nhạc 2/Sfx'],
    ['wood impact.wav', 'nhạc/Team/Soundeffect/sfx'], ['door slam.wav', 'foley/doors'], ['songbird footsteps.wav', 'birds']
  ]) assert.equal(policy.natural(asset(name, folder)), true, folder + '/' + name);
});

test('an event with a physical action needs a file that names that action; one-shots reject long files', () => {
  assert.equal(policy.compatible({ query: 'a person footstep on a carpeted floor' }, asset('Bath, Person Kick Feet.mp3')), false);
  assert.equal(policy.compatible({ query: 'a dog paw hitting a concrete floor' }, asset('What the dog doin.mp3')), false);
  assert.equal(policy.compatible({ query: 'dog paw steps on wood floor' }, asset('dog footsteps wood floor.wav')), true);
  assert.equal(policy.compatible({ query: 'foot landing on carpeted floor' }, asset('oh-come-on.mp3')), false, 'landing is an action; a voice clip with no action is not a match');
  assert.equal(policy.compatible({ query: 'foot landing on carpeted floor' }, asset('footsteps carpet.wav')), true);
  assert.equal(policy.compatible({ query: 'wood impact' }, asset('wood impact.wav', 'sfx', { duration: 16 })), false);
  assert.equal(policy.compatible({ query: 'wood impact' }, asset('wood impact.wav', 'sfx', { duration: 14 })), true);
  assert.equal(policy.compatible({ query: 'paper rustling' }, asset('paper rustle long.wav', 'sfx', { duration: 25 })), true, 'friction is not a one-shot');
  assert.equal(policy.oneShot({ query: 'dog footsteps' }), true);
  assert.equal(policy.oneShot({ query: 'paper rustling' }), false);
});

test('identical files copied into several folders appear once among candidates', () => {
  const copies = ['a', 'b', 'c'].map(folder => asset('wood impact.wav', 'sfx ' + folder));
  const other = asset('wood impact.wav', 'sfx d', { size: 999 });
  assert.equal(policy.dedupe([...copies, other]).length, 2);
  const job = auto.buildJobs([{ query: 'wood impact' }], [...copies, other, asset('wood impact 2.wav')])[0];
  assert.equal(job.candidates.length, 3);
  assert.equal(job.candidates.filter(a => a.name === 'wood impact.wav' && a.size === 100).length, 1);
  assert.equal(new Set(job.candidates.map(a => [a.name, a.size].join())).size, job.candidates.length);
});

test('cached embeddings return the vector, not the cache record', async t => {
  const dir = await tempDir(t);
  await emb.saveCachedEmbedding(dir, 'wood impact', emb.EMBEDDING_MODEL, [0.1, 0.2, 0.3]);
  assert.deepEqual(await emb.loadCachedEmbedding(dir, 'wood impact', emb.EMBEDDING_MODEL), [0.1, 0.2, 0.3]);
  assert.equal(await emb.loadCachedEmbedding(dir, 'missing', emb.EMBEDDING_MODEL), null);
});

test('library embedding index is incremental, sequential, skips ineligible files and can be cancelled', async t => {
  const dir = await tempDir(t), seen = [];
  let active = 0, maxActive = 0;
  const fetcher = async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/embeddings');
    active++; maxActive = Math.max(maxActive, active); seen.push(JSON.parse(init.body).prompt);
    await new Promise(resolve => setTimeout(resolve, 2)); active--;
    return Response.json({ embedding: [seen.length, 1, 0] });
  };
  const engine = { dataDir: dir, library: [asset('wood impact.wav'), asset('door slam.wav'), asset('ES_Song - Artist.mp3', 'nhạc')], progress() {} };
  const first = await emb.indexLibraryEmbeddings(engine, { fetcher, eligible: policy.natural });
  assert.deepEqual([first.total, first.embedded, first.cached], [2, 2, 0]); assert.equal(maxActive, 1); assert.equal(engine.embeddings.size, 2);
  const again = await emb.indexLibraryEmbeddings({ ...engine, embeddings: undefined }, { fetcher, eligible: policy.natural });
  assert.deepEqual([again.embedded, again.cached], [0, 2], 'second run reads disk cache, no model calls'); assert.equal(seen.length, 2);
  engine.library[0] = { ...engine.library[0], mtimeMs: 2 };
  const changed = await emb.indexLibraryEmbeddings(engine, { fetcher, eligible: policy.natural });
  assert.deepEqual([changed.embedded, changed.cached], [1, 1]);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(emb.indexLibraryEmbeddings({ ...engine, embeddings: undefined, library: [asset('new.wav')] }, { fetcher, signal: controller.signal }), /hủy/);
});

test('semantic search scores with the in-memory index instead of reading thousands of cache files', async t => {
  const dir = await tempDir(t), a = asset('wood impact.wav'), b = asset('door slam.wav');
  const engine = { dataDir: dir, embeddings: new Map([[emb.assetEmbeddingKey(a), [1, 0]], [emb.assetEmbeddingKey(b), [0, 1]]]) };
  const results = await emb.semanticSearch('wood impact', [a, b], 2, { engine, fetcher: async () => Response.json({ embedding: [1, 0] }) });
  assert.equal(results[0].asset.id, a.id); assert.equal(results[0].semanticScore, 1); assert.equal(results[1].semanticScore, 0);
});

test('one-shot contact cues are trimmed to 1.5 s after the onset with a longer fade', async () => {
  const video = { duration: 20 }, chosen = { trimIn: 0, duration: 8.2, confidence: .9, reason: 'fixture' };
  const engine = { ffmpeg: 'mock', run: async () => ({ stderr: 'silence_start: 0\nsilence_end: 0.2' }) };
  const step = await auto.align(engine, asset('wood footsteps.wav', 'sfx', { duration: 8.3 }), chosen, video, { id: 'e', time: 4, query: 'dog paw steps on wood floor', layer: 'foley' });
  assert.equal(step.trimIn, .2); assert.equal(step.duration, 1.5); assert.equal(step.fadeMs, 60); assert.equal(step.approved, false);
  const rustle = await auto.align(engine, asset('paper rustle.wav', 'sfx', { duration: 8.3 }), chosen, video, { id: 'r', time: 4, query: 'paper rustling', layer: 'foley' });
  assert.ok(Math.abs(rustle.duration - 8.0) < 1e-9); assert.equal(rustle.fadeMs, 35);
});
