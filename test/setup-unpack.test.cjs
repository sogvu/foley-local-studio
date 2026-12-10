'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { unpack } = require('../scripts/setup.cjs');

test('setup unpack extracts archives whose path contains Vietnamese characters', { skip: process.platform !== 'win32' && 'Windows tar.exe only' }, async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'foley-unpack-'));
  try {
    const dir = path.join(base, 'Dự Án thử');
    const src = path.join(dir, 'src');
    const out = path.join(dir, 'out');
    fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(out);
    fs.writeFileSync(path.join(src, 'hello.txt'), 'xin chào');
    const made = spawnSync('tar.exe', ['-a', '-cf', 'sample.zip', '-C', 'src', 'hello.txt'], { cwd: dir, windowsHide: true });
    assert.equal(made.status, 0, String(made.stderr));
    await unpack(path.join(dir, 'sample.zip'), out);
    assert.equal(fs.readFileSync(path.join(out, 'hello.txt'), 'utf8'), 'xin chào');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
