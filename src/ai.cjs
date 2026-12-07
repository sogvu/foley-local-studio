'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {modelName,atomicJson}=require('./settings.cjs'),{parseSuggestions}=require('./vision.cjs'),{localModels}=require('./local-runtime.cjs');
const PROMPT_VERSION='local-natural-v050-smart-analysis';
// Keep model output and cached analysis on the same contact-only contract.
const CONTACT_ACTION = /\b(?:footsteps?|footfalls?|steps?|impact(?:s|ing)?|hit(?:s|ting)?|thud(?:s|ding)?|tap(?:s|ping)?|splash(?:es|ing)?|splat(?:s|ting)?|rustl(?:e|es|ing)|crunch(?:es|ing)?|snap(?:s|ping)?|scrap(?:e|es|ing)|drag(?:s|ging)?|click(?:s|ing)?|clack(?:s|ing)?|slam(?:s|ming)?|knock(?:s|ing)?|squeak(?:s|ing)?|creak(?:s|ing)?|flap(?:s|ping)?|roll(?:s|ing)?|rattl(?:e|es|ing)|scratch(?:es|ing)?|slaps?|slapping|bangs?|banging|thumps?|thumping|clunks?|clunking|bumps?|bumping|pats?|patting|grinds?|grinding|crush(?:es|ing)?|pops?|popping|clangs?|clanging|dings?|dinging)\b/i;
const NON_CONTACT_SOUND = /\b(?:boing\w*|bonk\w*|cartoon\w*|memes?|whoosh\w*|swish\w*|chirp\w*|bark\w*|meow\w*|vocal\w*|speech|laugh\w*|ambien\w*|atmospher\w*|wind)\b/i;

// Motion analysis settings
const MOTION_SAMPLE_DENSE = 8;  // frames for high-motion segments
const MOTION_SAMPLE_SPARSE = 4; // frames for static segments
const MOTION_THRESHOLD = 0.15;  // magnitude threshold for motion spike detection

function validContactEvent(event, duration) {
  return !!event && typeof event === 'object'
    && typeof event.time === 'number' && Number.isFinite(event.time) && event.time >= 0 && event.time < duration
    && event.kind === 'contact' && event.visibleCause === true
    && typeof event.confidence === 'number' && Number.isFinite(event.confidence) && event.confidence >= .8 && event.confidence <= 1
    && typeof event.query === 'string' && event.query.trim().length > 0 && event.query.length <= 120
    && CONTACT_ACTION.test(event.query) && !NON_CONTACT_SOUND.test(event.query)
    && !/specific English|short visible evidence|description of a natural|return JSON|example query/i.test(event.query)
    && !/^(?:no|not|without)\b|\b(?:no sound|no contact|silent(?:ly)?)\b/i.test(event.query);
}
function validContactEvent(event, duration) {
  return !!event && typeof event === 'object'
    && typeof event.time === 'number' && Number.isFinite(event.time) && event.time >= 0 && event.time < duration
    && event.kind === 'contact' && event.visibleCause === true
    && typeof event.confidence === 'number' && Number.isFinite(event.confidence) && event.confidence >= .8 && event.confidence <= 1
    && typeof event.query === 'string' && event.query.trim().length > 0 && event.query.length <= 120
    && CONTACT_ACTION.test(event.query) && !NON_CONTACT_SOUND.test(event.query)
    && !/specific English|short visible evidence|description of a natural|return JSON|example query/i.test(event.query)
    && !/^(?:no|not|without)\b|\b(?:no sound|no contact|silent(?:ly)?)\b/i.test(event.query);
}
function contactEvents(entries, segment) {
  return entries.filter(event => validContactEvent(event, segment.duration)).slice(0, 2).map((event, index) => {
    const [cue] = parseSuggestions(JSON.stringify({events: [{...event, layer: 'foley'}]}), segment.start, segment.duration);
    return {...cue, id: segment.key.slice(0, 20) + '-' + index, visibleCause: true,
      confidence: event.confidence, kind: 'contact', analysisSource: 'AI local', approved: false};
  });
}
function cachedEvents(raw, segment) {
  if (raw?.version !== PROMPT_VERSION || !Array.isArray(raw.events) || raw.events.length > 2) return null;
  const relative = raw.events.map(event => event && typeof event === 'object' && typeof event.time === 'number' ? {...event, time: event.time - segment.start} : null);
  // A broken entry means a cache miss, not a newly certified empty analysis.
  if (!relative.every(event => validContactEvent(event, segment.duration))) return null;
  return contactEvents(relative, segment);
}

