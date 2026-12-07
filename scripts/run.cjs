const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(path.join(root, '.cache', 'electron-runtime', 'electron.exe'), [root], { cwd: root, env, stdio: 'inherit', windowsHide: true });
child.on('error', error => { console.error('Run node scripts/setup.cjs first.', error.message); process.exitCode = 1; });
child.on('close', code => { process.exitCode = code || 0; });
