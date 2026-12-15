'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {modelName,atomicJson}=require('./settings.cjs'),{parseSuggestions}=require('./vision.cjs'),{localModels}=require('./local-runtime.cjs');
const {stripCodeFences}=require('./utils.cjs');
const PROMPT_VERSION='local-natural-v064-verify-mode-in-key';
const {motionAt}=require('./motion.cjs');
const gemini=require('./gemini.cjs');
const GEMINI_PROMPT_VERSION='gemini-v2-placement';
const {sfxStyle,typeForEvent,CARTOON_ACTION}=require('./sfx-style.cjs');
// Keep model output and cached analysis on the same contact-only contract.
const CONTACT_ACTION = /\b(?:footsteps?|footfalls?|steps?|impact(?:s|ing)?|hit(?:s|ting)?|thud(?:s|ding)?|tap(?:s|ping)?|splash(?:es|ing)?|splat(?:s|ting)?|rustl(?:e|es|ing)|crunch(?:es|ing)?|snap(?:s|ping)?|scrap(?:e|es|ing)|drag(?:s|ging)?|click(?:s|ing)?|clack(?:s|ing)?|slam(?:s|ming)?|knock(?:s|ing)?|squeak(?:s|ing)?|creak(?:s|ing)?|flap(?:s|ping)?|roll(?:s|ing)?|rattl(?:e|es|ing)|scratch(?:es|ing)?|slaps?|slapping|bangs?|banging|thumps?|thumping|clunks?|clunking|bumps?|bumping|pats?|patting|grinds?|grinding|crush(?:es|ing)?|pops?|popping|clangs?|clanging|dings?|dinging|land(?:s|ed|ing)?|drop(?:s|ped|ping)?|fall(?:s|ing)?|stomp(?:s|ing)?|walk(?:s|ing)?|run(?:s|ning)?|chew(?:s|ing)?|dig(?:s|ging)?|pawing)\b/i;
const NON_CONTACT_SOUND = /\b(?:boing\w*|bonk\w*|cartoon\w*|memes?|whoosh\w*|swish\w*|chirp\w*|bark\w*|meow\w*|vocal\w*|speech|laugh\w*|ambien\w*|atmospher\w*|wind)\b/i;
// Visible but (nearly) silent interactions: never a reason to add Foley on their own.
const GENERIC_ACTION = /\b(?:hold(?:s|ing)?|held|pet(?:s|ted|ting)?|strok(?:e|es|ed|ing)|touch(?:es|ed|ing)?|hug(?:s|ged|ging)?|cuddl\w*|look(?:s|ed|ing)?|watch(?:es|ed|ing)?|star(?:e|es|ed|ing)|sit(?:s|ting)?|sat|lying|lies|lie|stand(?:s|ing)?|carr(?:y|ies|ied|ying)|kiss\w*|lick\w*|smil\w*|talk\w*|play(?:s|ed|ing)?)\b/i;

// Sampling defaults. 8 frames per 8 s segment in one labelled contact sheet; each cell keeps a
// >=360 px short side. On a 4 GB GPU this sheet is ~1.8k image tokens and fits num_ctx 4096,
// while eight separate images cost ~8.6k tokens (measured with qwen3-vl:2b-instruct).
const SEGMENT_SECONDS = 8, FRAMES_PER_SEGMENT = 8, FRAME_SHORT_SIDE = 360, SHEET_COLUMNS = 4, NUM_CTX = 4096;

function mediaSettings(options = {}) {
  const segmentSeconds = Number(options.segmentSeconds ?? SEGMENT_SECONDS), frames = Number(options.framesPerSegment ?? FRAMES_PER_SEGMENT), shortSide = Number(options.frameShortSide ?? FRAME_SHORT_SIDE);
  if (!(segmentSeconds >= 2 && segmentSeconds <= 30) || !Number.isInteger(frames) || frames < 1 || frames > 12 || !Number.isInteger(shortSide) || shortSide < 160 || shortSide > 720)
    throw Error('Cấu hình lấy khung hình không hợp lệ.');
  return {segmentSeconds, frames, shortSide};
}