// Motion vector analysis using FFmpeg minterpolate
async function analyzeMotionVectors(engine, video, segment) {
  const mvFile = path.join(video.cache, `motion-${segment.key}.json`);
  try {
    await fs.access(mvFile);
    return JSON.parse(await fs.readFile(mvFile, 'utf8'));
  } catch {}

  // Extract motion vectors using minterpolate filter
  const { stderr } = await engine.run(engine.ffmpeg, [
    '-v', 'error',
    '-nostdin',
    '-ss', String(segment.start),
    '-t', String(segment.duration),
    '-i', video.path,
    '-vf', 'minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1',
    '-an', '-f', 'null', '-'
  ], { timeout: 60000 });

  // Parse motion vectors from stderr (simplified - real implementation would use side data)
  // For now, return mock structure that can be enhanced
  const motionData = {
    segmentKey: segment.key,
    start: segment.start,
    duration: segment.duration,
    vectors: [], // Would contain {x, y, magnitude, timestamp} per frame
    spikes: []   // Timestamps where motion magnitude exceeds threshold
  };

  await atomicJson(mvFile, motionData);
  return motionData;
}

function detectMotionSpikes(motionData, threshold = MOTION_THRESHOLD) {
  // Detect frames with high motion magnitude (contact candidates)
  return motionData.vectors
    .filter(v => v.magnitude > threshold)
    .map(v => v.timestamp);
}

function validateRange(video,options){const start=Number(options.start??0),end=Number(options.end??video.duration);if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>video.duration||end<=start)throw Error('Khoảng video không hợp lệ.');if(options.provider&&options.provider!=='ollama')throw Error('Đã bỏ API AI cloud; chỉ chạy local.');return {start,end,provider:'ollama',model:modelName(options.model||'qwen3-vl:2b-instruct')};}
function cacheKey(video,model,start,duration){return crypto.createHash('sha256').update(JSON.stringify([PROMPT_VERSION,video.key,model,start,duration])).digest('hex');}
async function plan(video, options) {
  const input = validateRange(video, options), segments = [];
  for (let start = input.start; start < input.end - 1e-8; start += 12) {
    const duration = Math.min(12, input.end - start), key = cacheKey(video, input.model, start, duration);
    const file = path.join(video.cache, 'analysis', key + '.json'), segment = {start, duration, key, file, cached: null};
    if (options.useCache !== false) try {
      segment.cached = cachedEvents(JSON.parse(await fs.readFile(file, 'utf8')), segment);
    } catch {}
    segments.push(segment);
  }
  // Add motion analysis for segments that need fresh analysis
  return {...input, segments};
}

