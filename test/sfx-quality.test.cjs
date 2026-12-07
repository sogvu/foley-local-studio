'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const auto=require('../src/autosound.cjs'),policy=require('../src/sfx-policy.cjs'),{searchLibrary}=require('../src/core.cjs');
function asset(id,name,tags=''){return {id,name,path:'C:/fixture/'+id+'.wav',relative:name,duration:2,size:12,tags};}
async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-selection-cache-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'wooden-footstep.wav');await fs.writeFile(file,'fake-wav');
 const sound={...asset('step','human footsteps wooden floor'),path:file,size:8};
 const engine={dataDir:dir,library:[sound],ffmpeg:'mock',progress(){},run:async()=>({stderr:''})};
 const event=Object.freeze({id:'controlled-contact',time:1,query:'human footsteps on wood',reason:'Foot meets wooden floor',layer:'foley',visibleCause:true,kind:'contact',confidence:.9});
 const video={key:'test-source',cache:dir,duration:6},options={model:'test-local',sfxSource:'local'},counter={calls:0};
 const dependencies={vision:{analyze:async()=>({events:[event],usage:{localCalls:0,cacheHits:0},partial:false})},fetcher:async(url,init)=>{
  assert.equal(url,'http://127.0.0.1:11434/api/chat');counter.calls++;
  const data=JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON\n')[1]);
  return Response.json({message:{content:JSON.stringify({assetId:data.candidates[0].assetId,confidence:.9,trimIn:0,duration:.4,reason:'Controlled metadata test'})}});
 }};
 return {dir,engine,event,video,options,counter,dependencies,sound};
}
test('wide library synonyms do not override material or action contradictions',()=>{
 const event={query:'wood impact',reason:'Object contacts wooden surface'};
 const library=[asset('good','wood impact'),asset('wrong-material','metal impact'),asset('wrong-action','wood creak')];
 assert.ok(searchLibrary(library,event.query,20).some(a=>a.id==='wrong-action'),'Wide manual search remains available');
 assert.deepEqual(auto.buildJobs([event],library)[0].candidates.map(a=>a.id),['good']);
 const car={query:'car door slam'};
 assert.equal(policy.compatible(car,asset('engine','car engine idling')),false);
 assert.equal(policy.compatible({query:'car door slamming'},asset('engine','car engine idling')),false);
});
test('animal contact can match natural footsteps while species, human steps and calls are rejected',()=>{
 const event={query:'dog footsteps on grass'};
 assert.equal(policy.compatible(event,asset('right','dog footsteps grass')),true);
 for(const name of ['cat footsteps grass','human footsteps grass','dog barking grass','dog footsteps bark grass','cartoon dog footsteps grass'])
  assert.equal(policy.compatible(event,asset(name,name)),false,name);
 assert.equal(policy.natural(asset('bird','songbird footsteps')),true,'songbird is not a song');
 assert.equal(policy.compatible({query:'camera click'},asset('camera','digital camera click')),true,'Physical camera click is not an interface effect');
});
test('model confidence cannot select a known contradictory candidate',async()=>{
 let calls=0;
 const result=await auto.choose({query:'wood footstep'},[asset('bad','metal impact')],{model:'test-local'},new AbortController().signal,async()=>{calls++;throw Error('No candidates should be sent');});
 assert.equal(result,null);assert.equal(calls,0);
 const chosen=await auto.choose({query:'wood footstep'},[asset('good','wood footstep'),asset('bad','metal impact')],{model:'test-local'},new AbortController().signal,async(_url,init)=>{
  const data=JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON\n')[1]);assert.deepEqual(data.candidates.map(c=>c.assetId),['good']);
  return Response.json({message:{content:JSON.stringify({assetId:'bad',confidence:1,trimIn:0,duration:.2})}});
 });
 assert.equal(chosen,null);
});
test('selection cache reuses valid cues with catalog paths and clears cached approval',async t=>{
 const f=await fixture(t),before={...f.event},signal=new AbortController().signal;
 const first=await auto.analyze(f.engine,f.video,f.options,signal,f.dependencies);assert.equal(first.matched,1);
 const file=auto.cacheFile(f.video,f.options,f.event,f.engine.library),raw=JSON.parse(await fs.readFile(file,'utf8'));
 raw.event.path='C:/untrusted.wav';raw.event.approved=true;await fs.writeFile(file,JSON.stringify(raw));
 const again=await auto.analyze(f.engine,f.video,f.options,signal,f.dependencies);
 assert.equal(f.counter.calls,1);assert.equal(again.usage.cacheHits,1);assert.equal(again.events[0].path,f.sound.path);assert.equal(again.events[0].approved,false);assert.deepEqual(f.event,before);
});
test('wrong cache version, invalid timing and source overflow trigger selection again',async t=>{
 const f=await fixture(t),signal=new AbortController().signal;
 await auto.analyze(f.engine,f.video,f.options,signal,f.dependencies);
 const file=auto.cacheFile(f.video,f.options,f.event,f.engine.library),good=JSON.parse(await fs.readFile(file,'utf8'));
 for(const patch of [{version:'local-epidemic-natural-v1'},{event:{...good.event,time:7}},{event:{...good.event,duration:20}},{event:{...good.event,kind:'vocalization'}}]){
  await fs.writeFile(file,JSON.stringify({...good,...patch}));const count=f.counter.calls;
  const result=await auto.analyze(f.engine,f.video,f.options,signal,f.dependencies);assert.equal(result.matched,1);assert.equal(f.counter.calls,count+1);
 }
});
test('metadata changes invalidate old negative selection without deleting that cache',async t=>{
 const f=await fixture(t),signal=new AbortController().signal;f.sound.name='metal impact';
 const first=await auto.analyze(f.engine,f.video,f.options,signal,f.dependencies);assert.equal(first.matched,0);assert.equal(f.counter.calls,0);
 const oldFile=auto.cacheFile(f.video,f.options,f.event,f.engine.library),old=await fs.readFile(oldFile,'utf8');
 f.sound.name='human footsteps wooden floor';const next=await auto.analyze(f.engine,f.video,f.options,signal,f.dependencies);
 assert.equal(next.matched,1);assert.equal(f.counter.calls,1);assert.equal(await fs.readFile(oldFile,'utf8'),old);
});
test('selection identity includes changed action evidence and useful asset metadata',async t=>{
 const f=await fixture(t),original=auto.cacheFile(f.video,f.options,f.event,f.engine.library);
 for(const patch of [{time:2},{reason:'New evidence'},{layer:'sfx'},{kind:'vocalization'}])
  assert.notEqual(auto.cacheFile(f.video,f.options,{...f.event,...patch},f.engine.library),original);
 for(const patch of [{name:'metal step'},{duration:.2},{path:'C:/different.wav'},{source:'epidemic'}])
  assert.notEqual(auto.cacheFile(f.video,f.options,f.event,[{...f.sound,...patch}]),original);
});
