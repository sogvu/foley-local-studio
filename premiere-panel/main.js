// Foley Local Studio panel for Premiere Pro (UXP, 25.6+).
// Talks only to Foley Local Studio on 127.0.0.1 with the token the app writes to its data folder.
const ppro = require('premierepro');
const fs = require('fs');
const os = require('os');
const { planPlacements, trackFor, fileName, baseName, bridgeUrl } = require('./placement.js');

const $ = id => document.getElementById(id);
let connection = null; // { url, token }
let lastClip = null;   // { start, inPoint, outPoint, path, name } of the clip sent to Foley

function status(message, kind = '') { $('status').textContent = message; $('status').className = 'status ' + kind; }
function setConnection(text, kind) { $('connection').textContent = text; $('connection').className = 'pill ' + kind; }

// Several ways to reach %LOCALAPPDATA%: UXP builds differ in which fs path forms they accept.
async function readBridgeFile() {
  const tried = [];
  let home = '';
  try { home = os.homedir(); } catch (e) { tried.push('homedir: ' + e.message); }
  const local = home ? home.split(String.fromCharCode(92)).join('/') + '/AppData/Local/FoleyLocalStudio/premiere-bridge.json' : '';
  const attempts = [];
  if (local) {
    attempts.push(['fs', () => fs.readFile(local, { encoding: 'utf-8' })]);
    attempts.push(['fs file:', () => fs.readFile('file:/' + local, { encoding: 'utf-8' })]);
    attempts.push(['uxp storage', async () => { const lfs = require('uxp').storage.localFileSystem; const entry = await lfs.getEntryWithUrl('file:/' + local); return entry.read(); }]);
  }
  for (const [label, read] of attempts) {
    try { const raw = await read(); return JSON.parse(String(raw)); } catch (e) { tried.push(label + ': ' + (e && e.message || e)); }
  }
  console.error('[Foley] không đọc được mã kết nối:', tried.join(' | '));
  throw new Error('Chưa thấy Foley Local Studio có kết nối Premiere đang chạy. Mở Foley Local Studio bản 0.6.0-preview.2 trở lên (bản cũ hơn chưa có kết nối Premiere), rồi bấm Kết nối lại. Chi tiết: ' + tried.join(' | '));
}

