'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, safeStorage } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { Engine, searchLibrary, id } = require('./core.cjs');
const vision = require('./ai.cjs');
const { Settings, windowsProtection } = require('./settings.cjs');
const providers = require('./providers.cjs');
const autoSound = require('./autosound.cjs');
const { EpidemicClient } = require('./epidemic.cjs');
const { PreviewCache } = require('./preview.cjs');
const { serveMedia } = require('./media-protocol.cjs');
const { indexLibraryEmbeddings } = require('./embedding-search.cjs');
const { natural } = require('./sfx-policy.cjs');
const { startBridge } = require('./premiere-bridge.cjs');
const dataDir = process.env.FOLEY_DATA_DIR || (process.env.FOLEY_UI_SMOKE === '1' ? path.join(require('node:os').tmpdir(), 'FoleyLocalStudio-v02-ui-smoke') : path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'FoleyLocalStudio'));
app.setPath('userData', path.join(dataDir, 'runtime'));
app.setPath('crashDumps', path.join(dataDir, 'crashes'));
protocol.registerSchemesAsPrivileged([{ scheme: 'foley-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
let previewCache, previewWorker;
let window, engine, settings, currentVideo = null, visionAbort = null, unsaved = false, bridge = null, bridgeVideo = null;
const media = new Map();
const html = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
async function openDialog(options) {
  if (process.env.FOLEY_UI_SMOKE !== '1') return dialog.showOpenDialog(window, options);
  let file;
  if (options.properties.includes('createDirectory')) { file = path.join(dataDir, 'ui-smoke', 'exports'); await fs.mkdir(file, { recursive: true }); }
  else if (options.properties.includes('openDirectory')) file = path.join(dataDir, 'demo', 'SFX-demo');
  else if (options.filters?.[0]?.extensions.includes('json')) file = path.join(dataDir, 'ui-smoke', 'roundtrip.foley.json');
  else file = path.join(dataDir, 'demo', 'Video-demo-6-giay.mp4');
  return { canceled: false, filePaths: [file] };
}
async function saveDialog(options) {
  if (process.env.FOLEY_UI_SMOKE !== '1') return dialog.showSaveDialog(window, options);
  return { canceled: false, filePath: path.join(dataDir, 'ui-smoke', 'roundtrip.foley.json') };
}
function mediaUrl(file) { const key = id(file); media.set(key, file); return `foley-media://local/${key}`; }
function uiVideo(video) { return { ...video, url: mediaUrl(video.path), thumbnails: video.thumbnails.map(t => ({ time: t.time, url: mediaUrl(t.path) })) }; }
function uiAsset(asset) { return { ...asset, url: mediaUrl(asset.path) }; }
function handle(name, fn) {
  ipcMain.handle(name, async (event, ...args) => {
    try {
      if (event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url !== html) throw new Error('Nguồn yêu cầu không hợp lệ.');
      return { ok: true, value: await fn(...args) };
    } catch (e) { return { ok: false, error: e.message || String(e), httpStatus: e.httpStatus || null, retryable: e.retryable === true }; }
  });
}
function requireVideo() { if (!currentVideo) throw new Error('Hãy mở video trước.'); return currentVideo; }
function idle() { if (engine.busy) throw new Error('Hãy đợi tác vụ hiện tại xong hoặc bấm Hủy.'); }
async function loadVideo(file) { previewCache?.invalidate(); currentVideo = await engine.video(file); return uiVideo(currentVideo); }
app.whenReady().then(async () => {
  protocol.handle('foley-media', request => {
    const url = new URL(request.url), file = url.hostname === 'local' && media.get(url.pathname.slice(1));
    return file ? serveMedia(request,file) : new Response('Not found', { status: 404 });
  });
  engine = new Engine({ dataDir, ...require('./binaries.cjs').paths(), onProgress: progress => window?.webContents.send('progress', progress) });
  await engine.init();
  previewWorker = new Engine({dataDir,...require('./binaries.cjs').paths()});
  previewCache = new PreviewCache(previewWorker,()=>engine.library);
  const startupLibraryCount = engine.library.length;
  settings = new Settings(dataDir, windowsProtection(safeStorage)); await settings.init();
  const apiFetch = process.env.FOLEY_UI_SMOKE === '1' ? providers.createSmokeFetch(engine) : fetch;
  // UI smoke runs on a synthetic demo clip: picture-motion and original-audio checks are stubbed to 'contact, no original sound'.
  const smokeChecks = process.env.FOLEY_UI_SMOKE === '1' ? { motion: async (_engine, _video, time) => ({ present: true, time, peak: 20, base: 5 }), originalSound: async () => ({ present: false }) } : {};
  handle('status', async () => ({ version: app.getVersion(), dataDir, libraryCount: engine.library.length, roots: engine.roots, library: engine.libraryInfo(), vision: await vision.localModels(apiFetch), settings: await settings.public() }));
  handle('library:info', () => engine.libraryInfo());
  handle('settings:get', () => settings.public());
  handle('settings:save', input => { idle(); return settings.save(input); });
  handle('settings:delete-key', provider => { idle(); return settings.removeKey(provider); });
  handle('settings:test-gemini',async()=>engine.job(async()=>{visionAbort=new AbortController();try{return await require('./gemini.cjs').testKey({key:await settings.getKey('gemini'),model:settings.value.models.gemini,fetcher:apiFetch,signal:visionAbort.signal});}finally{visionAbort=null;}}));
  handle('gemini:usage',()=>require('./gemini.cjs').readLedger(dataDir));
  handle('settings:test',async()=>engine.job(async()=>{visionAbort=new AbortController();try{const client=new EpidemicClient(await settings.getKey('epidemic'),{fetcher:apiFetch,signal:visionAbort.signal});await client.connect();return {message:'Đã xác thực MCP Epidemic và có công cụ tìm/tải. Quyền tải được kiểm tra khi lấy file.',connected:true};}finally{visionAbort=null;}}));
  handle('video:open', async () => {
    idle(); const result = await openDialog({ title: 'Chọn video', properties: ['openFile'], filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', 'mts', 'm2ts'] }] });
    if (result.canceled) return null; return engine.job(() => loadVideo(result.filePaths[0]));
  });
  // The Premiere panel names a file through the local bridge; the renderer may load only that pending file.
  handle('bridge:video', async () => { idle(); const file = bridgeVideo; bridgeVideo = null; if (!file) throw new Error('Không có clip nào đang chờ từ Premiere.'); return engine.job(() => loadVideo(file)); });
  handle('video:proxy', async () => engine.job(async () => ({ url: mediaUrl(await engine.proxy(requireVideo())) })));
  handle('video:scenes', async () => engine.job(() => engine.scenes(requireVideo())));
  // Embeddings are an optional index: only new/changed eligible files are sent to the local model, one at a time.
  // A missing model never fails the scan; the agent then searches by file names and tags.
  const libraryEmbeddings = async () => {
    try { const result = await indexLibraryEmbeddings(engine, { fetcher: apiFetch, eligible: natural }); engine.embeddingIndexError = ''; engine.embeddingIndexReady = engine.library; return result; }
    catch (error) { if (engine.cancelled) throw error; engine.embeddingIndexError = error.message; return { error: 'Chưa lập được chỉ mục embedding (' + error.message.slice(0, 160) + '). Agent vẫn tìm theo tên/thẻ SFX; chạy "ollama pull nomic-embed-text" rồi bấm Cập nhật kho.' }; }
  };
  handle('library:scan', async root => {
    idle(); if (!root) { const result = await openDialog({ title: 'Chọn thư mục SFX (chỉ đọc file nguồn)', properties: ['openDirectory'] }); if (result.canceled) return null; root = result.filePaths[0]; }
    if (typeof root !== 'string' || root.length > 2000) throw new Error('Đường dẫn thư mục không hợp lệ.');
    const resolved = path.resolve(root), known = engine.roots.find(folder => path.resolve(folder).toLowerCase() === resolved.toLowerCase());
    if (known) return { alreadySaved: true, count: engine.libraryInfo().roots.find(item => item.path === known)?.count || 0, total: engine.library.length, errors: [], roots: engine.roots };
    return engine.job(async () => ({ ...(await engine.scan(root)), embeddings: await libraryEmbeddings() }));
  });
  handle('library:refresh', async root => engine.job(async () => {
    const folders = root ? engine.roots.filter(folder => folder === root) : [...engine.roots];
    if (!folders.length) throw new Error('Chưa có thư mục SFX đã lưu. Hãy thêm kho một lần trước.');
    const updates = [], errors = [];
    for (const folder of folders) {
      try { const update = await engine.scan(folder); updates.push(update); errors.push(...update.errors); }
      catch (error) { if (engine.cancelled) throw error; errors.push({ path: folder, error: error.message }); }
    }
    return { embeddings: await libraryEmbeddings(), total: engine.library.length, added: updates.reduce((n, u) => n + u.added, 0), updated: updates.reduce((n, u) => n + u.updated, 0), unchanged: updates.reduce((n, u) => n + u.unchanged, 0), removed: updates.reduce((n, u) => n + u.removed, 0), errors };
  }));
  handle('library:search', async query => searchLibrary(engine.library, String(query || '').slice(0, 500)).map(uiAsset));
  handle('library:tags', async (assetId, tags) => { idle(); return uiAsset(await engine.tags(String(assetId), tags)); });
  handle('preview:assets', ids=>{if(!Array.isArray(ids)||ids.length>2000||ids.some(x=>typeof x!=='string'))throw new Error('Danh sách SFX nghe thử không hợp lệ.');const wanted=new Set(ids);return engine.library.filter(x=>wanted.has(x.id)).map(uiAsset);});
  handle('preview:chunk', async input => {
    const video=requireVideo();
    if (!input || input.videoKey !== video.key) throw new Error('Video nghe thử đã thay đổi.');
    const result=await previewCache.chunk(video,input.event,input.index);
    return {key:result.key,offset:result.offset,duration:result.duration,bytes:new Uint8Array(await fs.readFile(result.path))};
  });
  handle('asset:preview', async assetId => engine.job(async () => { const result = await engine.audition(String(assetId)); return { url: mediaUrl(result.path), limited: result.limited }; }));
  handle('project:dirty', value => { unsaved = value === true; return true; });
  handle('suggest', async events => {
    if (!Array.isArray(events) || events.length > 2000) throw new Error('Danh sách mốc không hợp lệ.');
    return events.map(e => ({ id: e.id, candidates: String(e.query || '').trim() ? searchLibrary(engine.library, String(e.query), 3).map(uiAsset) : [] }));
  });
  handle('vision:status',()=>vision.localModels(apiFetch));
  const aiOptions = options => {const v=settings.value,provider=options?.provider||v.visionProvider||'ollama';if(!['ollama','gemini'].includes(provider))throw Error('AI xem video phải là Ollama hoặc Gemini.');return {...options,provider,geminiModel:v.models.gemini,geminiFallback:v.models.geminiFallback,geminiFps:v.geminiFps,geminiMaxSecondsPerRequest:v.geminiMaxSecondsPerRequest,geminiMaxCostPerRunUsd:v.geminiMaxCostPerRunUsd,geminiMaxClipsPerDay:v.geminiMaxClipsPerDay,model:options?.model||settings.value.models.ollama,sfxSource:options?.sfxSource||settings.value.sfxSource,sfxStyle:['cartoon','natural'].includes(options?.sfxStyle)?options.sfxStyle:settings.value.sfxStyle,maxSearches:options?.maxSearches??settings.value.maxSearches,maxDownloads:options?.maxDownloads??settings.value.maxDownloads,useCache:options?.useCache??settings.value.useCache,verifyMode:options?.verifyMode??settings.value.verifyMode};};
  // The Gemini key is decrypted only for a Gemini run and handed straight to the request; it is never returned or logged.
  const geminiKey = async input => input.provider==='gemini'&&settings.keys.gemini?settings.getKey('gemini'):null;
  handle('vision:plan', async options => {const input=aiOptions(options);return vision.publicPlan(await vision.plan(requireVideo(), input), input.maxRequests);});
  handle('autosound:plan', options => autoSound.plan(engine, requireVideo(), aiOptions(options)));
  handle('autosound:run', options => engine.job(async () => {
    visionAbort = new AbortController();
    try {
      const input = aiOptions(options);
      
      const key = input.sfxSource==='local'||!settings.keys.epidemic?null:await settings.getKey('epidemic');
      const result = await autoSound.analyze(engine, requireVideo(), input, visionAbort.signal, { key, geminiKey: await geminiKey(input), fetcher: apiFetch, ...smokeChecks });
      return { ...result, assets: result.assets.map(uiAsset) };
    } finally { visionAbort = null; }
  }));
  handle('autosound:event', (event, options) => engine.job(async () => {
    visionAbort = new AbortController();
    try {
      const input = aiOptions(options);
      const key = input.sfxSource==='local'||!settings.keys.epidemic?null:await settings.getKey('epidemic');
      const result = await autoSound.findForEvent(engine, requireVideo(), event, input, visionAbort.signal, { key, fetcher: apiFetch, ...smokeChecks });
      return { ...result, assets: result.assets.map(uiAsset) };
    } finally { visionAbort = null; }
  }));
  handle('vision:analyze', async options => engine.job(async () => {
    visionAbort = new AbortController();
    try {
      const input = aiOptions(options);
      
      return await vision.analyze(engine, requireVideo(), input, visionAbort.signal, { geminiKey: await geminiKey(input), fetcher: apiFetch, ...smokeChecks });
    } finally { visionAbort = null; }
  }));
  handle('cancel', () => { engine.cancel(); visionAbort?.abort(); return true; });
  handle('project:save', async state => {
    idle(); const video = requireVideo();
    const projectsDir = path.join(dataDir, 'projects'); await fs.mkdir(projectsDir, { recursive: true });
    const result = await saveDialog({ title: 'Lưu dự án Foley', defaultPath: path.join(projectsDir, `${path.parse(video.name).name}.foley.json`), filters: [{ name: 'Foley project', extensions: ['foley.json'] }] });
    if (result.canceled) return null;
    if (!state || !Array.isArray(state.events) || state.events.length > 2000) throw new Error('Dự án không hợp lệ.');
    const events = state.events.map(e => ({ ...e, path: engine.library.find(a => a.id === e.sfxId)?.path || e.path }));
    const saved = { version: 1, videoPath: video.path, events, keepOriginal: state.keepOriginal !== false };
    await fs.writeFile(result.filePath, JSON.stringify(saved, null, 2), 'utf8'); return result.filePath;
  });
  handle('project:open', async () => {
    idle(); const result = await openDialog({ title: 'Mở dự án Foley', properties: ['openFile'], filters: [{ name: 'Foley project', extensions: ['json'] }] });
    if (result.canceled) return null;
    const stat = await fs.stat(result.filePaths[0]); if (stat.size > 10 * 1024 * 1024) throw new Error('File dự án quá lớn.');
    const saved = JSON.parse(await fs.readFile(result.filePaths[0], 'utf8'));
    if (saved.version !== 1 || typeof saved.videoPath !== 'string' || !Array.isArray(saved.events) || saved.events.length > 2000) throw new Error('Không đúng định dạng dự án Foley v1.');
    return engine.job(async () => {
      const video = await loadVideo(saved.videoPath), missing = [];
      const events = [];
      for (const raw of saved.events) {
        if (!raw || typeof raw !== 'object') throw new Error('Dữ liệu mốc trong dự án không hợp lệ.');
        const e = { id: String(raw.id || crypto.randomUUID()), name: String(raw.name || '').slice(0, 500), time: Math.min(Math.max(Number(raw.time) || 0, 0), video.duration - 0.001), query: String(raw.query || '').slice(0, 500), sfxId: typeof raw.sfxId === 'string' ? raw.sfxId : '', layer: raw.layer === 'foley' ? 'foley' : 'sfx', gainDb: Number.isFinite(Number(raw.gainDb)) ? Number(raw.gainDb) : -6, trimIn: Number(raw.trimIn) || 0, duration: raw.duration == null ? null : Number(raw.duration), fadeMs: Number(raw.fadeMs ?? 35), approved: raw.approved === true, origin: String(raw.origin || 'manual'), analysisSource: String(raw.analysisSource || '').slice(0, 200), reason: String(raw.reason || '').slice(0, 500) };
        e.autoAssigned = raw.autoAssigned === true; e.selectionReason = String(raw.selectionReason || '').slice(0, 500);
        e.selectionConfidence = typeof raw.selectionConfidence === 'number' && raw.selectionConfidence >= 0 && raw.selectionConfidence <= 1 ? raw.selectionConfidence : null;
        if (e.sfxId && !engine.library.some(a => a.id === e.sfxId)) {
          try {
            const p = await engine.probe(raw.path); if (!p.hasAudio) throw new Error('Thiếu audio');
            const asset = { id: id(p.path.toLowerCase()), path: p.path, name: p.name, relative: p.name, duration: p.duration, tags: '', source: 'project', root: '', size: p.size };
            engine.library.push(asset); e.sfxId = asset.id;
          } catch { missing.push(String(raw.path || e.sfxId)); e.sfxId = ''; e.approved = false; }
        }
        if (!e.sfxId) e.autoAssigned = false;
        events.push(e);
      }
      await engine.saveLibrary(); return { video, events, keepOriginal: saved.keepOriginal !== false, missing };
    });
  });
  handle('export', async ({ events, keepOriginal }) => {
    idle(); const video = requireVideo();
    if (!Array.isArray(events) || events.some(e => !e.approved)) throw new Error('Hãy duyệt tất cả mốc hoặc xóa mốc chưa dùng trước khi xuất.');
    const exportsDir = path.join(dataDir, 'exports'); await fs.mkdir(exportsDir, { recursive: true });
    const result = await openDialog({ title: 'Chọn thư mục cha để tạo gói WAV mới', defaultPath: exportsDir, properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled) return null;
    const output = await engine.job(() => engine.export(video, events, result.filePaths[0], { keepOriginal }));
    return { ...output, previewUrl: mediaUrl(output.preview) };
  });
  handle('output:open', async folder => { if (typeof folder !== 'string') throw new Error('Sai đường dẫn.'); const allowed = await fs.readFile(path.join(folder, 'HUONG-DAN.txt'), 'utf8'); if (!allowed.startsWith('FOLEY LOCAL STUDIO')) throw new Error('Không phải thư mục kết quả của ứng dụng.'); const error = await shell.openPath(folder); if (error) throw new Error(error); return true; });
  handle('demo', async () => {
    idle(); return engine.job(async () => {
      const { makeDemo } = require('./demo.cjs'); const demo = await makeDemo(engine, path.join(dataDir, 'demo'));
      await engine.scan(demo.library); const video = await loadVideo(demo.video);
      const hit = engine.library.find(a => a.path === demo.hit), splash = engine.library.find(a => a.path === demo.splash);
      return { video, events: [{ id: 'demo-impact', time: 2, query: 'impact bonk', sfxId: hit.id, name: hit.name, layer: 'sfx', gainDb: -6, trimIn: 0, duration: 0.4, fadeMs: 10, approved: true }, { id: 'demo-splash', time: 4, query: 'water splash', sfxId: splash.id, name: splash.name, layer: 'foley', gainDb: -12, trimIn: 0, duration: 0.8, fadeMs: 30, approved: true }] };
    });
  });
  window = new BrowserWindow({ width: 1440, height: 960, minWidth: 1040, minHeight: 720, title: `Foley Local Studio ${app.getVersion()}`, backgroundColor: '#f4f8f9', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false, nodeIntegration: false, sandbox: true } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => { if (url !== html) event.preventDefault(); });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.on('close', event => {
    if (process.env.FOLEY_UI_SMOKE === '1') return;
    if (engine.busy || unsaved) {
      const choice = dialog.showMessageBoxSync(window, { type: 'question', title: 'Đóng Foley Local Studio?', message: engine.busy ? 'Đang xử lý. Đóng ứng dụng sẽ hủy tác vụ hiện tại.' : 'Dự án có thay đổi chưa lưu.', buttons: ['Đóng ứng dụng', 'Tiếp tục làm việc'], defaultId: 1, cancelId: 1 });
      if (choice === 1) event.preventDefault();
    }
  });
  await window.loadFile(path.join(__dirname, 'ui', 'index.html'));
  const bridgeHandlers = {
    status: () => ({ app: 'Foley Local Studio', version: app.getVersion(), busy: engine.busy, video: currentVideo ? { name: currentVideo.name, path: currentVideo.path, duration: currentVideo.duration } : null }),
    open: async input => {
      if (engine.busy) throw Object.assign(new Error('Foley Local Studio đang xử lý tác vụ khác. Chờ xong hoặc bấm Hủy tác vụ trong app rồi thử lại.'), { status: 409 });
      bridgeVideo = input.path; window.webContents.send('bridge', { action: 'open', start: input.start, end: input.end, run: input.run });
      if (window.isMinimized()) window.restore(); window.show(); window.focus(); return { accepted: true };
    },
    cues: async () => {
      if (engine.busy) throw Object.assign(new Error('Foley Local Studio đang xử lý tác vụ khác. Chờ xong rồi thử lại.'), { status: 409 });
      const view = await window.webContents.executeJavaScript('window.foleyBridgeState()', true);
      if (!currentVideo || view.videoPath !== currentVideo.path) throw Object.assign(new Error('Chưa mở video trong Foley Local Studio.'), { status: 409 });
      const withSound = view.events.filter(e => e.sfxId), approved = withSound.filter(e => e.approved);
      if (!approved.length) throw Object.assign(new Error(withSound.length ? `Có ${withSound.length} mốc chưa duyệt. Nghe và tích Đã duyệt trong Foley trước khi đưa vào timeline.` : 'Chưa có mốc nào có âm. Chạy Agent hoặc chọn SFX trong Foley trước.'), { status: 409 });
      const rendered = await engine.job(() => engine.renderCues(currentVideo, approved, path.join(dataDir, 'premiere')));
      return { video: { name: currentVideo.name, path: currentVideo.path, duration: currentVideo.duration }, cues: rendered.cues, output: rendered.output, skippedUnapproved: withSound.length - approved.length, skippedNoSound: view.events.length - withSound.length };
    }
  };
  bridge = await startBridge({ dataDir, port: process.env.FOLEY_UI_SMOKE === '1' ? 0 : undefined, handlers: bridgeHandlers }).catch(error => { console.error('Premiere bridge:', error.message); return null; });
  if (process.env.FOLEY_UI_SMOKE === '1') {
    const smokeDir = path.join(dataDir, 'ui-smoke'); await fs.mkdir(smokeDir, { recursive: true });
    await new Promise(resolve => setTimeout(resolve, 1000));
    await window.webContents.executeJavaScript((await fs.readFile(path.join(__dirname,'ui','smoke.js'),'utf8'))+';void 0;');
    const state=await window.webContents.executeJavaScript('window.foleyLocalSmoke()',true);
    const reopened=new Settings(dataDir,windowsProtection(safeStorage));await reopened.init();
    state.encryptionRoundTrip=await reopened.getKey('epidemic')==='foley-demo-epidemic-key-never-valid';
    const encrypted=await fs.readFile(path.join(dataDir,'credentials.encrypted.json'),'utf8');
    state.noPlaintextKey=!encrypted.includes('foley-demo-epidemic-key-never-valid');
    const restored=new Engine({dataDir});restored.probe=()=>{throw Error('Must restore without probing');};await restored.init();
    state.libraryRestored=restored.library.length===engine.library.length;
    state.ok=state.ok&&state.encryptionRoundTrip&&state.noPlaintextKey&&state.libraryRestored;
    const liveMedia=path.join(smokeDir,'live-media');await fs.mkdir(liveMedia,{recursive:true});
    const liveVideo=path.join(liveMedia,'Video-test-co-am-goc.mp4'),liveSound=path.join(liveMedia,'SFX-test-719Hz.wav');
    await engine.run(engine.ffmpeg,['-v','error','-i',requireVideo().path,'-f','lavfi','-i','sine=frequency=180:duration=6:sample_rate=48000','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-shortest','-y',liveVideo]);
    await engine.run(engine.ffmpeg,['-v','error','-f','lavfi','-i','sine=frequency=719:duration=6:sample_rate=48000','-ac','2','-c:a','pcm_s16le','-y',liveSound]);
    const soundId='live-smoke-sound',missingId='live-smoke-missing';
    engine.library.push({id:soundId,path:liveSound,name:'SFX-test-719Hz.wav',relative:'SFX-test-719Hz.wav',duration:6,size:(await fs.stat(liveSound)).size},{id:missingId,path:path.join(liveMedia,'not-found.wav'),name:'Missing.wav',relative:'Missing.wav',duration:6,size:1});
    const livePayload={video:await loadVideo(liveVideo),assets:engine.library.map(uiAsset),soundId,missingId};
    console.log('UI smoke: liveAudio');
    state.liveAudio=await window.webContents.executeJavaScript(`window.foleyLiveAudioSmoke(${JSON.stringify(livePayload)})`,true);
    state.ok=state.ok&&state.liveAudio.ok;
    console.log('UI smoke: walkthrough');
    state.walkthrough=await window.webContents.executeJavaScript('window.foleyWalkthrough()',true);
    for(const stem of state.walkthrough.stems){const p=await engine.probe(stem);if(p.channels!==2||p.sampleRate!==48000||p.audioCodec!=='pcm_s24le'){state.walkthrough.ok=false;state.walkthrough.errors.push('Stem format '+path.basename(stem));}}
    state.ok=state.ok&&state.walkthrough.ok&&!state.walkthrough.unexplained.length;
    console.log('UI smoke: premiere bridge');
    state.bridge=await (async()=>{const errors=[],check=(ok,m)=>{if(!ok)errors.push(m);};
      if(!bridge)return {ok:false,errors:['bridge not started']};
      const call=async(method,url,body,token=bridge.token)=>{const r=await fetch(`http://127.0.0.1:${bridge.port}${url}`,{method,headers:{'X-Foley-Token':token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:r.status,json:await r.json()};};
      check((await call('GET','/status',null,'wrong')).status===401,'token required');
      const demoVideo=path.join(dataDir,'demo','Video-demo-6-giay.mp4');
      await window.webContents.executeJavaScript('state.events=[];state.dirty=false;renderEvents();dirty(false);true');
      const opened=await call('POST','/open',{path:demoVideo,start:0,end:6,run:true});check(opened.status===200,'open accepted '+JSON.stringify(opened.json));
      const until=async(test,label)=>{const end=Date.now()+60000;while(!(await test())){if(Date.now()>end)throw Error('bridge smoke timeout '+label);await new Promise(r=>setTimeout(r,100));}};
      await until(async()=>(await window.webContents.executeJavaScript('!state.busy&&state.video?.path&&state.events.length>0')),'agent cues');
      const pending=await call('POST','/cues',{});check(pending.status===409&&/chưa duyệt/.test(pending.json.error),'unapproved cues are not sent to Premiere');
      await window.webContents.executeJavaScript('state.events.forEach(e=>{if(e.sfxId)e.approved=true});renderEvents();true');
      const cues=await call('POST','/cues',{});check(cues.status===200&&cues.json.value.cues.length>0,'approved cues rendered '+JSON.stringify(cues.json).slice(0,200));
      for(const cue of cues.json.value?.cues||[]){const p=await engine.probe(cue.file);check(p.channels===2&&p.sampleRate===48000&&p.audioCodec==='pcm_s24le','cue wav format');}
      await window.webContents.executeJavaScript('state.events.forEach(e=>e.approved=false);dirty(false);true');
      return {ok:!errors.length,errors,cues:cues.json.value?.cues?.length||0};})().catch(e=>({ok:false,errors:[e.message]}));
    state.ok=state.ok&&state.bridge.ok;
    await new Promise(resolve => setTimeout(resolve, 400));
    await window.webContents.executeJavaScript('document.querySelector("#openAnalysis").click()');
    await new Promise(resolve => setTimeout(resolve, 200));
    await fs.writeFile(path.join(smokeDir, 'analysis.png'), (await window.webContents.capturePage()).toPNG());
    await window.webContents.executeJavaScript('document.querySelector("#closeAnalysis").click()');
    await window.webContents.executeJavaScript('document.querySelector("#settingsButton").click()');
    await new Promise(resolve => setTimeout(resolve, 250));
    await fs.writeFile(path.join(smokeDir, 'settings.png'), (await window.webContents.capturePage()).toPNG());
    await window.webContents.executeJavaScript('document.querySelector("#closeSettings").click()');
    await window.webContents.executeJavaScript('document.querySelector("#manageLibrary").click()');
    await new Promise(resolve => setTimeout(resolve, 250));
    await fs.writeFile(path.join(smokeDir, 'library.png'), (await window.webContents.capturePage()).toPNG());
    await window.webContents.executeJavaScript('document.querySelector("#closeLibrary").click()');
    for (const page of ['video', 'library', 'export']) {
      await window.webContents.executeJavaScript(`window.foleyShowPage(${JSON.stringify(page)})`);
      await new Promise(resolve => setTimeout(resolve, 150));
      await fs.writeFile(path.join(smokeDir, `page-${page}.png`), (await window.webContents.capturePage()).toPNG());
    }
    await window.webContents.executeJavaScript('window.foleyShowPage("edit")');
    await new Promise(resolve => setTimeout(resolve, 200));
    await fs.writeFile(path.join(smokeDir, 'screenshot.png'), (await window.webContents.capturePage()).toPNG());
    window.setSize(1040, 760); await new Promise(resolve => setTimeout(resolve, 300));
    state.smallPages = [];
    for (const page of ['video', 'library', 'export', 'edit']) {
      await window.webContents.executeJavaScript(`window.foleyShowPage(${JSON.stringify(page)})`);
      await new Promise(resolve => setTimeout(resolve, 120));
      const layout = await window.webContents.executeJavaScript('window.foleyWorkflowLayout()');
      state.smallPages.push(layout);
      if (layout.horizontalOverflow || layout.visiblePages !== 1) state.ok = false;
    }
    state.smallViewport = await window.webContents.executeJavaScript('window.foleyWorkflowLayout()');
    await fs.writeFile(path.join(smokeDir, 'screenshot-small.png'), (await window.webContents.capturePage()).toPNG());
    state.studioViews = [];
    for (const [width, height] of [[1280,720],[1920,1080],[1040,760]]) {
      window.setContentSize(width,height);
      for (const page of ['video','library','edit','export']) {
        await window.webContents.executeJavaScript(`window.foleyShowPage(${JSON.stringify(page)})`);
        await new Promise(resolve => setTimeout(resolve, 120));
        const layout = await window.webContents.executeJavaScript('window.foleyWorkflowLayout()');
        const geometry = await window.webContents.executeJavaScript(`(() => { const selectors=['#screen','#video','.timeline-card','.inspector','#editorContent'];return Object.fromEntries(selectors.map(s=>{const n=document.querySelector(s),r=n.getBoundingClientRect();return [s,{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}]}));})()`);
        state.studioViews.push({width,height,...layout,geometry});
        if (page === 'edit' && (geometry['#video'].height < 100 || geometry['#video'].bottom > geometry['.timeline-card'].y || geometry['.timeline-card'].bottom > height)) state.ok=false;
        if (layout.horizontalOverflow || layout.visiblePages !== 1) state.ok = false;
        await fs.writeFile(path.join(smokeDir,`studio-${width}x${height}-${page}.png`),(await window.webContents.capturePage()).toPNG());
      }
    }
    await fs.writeFile(path.join(smokeDir, 'result.json'), JSON.stringify(state, null, 2));
    app.exit(state.ok ? 0 : 1);
  }
}).catch(async error => {
  console.error(error);
  if (process.env.FOLEY_UI_SMOKE === '1') { const smokeDir = path.join(dataDir, 'ui-smoke'); await fs.mkdir(smokeDir, { recursive: true }); await fs.writeFile(path.join(smokeDir, 'result.json'), JSON.stringify({ ok: false, error: error.message }, null, 2)); app.exit(1); return; }
  await dialog.showMessageBox({ type: 'error', title: 'Foley Local Studio', message: error.message }); app.quit();
});
app.on('window-all-closed', () => { bridge?.close().catch(() => {}); previewCache?.invalidate(); engine?.cancel(); visionAbort?.abort(); app.quit(); });