// "label" (default): keep every detected contact and attach the frame check as a label for the Editor.
// "gate": keep only candidates the frame check confirmed. Measured with qwen3-vl:2b the check is unreliable
// either way, so it informs listening order rather than silently dropping events.
const VERIFY_MODES = ['motion', 'label', 'gate'], VERIFICATION_STATUS = {yes: 'confirmed', no: 'disputed', unsure: 'unclear'};
function verifyMode(options = {}) {
  const mode = options.verifyMode ?? 'motion';
  if (!VERIFY_MODES.includes(mode)) throw Error('Chế độ xác minh phải là "motion", "label" hoặc "gate".');
  return mode;
}
function keptByMode(events, mode) { return mode === 'gate' || mode === 'motion' ? events.filter(event => event.verificationStatus === 'confirmed') : events; }
function genericOnly(event) {
  const action = typeof event.action === 'string' && event.action.trim() ? event.action : event.query;
  return GENERIC_ACTION.test(action) || GENERIC_ACTION.test(event.query) && !CONTACT_ACTION.test(event.query);
}
function validContactEvent(event, duration) {
  return !!event && typeof event === 'object'
    && typeof event.time === 'number' && Number.isFinite(event.time) && event.time >= 0 && event.time < duration
    && event.kind === 'contact' && event.visibleCause === true
    && typeof event.confidence === 'number' && Number.isFinite(event.confidence) && event.confidence >= .8 && event.confidence <= 1
    && typeof event.query === 'string' && event.query.trim().length > 0 && event.query.length <= 120
    && CONTACT_ACTION.test(event.query) && !NON_CONTACT_SOUND.test(event.query) && !genericOnly(event)
    && !/specific English|short visible evidence|description of a natural|return JSON|example query/i.test(event.query)
    && !/^(?:no|not|without)\b|\b(?:no sound|no contact|silent(?:ly)?)\b/i.test(event.query);
}
// Cartoon style also accepts comic actions that are not contacts (jumps, dashes, startles, sneaking), still only
// when the model names a visible physical action; presence, looking or petting never qualify.
function validCartoonEvent(event, duration) {
  if (!event || typeof event !== 'object') return false;
  const words = (String(event.action || '') + ' | ' + String(event.query || '')).toLowerCase();
  return typeof event.time === 'number' && Number.isFinite(event.time) && event.time >= 0 && event.time < duration
    && event.kind === 'contact' && event.visibleCause === true
    && typeof event.confidence === 'number' && Number.isFinite(event.confidence) && event.confidence >= .8 && event.confidence <= 1
    && typeof event.query === 'string' && event.query.trim().length > 0 && event.query.length <= 120
    && CARTOON_ACTION.test(words) && !/\b(?:memes?|vocal\w*|speech|laugh\w*|bark\w*|meow\w*|music)\b/i.test(event.query)
    && !/^(?:no|not|without)\b|\b(?:no sound|no contact|silent(?:ly)?)\b/i.test(event.query);
}
function validEvent(event, duration, style) { return validContactEvent(event, duration) || style === 'cartoon' && validCartoonEvent(event, duration); }
function text(value, max) { return typeof value === 'string' ? value.slice(0, max) : undefined; }
function contactEvents(entries, segment) {
  const seen = new Set();
  // The model sometimes repeats one moment; a duplicate frame (or time+query) is one event.
  const unique = entries.filter(event => validContactEvent(event, segment.duration)).filter(event => {
    const key = Number.isInteger(event.frame) ? 'f' + event.frame : 't' + event.time.toFixed(3) + '|' + event.query.trim().toLowerCase();
    if (seen.has(key)) return false; seen.add(key); return true;
  });
  return unique.slice(0, 2).map((event, index) => {
    const [cue] = parseSuggestions(JSON.stringify({events: [{...event, layer: 'foley'}]}), segment.start, segment.duration);
    const extra = {frame: Number.isInteger(event.frame) ? event.frame : undefined, subject: text(event.subject, 80), action: text(event.action, 80),
      surface: text(event.surface, 80), evidence: text(event.evidence, 200), verified: event.verificationStatus === 'confirmed',
      verificationStatus: Object.values(VERIFICATION_STATUS).includes(event.verificationStatus) ? event.verificationStatus : undefined, verification: text(event.verification, 200)};
    for (const key of Object.keys(extra)) if (extra[key] === undefined) delete extra[key];
    return {...cue, id: segment.key.slice(0, 20) + '-' + index, visibleCause: true,
      confidence: event.confidence, kind: 'contact', ...extra, analysisSource: 'AI local', approved: false};
  });
}
function cachedEvents(raw, segment, mode = 'label') {
  if (raw?.version !== PROMPT_VERSION || !Array.isArray(raw.events) || raw.events.length > 2) return null;
  const relative = raw.events.map(event => event && typeof event === 'object' && typeof event.time === 'number' ? {...event, time: event.time - segment.start} : null);
  // The cache holds every candidate with its frame-check result; a broken or unchecked entry is a miss.
  if (!relative.every(event => validContactEvent(event, segment.duration) && Object.values(VERIFICATION_STATUS).includes(event.verificationStatus)
    && event.verified === (event.verificationStatus === 'confirmed'))) return null;
  return keptByMode(contactEvents(relative, segment), mode);
}

