'use strict';
// Local bridge for the Premiere Pro panel.
// - Listens on 127.0.0.1 only; requests with another Host header are refused (blocks DNS rebinding).
// - Every request needs the random token stored in <dataDir>/premiere-bridge.json (owner-only file).
// - JSON bodies only, at most 64 KB; video paths must be absolute, existing files with a video extension.
// The token and request bodies are never logged.
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const DEFAULT_PORT = 47811;
const MAX_BODY = 64 * 1024;
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.avi', '.mxf', '.webm', '.mts', '.m2ts']);
const BRIDGE_FILE = 'premiere-bridge.json';

function sameToken(given, expected) {
  const a = Buffer.from(String(given || '')), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function validVideoPath(value) {
  if (typeof value !== 'string' || !value || value.length > 1024 || value.includes('\0')) throw httpError(400, 'Đường dẫn video không hợp lệ.');
  if (!path.isAbsolute(value)) throw httpError(400, 'Cần đường dẫn video tuyệt đối.');
  const file = path.resolve(value);
  if (!VIDEO_EXT.has(path.extname(file).toLowerCase())) throw httpError(400, 'File không phải video được hỗ trợ.');
  let stat; try { stat = await fs.stat(file); } catch { throw httpError(404, 'Không tìm thấy file video trên máy.'); }
  if (!stat.isFile()) throw httpError(400, 'Đường dẫn không phải file.');
  return file;
}

function seconds(value, name) {
  if (value === undefined || value === null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 86400) throw httpError(400, `${name} không hợp lệ.`);
  return n;
}

function httpError(status, message) { const error = new Error(message); error.status = status; return error; }

async function readJson(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) { size += chunk.length; if (size > MAX_BODY) throw httpError(413, 'Yêu cầu quá lớn.'); chunks.push(chunk); }
  if (!size) return {};
  try { const value = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!value || typeof value !== 'object' || Array.isArray(value)) throw 0; return value; }
  catch { throw httpError(400, 'Nội dung JSON không hợp lệ.'); }
}

/**
 * handlers: { status(): object, open({path, start, end, run}): object, cues(): object }
 * Returns { port, token, close() }.
 */
async function startBridge({ dataDir, handlers, port = DEFAULT_PORT, tries = 10, token = crypto.randomBytes(32).toString('hex') }) {
  const routes = {
    'GET /status': async () => handlers.status(),
    'POST /open': async body => {
      const file = await validVideoPath(body.path);
      const start = seconds(body.start, 'Điểm bắt đầu'), end = seconds(body.end, 'Điểm kết thúc');
      if (start !== null && end !== null && end <= start) throw httpError(400, 'Khoảng clip không hợp lệ.');
      return handlers.open({ path: file, start, end, run: body.run === true });
    },
    'POST /cues': async () => handlers.cues()
  };
  const server = http.createServer(async (request, response) => {
    const send = (status, value) => { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(value)); };
    try {
      const host = String(request.headers.host || '').toLowerCase();
      if (host !== `127.0.0.1:${actualPort}` && host !== `localhost:${actualPort}`) throw httpError(403, 'Chỉ nhận kết nối trên máy này.');
      if (!sameToken(request.headers['x-foley-token'], token)) throw httpError(401, 'Sai mã kết nối. Mở lại panel để đọc mã mới từ Foley Local Studio.');
      const route = routes[`${request.method} ${new URL(request.url, 'http://127.0.0.1').pathname}`];
      if (!route) throw httpError(404, 'Không có chức năng này.');
      const body = request.method === 'POST' ? await readJson(request) : {};
      send(200, { ok: true, value: await route(body) });
    } catch (error) {
      send(error.status || 500, { ok: false, error: error.status ? error.message : 'Foley Local Studio gặp lỗi: ' + String(error.message || error).slice(0, 300) });
    }
  });
  server.requestTimeout = 30000; server.headersTimeout = 10000;
  let actualPort;
  for (let attempt = 0; attempt < tries; attempt++) {
    const candidate = port === 0 ? 0 : port + attempt;
    const ok = await new Promise(resolve => {
      const onError = error => { server.off('listening', onListening); resolve(error.code === 'EADDRINUSE' ? false : Promise.reject(error)); };
      const onListening = () => { server.off('error', onError); resolve(true); };
      server.once('error', onError); server.once('listening', onListening);
      server.listen(candidate, '127.0.0.1');
    });
    if (ok) { actualPort = server.address().port; break; }
  }
  if (!actualPort) throw new Error('Không mở được cổng kết nối Premiere trên 127.0.0.1.');
  const file = path.join(dataDir, BRIDGE_FILE);
  await fs.mkdir(dataDir, { recursive: true });
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  await fs.writeFile(temp, JSON.stringify({ version: 1, port: actualPort, token, pid: process.pid, startedAt: new Date().toISOString() }), { mode: 0o600 });
  await fs.rename(temp, file);
  return {
    port: actualPort, token, file,
    close: async () => { await new Promise(resolve => server.close(() => resolve())); await fs.rm(file, { force: true }).catch(() => {}); }
  };
}

module.exports = { startBridge, validVideoPath, DEFAULT_PORT, BRIDGE_FILE, VIDEO_EXT };
