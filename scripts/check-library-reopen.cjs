'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { Engine } = require('../src/core.cjs');
async function main() {
  const source = process.argv[2] || path.join(process.env.LOCALAPPDATA, 'FoleyLocalStudio', 'library.json');
  const output = path.resolve(__dirname, '..', 'test-output', 'library-reopen'); await fs.mkdir(output, { recursive: true });
  const original = await fs.readFile(source), expected = JSON.parse(original);
  await fs.writeFile(path.join(output, 'library.json'), original);
  let probes = 0;
  const create = () => { const engine = new Engine({ dataDir: output }); engine.run = async () => { probes++; throw new Error('Unexpected FFmpeg call during catalog restore'); }; return engine; };
  const first = create(), start = performance.now(); await first.init(); const elapsed = performance.now() - start;
  const second = create(); await second.init();
  const report = { ok: first.library.length === expected.items.length && second.library.length === expected.items.length && probes === 0, total: first.library.length, folders: first.roots.length, restoreMilliseconds: Math.round(elapsed * 100) / 100, ffmpegOrFfprobeCalls: probes, sourceCatalogUnchanged: original.equals(await fs.readFile(source)), sourceCatalogSha256: crypto.createHash('sha256').update(original).digest('hex'), restartTotal: second.library.length, checkedUsingReadOnlyCatalogCopy: true };
  await fs.writeFile(path.join(output, 'verification.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
  if (!report.ok || !report.sourceCatalogUnchanged) process.exitCode = 1;
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