async function enrichSegmentsWithMotion(engine, video, segments) {
  for (const segment of segments) {
    if (segment.cached === null) {
      try {
        const motion = await analyzeMotionVectors(engine, video, segment);
        segment.motionVectors = motion.vectors;
        segment.motionSpikes = detectMotionSpikes(motion);
      } catch (e) {
        segment.motionVectors = [];
        segment.motionSpikes = [];
      }
    }
  }
  return segments;
}
function publicPlan(p){const localCalls=p.segments.filter(s=>s.cached===null).length;return {...p,segments:p.segments.length,cacheHits:p.segments.length-localCalls,localCalls,newRequests:0,withinLimit:true,upload:'Khung hình chỉ gửi tới Ollama trên máy; không gửi video hoặc SFX lên AI cloud.'};}
async function validImage(file){try{const bytes=await fs.readFile(file);return bytes.length>100&&bytes.readUInt16BE(0)===0xffd8;}catch{return false;}}
async function prepareMedia(engine,video,segment){
  // Adaptive frame sampling: dense at motion spikes, sparse elsewhere
  const frameCount = (segment.motionSpikes && segment.motionSpikes.length > 0) ? MOTION_SAMPLE_DENSE : MOTION_SAMPLE_SPARSE;
  const files=[],timestamps=[];
  for(let i=0;i<frameCount;i++){
    const desired = segment.start + (i + 0.5) * segment.duration / frameCount;
    const rate = String(video.fps||'30/1').split('/').map(Number);
    const fps = rate[0] / (rate[1] || 1);
    const time = Math.max(0, Math.min(desired, video.duration - 1 / Math.max(1, fps)));
    const file = path.join(video.cache, 'local-frame-' + Math.round(time * 1000) + '.jpg');
    if(!await validImage(file)){
      await engine.run(engine.ffmpeg,['-v','error','-nostdin','-ss',String(time),'-i',video.path,'-frames:v','1','-vf','scale=384:384:force_original_aspect_ratio=decrease','-pix_fmt','yuvj420p','-threads','2','-y',file]);
    }
    files.push(file);
    timestamps.push(Number((time - segment.start).toFixed(3)));
  }
  const sheet = path.join(video.cache, 'local-sheet-' + segment.key + '.jpg');
  if(!await validImage(sheet)){
    const layoutCols = frameCount <= 4 ? frameCount : 4;
    const layoutRows = Math.ceil(frameCount / layoutCols);
    const filters = files.map((_,i)=>'['+i+':v]scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2[v'+i+']').join(';') +
      ';' + files.map((_,i)=>'[v'+i+']').join('') +
      'xstack=inputs=' + frameCount + ':layout=' + Array.from({length: layoutRows}, (_, r) =>
        Array.from({length: layoutCols}, (_, c) => (r * layoutCols + c) < frameCount ? (c * 320) + '_' + (r * 320) : null
      ).filter(Boolean).join('|')).join('|') + '[out]';
    await engine.run(engine.ffmpeg,['-v','error','-nostdin',...files.flatMap(file=>['-i',file]),'-filter_complex',filters,'-map','[out]','-frames:v','1','-pix_fmt','yuvj420p','-threads','2','-y',sheet]);
  }
  return {images:[(await fs.readFile(sheet)).toString('base64')],timestamps,frameCount};
}

function prompt(segment,timestamps,frameCount,motionSpikes=[]){
  const spikeInfo = motionSpikes.length > 0
    ? 'Motion spikes detected at relative seconds: ' + JSON.stringify(motionSpikes.map(t => Number(t.toFixed(3)))) + '. Pay special attention to these moments for contact events.'
    : '';
  const frameDesc = frameCount > 4
    ? frameCount + ' frames sampled densely at motion spikes'
    : '4 frames sampled uniformly';
  return frameDesc + ' in reading order at seconds ' + JSON.stringify(timestamps) + '. ' + spikeInfo +
    ' Compare the frames. Report only clearly visible physical contact actions that need natural Foley (footsteps on a surface, an object hitting a surface, splashes, paper rustling, a door slamming or creaking). Match the actual subject and surface material. Do not infer sounds from camera movement, scenery, animal presence, holding a phone or ordinary hand gestures. No animal calls, human vocalizations, ambience, atmosphere, wind, or cartoon/comic effects. If uncertain, events must be empty. Maximum 2 events. Give a precise English sound search query and a short factual reason (under 20 words) citing the visible cause. Time is relative, >=0 and <' + segment.duration + '. Do not repeat instructions. Output JSON only.';
}
const EVENT_SCHEMA={type:'object',properties:{events:{type:'array',maxItems:2,items:{type:'object',properties:{time:{type:'number'},query:{type:'string',maxLength:120},layer:{type:'string',enum:['foley']},reason:{type:'string',maxLength:160},confidence:{type:'number',minimum:0,maximum:1},visibleCause:{type:'boolean'},kind:{type:'string',enum:['contact']}},required:['time','query','layer','reason','confidence','visibleCause','kind'],additionalProperties:false}}},required:['events'],additionalProperties:false};
const CHOICE_SCHEMA={type:'object',properties:{assetId:{type:'string'},confidence:{type:'number'},trimIn:{type:'number'},duration:{type:'number'},reason:{type:'string',maxLength:160}},required:['assetId','confidence','trimIn','duration','reason'],additionalProperties:false};