function validateRange(video,options){const start=Number(options.start??0),end=Number(options.end??video.duration);if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>video.duration||end<=start)throw Error('Khoảng video không hợp lệ.');
  const provider=options.provider||'ollama';if(!['ollama','gemini'].includes(provider))throw Error('AI xem video phải là Ollama hoặc Gemini.');
  if(provider==='gemini')return {start,end,provider,model:gemini.geminiModelName(options.geminiModel||gemini.DEFAULT_MODEL),fallback:options.geminiFallback?gemini.geminiModelName(options.geminiFallback):''};
  return {start,end,provider:'ollama',model:modelName(options.model||'qwen3-vl:2b-instruct')};}
function limit(options,name){const l=gemini.LIMITS[name],v=options[name];return typeof v==='number'&&Number.isFinite(v)&&v>=l.min&&v<=l.max?v:l.def;}
function cacheKey(video,model,start,duration,settings){return crypto.createHash('sha256').update(JSON.stringify(settings.provider==='gemini'?[GEMINI_PROMPT_VERSION+(settings.style==='cartoon'?'-cartoon1':''),video.key,model,start,duration,settings.fps]:[PROMPT_VERSION,video.key,model,start,duration,settings.frames,settings.shortSide])).digest('hex');}
async function plan(video, options) {
  const input = validateRange(video, options), mode = verifyMode(options), segments = [];
  const settings = input.provider === 'gemini' ? {segmentSeconds: limit(options, 'geminiMaxSecondsPerRequest'), frames: 0, shortSide: 360, fps: limit(options, 'geminiFps'), provider: 'gemini', style: sfxStyle(options)} : mediaSettings(options);
  // Gemini: split evenly so no request is longer than the cap and the last piece is not a sliver.
  const total = input.end - input.start, pieces = input.provider === 'gemini' ? Math.max(1, Math.ceil(total / settings.segmentSeconds - 1e-9)) : 0, step = pieces ? total / pieces : settings.segmentSeconds;
  for (let start = input.start; start < input.end - 1e-8; start += step) {
    const duration = Math.min(step, input.end - start), key = cacheKey(video, input.model, start, duration, input.provider === 'gemini' ? settings : {...settings, verify: mode});
    const file = path.join(video.cache, 'analysis', key + '.json'), segment = {start, duration, key, file, cached: null};
    if (options.useCache !== false) try {
      const raw = JSON.parse(await fs.readFile(file, 'utf8'));
      segment.cached = input.provider === 'gemini' ? cachedGemini(raw, segment) : cachedEvents(raw, segment, mode);
    } catch {}
    segments.push(segment);
  }
  const out = {...input, ...settings, verifyMode: mode, segments};
  if (input.provider === 'gemini') {
    const fresh = segments.filter(s => s.cached === null).map(s => s.duration), cost = gemini.estimate(input.model, fresh, settings.fps);
    out.gemini = {...cost, maxUsd: limit(options, 'geminiMaxCostPerRunUsd'), maxClipsPerDay: limit(options, 'geminiMaxClipsPerDay'), fps: settings.fps, secondsPerRequest: settings.segmentSeconds};
  }
  return out;
}
// Gemini results are cached per segment with every candidate and its sanity-check outcome.
function cachedGemini(raw, segment) {
  if (raw?.version !== GEMINI_PROMPT_VERSION || !Array.isArray(raw.events)) return null;
  if (!raw.events.every(e => e && typeof e.time === 'number' && e.time >= segment.start && e.time < segment.start + segment.duration && typeof e.query === 'string')) return null;
  return raw.events.map(e => ({...e, approved: false}));
}
function geminiEvents(list, segment, style = 'natural') {
  const kept = [], rejected = [], seen = new Set(), cap = Math.max(1, Math.ceil(segment.duration / 3));
  for (const [index, entry] of list.entries()) {
    const label = {time: segment.start + (Number.isFinite(entry.time) ? entry.time : 0), query: String(entry.query || '')};
    if (!validEvent(entry, segment.duration, style)) { rejected.push({...label, reason: 'Gemini đưa ra mốc không đủ điều kiện tiếp xúc vật lý (hoặc độ chắc < 0,8); bỏ qua.'}); continue; }
    // Only contacts in the main space of the shot get a sound; distant or behind-glass ones would sound fake.
    if (entry.placement !== 'foreground') { rejected.push({...label, reason: entry.placement === 'behind_glass' ? 'Va chạm ở sau kính/cửa hoặc phòng khác; không chèn âm rõ.' : entry.placement === 'background' ? 'Va chạm ở xa camera; không chèn âm.' : 'Gemini không cho biết vị trí va chạm; bỏ qua cho chắc.'}); continue; }
    // A cartoon accent plays on top of the clip's own sound, so it is not dropped for it.
    const accent = style === 'cartoon' && !!typeForEvent(entry);
    if (entry.originalAudioHasSound && !accent) { rejected.push({...label, reason: 'Gemini nghe thấy âm gốc đã có tiếng va chạm này; giữ âm gốc, không chèn.'}); continue; }
    const key = Math.round(entry.time * 2) + '|' + entry.query.toLowerCase();
    if (seen.has(key) || kept.length >= cap) { rejected.push({...label, reason: 'Trùng hoặc vượt số mốc tối đa cho đoạn này.'}); continue; }
    seen.add(key);
    const [cue] = parseSuggestions(JSON.stringify({events: [{...entry, layer: 'foley'}]}), segment.start, segment.duration);
    kept.push({...cue, id: segment.key.slice(0, 20) + '-g' + index, visibleCause: true, confidence: entry.confidence, kind: 'contact',
      subject: text(entry.subject, 80), action: text(entry.action, 80), surface: text(entry.surface, 80), evidence: text(entry.evidence, 200), analysisSource: 'Gemini', approved: false});
    if (style === 'cartoon' && typeof entry.cartoon === 'string') kept.at(-1).cartoon = entry.cartoon;
    if (segment.modelUsed) kept.at(-1).analysisSource = 'Gemini (' + segment.modelUsed + ')';
  }
  return {kept, rejected};
}
function publicPlan(p){const fresh=p.segments.filter(s=>s.cached===null).length;
  if(p.provider==='gemini'){const g=p.gemini;return {...p,segments:p.segments.length,cacheHits:p.segments.length-fresh,localCalls:0,newRequests:fresh,withinLimit:g.usd<=g.maxUsd,upload:'Gửi '+fresh+' đoạn video nhẹ (360p, kèm âm gốc) tới Google Gemini; ước tính ~$'+g.usd.toFixed(3)+' (giới hạn $'+g.maxUsd+'/lần). Không gửi SFX hay key Epidemic.'};}
  return {...p,segments:p.segments.length,cacheHits:p.segments.length-fresh,localCalls:fresh,newRequests:0,withinLimit:true,upload:'Khung hình chỉ gửi tới Ollama trên máy; không gửi video hoặc SFX lên AI cloud.'};}
