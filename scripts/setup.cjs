'use strict';
// Uses only Node built-ins. All downloads remain inside this project.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'), cache = path.join(root, '.cache');
const electronVersion = '45.6.1';
async function download(url, file, expected) {
  try { const old = await fs.readFile(file); if (crypto.createHash('sha256').update(old).digest('hex') === expected) { console.log(`Cached and verified: ${path.basename(file)}`); return; } } catch {}
  const response = await fetch(url, { signal: AbortSignal.timeout(600000) });
  if (!response.ok) throw new Error(`Download HTTP ${response.status}: ${url}`);
  const handle = await fs.open(`${file}.part`, 'w'), hash = crypto.createHash('sha256'); let bytes = 0, last = 0;
  try {
    for await (const chunk of response.body) {
      hash.update(chunk); await handle.write(chunk); bytes += chunk.length;
      if (bytes - last > 16 * 1024 * 1024) { console.log(`${path.basename(file)}: ${(bytes / 1048576).toFixed(0)} MB`); last = bytes; }
    }
  } finally { await handle.close(); }
  if (hash.digest('hex') !== expected) throw new Error(`SHA256 mismatch: ${file}`);
  await fs.rename(`${file}.part`, file); console.log(`Verified: ${path.basename(file)}`);
}
// Windows tar.exe (bsdtar) cannot open absolute paths containing non-ASCII characters such as
// "C:\Dự Án". Run it from the archive's folder and pass only relative paths.
function unpack(archive, dir) {
  const cwd = path.dirname(path.resolve(archive));
  const target = path.relative(cwd, path.resolve(dir)) || '.';
  return new Promise((resolve, reject) => {
    const p = spawn('tar.exe', ['-xf', path.basename(archive), '-C', target], { cwd, windowsHide: true, stdio: 'inherit', shell: false });
    p.on('error', reject); p.on('close', code => code ? reject(new Error(`tar exit ${code}`)) : resolve());
  });
}
async function main() {
  await fs.mkdir(cache, { recursive: true });
  const electronBase = `https://github.com/electron/electron/releases/download/v${electronVersion}`;
  const electronName = `electron-v${electronVersion}-win32-x64.zip`;
  const sumsResponse = await fetch(`${electronBase}/SHASUMS256.txt`, { signal: AbortSignal.timeout(30000) });
  if (!sumsResponse.ok) throw new Error('Cannot read Electron checksum manifest.');
  const sums = await sumsResponse.text();
  const entry = sums.split('\n').find(line => line.endsWith(` *${electronName}`) || line.endsWith(`  ${electronName}`));
  if (!entry) throw new Error('Electron Windows checksum missing.');
  const electronSha = entry.split(/\s+/)[0];
  const ffmpegUrl = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip';
  const sumResponse = await fetch(`${ffmpegUrl}.sha256`, { signal: AbortSignal.timeout(30000) });
  if (!sumResponse.ok) throw new Error('Cannot read FFmpeg checksum.');
  const ffmpegSha = (await sumResponse.text()).trim().split(/\s+/)[0];
  if (!/^[a-f0-9]{64}$/.test(ffmpegSha)) throw new Error('Invalid FFmpeg checksum.');
  const electronZip = path.join(cache, electronName), ffmpegZip = path.join(cache, 'ffmpeg-essentials.zip');
  await Promise.all([download(`${electronBase}/${electronName}`, electronZip, electronSha), download(ffmpegUrl, ffmpegZip, ffmpegSha)]);
  const runtime = path.join(cache, 'electron-runtime'), ffmpegDir = path.join(cache, 'ffmpeg-extracted'), vendor = path.join(root, 'vendor');
  await fs.mkdir(runtime, { recursive: true }); await fs.mkdir(ffmpegDir, { recursive: true }); await fs.mkdir(vendor, { recursive: true });
  await unpack(electronZip, runtime); await unpack(ffmpegZip, ffmpegDir);
  const build = (await fs.readdir(ffmpegDir, { withFileTypes: true })).find(e => e.isDirectory() && e.name.startsWith('ffmpeg-'));
  if (!build) throw new Error('FFmpeg archive layout changed.');
  const buildDir = path.join(ffmpegDir, build.name);
  for (const name of ['ffmpeg.exe', 'ffprobe.exe']) await fs.copyFile(path.join(buildDir, 'bin', name), path.join(vendor, name));
  for (const name of ['LICENSE', 'README.txt']) { try { await fs.copyFile(path.join(buildDir, name), path.join(vendor, `FFMPEG-${name}`)); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
  await fs.writeFile(path.join(vendor, 'versions.json'), JSON.stringify({ electronVersion, electronSha256: electronSha, ffmpegSource: ffmpegUrl, ffmpegSha256: ffmpegSha, ffmpegBuild: build.name }, null, 2));
  console.log('Local runtime ready. Run node scripts/run.cjs');
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { electronVersion, unpack };
