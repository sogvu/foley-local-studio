'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const auto=require('../src/autosound.cjs'),{EpidemicClient,parseRpc,soundEffects,safeAssetUrl}=require('../src/epidemic.cjs'),{createSmokeFetch}=require('../src/providers.cjs');
async function fixture(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-agent-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const source=path.join(dir,'water splash.wav');await fs.writeFile(source,'fixture-wav');const engine={dataDir:dir,ffmpeg:'mock',library:[{id:'water-local',name:'water splash.wav',path:source,duration:.8,tags:'water splash',size:11}],cancelled:false,progress(){},saveLibrary:async()=>{},probe:async()=>({hasAudio:true,duration:.8}),run:async()=>({stderr:'silence_start: 0\nsilence_end: 0.1'})};return {dir,engine,video:{key:'v',cache:dir,duration:6},event:{id:'e',time:2,query:'water splash',reason:'Water hits surface',layer:'foley',visibleCause:true,kind:'contact',confidence:.9}};}
test('MCP parses SSE and actual nested search metadata; downloads only trusted HTTPS CDN',()=>{
 assert.deepEqual(parseRpc('event: message\ndata: {"result":{"ready":true}}\n\n').result,{ready:true});
 const found=soundEffects({data:{nodes:[{soundEffect:{id:'a',title:'Water natural',audioFile:{durationInMilliseconds:800},tags:[{displayName:'splash'}]}}]}});assert.equal(found[0].duration,.8);assert.deepEqual(found[0].tags,['splash']);
 for(const url of ['http://pdn.epidemicsound.com/a','https://evil.example/a','https://epidemicsound.com.evil/a','https://user:pass@epidemicsound.com/a'])assert.throws(()=>safeAssetUrl(url));
});
test('MCP auth is sent only to service; downloaded asset persists and is reused without a second request',async t=>{
 const f=await fixture(t),mock=createSmokeFetch(f.engine);let calls=0,cdn=0;
 const client=new EpidemicClient('fake-epidemic-test-key',{fetcher:async(url,init)=>{calls++;if(url.includes('/a/mcp-service/'))assert.ok(init.headers.Authorization);else{cdn++;assert.equal(init.headers?.Authorization,undefined);}return mock(url,init);}});
 const found=await client.search('water splash');assert.equal(found.length,1);const result=await client.download(found[0],f.engine);assert.equal(result.asset.source,'epidemic');assert.equal(result.asset.acquisition,'MCP DownloadSoundEffect');assert.equal(cdn,1);
 const before=calls,again=await client.download(found[0],f.engine);assert.equal(again.reused,true);assert.equal(calls,before);
});
test('MCP errors never expose provider body/key or auto-retry',async()=>{
 let calls=0;const secret='fake-secret-never-echo';const c=new EpidemicClient(secret,{fetcher:async()=>{calls++;return new Response(secret,{status:429});}});
 await assert.rejects(c.search('step'),e=>e.httpStatus===429&&!e.message.includes(secret));assert.equal(calls,1);
});
test('failed file validation leaves catalog untouched and removes partial files',async t=>{
 const f=await fixture(t);f.engine.probe=async()=>({hasAudio:false,duration:0});const c=new EpidemicClient('fake-epidemic-test-key',{fetcher:createSmokeFetch(f.engine)}),found=await c.search('splash');
 await assert.rejects(c.download(found[0],f.engine));assert.equal(f.engine.library.length,1);assert.deepEqual(await fs.readdir(path.join(f.dir,'epidemic-sfx')),[]);
});
test('agent respects download/search limits, preserves cues and reuses final-library cache',async t=>{
 const f=await fixture(t);let searches=0,downloads=0,choices=0;
 const events=[f.event,{...f.event,id:'e2',time:3,query:'second splash'}];
 const dependencies={key:'fake-epidemic-test-key',vision:{analyze:async()=>({events,usage:{localCalls:1,cacheHits:0},partial:false})},epidemic:{search:async query=>{searches++;return [{id:'remote-'+searches,title:query,tags:['water'],duration:.8}];},download:async c=>{downloads++;const asset={id:'epidemic-'+c.id,epidemicId:c.id,source:'epidemic',name:c.title,path:f.engine.library[0].path,duration:.8,size:11,tags:'water'};f.engine.library.push(asset);return {asset,reused:false};}},fetcher:async(_url,init)=>{choices++;const data=JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON\n')[1]);if(data.query==='second splash')return Response.json({message:{content:'{"assetId":""}'}});return Response.json({message:{content:JSON.stringify({assetId:data.candidates[0].assetId,confidence:.9,trimIn:0,duration:.4,reason:'fixture'})}});}};
 const options={model:'qwen3-vl:2b-instruct',sfxSource:'epidemic',maxSearches:1,maxDownloads:1};
 const result=await auto.analyze(f.engine,f.video,options,new AbortController().signal,dependencies);assert.equal(searches,1);assert.equal(downloads,1);assert.equal(result.events.length,1);assert.equal(result.events[0].trimIn,.1);assert.equal(result.events[0].time,2);assert.equal(result.events[0].approved,false);assert.equal(result.partial,true);
 dependencies.vision.analyze=async()=>({events:[f.event],usage:{localCalls:0,cacheHits:1},partial:false});const count=choices,again=await auto.analyze(f.engine,f.video,{...options,maxSearches:1},new AbortController().signal,dependencies);assert.ok(again.usage.cacheHits>=1);assert.equal(again.usage.downloads,0);assert.ok(choices>=count);
});
test('selection rejects invented IDs, low confidence and designed sounds',async t=>{
 const f=await fixture(t);assert.equal(auto.natural({name:'cartoon boing',duration:1}),false);assert.equal(auto.natural({name:'soft step',duration:2}),true);
 for(const out of [{assetId:'invented',confidence:.99},{assetId:'water-local',confidence:.2,trimIn:0,duration:.4},{assetId:'water-local',confidence:.9,trimIn:1,duration:.4}])assert.equal(await auto.choose(f.event,f.engine.library,{model:'qwen3-vl:2b-instruct'},new AbortController().signal,async()=>Response.json({message:{content:JSON.stringify(out)}})),null);
});
test('one action reported on neighbouring frames gets one sound, not two',async t=>{
 const f=await fixture(t);
 const twin={...f.event,id:'e2',time:f.event.time+1};
 const dependencies={key:'fake-epidemic-test-key',vision:{analyze:async()=>({events:[f.event,twin],usage:{localCalls:1,cacheHits:0},partial:false})},
  epidemic:{search:async()=>[],download:async()=>{throw Error('no download');}},
  fetcher:async(_url,init)=>{const data=JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON'+String.fromCharCode(10))[1]);return Response.json({message:{content:JSON.stringify({assetId:data.candidates[0].assetId,confidence:.9,trimIn:0,duration:.4,reason:'fixture'})}});}};
 const result=await auto.analyze(f.engine,f.video,{model:'qwen3-vl:2b-instruct',sfxSource:'local',maxSearches:1,maxDownloads:1,useCache:false},new AbortController().signal,dependencies);
 assert.equal(result.events.length,1);assert.equal(result.placeholders.length,0,'a duplicate is not shown as a missing sound');
 assert.ok(result.unmatched.some(u=>u.id==='e2'&&/Trùng hành động/.test(u.reason)));
});
test('a cue where the clip already has a clear original sound gets no added SFX and is shown with the reason',async t=>{
 const f=await fixture(t);
 const dependencies={key:'fake-epidemic-test-key',vision:{analyze:async()=>({events:[f.event],usage:{localCalls:1,cacheHits:0},partial:false})},
  originalSound:async()=>({present:true,peakDb:-20,bedDb:-45}),epidemic:{search:async()=>{throw Error('no search');},download:async()=>{throw Error('no download');}},
  fetcher:async()=>{throw Error('no model call');}};
 const result=await auto.analyze(f.engine,{...f.video,hasAudio:true},{model:'qwen3-vl:2b-instruct',sfxSource:'local',maxSearches:1,maxDownloads:1,useCache:false},new AbortController().signal,dependencies);
 assert.equal(result.events.length,0);assert.equal(result.placeholders.length,1);
 assert.match(result.placeholders[0].unmatchedReason,/Âm gốc đã có/);assert.equal(result.placeholders[0].sfxId,'');
 const off=await auto.analyze(f.engine,{...f.video,hasAudio:true},{model:'qwen3-vl:2b-instruct',sfxSource:'local',maxSearches:1,maxDownloads:1,useCache:false,respectOriginal:false},new AbortController().signal,{...dependencies,fetcher:async(_url,init)=>{const data=JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON'+String.fromCharCode(10))[1]);return Response.json({message:{content:JSON.stringify({assetId:data.candidates[0].assetId,confidence:.9,trimIn:0,duration:.4,reason:'fixture'})}});}});
 assert.equal(off.events.length,1,'the check can be turned off');
});
test('contact events without a match come back as unapproved "no sound yet" placeholders; one cue can be searched again',async t=>{
 const f=await fixture(t);let searches=0;
 const second={...f.event,id:'e2',time:3,query:'wooden door slam',subject:'door',action:'slam',verificationStatus:'disputed'};
 const dependencies={key:'fake-epidemic-test-key',vision:{analyze:async()=>({events:[f.event,second],usage:{localCalls:1,cacheHits:0},partial:false})},
  epidemic:{search:async query=>{searches++;return [{id:'remote-'+searches,title:query,tags:['water'],duration:.8}];},download:async c=>{const asset={id:'epidemic-'+c.id,epidemicId:c.id,source:'epidemic',name:c.title,path:f.engine.library[0].path,duration:.8,size:11,tags:'water'};f.engine.library.push(asset);return {asset,reused:false};}},
  fetcher:async(_url,init)=>{const data=JSON.parse(JSON.parse(init.body).messages[0].content.split('DATA_JSON\n')[1]);return Response.json({message:{content:JSON.stringify({assetId:data.candidates[0].assetId,confidence:.9,trimIn:0,duration:.4,reason:'fixture'})}});}};
 const options={model:'qwen3-vl:2b-instruct',sfxSource:'epidemic',maxSearches:1,maxDownloads:5,useCache:false};
 const result=await auto.analyze(f.engine,f.video,options,new AbortController().signal,dependencies);
 assert.equal(result.events.length,1);assert.equal(result.placeholders.length,1);
 const hole=result.placeholders[0];
 assert.deepEqual([hole.id,hole.time,hole.sfxId,hole.approved,hole.origin,hole.verificationStatus],['e2',3,'',false,'ai-unmatched','disputed']);
 assert.match(hole.unmatchedReason,/giới hạn tìm/);
 const again=await auto.findForEvent(f.engine,f.video,hole,options,new AbortController().signal,dependencies);
 assert.equal(again.events.length,1);assert.equal(again.events[0].id,'e2');assert.equal(again.events[0].approved,false);assert.ok(again.events[0].sfxId);
 assert.equal(again.usage.searches,1,'one cue uses its own run budget, no video re-analysis');
 const manual=await auto.findForEvent(f.engine,f.video,{id:'m',time:1,query:'water splash'},{...options,sfxSource:'local'},new AbortController().signal,dependencies);
 assert.equal(manual.events.length,1,'an Editor-typed cue is searched without the AI contact contract');
 await assert.rejects(auto.findForEvent(f.engine,f.video,{id:'x',time:9,query:'step'},options,new AbortController().signal,dependencies),/Thời điểm/);
 await assert.rejects(auto.findForEvent(f.engine,f.video,{id:'x',time:1,query:' '},options,new AbortController().signal,dependencies),/mô tả âm/);
});
test('Gemini busy while choosing files: the local model picks instead, Gemini is asked once, fallback picks are not cached',async t=>{
 const f=await fixture(t),later={...f.event,id:'e3',time:4.5};let geminiCalls=0,localCalls=0;
 const busy=Object.assign(Error('Máy chủ Gemini đang quá tải (HTTP 503).'),{status:503});
 const dependencies={geminiKey:'AIzaFAKE-test-key-not-real-000000000000',vision:{analyze:async()=>({events:[f.event,later],usage:{localCalls:0,cacheHits:0},partial:false})},
  fetcher:async()=>{throw Error('no network in test');},geminiChoose:async()=>{geminiCalls++;throw busy;},
  localChat:async(model,messages)=>{localCalls++;assert.equal(model,'qwen3-vl:2b-instruct');const data=JSON.parse(messages[0].content.split('DATA_JSON\n')[1]);return {text:JSON.stringify({assetId:data.candidates[0].assetId,confidence:.9,trimIn:0,duration:.4,reason:'fixture'})};}};
 const options={provider:'gemini',geminiModel:'gemini-4-hydrogen',model:'qwen3-vl:2b-instruct',sfxSource:'local',maxSearches:1,maxDownloads:1};
 const result=await auto.analyze(f.engine,f.video,options,new AbortController().signal,dependencies);
 assert.equal(geminiCalls,1,'Gemini is not asked again after it reported busy');assert.equal(localCalls,2);
 assert.equal(result.events.length,2);assert.equal(result.placeholders.length,0);assert.ok(result.events.every(e=>e.choiceFallback==='local'&&e.approved===false));
 assert.match(result.events[0].selectionReason,/AI local chọn thay/);assert.match(result.warning,/Gemini bận/);assert.equal(result.usage.localChoiceFallbacks,2);
 await assert.rejects(fs.readdir(path.join(f.dir,'agent-selection')),'fallback picks leave no cache, so the next run asks Gemini again');
});
test('Gemini key or request errors while choosing files are not hidden by the local fallback',async t=>{
 const f=await fixture(t);let localCalls=0;
 const denied=Object.assign(Error('Gemini từ chối key (HTTP 403).'),{status:403});
 const dependencies={geminiKey:'AIzaFAKE-test-key-not-real-000000000000',vision:{analyze:async()=>({events:[f.event],usage:{localCalls:0,cacheHits:0},partial:false})},
  fetcher:async()=>{throw Error('no network in test');},geminiChoose:async()=>{throw denied;},localChat:async()=>{localCalls++;return {text:'{}'};}};
 const result=await auto.analyze(f.engine,f.video,{provider:'gemini',geminiModel:'gemini-4-hydrogen',model:'qwen3-vl:2b-instruct',sfxSource:'local',maxSearches:1,maxDownloads:1},new AbortController().signal,dependencies);
 assert.equal(localCalls,0);assert.equal(result.partial,true);assert.match(result.warning,/403/);assert.equal(result.placeholders.length,1);
});
