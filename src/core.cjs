'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const AUDIO_EXT = new Set(['.wav', '.mp3', '.flac', '.ogg', '.m4a', '.aac', '.aif', '.aiff', '.opus', '.wma']);
function pathKey(value) { const resolved = path.resolve(value); return process.platform === 'win32' ? resolved.toLowerCase() : resolved; }
function id(value) { return crypto.createHash('sha256').update(value).digest('hex').slice(0, 20); }
function normalize(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
const groups = [
  ['nuoc', 'water', 'splash', 'swim'], ['buoc chan', 'footstep', 'walking', 'steps'],
  ['va cham', 'impact', 'hit', 'thud'], ['truot', 'slip', 'slide'],
  ['nhay', 'jump', 'land', 'bounce'], ['gio', 'wind', 'air'],
  ['vo tay', 'applause', 'clap'], ['cua', 'door', 'knock', 'slam'],
  ['xe', 'car', 'vehicle', 'engine', 'brake', 'tire'], ['dong', 'copper', 'metal', 'clank', 'ring'],
  ['go', 'wood', 'creak', 'crack'], ['giay', 'paper', 'rustle', 'crinkle'],
  ['khoi', 'rock', 'stone', 'gravel', 'pebble'], ['bep', 'kitchen', 'utensil', 'pan', 'pot']
];
function expand(query) {
  const n = normalize(query), terms = new Set(n.split(' ').filter(t => t.length > 1));
  for (const group of groups) if (group.some(t => (` ${n} `).includes(` ${t} `))) for (const t of group) terms.add(t);
  return { n, terms: [...terms] };
}
function searchLibrary(items, query, limit = 30) {
  const { n, terms } = expand(query);
  return items.map(item => {
    const basename = normalize(path.basename(item.path, path.extname(item.path)));
    const title = normalize(item.name || '');
    const name = title && title !== basename ? title + ' ' + basename : basename;
    const tags = normalize(item.tags || ''), folder = normalize(path.dirname(item.relative || item.path));
    let score = n && `${name} ${tags}`.includes(n) ? 12 : 0;
    for (const term of terms) {
      if (` ${name} `.includes(` ${term} `)) score += 4;
      else if (name.includes(term)) score += 1;
      if (` ${tags} `.includes(` ${term} `)) score += 5;
      if (` ${folder} `.includes(` ${term} `)) score += 1;
    }
    return { ...item, score };
  }).filter(item => !n || item.score > 0).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}
function number(value, min, max, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label} phải nằm trong ${min}–${max}.`);
  return n;
}
function validateEvents(events, video, library) {
  if (!Array.isArray(events) || events.length > 2000) throw new Error('Danh sách mốc không hợp lệ (tối đa 2000).');
  const map = new Map(library.map(x => [x.id, x]));
  return events.map(event => {
    const asset = map.get(event.sfxId);
    if (!asset) throw new Error(`Mốc ${event.query || event.id}: chưa chọn SFX hoặc file đã bị loại khỏi kho.`);
    const time = number(event.time, 0, video.duration, 'Thời điểm');
    if (time >= video.duration) throw new Error('Mốc phải nằm trước điểm kết thúc video.');
    const trimIn = number(event.trimIn ?? 0, 0, Math.max(0, asset.duration - 0.001), 'Điểm vào SFX');
    const duration = Math.min(number(event.duration ?? asset.duration - trimIn, 0.001, 86400, 'Độ dài SFX'), asset.duration - trimIn, video.duration - time);
    if (!(duration > 0)) throw new Error('SFX không còn phần âm thanh để xuất.');
    return { id: String(event.id || crypto.randomUUID()), query: String(event.query || '').slice(0, 500), sfxId: asset.id, path: asset.path, name: asset.name, layer: event.layer === 'foley' ? 'foley' : 'sfx', time, trimIn, duration, gainDb: number(event.gainDb ?? -6, -60, 12, 'Âm lượng'), fadeMs: number(event.fadeMs ?? 35, 0, 2000, 'Fade') };
  });
}
function rateInfo(fps) {
  const ntsc = [24000 / 1001, 30000 / 1001, 60000 / 1001].some(x => Math.abs(fps - x) < 0.002);
  return { timebase: Math.round(fps), ntsc, fps: ntsc ? Math.round(fps) * 1000 / 1001 : fps };
}
function xmlEscape(value) { return String(value).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c])); }
function buildXml(video, stems, title = 'Foley Local Studio') {
  const r = rateInfo(video.fps), frames = Math.ceil(video.duration * r.fps);
  const rate = `<rate><timebase>${r.timebase}</timebase><ntsc>${r.ntsc ? 'TRUE' : 'FALSE'}</ntsc></rate>`;
  const x = xmlEscape;
  const tracks = stems.map((stem, i) => `<track><name>${x(stem.name)}</name><clipitem id="audio-${i}"><name>${x(stem.name)}</name><enabled>TRUE</enabled><duration>${frames}</duration>${rate}<start>0</start><end>${frames}</end><in>0</in><out>${frames}</out><file id="file-${i}"><name>${x(path.basename(stem.path))}</name><pathurl>${x(pathToFileURL(stem.path).href)}</pathurl>${rate}<duration>${frames}</duration><media><audio><samplecharacteristics><depth>24</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>2</channelcount></audio></media></file><sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack></clipitem><enabled>TRUE</enabled><locked>FALSE</locked></track>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="foley-sequence"><name>${x(title)}</name><duration>${frames}</duration>${rate}<timecode>${rate}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode><media><video><format><samplecharacteristics>${rate}<width>${video.width || 1920}</width><height>${video.height || 1080}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></format></video><audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>24</depth><samplerate>48000</samplerate></samplecharacteristics></format>${tracks}</audio></media></sequence></xmeml>\n`;
}
class Engine {
  constructor({ dataDir, ffmpeg, ffprobe, onProgress = () => {} }) {
    this.dataDir = dataDir; this.ffmpeg = ffmpeg; this.ffprobe = ffprobe; this.onProgress = onProgress;
    this.children = new Set(); this.cancelled = false; this.busy = false; this.library = []; this.roots = []; this.rootMeta = {}; this.libraryWarning = ''; this.catalogRecovered = false;
  }
  async init() {
    await fs.mkdir(this.dataDir, { recursive: true });
    for (const [index, name] of ['library.json', 'library.json.bak'].entries()) {
      try {
        const saved = JSON.parse(await fs.readFile(path.join(this.dataDir, name), 'utf8'));
        if (![1, 2].includes(saved.version) || !Array.isArray(saved.items) || !Array.isArray(saved.roots) || !saved.items.every(item => item && typeof item.path === 'string' && typeof item.id === 'string') || !saved.roots.every(root => typeof root === 'string')) throw new Error('Invalid library format');
        this.library = saved.items; this.roots = [...new Map(saved.roots.map(root => [pathKey(root), root])).values()];
        this.rootMeta = saved.rootMeta && typeof saved.rootMeta === 'object' ? saved.rootMeta : {};
        if (index === 1) { this.catalogRecovered = true; this.libraryWarning = 'Đã khôi phục kho từ bản sao lưu. Danh sách SFX được giữ lại.'; }
        return;
      } catch (error) { if (error.code !== 'ENOENT') this.libraryWarning = 'File chỉ mục kho âm không đọc được. File gốc và bản sao lưu được giữ nguyên.'; }
    }
  }
  libraryInfo() {
    const counts = new Map();
    for (const item of this.library) if (item.root) counts.set(pathKey(item.root), (counts.get(pathKey(item.root)) || 0) + 1);
    return { total: this.library.length, roots: this.roots.map(root => ({ path: root, count: counts.get(pathKey(root)) || 0, lastIndexedAt: this.rootMeta[pathKey(root)]?.lastIndexedAt || null })), warning: this.libraryWarning, restored: this.library.length > 0 };
  }
  progress(message, percent = null) { this.onProgress({ message, percent }); }
  async job(fn) {
    if (this.busy) throw new Error('Đang có tác vụ chạy. Hãy đợi hoặc bấm Hủy.');
    this.busy = true; this.cancelled = false;
    try { return await fn(); } finally { this.busy = false; this.cancelled = false; }
  }
  cancel() { this.cancelled = true; for (const child of this.children) child.kill(); }
  run(binary, args, { onLine, timeout = 0 } = {}) {
    if (this.cancelled) return Promise.reject(new Error('Đã hủy tác vụ.'));
    return new Promise((resolve, reject) => {
      const child = spawn(binary, args, { windowsHide: true, shell: false });
      this.children.add(child);
      let stdout = '', stderr = '', pending = '', timer;
      const finish = () => { this.children.delete(child); if (timer) clearTimeout(timer); };
      child.stdout.on('data', data => { stdout = (stdout + data).slice(-24 * 1024 * 1024); });
      child.stderr.on('data', data => {
        stderr = (stderr + data).slice(-12000); pending += data.toString();
        const lines = pending.split(/[\r\n]+/); pending = lines.pop();
        for (const line of lines) if (onLine) onLine(line);
      });
      child.on('error', error => { finish(); reject(new Error(`Không khởi chạy được ${path.basename(binary)}: ${error.message}`)); });
      child.on('close', code => { finish(); if (this.cancelled) reject(new Error('Đã hủy tác vụ.')); else if (code !== 0) reject(new Error(`${path.basename(binary)} thất bại (${code}): ${stderr.slice(-2500)}`)); else resolve({ stdout, stderr }); });
      if (timeout) timer = setTimeout(() => { child.kill(); finish(); reject(new Error('Tác vụ vượt thời gian chờ.')); }, timeout);
    });
  }
  async probe(file) {
    const stat = await fs.stat(file);
    if (!stat.isFile()) throw new Error('Đường dẫn phải là file.');
    const { stdout } = await this.run(this.ffprobe, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { timeout: 30000 });
    const info = JSON.parse(stdout), v = info.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic), a = info.streams.find(s => s.codec_type === 'audio');
    const duration = Number(v?.duration || a?.duration || info.format?.duration);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Không đọc được thời lượng media.');
    const rate = String(v?.avg_frame_rate || v?.r_frame_rate || '30/1').split('/').map(Number), fps = rate[0] / (rate[1] || 1);
    return { path: path.resolve(file), name: path.basename(file), duration, size: stat.size, width: v?.width, height: v?.height, fps: Number.isFinite(fps) && fps > 0 ? fps : 30, videoCodec: v?.codec_name, audioCodec: a?.codec_name, hasVideo: !!v, hasAudio: !!a, videoStartTime: Number(v?.start_time || 0), audioStartTime: Number(a?.start_time || 0), sampleRate: Number(a?.sample_rate || 0), channels: a?.channels || 0, rotation: v?.side_data_list?.find(s => s.rotation !== undefined)?.rotation || 0 };
  }
  async video(file) {
    const meta = await this.probe(file);
    if (!meta.hasVideo) throw new Error('File đã chọn không có luồng video.');
    if (meta.duration > 86400) throw new Error('Bản mẫu hỗ trợ video tối đa 24 giờ.');
    const stat = await fs.stat(file), key = id(`${meta.path}:${stat.size}:${stat.mtimeMs}`);
    const cache = path.join(this.dataDir, 'cache', key); await fs.mkdir(cache, { recursive: true });
    const thumbnails = [];
    for (let i = 0; i < 8; i++) {
      const time = Math.min(meta.duration - 0.01, (i + 0.5) * meta.duration / 8), target = path.join(cache, `frame-${i}.jpg`);
      try { await fs.access(target); } catch { await this.run(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-ss', String(time), '-i', meta.path, '-frames:v', '1', '-vf', 'scale=320:320:force_original_aspect_ratio=decrease', '-threads', '2', '-y', target]); }
      thumbnails.push({ time, path: target }); this.progress(`Đọc khung hình ${i + 1}/8`, (i + 1) * 100 / 8);
    }
    return { ...meta, key, cache, thumbnails };
  }
  async proxy(video) {
    const target = path.join(video.cache, 'preview.mp4');
    await this.run(this.ffmpeg, ['-hide_banner', '-nostdin', '-i', video.path, '-map', '0:v:0', '-map', '0:a:0?', '-vf', 'scale=960:960:force_original_aspect_ratio=decrease:force_divisible_by=2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-ar', '48000', '-movflags', '+faststart', '-threads', '2', '-y', target]);
    return target;
  }
  async saveLibrary() {
    const target = path.join(this.dataDir, 'library.json'), temp = `${target}.${crypto.randomUUID()}.tmp`;
    const content = JSON.stringify({ version: 2, roots: this.roots, rootMeta: this.rootMeta, items: this.library }, null, 2);
    try {
      await fs.writeFile(temp, content);
      if (!this.catalogRecovered) { try { const previous = JSON.parse(await fs.readFile(target, 'utf8')); if (Array.isArray(previous.items)) await fs.copyFile(target, `${target}.bak`); } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; } }
      await fs.rename(temp, target); this.catalogRecovered = false; this.libraryWarning = '';
    } finally { await fs.rm(temp, { force: true }).catch(() => {}); }
  }
  async scan(root) {
    root = path.resolve(root);
    try { if (!(await fs.stat(root)).isDirectory()) throw new Error('Not a directory'); }
    catch { throw new Error(`Không truy cập được thư mục ${root}. Kho đã ghi nhớ vẫn được giữ; kiểm tra ổ đĩa hoặc vị trí thư mục.`); }
    const files = [], errors = [], unreadable = [];
    const walk = async folder => {
      if (this.cancelled) throw new Error('Đã hủy tác vụ.');
      let entries; try { entries = await fs.readdir(folder, { withFileTypes: true }); } catch (e) { errors.push({ path: folder, error: e.message }); unreadable.push(pathKey(folder)); return; }
      for (const ent of entries) {
        const full = path.join(folder, ent.name);
        if (ent.isSymbolicLink()) continue;
        if (ent.isDirectory()) await walk(full);
        else if (ent.isFile() && AUDIO_EXT.has(path.extname(ent.name).toLowerCase())) files.push(full);
      }
    };
    await walk(root);
    const old = new Map(this.library.map(x => [pathKey(x.path), x])), found = [];
    let added = 0, updated = 0, unchanged = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i]; this.progress(`Quét SFX ${i + 1}/${files.length}: ${path.basename(file)}`, (i + 1) * 100 / Math.max(1, files.length));
      try {
        const stat = await fs.stat(file), cached = old.get(pathKey(file));
        if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) { found.push({ ...cached, root }); unchanged++; }
        else {
          const meta = await this.probe(file); if (!meta.hasAudio) throw new Error('Không có audio.');
          found.push({ id: id(file.toLowerCase()), path: file, name: path.basename(file), relative: path.relative(root, file), root, duration: meta.duration, size: stat.size, mtimeMs: stat.mtimeMs, tags: cached?.tags || '', source: cached?.source || 'local' });
          if (cached) updated++; else added++;
        }
      } catch (e) { if (this.cancelled) throw e; errors.push({ path: file, error: e.message }); const cached = old.get(pathKey(file)); if (cached) found.push({ ...cached, root }); }
    }
    if (this.cancelled) throw new Error('Đã hủy tác vụ.');
    // Only replace this root after the entire scan completes. Preserve other libraries.
    const rootId = pathKey(root), previousRoot = this.library.filter(x => x.root && pathKey(x.root) === rootId);
    for (const cached of previousRoot) if (unreadable.some(folder => pathKey(cached.path).startsWith(`${folder}${path.sep}`)) && !found.some(item => pathKey(item.path) === pathKey(cached.path))) found.push(cached);
    const byPath = new Map(this.library.filter(x => !x.root || pathKey(x.root) !== rootId).map(x => [pathKey(x.path), x]));
    for (const item of found) byPath.set(pathKey(item.path), item);
    const previousState = { library: this.library, roots: this.roots, rootMeta: this.rootMeta };
    this.library = [...byPath.values()]; this.roots = [...new Map([...this.roots, root].map(folder => [pathKey(folder), folder])).values()];
    this.rootMeta = { ...this.rootMeta, [rootId]: { ...this.rootMeta[rootId], lastIndexedAt: new Date().toISOString() } };
    try { await this.saveLibrary(); }
    catch (error) { Object.assign(this, previousState); throw new Error(`Không lưu được chỉ mục mới; kho đã ghi nhớ được giữ nguyên. ${error.message}`); }
    return { count: found.length, total: this.library.length, errors, roots: this.roots, added, updated, unchanged, removed: previousRoot.filter(item => !byPath.has(pathKey(item.path))).length };
  }
  async tags(assetId, tags) {
    const asset = this.library.find(x => x.id === assetId); if (!asset) throw new Error('SFX không còn trong kho.');
    const previous = asset.tags; asset.tags = String(tags).slice(0, 1000);
    try { await this.saveLibrary(); } catch (error) { asset.tags = previous; throw error; } return asset;
  }
  async audition(assetId) {
    const asset = this.library.find(x => x.id === assetId); if (!asset) throw new Error('SFX không còn trong kho.');
    const stat = await fs.stat(asset.path), cache = path.join(this.dataDir, 'audition'); await fs.mkdir(cache, { recursive: true });
    const target = path.join(cache, `${id(`${asset.path}:${stat.size}:${stat.mtimeMs}`)}.wav`);
    try { await fs.access(target); } catch { await this.run(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', asset.path, '-map', '0:a:0', '-t', '60', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', '-threads', '2', '-y', target]); }
    return { path: target, limited: asset.duration > 60 };
  }
  async scenes(video) {
    const times = [], silence = []; let silenceStart = null;
    await this.run(this.ffmpeg, ['-hide_banner', '-nostdin', '-i', video.path, '-an', '-vf', "scale=320:-2,select='gt(scene,0.38)',showinfo", '-fps_mode', 'vfr', '-f', 'null', '-'], { onLine: line => { const m = /pts_time:([\d.]+)/.exec(line); if (m) times.push(Number(m[1])); } });
    if (video.hasAudio) await this.run(this.ffmpeg, ['-hide_banner', '-nostdin', '-i', video.path, '-vn', '-af', 'silencedetect=noise=-45dB:d=0.4', '-f', 'null', '-'], { onLine: line => {
      let m = /silence_start: ([\d.]+)/.exec(line); if (m) silenceStart = Number(m[1]);
      m = /silence_end: ([\d.]+)/.exec(line); if (m && silenceStart !== null) { silence.push({ start: silenceStart, end: Math.min(Number(m[1]), video.duration) }); silenceStart = null; }
    } });
    if (silenceStart !== null) silence.push({ start: silenceStart, end: video.duration });
    return { cuts: times, silence: video.hasAudio ? silence : [{ start: 0, end: video.duration }], note: 'Điểm cắt cảnh và đoạn gần im lặng là gợi ý kỹ thuật; chưa xác định hành động hoặc chất lượng âm gốc.' };
  }
  // One trimmed WAV per approved cue (gain and fades baked in) for placing clips on a Premiere timeline.
  // Sequential FFmpeg calls, one at a time; files go into a fresh folder under outputRoot.
  async renderCues(video, rawEvents, outputRoot) {
    const events = validateEvents(rawEvents, video, this.library);
    for (const event of events) await fs.access(event.path);
    outputRoot = path.resolve(outputRoot); await fs.mkdir(outputRoot, { recursive: true });
    const output = await fs.mkdtemp(path.join(outputRoot, 'Cues-')), cues = [];
    const base = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
    try {
      for (const [index, event] of events.entries()) {
        if (this.cancelled) throw new Error('Đã hủy xuất SFX cho Premiere.');
        const fade = Math.min(event.fadeMs / 1000, event.duration / 2);
        const safe = normalize(event.query || event.name || 'sfx').replace(/ /g, '-').slice(0, 40) || 'sfx';
        const file = path.join(output, `${String(index + 1).padStart(3, '0')}_${event.layer}_${event.time.toFixed(3)}s_${safe}.wav`);
        await this.run(this.ffmpeg, [...base, '-i', event.path, '-vn', '-af', `atrim=start=${event.trimIn}:duration=${event.duration},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${event.gainDb}dB,afade=t=in:st=0:d=${fade},afade=t=out:st=${Math.max(0, event.duration - fade)}:d=${fade}`, '-t', String(event.duration), '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', '-y', file]);
        cues.push({ id: event.id, file, time: event.time, duration: event.duration, layer: event.layer, gainDb: event.gainDb, query: event.query, name: event.name });
        this.progress(`Xuất SFX cho Premiere ${index + 1}/${events.length}`, (index + 1) * 100 / events.length);
      }
      return { output, cues };
    } catch (error) { await fs.rm(output, { recursive: true, force: true }).catch(() => {}); throw error; }
  }
  async export(video, rawEvents, outputRoot, options = {}) {
    const events = validateEvents(rawEvents, video, this.library);
    // Check every source before creating a deliverable directory.
    await fs.access(video.path); for (const event of events) await fs.access(event.path);
    outputRoot = path.resolve(outputRoot); await fs.mkdir(outputRoot, { recursive: true });
    const output = await fs.mkdtemp(path.join(outputRoot, 'Foley-'));
    const temp = path.join(output, '_work'); await fs.mkdir(temp);
    const stems = [];
    const base = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
    const wav = ['-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', '-threads', '2'];
    const silence = target => this.run(this.ffmpeg, [...base, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', String(video.duration), ...wav, '-y', target]);
    try {
      const original = path.join(output, 'A1_Am-goc.wav');
      this.progress('Xuất lớp âm gốc', 5);
      if (video.hasAudio && options.keepOriginal !== false) await this.run(this.ffmpeg, [...base, '-i', video.path, '-map', '0:a:0', '-vn', '-af', `asetpts=PTS-STARTPTS+${(video.audioStartTime || 0) - (video.videoStartTime || 0)}/TB,aresample=48000:async=1:first_pts=0,apad,atrim=duration=${video.duration}`, ...wav, '-y', original]);
      else await silence(original);
      stems.push({ name: 'A1 Âm gốc', path: original });
      for (const [layer, filename, label] of [['foley', 'A2_Foley.wav', 'A2 Foley'], ['sfx', 'A3_SFX.wav', 'A3 SFX']]) {
        const selected = events.filter(x => x.layer === layer), chunks = [];
        for (let start = 0; start < selected.length; start += 24) {
          const batch = selected.slice(start, start + 24), args = [...base], filters = [], labels = [];
          batch.forEach((event, index) => {
            args.push('-i', event.path);
            const fade = Math.min(event.fadeMs / 1000, event.duration / 2);
            filters.push(`[${index}:a:0]atrim=start=${event.trimIn}:duration=${event.duration},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${event.gainDb}dB,afade=t=in:st=0:d=${fade},afade=t=out:st=${Math.max(0, event.duration - fade)}:d=${fade},adelay=${Math.round(event.time * 48000)}S:all=1[a${index}]`);
            labels.push(`[a${index}]`);
          });
          filters.push(`${labels.join('')}amix=inputs=${batch.length}:normalize=0:dropout_transition=0,apad=whole_len=${Math.round(video.duration * 48000)}[out]`);
          // Filtergraph truyền thẳng qua -filter_complex: cú pháp -/filter_complex (đọc từ file) không có ở mọi bản FFmpeg.
          // Một lô tối đa 24 mốc nên dòng lệnh vẫn ngắn.
          const chunk = path.join(temp, `${layer}-${start}.wav`);
          // apad=whole_len chặn độ dài; -t chặn phần mốc vượt cuối video. atrim=duration sau apad không cắt đúng trên FFmpeg 6.1.
          await this.run(this.ffmpeg, [...args, '-filter_complex', filters.join(';'), '-map', '[out]', '-t', String(video.duration), '-ar', '48000', '-ac', '2', '-c:a', 'pcm_f32le', '-threads', '2', '-y', chunk]); chunks.push(chunk);
          this.progress(`Ghép ${label}: ${Math.min(start + 24, selected.length)}/${selected.length}`, layer === 'foley' ? 30 : 60);
        }
        const target = path.join(output, filename);
        if (!chunks.length) await silence(target);
        else {
          const args = [...base]; chunks.forEach(chunk => args.push('-i', chunk));
          const filter = `${chunks.map((_, i) => `[${i}:a:0]`).join('')}amix=inputs=${chunks.length}:normalize=0:dropout_transition=0,alimiter=limit=0.891251:level=false:latency=true[out]`;
          await this.run(this.ffmpeg, [...args, '-filter_complex', filter, '-map', '[out]', '-t', String(video.duration), ...wav, '-y', target]);
        }
        stems.push({ name: label, path: target });
      }
      this.progress('Xuất bản nghe tổng hợp và dữ liệu Premiere', 85);
      const preview = path.join(output, 'Nghe-thu_Tong-hop.wav');
      await this.run(this.ffmpeg, [...base, ...stems.flatMap(stem => ['-i', stem.path]), '-filter_complex', '[0:a][1:a][2:a]amix=inputs=3:normalize=0:dropout_transition=0,alimiter=limit=0.891251:level=false:latency=true[out]', '-map', '[out]', '-t', String(video.duration), ...wav, '-y', preview]);
      await fs.writeFile(path.join(output, 'Premiere_Thu-nghiem.xml'), buildXml(video, stems, `Foley - ${video.name}`));
      const csv = value => `"${String(value).replace(/"/g, '""')}"`;
      await fs.writeFile(path.join(output, 'Danh-sach-SFX.csv'), '\uFEFF' + [['layer', 'timeline_seconds', 'source_in_seconds', 'duration_seconds', 'gain_db', 'query', 'source_file'].join(','), ...events.map(e => [e.layer, e.time, e.trimIn, e.duration, e.gainDb, e.query, e.path].map(csv).join(','))].join('\r\n'));
      await fs.writeFile(path.join(output, 'project.foley.json'), JSON.stringify({ version: 1, videoPath: video.path, video, events, keepOriginal: options.keepOriginal !== false, exportedAt: new Date().toISOString() }, null, 2));
      await fs.writeFile(path.join(output, 'HUONG-DAN.txt'), `FOLEY LOCAL STUDIO — BẢN MẪU\r\n\r\n1. Nhập A1_Am-goc.wav, A2_Foley.wav và A3_SFX.wav vào Premiere.\r\n2. Đặt cả ba file tại cùng điểm bắt đầu của video. Các file có cùng thời lượng, stereo, PCM 24-bit / 48 kHz.\r\n3. Nếu video đã có âm gốc trên timeline, chỉ dùng một bản âm gốc để tránh nhân đôi âm lượng.\r\n4. Nghe-thu_Tong-hop.wav là bản nghe kiểm tra, không thêm cùng lúc với các lớp riêng.\r\n5. Premiere_Thu-nghiem.xml tạo sequence âm thanh riêng, chưa được xác nhận tương thích mọi phiên bản Premiere. WAV là cách nhập chính.\r\n6. Các mốc được kết xuất vào WAV; dùng ứng dụng và project.foley.json để đổi từng SFX rồi xuất lại.\r\n7. Đây là âm bổ sung, không khôi phục âm gốc đã mất. Quyền sử dụng phụ thuộc từng file trong kho.\r\n`);
      await fs.rm(temp, { recursive: true, force: true });
      this.progress('Đã xuất xong', 100); return { output, stems, preview, events: events.length };
    } catch (error) {
      // A cancelled or failed render must never look like a completed package.
      await fs.writeFile(path.join(output, 'XUAT-CHUA-HOAN-TAT.txt'), error.message).catch(() => {});
      throw new Error(`${error.message}\nThư mục xuất chưa hoàn tất: ${output}`);
    }
  }
}
module.exports = { Engine, normalize, searchLibrary, validateEvents, rateInfo, buildXml, xmlEscape, id };
