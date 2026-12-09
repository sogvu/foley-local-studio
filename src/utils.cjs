'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const CACHE_DIR_NAME = 'analysis-cache';

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function pathKey(value) {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function id(value) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 20);
}

function cacheKey(...parts) {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

// Windows refuses to replace a file for a moment while another process (antivirus, indexer, a reader)
// has it open: EPERM/EACCES/EBUSY. Retry the local rename briefly; this is not a network retry.
async function replaceFile(temp, target, tries = 6) {
  for (let attempt = 1; ; attempt++) {
    try { return await fs.rename(temp, target); }
    catch (error) {
      if (attempt >= tries || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      await new Promise(resolve => setTimeout(resolve, 15 * attempt));
    }
  }
}

async function atomicJson(filePath, data) {
  const temp = `${filePath}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temp, JSON.stringify(data, null, 2));
    await replaceFile(temp, filePath);
  } catch (error) {
    // Lỗi ghi hoặc đổi tên không được để lại file tạm; file đích cũ vẫn giữ nguyên.
    await fs.rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}

function stripCodeFences(text) {
  return String(text)
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '');
}

async function runFFmpeg(ffmpegPath, args, options = {}) {
  // Chỉ nhận object { timeout, onLine }. Truyền số (ví dụ 30000) trước đây bị bỏ qua lặng lẽ:
  // destructuring một số không có thuộc tính timeout nên tiến trình không bao giờ có deadline.
  if (options === null || typeof options !== 'object') {
    throw new TypeError('runFFmpeg: tham số thứ ba phải là object, ví dụ { timeout: 30000 }.');
  }
  const { timeout = 0, onLine } = options;
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { windowsHide: true, shell: false });
    let stdout = '', stderr = '', pending = '';
    let timer;
    const finish = () => { if (timer) clearTimeout(timer); };
    child.stdout.on('data', data => { stdout = (stdout + data).slice(-24 * 1024 * 1024); });
    child.stderr.on('data', data => {
      stderr = (stderr + data).slice(-12000); pending += data.toString();
      const lines = pending.split(/[\r\n]+/); pending = lines.pop();
      for (const line of lines) if (onLine) onLine(line);
    });
    child.on('error', error => { finish(); reject(new Error(`Không khởi chạy được ${path.basename(ffmpegPath)}: ${error.message}`)); });
    child.on('close', code => { finish(); if (code !== 0) reject(new Error(`${path.basename(ffmpegPath)} thất bại (${code}): ${stderr.slice(-2500)}`)); else resolve({ stdout, stderr }); });
    if (timeout) { timer = setTimeout(() => { child.kill(); finish(); reject(new Error('Tác vụ vượt thời gian chờ.')); }, timeout); }
  });
}

// Thư mục tạm nằm ngoài thư mục media nguồn (video/SFX có thể chỉ đọc hoặc nằm trên ổ mạng).
async function withTempDir(prefix, fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// Mọi cache phân tích nằm dưới dataDir/cache/<subdir>, khớp layout đã phát hành ở 512bd1a.
function ensureCacheDir(dataDir, subdir = CACHE_DIR_NAME) {
  const dir = path.join(dataDir, 'cache', subdir);
  return fs.mkdir(dir, { recursive: true }).then(() => dir);
}

async function loadCache(filePath) {
  try { return JSON.parse(await fs.readFile(filePath, 'utf8')); } catch { return null; }
}

async function saveCache(filePath, data) {
  await atomicJson(filePath, data);
}

module.exports = {
  replaceFile,
  normalize, pathKey, id, cacheKey, atomicJson, stripCodeFences,
  runFFmpeg, withTempDir, cosineSimilarity, ensureCacheDir, loadCache, saveCache, CACHE_DIR_NAME
};