async function validImage(file){try{const bytes=await fs.readFile(file);return bytes.length>100&&bytes.readUInt16BE(0)===0xffd8;}catch{return false;}}

// Frame numbers are burnt into each cell when a TrueType font is available, so the model can cite them.
let labelFont;
async function frameLabelFont() {
  if (labelFont !== undefined) return labelFont;
  const candidates = process.platform === 'win32' ? [path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', 'arial.ttf')] : ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf'];
  labelFont = null;
  for (const file of candidates) try { await fs.access(file); labelFont = file; break; } catch {}
  return labelFont;
}
function fontArg(file) { return "fontfile='" + file.replace(/\\/g, '/').replace(/:/g, '\\:') + "'"; }
function cellSize(video, shortSide) {
  let width = Number(video.width) || 0, height = Number(video.height) || 0;
  if (Math.abs(Number(video.rotation) || 0) % 180 === 90) [width, height] = [height, width];
  const ratio = width > 0 && height > 0 ? Math.min(2, Math.max(width, height) / Math.min(width, height)) : 16 / 9;
  const long = 2 * Math.round(shortSide * ratio / 2);
  return height > width ? {w: shortSide, h: long} : {w: long, h: shortSide};
}
async function frameSheet(engine, files, labels, cell, target) {
  if (await validImage(target)) return target;
  const font = await frameLabelFont(), columns = Math.min(files.length, SHEET_COLUMNS), rows = Math.ceil(files.length / columns);
  const cells = files.map((_, i) => '[' + i + ':v]scale=' + cell.w + ':' + cell.h + ':force_original_aspect_ratio=decrease,pad=' + cell.w + ':' + cell.h + ':(ow-iw)/2:(oh-ih)/2'
    + (font ? ',drawtext=' + fontArg(font) + ":text='" + labels[i] + "':x=8:y=8:fontsize=" + Math.round(cell.h / 14) + ':fontcolor=yellow:box=1:boxcolor=black@0.8:boxborderw=6' : '')
    + (files.length > 1 ? '[v' + i + ']' : '[out]'));
  const layout = files.map((_, i) => (i % columns) * cell.w + '_' + Math.floor(i / columns) * cell.h).join('|');
  const filter = cells.join(';') + (files.length > 1 ? ';' + files.map((_, i) => '[v' + i + ']').join('') + 'xstack=inputs=' + files.length + ':layout=' + layout + ':fill=black[out]' : '');
  await engine.run(engine.ffmpeg, ['-v', 'error', '-nostdin', ...files.flatMap(file => ['-i', file]), '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', '-pix_fmt', 'yuvj420p', '-threads', '2', '-y', target]);
  return target;
}
async function prepareMedia(engine, video, segment, settings = mediaSettings()) {
  const rate = String(video.fps || '30/1').split('/').map(Number), fps = rate[0] / (rate[1] || 1) || 30;
  // Never sample more frames than the segment actually contains.
  const frameCount = Math.max(1, Math.min(settings.frames, Math.round(segment.duration * fps)));
  const cell = cellSize(video, settings.shortSide), files = [], timestamps = [];
  for (let i = 0; i < frameCount; i++) {
    const desired = segment.start + (i + 0.5) * segment.duration / frameCount;
    const time = Math.max(0, Math.min(desired, video.duration - 1 / Math.max(1, fps)));
    const file = path.join(video.cache, 'local-frame-' + cell.w + 'x' + cell.h + '-' + Math.round(time * 1000) + '.jpg');
    if (!await validImage(file))
      await engine.run(engine.ffmpeg, ['-v', 'error', '-nostdin', '-ss', String(time), '-i', video.path, '-frames:v', '1', '-vf', 'scale=' + cell.w + ':' + cell.h + ':force_original_aspect_ratio=decrease', '-pix_fmt', 'yuvj420p', '-threads', '2', '-y', file]);
    files.push(file); timestamps.push(Number((time - segment.start).toFixed(3)));
  }
  const sheet = await frameSheet(engine, files, files.map((_, i) => String(i + 1)), cell, path.join(video.cache, 'local-sheet-' + segment.key + '.jpg'));
  return {images: [(await fs.readFile(sheet)).toString('base64')], timestamps, frameCount, files, cell};
}