async function call(method, route, body) {
  if (!connection) await connect();
  let response;
  try {
    response = await fetch(connection.url + route, { method, headers: { 'X-Foley-Token': connection.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    console.error('[Foley] fetch lỗi:', connection.url + route, e && e.message); connection = null; setConnection('Mất kết nối', 'bad');
    throw new Error('Không kết nối được Foley Local Studio trên máy này. Kiểm tra app đã mở chưa, rồi bấm Kết nối lại. (' + e.message + ')');
  }
  const data = await response.json();
  if (!data.ok) { if (response.status === 401) connection = null; throw new Error(data.error); }
  return data.value;
}

async function connect() {
  const info = await readBridgeFile();
  connection = { url: bridgeUrl(info.port), token: String(info.token || '') };
  const value = await call('GET', '/status');
  setConnection('Đã kết nối · ' + value.version, 'ok');
  return value;
}

async function activeSequence() {
  const project = await ppro.Project.getActiveProject();
  if (!project) throw new Error('Chưa mở project trong Premiere.');
  const sequence = await project.getActiveSequence();
  if (!sequence) throw new Error('Chưa mở sequence nào.');
  return { project, sequence };
}

async function selectedClip() {
  const { sequence } = await activeSequence();
  const selection = await sequence.getSelection();
  const items = selection ? await selection.getTrackItems() : [];
  if (!items || !items.length) throw new Error('Chưa chọn clip nào trên timeline. Bấm chọn một clip video rồi thử lại.');
  for (const item of items) {
    const projectItem = await item.getProjectItem();
    const clipItem = projectItem && ppro.ClipProjectItem.cast(projectItem);
    if (!clipItem) continue;
    const mediaPath = await clipItem.getMediaFilePath();
    if (!mediaPath || !/\.(mp4|mov|m4v|mkv|avi|mxf|webm|mts|m2ts)$/i.test(mediaPath)) continue;
    const [start, inPoint, outPoint] = await Promise.all([item.getStartTime(), item.getInPoint(), item.getOutPoint()]);
    return { path: mediaPath, name: fileName(mediaPath), start: start.seconds, inPoint: inPoint.seconds, outPoint: outPoint.seconds };
  }
  throw new Error('Clip đang chọn không phải file video trên máy (hoặc là sequence lồng). Chọn một clip video gốc.');
}

async function sendClip() {
  $('send').disabled = true;
  try {
    const clip = await selectedClip();
    status('Đang gửi clip sang Foley Local Studio…');
    await call('POST', '/open', { path: clip.path, start: clip.inPoint, end: clip.outPoint, run: true });
    lastClip = clip; $('place').disabled = false;
    $('clipInfo').textContent = clip.name + ' · đoạn ' + clip.inPoint.toFixed(2) + '–' + clip.outPoint.toFixed(2) + ' s · trên timeline từ ' + clip.start.toFixed(2) + ' s';
    status('Foley Local Studio đã mở clip và đang cho AI gắn SFX. Nghe, chỉnh và duyệt trong Foley, rồi quay lại bấm “Đưa SFX đã duyệt vào timeline”.', 'success');
  } catch (e) { status(e.message, 'error'); }
  finally { $('send').disabled = false; }
}

async function findImported(project, files) {
  const root = await project.getRootItem();
  const items = await root.getItems();
  const byName = new Map();
  for (const item of items) byName.set(item.name, item);
  const result = new Map();
  for (const file of files) { const item = byName.get(fileName(file)) || byName.get(baseName(file)); if (item) result.set(file, item); }
  return result;
}

async function placeCues() {
  if (!lastClip) { status('Hãy gửi một clip sang Foley trước (bước 1).', 'error'); return; }
  $('place').disabled = true;
  try {
    status('Đang lấy các SFX đã duyệt từ Foley…');
    const result = await call('POST', '/cues', {});
    if (result.video.path.replace(/\\/g, '/').toLowerCase() !== lastClip.path.replace(/\\/g, '/').toLowerCase()) throw new Error('Foley đang mở video khác với clip đã gửi. Gửi lại clip (bước 1).');
    const { placed, skipped } = planPlacements(result.cues, lastClip);
    if (!placed.length) throw new Error('Không có SFX đã duyệt nằm trong đoạn clip đang dùng trên timeline.');
    const { project, sequence } = await activeSequence();
    status('Đang import ' + placed.length + ' file SFX vào project…');
    const imported = await project.importFiles(placed.map(c => c.file), true);
    if (!imported) throw new Error('Premiere không import được file SFX.');
    const items = await findImported(project, placed.map(c => c.file));
    const missing = placed.filter(c => !items.has(c.file));
    if (missing.length) throw new Error('Không tìm thấy ' + missing.length + ' file vừa import trong project (ví dụ ' + fileName(missing[0].file) + ').');
    const audioTracks = await sequence.getAudioTrackCount();
    const editor = ppro.SequenceEditor.getEditor(sequence);
    let ok = false;
    project.lockedAccess(() => {
      ok = project.executeTransaction(compound => {
        for (const cue of placed) {
          const action = editor.createOverwriteItemAction(items.get(cue.file), ppro.TickTime.createWithSeconds(cue.sequenceTime), -1, trackFor(cue.layer, audioTracks));
          compound.addAction(action);
        }
      }, 'Foley Local Studio: đưa SFX vào timeline');
    });
    if (!ok) throw new Error('Premiere không đặt được clip lên timeline.');
    status('Đã đặt ' + placed.length + ' SFX lên 2 track audio mới (A' + (audioTracks + 1) + ' Foley, A' + (audioTracks + 2) + ' SFX). Ctrl+Z để hoàn tác.' +
      (skipped.length ? '\n' + skipped.length + ' SFX nằm ngoài đoạn clip nên bỏ qua.' : '') +
      (result.skippedUnapproved ? '\n' + result.skippedUnapproved + ' mốc chưa duyệt không được đưa vào.' : ''), 'success');
  } catch (e) { status(e.message, 'error'); }
  finally { $('place').disabled = !lastClip; }
}

$('send').addEventListener('click', sendClip);
$('place').addEventListener('click', placeCues);
$('reconnect').addEventListener('click', () => { connection = null; connect().then(() => status('Đã kết nối với Foley Local Studio.', 'success')).catch(e => { setConnection('Chưa kết nối', 'bad'); status(e.message, 'error'); }); });
connect().catch(e => { console.error('[Foley]', e.message); setConnection('Chưa kết nối', 'bad'); status(e.message, 'error'); });
