'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
async function main() {
  const version = require(path.join(root, 'package.json')).version;
  const target = path.join(root, 'dist', `Foley-Local-Studio-${version}-win-x64`);
  await fs.mkdir(target, { recursive: true });
  await fs.cp(path.join(root, '.cache', 'electron-runtime'), target, { recursive: true, filter: source => path.basename(source) !== 'default_app.asar' });
  const app = path.join(target, 'resources', 'app'); await fs.mkdir(app, { recursive: true });
  await fs.copyFile(path.join(root, 'package.json'), path.join(app, 'package.json'));
  await fs.cp(path.join(root, 'src'), path.join(app, 'src'), { recursive: true });
  await fs.cp(path.join(root, 'vendor'), path.join(app, 'vendor'), { recursive: true });
  for (const name of ['README.md', 'THIRD-PARTY-NOTICES.txt', 'HUONG-DAN.txt']) await fs.copyFile(path.join(root, name), path.join(target, name));
  await fs.rename(path.join(target, 'electron.exe'), path.join(target, 'Foley Local Studio.exe'));
  console.log(target);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