function prompt(segment, timestamps, frameCount) {
  const columns = Math.min(frameCount, SHEET_COLUMNS);
  return 'The image is a contact sheet of ' + frameCount + ' video frames, numbered 1-' + frameCount + ' in reading order (' + columns + ' per row, left to right, then the next row); the number is drawn in the top-left corner of each frame. Frame n is at relative second ' + JSON.stringify(timestamps) + '[n-1] of this ' + segment.duration.toFixed(2) + ' s clip. '
    + 'Compare consecutive frames and report only a moment where a body part or object visibly makes physical contact that produces a sound: a foot or paw landing on a floor, an object hitting or dropping onto a surface, a splash, a door slamming, paper or a bag being crumpled or scraped. '
    + 'The default answer is an EMPTY events array; most clips have none. Return {"events":[]} when nothing clearly strikes, lands, drops, splashes or scrapes, when you are unsure, or when people or animals only hold, pet, touch, hug, cuddle, look, sit, lie, stand, talk or are carried. '
    + 'Never infer a sound from the presence of an animal, an object, camera motion or scenery. You cannot hear the video: describe only what is visible, never say a sound is heard. No animal calls, voices, ambience, wind or cartoon effects. '
    + 'For each event (maximum 2) give: frame (the number of the frame where the contact is visible), subject (who or what makes contact), action (a physical verb such as landing, hitting, dropping, stepping, scraping), surface (the material it contacts as seen), query (a short English sound-library search, e.g. "dog paw steps on wood floor"), evidence (under 20 words, what is visible in that frame versus the previous one), confidence. Output JSON only.';
}
// Neutral multiple choice: the first pass's claim, evidence and sound are NOT shown, so the model cannot just agree.
// Non-contact options come first; only the contact options confirm a candidate.
const ACTIVITY_CHOICES = [
  ['subject not visible in that frame', false], ['resting, lying or sitting still', false], ['being petted, touched, held or carried', false],
  ['standing, looking or moving without touching anything', false], ['foot or paw steps or lands on a surface', true],
  ['object hits, drops or slams onto a surface', true], ['something splashes, scrapes, rustles or crumples', true]
];
function verifyPrompt(event, frames) {
  return 'The image shows consecutive video frames ' + frames.join(', ') + ' (numbers drawn in the top-left corner). Look at the ' + (event.subject || 'main subject') + ' in frame ' + event.frame + ' and compare it with the frame before. '
    + 'Choose the ONE option that best describes what the ' + (event.subject || 'main subject') + ' is doing at frame ' + event.frame + '. If you are not sure that something makes physical contact at that moment, choose a non-contact option. Describe only what is visible. Output JSON only.';
}
const EVENT_SCHEMA={type:'object',properties:{events:{type:'array',maxItems:2,items:{type:'object',properties:{frame:{type:'integer',minimum:1,maximum:12},subject:{type:'string',maxLength:80},action:{type:'string',maxLength:80},surface:{type:'string',maxLength:80},query:{type:'string',maxLength:120},evidence:{type:'string',maxLength:160},confidence:{type:'number',minimum:0,maximum:1}},required:['frame','subject','action','surface','query','evidence','confidence'],additionalProperties:false}}},required:['events'],additionalProperties:false};
const VERIFY_SCHEMA={type:'object',properties:{activity:{type:'string',enum:ACTIVITY_CHOICES.map(([label])=>label)},evidence:{type:'string',maxLength:160}},required:['activity','evidence'],additionalProperties:false};
const CHOICE_SCHEMA={type:'object',properties:{assetId:{type:'string'},confidence:{type:'number'},trimIn:{type:'number'},duration:{type:'number'},reason:{type:'string',maxLength:160}},required:['assetId','confidence','trimIn','duration','reason'],additionalProperties:false};

