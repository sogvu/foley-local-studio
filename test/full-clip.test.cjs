'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const ai=require('../src/ai.cjs'),auto=require('../src/autosound.cjs'),{PreviewCache}=require('../src/preview.cjs');
async function fixture(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-full-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const sound=path.join(dir,'impact.wav');await fs.writeFile(sound,'fixture');
  const engine={dataDir:dir,ffmpeg:'fake-ffmpeg',library:[{id:'hit',name:'impact.wav',relative:'impact.wav',path:sound,duration:2,size:7,mtimeMs:1}],cancelled:false,progress:()=>{},run:async(_binary,args)=>{if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),'synthetic-media-fixture');return{};}};
  const video={key:'full-clip',path:path.join(dir,'video.mp4'),cache:dir,duration:360.25};
  return {dir,engine,video};
}
test('local full clip beyond 300 seconds includes the last segment and rerun needs zero calls',async t=>{
 const f=await fixture(t),options={provider:'ollama',model:'qwen3-vl:2b-instruct',sfxSource:'local',verifyMode:'gate'};let calls=0;
 f.engine.run=async(_bin,args)=>{if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),'fixture');return {stderr:''};};
 const fetcher=async(_url,init)=>{calls++;const body=JSON.parse(init.body),m=body.messages[0];return Response.json({message:{content:JSON.stringify(body.format?.properties?.activity?{activity:'object hits, drops or slams onto a surface',evidence:'fixture'}:m.images?{events:[{frame:1,subject:'box',action:'hitting',surface:'floor',query:'impact',evidence:'fixture',confidence:.9}]}:{assetId:'hit',confidence:.9,trimIn:0,duration:.1,reason:'fixture'})}});};
 const p=await auto.plan(f.engine,f.video,options);assert.equal(p.segments,46);assert.equal(p.newRequests,0);
 const first=await auto.analyze(f.engine,f.video,options,new AbortController().signal,{fetcher});
 assert.equal(first.partial,false);assert.equal(first.matched,46);assert.ok(first.events.some(e=>e.time>360));assert.ok(first.events.every(e=>e.time+e.duration<=f.video.duration&&!e.approved));
 const count=calls,again=await auto.analyze(f.engine,f.video,options,new AbortController().signal,{fetcher});assert.equal(again.matched,46);assert.equal(calls,count);assert.equal(again.usage.localCalls,0);
});
test('cancellation keeps completed local segment cache',async t=>{
 const f=await fixture(t),controller=new AbortController();let calls=0;
 const result=await ai.analyze(f.engine,f.video,{model:'qwen3-vl:2b-instruct'},controller.signal,{fetcher:async()=>{calls++;controller.abort();return Response.json({message:{content:'{"events":[]}'}});}});
 assert.equal(result.partial,true);assert.equal(calls,1);assert.equal((await ai.plan(f.video,{model:'qwen3-vl:2b-instruct'})).segments.filter(s=>s.cached!==null).length,1);
});
test('preview validates library IDs, deduplicates conversion, and refreshes changed source files',async t=>{
  const f=await fixture(t);let conversions=0;
  const worker={dataDir:f.dir,ffmpeg:'fake',job:async fn=>fn(),cancel:()=>{},run:async(_bin,args)=>{conversions++;await fs.writeFile(args.at(-1),Buffer.alloc(64));}};
  const cache=new PreviewCache(worker,()=>f.engine.library),event={id:'cue',sfxId:'hit',time:350,trimIn:.2,duration:1,gainDb:-9};
  const [a,b]=await Promise.all([cache.chunk(f.video,event,0),cache.chunk(f.video,event,0)]);assert.equal(a.key,b.key);assert.equal(conversions,1);
  await cache.chunk(f.video,event,0);assert.equal(conversions,1);
  await fs.appendFile(f.engine.library[0].path,'changed');const c=await cache.chunk(f.video,event,0);assert.notEqual(a.key,c.key);assert.equal(conversions,2);
  await assert.rejects(cache.chunk(f.video,{...event,sfxId:'unknown',path:f.engine.library[0].path},0),/chưa chọn SFX/);
  await assert.rejects(cache.chunk(f.video,event,1),/ngoài mốc/);
});
