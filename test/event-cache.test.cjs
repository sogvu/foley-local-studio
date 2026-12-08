'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const ai=require('../src/ai.cjs');
async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-event-cache-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const video={cache:dir,key:'source-fixture',path:'fixture.mp4',duration:24,fps:4},options={model:'qwen3-vl:2b-instruct'};
 const engine={dataDir:dir,ffmpeg:'mock',progress(){},run:async(_bin,args)=>{const jpeg=Buffer.alloc(120);jpeg.writeUInt16BE(0xffd8);if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),jpeg);return {};}};
 return {dir,video,options,engine};
}
const event=(extra={})=>({time:1,query:'wooden footstep',layer:'foley',reason:'A foot contacts the floor',confidence:.9,kind:'contact',visibleCause:true,...extra});
async function writeCache(segment,events,version=ai.PROMPT_VERSION){
 await fs.mkdir(path.dirname(segment.file),{recursive:true});const text=JSON.stringify({version,events});await fs.writeFile(segment.file,text);return text;
}
test('old policy keys and old empty caches are left intact but do not suppress new analysis',async t=>{
 const f=await fixture(t),[s]=(await ai.plan(f.video,f.options)).segments,oldVersion='local-natural-v040-sheet-instruct4';
 const oldKey=crypto.createHash('sha256').update(JSON.stringify([oldVersion,f.video.key,f.options.model,0,12])).digest('hex');
 const oldFile=path.join(f.dir,'analysis',oldKey+'.json');await fs.mkdir(path.dirname(oldFile),{recursive:true});
 const old=JSON.stringify({version:oldVersion,events:[]});await fs.writeFile(oldFile,old);await writeCache(s,[],oldVersion);
 assert.notEqual(s.key,oldKey);assert.equal((await ai.plan(f.video,f.options)).segments[0].cached,null);
 let calls=0;const result=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,{fetcher:async()=>{calls++;return Response.json({message:{content:JSON.stringify({events:[event()]})}});}});
 assert.equal(calls,2);assert.equal(result.events.length,2);assert.equal(await fs.readFile(oldFile,'utf8'),old);
});
test('same-policy empty results are reusable; disabling cache explicitly reprocesses',async t=>{
 const f=await fixture(t),p=await ai.plan(f.video,f.options);for(const s of p.segments)await writeCache(s,[]);
 const cached=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,{fetcher:async()=>{throw Error('Must not call model');}});
 assert.equal(cached.events.length,0);assert.equal(cached.usage.cacheHits,2);assert.equal(cached.usage.localCalls,0);
 assert.equal(ai.publicPlan(await ai.plan(f.video,{...f.options,useCache:false})).cacheHits,0);
});
test('same-policy cache rechecks kind, types, bounds, confidence and actual contact vocabulary',async t=>{
 const f=await fixture(t),s=(await ai.plan(f.video,f.options)).segments[1];
 for(const extra of [{kind:undefined},{kind:'vocalization'},{time:'13'},{time:24},{time:11.9},{confidence:.5},{visibleCause:false},{query:'metal wood door kitchen'},{query:'wood impact ambience'}]){
   const bad=event({time:13,...extra}),text=await writeCache(s,[event({time:14}),bad]);
   assert.equal((await ai.plan(f.video,f.options)).segments[1].cached,null,JSON.stringify(extra));
   assert.equal(await fs.readFile(s.file,'utf8'),text,'Read must not overwrite or delete cache');
 }
});
test('valid cache uses the live contract, correct absolute offset and strips assigned paths/approval',async t=>{
 const f=await fixture(t),s=(await ai.plan(f.video,f.options)).segments[1];
 const expected=ai.parseEvents(JSON.stringify({events:[event({time:2})]}),s);
 await writeCache(s,[{...expected[0],approved:true,sfxId:'old-asset',path:'untrusted.wav',autoAssigned:true,gainDb:12}]);
 const actual=(await ai.plan(f.video,f.options)).segments[1].cached;
 assert.deepEqual(actual,expected);assert.equal(actual[0].time,14);assert.equal(actual[0].approved,false);assert.equal(actual[0].sfxId,'');assert.equal(actual[0].path,undefined);
});
test('malformed and oversized caches are misses, not certified empty results',async t=>{
 const f=await fixture(t),s=(await ai.plan(f.video,f.options)).segments[0];
 for(const events of [null,{},[null],[event(),event(),event()]]){
   await writeCache(s,events);assert.equal((await ai.plan(f.video,f.options)).segments[0].cached,null);
 }
 await fs.writeFile(s.file,'{broken');assert.equal((await ai.plan(f.video,f.options)).segments[0].cached,null);
});
test('contact actions are required; object presence and negated sounds do not create cues',()=>{
 const segment={start:0,duration:6,key:'controlled-contact'};
 for(const query of ['door','vehicle','metal','wood','paper','stone','kitchen','animal in a field','person holding a metal ring','no impact','wood impact ambience']){
  assert.equal(ai.parseEvents(JSON.stringify({events:[event({query})]}),segment).length,0,query);
 }
 for(const query of ['animal footsteps on wood','bird wing flapping','window creak','paper rustling','metal clang','wood door slamming','window creaking','metal clacking','knocking on wood','object snapping']){
  const cues=ai.parseEvents(JSON.stringify({events:[event({query})]}),segment);assert.equal(cues.length,1,query);assert.equal(cues[0].approved,false);
 }
});