// Model entries cite a frame; with timestamps the time comes from that frame, never from the model.
function frameEntries(entries, timestamps) {
  return entries.map(entry => {
    if (!entry || typeof entry !== 'object') return entry;
    const frame = Number.isInteger(entry.frame) && entry.frame >= 1 && entry.frame <= timestamps.length ? entry.frame : null;
    return {...entry, frame: frame ?? undefined, time: frame ? timestamps[frame - 1] : NaN, kind: 'contact', visibleCause: true, layer: 'foley', reason: entry.evidence ?? entry.reason};
  });
}
function parseEvents(text, segment, timestamps) {
  let raw;
  try { raw = JSON.parse(stripCodeFences(text)); }
  catch { throw Error('AI local chưa trả JSON hợp lệ.'); }
  if (!raw || !Array.isArray(raw.events)) throw Error('AI local thiếu danh sách events.');
  return contactEvents(timestamps ? frameEntries(raw.events, timestamps) : raw.events, segment);
}
function parseVerification(text) {
  try {
    const raw = JSON.parse(stripCodeFences(text)), choice = ACTIVITY_CHOICES.find(([label]) => label === raw?.activity);
    return {answer: choice ? (choice[1] ? 'yes' : 'no') : 'unsure', activity: choice ? choice[0] : null, evidence: String(raw?.evidence || '').slice(0, 200)};
  } catch { return {answer: 'unsure', activity: null, evidence: 'Không đọc được JSON xác minh.'}; }
}
async function chat(model,messages,signal,fetcher=fetch,format){const r=await fetcher('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.any([signal||new AbortController().signal,AbortSignal.timeout(300000)]),body:JSON.stringify({model:modelName(model),stream:false,think:false,format:format||(messages.some(m=>m.images?.length)?EVENT_SCHEMA:CHOICE_SCHEMA),keep_alive:'2m',options:{temperature:0,seed:42,repeat_penalty:1.15,num_ctx:NUM_CTX,num_predict:500,num_thread:4},messages})});if(!r.ok){let detail='';try{detail=String((await r.json()).error||'').slice(0,220);}catch{}throw Error('AI local HTTP '+r.status+': '+detail);}const b=await r.json();if(!b.message?.content)throw Error('AI local chưa trả kết quả.');return {text:b.message.content,tokens:(b.prompt_eval_count||0)+(b.eval_count||0)};}
// Second, narrower look: the cited frame with its neighbours. Uniformly high model confidence is not evidence.
async function verify(engine, video, segment, media, event, model, signal, fetcher) {
  const index = event.frame - 1, picks = [index - 1, index, index + 1].filter(i => i >= 0 && i < media.files.length);
  const labels = picks.map(i => String(i + 1));
  const sheet = await frameSheet(engine, picks.map(i => media.files[i]), labels, media.cell, path.join(video.cache, 'local-verify-' + segment.key + '-' + event.frame + '.jpg'));
  const out = await chat(model, [{role: 'user', images: [(await fs.readFile(sheet)).toString('base64')], content: verifyPrompt(event, labels)}], signal, fetcher, VERIFY_SCHEMA);
  return {...parseVerification(out.text), tokens: out.tokens};
}
async function saveUsage(engine,record){await atomicJson(path.join(engine.dataDir,'last-local-run.json'),{at:new Date().toISOString(),...record});}
async function analyze(engine,video,options,signal,dependencies={}){
  const p = await plan(video,options);
  if(p.provider==='gemini')return analyzeGemini(engine,video,p,signal,dependencies);
  const settings = {segmentSeconds: p.segmentSeconds, frames: p.frames, shortSide: p.shortSide};
  const events=[], rejected=[], usage={requests:0,localCalls:0,cacheHits:0,inputTokens:0,outputTokens:0,totalTokens:0,candidates:0,verifyCalls:0,verified:0};
  let completed=0;
  try{
    for(const s of p.segments){
      if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích local.');
      if(s.cached!==null){events.push(...s.cached);usage.cacheHits++;completed++;continue;}
      engine.progress('AI local: xem '+s.start.toFixed(1)+'–'+(s.start+s.duration).toFixed(1)+' giây ('+(completed+1)+'/'+p.segments.length+')',completed/p.segments.length*60);
      const media = await prepareMedia(engine,video,s,settings);
      if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích local.');
      const out = await chat(p.model,[{role:'user',images:media.images,content:prompt(s,media.timestamps,media.frameCount)}],signal,dependencies.fetcher,EVENT_SCHEMA);
      usage.localCalls++;usage.totalTokens+=out.tokens;
      const candidates=parseEvents(out.text,s,media.timestamps),checked=[];usage.candidates+=candidates.length;
      for(const candidate of candidates){
        if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích local.');
        let check;
        if(p.verifyMode==='motion'){
          // Motion mode: the picture itself confirms the contact (fast movement that stops sharply), not a second model answer.
          const m=await (dependencies.motion||motionAt)(engine,video,candidate.time);usage.verifyCalls++;
          check=m.present?{answer:'yes',activity:'hình chuyển động nhanh rồi dừng đột ngột',evidence:`đỉnh ${m.peak} so với nền ${m.base}`}:{answer:'no',activity:'không thấy chuyển động va chạm',evidence:`đỉnh ${m.peak}, nền ${m.base}`};
          if(m.present&&Number.isFinite(m.time)&&m.time>=s.start&&m.time<s.start+s.duration)candidate.time=m.time;
        }else{
          check=await verify(engine,video,s,media,candidate,p.model,signal,dependencies.fetcher);
          usage.verifyCalls++;usage.localCalls++;usage.totalTokens+=check.tokens;
        }
        const status=VERIFICATION_STATUS[check.answer];
        checked.push({...candidate,verified:status==='confirmed',verificationStatus:status,verification:((check.activity||'không rõ')+': '+check.evidence).slice(0,200)});
        if(status!=='confirmed'&&p.verifyMode!=='label')rejected.push({time:candidate.time,query:candidate.query,frame:candidate.frame,answer:check.answer,activity:check.activity,reason:'Bước xác minh khung hình chọn “'+(check.activity||'không rõ')+'”: '+check.evidence});
      }
      usage.verified+=checked.filter(e=>e.verified).length;
      await atomicJson(s.file,{version:PROMPT_VERSION,events:checked});
      events.push(...keptByMode(checked,p.verifyMode));completed++;
    }
    return {events,rejected,usage,provider:'ollama',model:p.model,partial:false,verifyMode:p.verifyMode,note:p.verifyMode==='gate'?'AI chạy trên máy; chỉ giữ hành động đã qua bước xác minh khung hình. Âm gắn vẫn cần nghe duyệt.':'AI chạy trên máy; mỗi mốc có nhãn xác minh khung hình để ưu tiên nghe. Nhãn là gợi ý của model nhỏ, không phải bằng chứng; âm gắn vẫn cần nghe duyệt.'};
  }catch(error){
    if(completed)return {events,rejected,usage,provider:'ollama',model:p.model,partial:true,warning:error.message+' Đã giữ '+completed+'/'+p.segments.length+' đoạn.',note:'Dùng cache để tiếp tục.'};
    throw error;
  }
}
// Gemini watches each segment as video with audio. Picture motion is only a timing aid here: a contact is snapped
// to the motion peak within ±0.3 s, never dropped for lack of motion (Gemini is the judge of what happens).
async function analyzeGemini(engine,video,p,signal,dependencies){
  const g=p.gemini,fresh=p.segments.filter(s=>s.cached===null);
  if(fresh.length&&!dependencies.geminiKey)throw Error('Chưa có key Gemini. Mở ⚙ Cài đặt → AI xem video, dán key Google AI Studio rồi bấm Lưu.');
  if(g.usd>g.maxUsd)throw Error('Ước tính chi phí Gemini ~$'+g.usd.toFixed(3)+' vượt giới hạn $'+g.maxUsd+' mỗi lần. Chọn khoảng clip ngắn hơn hoặc tăng giới hạn trong Cài đặt.');
  if(fresh.length){const ledger=await gemini.readLedger(engine.dataDir);if(!ledger.clips.includes(video.key)&&ledger.clips.length>=g.maxClipsPerDay)throw Error('Đã gửi '+ledger.clips.length+' clip tới Gemini hôm nay (giới hạn '+g.maxClipsPerDay+'/ngày). Tăng giới hạn trong Cài đặt hoặc chạy lại ngày mai.');}
  const events=[],rejected=[],usage={requests:0,localCalls:0,cacheHits:0,inputTokens:0,outputTokens:0,totalTokens:0,candidates:0,verifyCalls:0,verified:0,usd:0};
  let completed=0;
  try{
    for(const s of p.segments){
      if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích Gemini.');
      if(s.cached!==null){events.push(...s.cached);usage.cacheHits++;completed++;continue;}
      engine.progress('Gemini: xem '+s.start.toFixed(1)+'–'+(s.start+s.duration).toFixed(1)+' giây ('+(completed+1)+'/'+p.segments.length+')',completed/p.segments.length*60);
      const file=await (dependencies.geminiProxy||gemini.proxy)(engine,video,s);
      if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích Gemini.');
      const out=await (dependencies.geminiDescribe||gemini.describe)({key:dependencies.geminiKey,model:p.model,fallback:p.fallback,file,duration:s.duration,fps:p.fps,style:p.style,fetcher:dependencies.fetcher,signal});
      const usd=gemini.actualUsd(out.model||p.model,out.usage);if(out.fallbackFrom)usage.fallbacks=(usage.fallbacks||0)+1;usage.requests++;usage.usd=Math.round((usage.usd+usd)*10000)/10000;
      usage.inputTokens+=out.usage.promptTokenCount||0;usage.outputTokens+=(out.usage.candidatesTokenCount||0)+(out.usage.thoughtsTokenCount||0);usage.totalTokens+=out.usage.totalTokenCount||0;
      await gemini.recordUsage(engine.dataDir,video.key,usd);
      s.modelUsed=out.fallbackFrom?out.model:'';const found=geminiEvents(gemini.entries(out.text),s,p.style);usage.candidates+=found.kept.length+found.rejected.length;rejected.push(...found.rejected);
      for(const candidate of found.kept){
        if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích Gemini.');
        let m=null;try{m=await (dependencies.motion||motionAt)(engine,video,candidate.time,{searchBefore:.3,searchAfter:.3});}catch{m=null;}usage.verifyCalls++;
        const snapped=m?.present&&Number.isFinite(m.time)&&Math.abs(m.time-candidate.time)<=.3&&m.time>=s.start&&m.time<s.start+s.duration;
        if(snapped)candidate.time=m.time;usage.verified+=snapped?1:0;
        candidate.verified=true;candidate.verificationStatus='confirmed';
        candidate.verification=(snapped?'Gemini thấy va chạm; khớp đỉnh chuyển động trong hình (đỉnh '+m.peak+', nền '+m.base+').':'Gemini thấy va chạm; hình không có đỉnh chuyển động rõ quanh mốc, giữ thời điểm Gemini đưa ra.').slice(0,200);
      }
      await atomicJson(s.file,{version:GEMINI_PROMPT_VERSION,events:found.kept});
      events.push(...found.kept);completed++;
    }
    await saveUsage(engine,{provider:'gemini',model:p.model,...usage});
    return {events,rejected,usage,provider:'gemini',model:p.model,partial:false,verifyMode:'gemini',note:'Gemini xem video kèm âm gốc; mốc được khớp với chuyển động trong hình khi có. Chi phí thật lần này ~$'+usage.usd.toFixed(3)+'.'+(usage.fallbacks?' '+usage.fallbacks+' đoạn dùng model dự phòng '+p.fallback+' vì '+p.model+' quá tải.':'')+' Âm gắn vẫn cần nghe duyệt.'};
  }catch(error){
    if(completed)return {events,rejected,usage,provider:'gemini',model:p.model,partial:true,warning:error.message+' Đã giữ '+completed+'/'+p.segments.length+' đoạn.',note:'Chạy lại để tiếp tục; đoạn đã xong lấy từ cache, không tính phí lại.'};
    throw error;
  }
}
module.exports={PROMPT_VERSION,GEMINI_PROMPT_VERSION,geminiEvents,validCartoonEvent,validEvent,SEGMENT_SECONDS,FRAMES_PER_SEGMENT,FRAME_SHORT_SIDE,validContactEvent,localModels,parseSuggestions,validateRange,mediaSettings,plan,publicPlan,prepareMedia,parseEvents,parseVerification,chat,verify,saveUsage,analyze,EVENT_SCHEMA,VERIFY_SCHEMA,ACTIVITY_CHOICES,VERIFY_MODES,verifyMode};
