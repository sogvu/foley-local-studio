'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const { startBridge, BRIDGE_FILE } = require('../src/premiere-bridge.cjs');

async function fixture(t, handlers = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-bridge-'));
  const video = path.join(dir, 'clip test.mp4'); await fs.writeFile(video, 'fixture');
  const calls = [];
  const bridge = await startBridge({ dataDir: dir, port: 0, handlers: { status: () => ({ app: 'fixture' }), open: input => { calls.push(input); return { accepted: true }; }, cues: () => ({ cues: [] }), ...handlers } });
  t.after(async () => { await bridge.close(); await fs.rm(dir, { recursive: true, force: true }); });
  return { dir, video, calls, bridge };
}
// Raw request so the Host header can be controlled.
function request(port, { method = 'GET', url = '/status', token, host = `127.0.0.1:${port}`, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { Host: host, ...(token ? { 'X-Foley-Token': token } : {}), ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) } }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}

test('bridge listens on 127.0.0.1 only and writes an owner-only token file', async t => {
  const f = await fixture(t);
  const saved = JSON.parse(await fs.readFile(path.join(f.dir, BRIDGE_FILE), 'utf8'));
  assert.equal(saved.port, f.bridge.port); assert.equal(saved.token, f.bridge.token); assert.match(saved.token, /^[a-f0-9]{64}$/);
  const ok = await request(f.bridge.port, { token: f.bridge.token });
  assert.deepEqual([ok.status, ok.json.ok, ok.json.value.app], [200, true, 'fixture']);
  await f.bridge.close();
  await assert.rejects(fs.access(path.join(f.dir, BRIDGE_FILE)), 'token file is removed on close');
});

test('requests without the right token or from another Host are refused', async t => {
  const f = await fixture(t);
  assert.equal((await request(f.bridge.port)).status, 401);
  assert.equal((await request(f.bridge.port, { token: 'x'.repeat(64) })).status, 401);
  assert.equal((await request(f.bridge.port, { token: f.bridge.token, host: 'evil.example:' + f.bridge.port })).status, 403, 'DNS-rebinding host is refused');
  assert.equal((await request(f.bridge.port, { token: f.bridge.token, url: '/nope' })).status, 404);
  const error = await request(f.bridge.port, { token: 'wrong' });
  assert.ok(!JSON.stringify(error.json).includes(f.bridge.token), 'errors never echo the token');
});

test('open validates the video path and range before calling the app', async t => {
  const f = await fixture(t), token = f.bridge.token, port = f.bridge.port;
  const post = body => request(port, { method: 'POST', url: '/open', token, body });
  assert.equal((await post({ path: 'relative.mp4' })).status, 400);
  assert.equal((await post({ path: path.join(f.dir, 'missing.mp4') })).status, 404);
  assert.equal((await post({ path: path.join(f.dir, BRIDGE_FILE) })).status, 400, 'non-video files are refused');
  assert.equal((await post({ path: f.video, start: 5, end: 2 })).status, 400);
  assert.equal((await post({ path: f.video, start: -1 })).status, 400);
  assert.equal(f.calls.length, 0);
  const ok = await post({ path: f.video, start: 1.5, end: 4, run: true });
  assert.equal(ok.status, 200); assert.deepEqual(f.calls[0], { path: path.resolve(f.video), start: 1.5, end: 4, run: true });
  assert.equal((await request(port, { method: 'POST', url: '/open', token, body: '{bad json' })).status, 400);
  assert.equal((await request(port, { method: 'POST', url: '/open', token, body: JSON.stringify({ path: 'x'.repeat(70000) }) })).status, 413);
});

test('handler errors are reported without stack traces', async t => {
  const f = await fixture(t, { cues: () => { throw new Error('Chưa có mốc đã duyệt.'); } });
  const result = await request(f.bridge.port, { method: 'POST', url: '/cues', token: f.bridge.token, body: {} });
  assert.equal(result.status, 500); assert.equal(result.json.ok, false); assert.match(result.json.error, /Chưa có mốc đã duyệt/); assert.ok(!/at .*\.cjs/.test(result.json.error));
});
