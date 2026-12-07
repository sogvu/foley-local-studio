'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { Engine } = require('../src/core.cjs');
async function setup(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-library-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'Kho âm thanh'), dataDir = path.join(root, 'data'); await fs.mkdir(source);
  const first = path.join(source, 'dog bark.wav'); await fs.writeFile(first, 'test audio one');
  const engine = new Engine({ dataDir, ffmpeg: 'unused', ffprobe: 'unused' }); await engine.init();
  const probes = [];
  engine.probe = async file => { probes.push(file); return { hasAudio: true, duration: 2 }; };
  return { root, source, dataDir, first, engine, probes };
}
test('saved library restores across restart without probing or requiring source folder online', async t => {
  const f = await setup(t); await f.engine.job(() => f.engine.scan(f.source));
  await f.engine.tags(f.engine.library[0].id, 'dog, chó');
  const before = await fs.readFile(path.join(f.dataDir, 'library.json'));
  await fs.rename(f.source, `${f.source}-offline`);
  const restarted = new Engine({ dataDir: f.dataDir }); restarted.probe = () => { throw new Error('Must not probe on startup'); };
  await restarted.init(); assert.equal(restarted.library.length, 1); assert.equal(restarted.library[0].tags, 'dog, chó');
  assert.equal(restarted.libraryInfo().roots[0].count, 1); assert.equal(restarted.libraryInfo().roots[0].path, f.source);
  assert.deepEqual(await fs.readFile(path.join(f.dataDir, 'library.json')), before);
  await assert.rejects(restarted.scan(f.source), /Kho đã ghi nhớ vẫn được giữ/); assert.equal(restarted.library.length, 1);
});
test('refresh probes only new or changed files and retains tags and IDs', async t => {
  const f = await setup(t); await f.engine.job(() => f.engine.scan(f.source)); const firstId = f.engine.library[0].id;
  await f.engine.tags(firstId, 'favorite'); f.probes.length = 0;
  let result = await f.engine.job(() => f.engine.scan(f.source)); assert.equal(f.probes.length, 0); assert.equal(result.unchanged, 1);
  await fs.writeFile(path.join(f.source, 'cat meow.wav'), 'test audio two');
  result = await f.engine.job(() => f.engine.scan(f.source)); assert.equal(result.added, 1); assert.equal(result.unchanged, 1); assert.equal(f.probes.length, 1);
  f.probes.length = 0; await fs.writeFile(f.first, 'changed audio bytes longer');
  result = await f.engine.job(() => f.engine.scan(f.source)); assert.equal(result.updated, 1); assert.equal(result.unchanged, 1); assert.equal(f.probes.length, 1);
  const first = f.engine.library.find(item => item.id === firstId); assert.equal(first.tags, 'favorite'); assert.ok(f.engine.libraryInfo().roots[0].lastIndexedAt);
});
test('legacy version 1 catalog opens as-is, then upgrades safely when changed', async t => {
  const f = await setup(t), legacy = JSON.stringify({ version: 1, roots: [f.source], items: [{ id: 'legacy', path: f.first, root: f.source, name: 'dog bark.wav', duration: 2, tags: 'old tag' }] });
  await fs.writeFile(path.join(f.dataDir, 'library.json'), legacy);
  const engine = new Engine({ dataDir: f.dataDir }); await engine.init(); assert.equal(engine.libraryInfo().total, 1);
  assert.equal(await fs.readFile(path.join(f.dataDir, 'library.json'), 'utf8'), legacy);
  await engine.tags('legacy', 'new tag'); const current = JSON.parse(await fs.readFile(path.join(f.dataDir, 'library.json'), 'utf8'));
  assert.equal(current.version, 2); assert.equal(current.items[0].tags, 'new tag'); assert.equal(await fs.readFile(path.join(f.dataDir, 'library.json.bak'), 'utf8'), legacy);
});
test('damaged catalog recovers backup without overwriting backup with corrupt data', async t => {
  const f = await setup(t); await f.engine.job(() => f.engine.scan(f.source)); await f.engine.tags(f.engine.library[0].id, 'backed up');
  const backup = await fs.readFile(path.join(f.dataDir, 'library.json.bak'), 'utf8'); await fs.writeFile(path.join(f.dataDir, 'library.json'), '{bad json');
  const recovered = new Engine({ dataDir: f.dataDir }); await recovered.init(); assert.equal(recovered.library.length, 1); assert.match(recovered.libraryInfo().warning, /khôi phục/);
  await recovered.tags(recovered.library[0].id, 'recovered'); assert.equal(await fs.readFile(path.join(f.dataDir, 'library.json.bak'), 'utf8'), backup);
  const restarted = new Engine({ dataDir: f.dataDir }); await restarted.init(); assert.equal(restarted.library[0].tags, 'recovered');
});
test('cancelled refresh leaves saved catalog and roots unchanged', async t => {
  const f = await setup(t); await f.engine.job(() => f.engine.scan(f.source)); const before = await fs.readFile(path.join(f.dataDir, 'library.json'));
  await fs.writeFile(path.join(f.source, 'new sound.wav'), 'new'); f.engine.probe = async () => { f.engine.cancel(); throw new Error('Đã hủy'); };
  await assert.rejects(f.engine.job(() => f.engine.scan(f.source)), /hủy/);
  assert.deepEqual(await fs.readFile(path.join(f.dataDir, 'library.json')), before); assert.equal(f.engine.library.length, 1);
});
test('Windows folder casing does not duplicate saved root or files', { skip: process.platform !== 'win32' }, async t => {
  const f = await setup(t); await f.engine.job(() => f.engine.scan(f.source)); await f.engine.job(() => f.engine.scan(f.source.toUpperCase()));
  assert.equal(f.engine.roots.length, 1); assert.equal(f.engine.library.length, 1);
});
test('failed catalog write rolls back memory and keeps previous saved library', async t => {
  const f = await setup(t); await f.engine.job(() => f.engine.scan(f.source)); const before = await fs.readFile(path.join(f.dataDir, 'library.json'));
  await fs.writeFile(path.join(f.source, 'new.wav'), 'new audio'); const originalSave = f.engine.saveLibrary.bind(f.engine);
  f.engine.saveLibrary = async () => { throw new Error('Simulated disk full'); };
  await assert.rejects(f.engine.job(() => f.engine.scan(f.source)), /kho đã ghi nhớ được giữ nguyên/);
  assert.equal(f.engine.library.length, 1); assert.deepEqual(await fs.readFile(path.join(f.dataDir, 'library.json')), before);
  await assert.rejects(f.engine.tags(f.engine.library[0].id, 'must not stick'), /disk full/); assert.notEqual(f.engine.library[0].tags, 'must not stick');
  f.engine.saveLibrary = originalSave;
});