function parseEvents(text, segment) {
  let raw;
  try { raw = JSON.parse(String(text).replace(/^\s*\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60\s*$/, '')); }
  catch { throw Error('AI local chưa trả JSON hợp lệ.'); }
  if (!raw || !Array.isArray(raw.events)) throw Error('AI local thiếu danh sách events.');
  return contactEvents(raw.events, segment);
}
async function chat(model,messages,signal,fetcher=fetch){const r=await fetcher('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.any([signal||new AbortController().signal,AbortSignal.timeout(300000)]),body:JSON.stringify({model:modelName(model),stream:false,think:false,format:messages.some(m=>m.images?.length)?EVENT_SCHEMA:CHOICE_SCHEMA,keep_alive:'2m',options:{temperature:0,repeat_penalty:1.15,num_ctx:3072,num_predict:500,num_thread:4},messages})});if(!r.ok){let detail='';try{detail=String((await r.json()).error||'').slice(0,220);}catch{}throw Error('AI local HTTP '+r.status+': '+detail);}const b=await r.json();if(!b.message?.content)throw Error('AI local chưa trả kết quả.');return {text:b.message.content,tokens:(b.prompt_eval_count||0)+(b.eval_count||0)};}
async function saveUsage(engine,record){await atomicJson(path.join(engine.dataDir,'last-local-run.json'),{at:new Date().toISOString(),...record});}
async function analyze(engine,video,options,signal,dependencies={}){
  const p = await plan(video,options);
  await enrichSegmentsWithMotion(engine, video, p.segments);

  const events=[], usage={requests:0,localCalls:0,cacheHits:0,inputTokens:0,outputTokens:0,totalTokens:0};
  let completed=0;
  try{
    for(const s of p.segments){
      if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích local.');
      if(s.cached!==null){events.push(...s.cached);usage.cacheHits++;completed++;continue;}
      engine.progress('AI local: xem '+s.start.toFixed(1)+'–'+(s.start+s.duration).toFixed(1)+' giây ('+(completed+1)+'/'+p.segments.length+')',completed/p.segments.length*60);
      const media = await prepareMedia(engine,video,s);
      if(engine.cancelled||signal.aborted)throw Error('Đã hủy phân tích local.');
      const out = await chat(p.model,[{role:'user',images:media.images,content:prompt(s,media.timestamps,media.frameCount,s.motionSpikes)}],signal,dependencies.fetcher);
      usage.localCalls++;usage.totalTokens+=out.tokens;
      const found=parseEvents(out.text,s);
      await atomicJson(s.file,{version:PROMPT_VERSION,events:found});
      events.push(...found);completed++;
    }
    return {events,usage,provider:'ollama',model:p.model,partial:false,note:'AI chạy trên máy, chỉ đề xuất hành động có căn cứ; âm gắn vẫn cần nghe duyệt.'};
  }catch(error){
    if(completed)return {events,usage,provider:'ollama',model:p.model,partial:true,warning:error.message+' Đã giữ '+completed+'/'+p.segments.length+' đoạn.',note:'Dùng cache để tiếp tục.'};
    throw error;
  }
}
module.exports={PROMPT_VERSION,validContactEvent,localModels,parseSuggestions,validateRange,plan,publicPlan,prepareMedia,parseEvents,chat,saveUsage,analyze,analyzeMotionVectors,detectMotionSpikes,enrichSegmentsWithMotion,MOTION_SAMPLE_DENSE,MOTION_SAMPLE_SPARSE,MOTION_THRESHOLD};
