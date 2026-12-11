'use strict';
// Mocked HTTP only: no test here reaches Google.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {Settings}=require('../src/settings.cjs'),ai=require('../src/ai.cjs'),gemini=require('../src/gemini.cjs');
const FAKE_KEY='AIzaFAKE-test-key-not-real-000000000000';
function protection(){const secret=crypto.randomBytes(32);return {available:async()=>true,encrypt:async s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',secret,iv),data=Buffer.concat([c.update(s),c.final()]);return Buffer.concat([iv,c.getAuthTag(),data]);},decrypt:async b=>{const d=crypto.createDecipheriv('aes-256-gcm',secret,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();}};}
async function tmp(t,name){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-gemini-'+name+'-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;}
async function fixture(t){
 const dir=await tmp(t,'run'),video={cache:dir,key:'video-fixture',path:'fixture.mp4',duration:30,fps:30};
 const engine={dataDir:dir,ffmpeg:'mock',progress(){},run:async()=>({})};
 const proxyFile=path.join(dir,'proxy.mp4');await fs.writeFile(proxyFile,Buffer.alloc(2000));
 return {dir,video,engine,proxyFile,options:{provider:'gemini',geminiModel:'gemini-4-hydrogen',verifyMode:'motion'}};
}
const entry=(extra={})=>({timestamp:'00:03.4',subject:'dog',action:'lands',surface:'wood floor',query:'dog paw lands on wood floor',evidence:'front paws hit the floor',originalAudioHasSound:false,confidence:.9,...extra});

test('Gemini key is encrypted with the Epidemic key, masked, and survives a reload; limits are validated',async t=>{
 const dir=await tmp(t,'settings'),p=protection(),s=new Settings(dir,p);await s.init();
 assert.equal(s.value.visionProvider,'ollama');assert.equal(s.value.models.gemini,gemini.DEFAULT_MODEL);
 await s.save({visionProvider:'gemini',keys:{gemini:FAKE_KEY},geminiMaxCostPerRunUsd:0.25,geminiFps:6});
 assert.ok(!(await fs.readFile(path.join(dir,'credentials.encrypted.json'),'utf8')).includes(FAKE_KEY));
 assert.ok(!JSON.stringify(await s.public()).includes(FAKE_KEY));assert.equal((await s.public()).keys.gemini.saved,true);
 const again=new Settings(dir,p);await again.init();
 assert.equal(again.value.visionProvider,'gemini');assert.equal(again.value.geminiMaxCostPerRunUsd,0.25);assert.equal(await again.getKey('gemini'),FAKE_KEY);
 await assert.rejects(again.save({geminiFps:50}));await assert.rejects(again.save({visionProvider:'openai'}));await assert.rejects(again.save({models:{gemini:'../x'}}));
 await again.removeKey('gemini');await assert.rejects(again.getKey('gemini'));
});

test('describe sends the clip inline with the key in a header only, and maps HTTP errors without echoing the key',async t=>{
 const dir=await tmp(t,'describe'),file=path.join(dir,'clip.mp4');await fs.writeFile(file,Buffer.from('fake-mp4-bytes'));let seen;
 const ok=async(url,init)=>{seen={url,init,body:JSON.parse(init.body)};return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({events:[entry()]})}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:20000,candidatesTokenCount:300,totalTokenCount:20300}});};
 const out=await gemini.describe({key:FAKE_KEY,model:'gemini-4-hydrogen',file,duration:30,fps:5,fetcher:ok});
 assert.equal(seen.url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent');assert.ok(!seen.url.includes(FAKE_KEY));
 assert.equal(seen.init.headers['x-goog-api-key'],FAKE_KEY);assert.equal(seen.init.redirect,'error');
 const part=seen.body.contents[0].parts[0];assert.equal(part.inline_data.mime_type,'video/mp4');assert.equal(part.videoMetadata.fps,5);
 assert.equal(seen.body.generationConfig.mediaResolution,'MEDIA_RESOLUTION_LOW');assert.match(seen.body.contents[0].parts[1].text,/originalAudioHasSound/);
 assert.equal(out.usage.promptTokenCount,20000);assert.equal(gemini.actualUsd('gemini-4-hydrogen',out.usage),0.0323);
 const fail=status=>async()=>new Response(JSON.stringify({error:{message:'bad key '+FAKE_KEY}}),{status});
 await assert.rejects(gemini.describe({key:FAKE_KEY,model:'gemini-4-hydrogen',file,duration:30,fps:5,fetcher:fail(429)}),/HTTP 429/);
 await assert.rejects(gemini.describe({key:FAKE_KEY,model:'gemini-4-hydrogen',file,duration:30,fps:5,fetcher:fail(500)}),e=>!e.message.includes(FAKE_KEY));
 await assert.rejects(gemini.describe({key:FAKE_KEY,model:'gemini-4-hydrogen',file,duration:30,fps:5,fetcher:fail(418)}),e=>!e.message.includes(FAKE_KEY));
});

test('timestamps and cost estimate',()=>{
 assert.equal(gemini.parseTimestamp('00:03.4'),3.4);assert.equal(gemini.parseTimestamp('01:15'),75);assert.equal(gemini.parseTimestamp(2.5),2.5);assert.ok(Number.isNaN(gemini.parseTimestamp('soon')));
 const e=gemini.estimate('gemini-4-hydrogen',[60],5);assert.equal(e.inputTokens,60*(5*66+32)+1500);assert.ok(e.usd>0.03&&e.usd<0.08);
 assert.ok(gemini.estimate('gemini-unknown-x',[60],5).usd>e.usd);
});

test('Gemini run: snaps to motion within 0.3 s, skips sounds already in the original audio, caches and never re-pays',async t=>{
 const f=await fixture(t);let calls=0;
 const describe=async args=>{calls++;assert.equal(args.key,FAKE_KEY);return {text:JSON.stringify({events:[entry(),entry({timestamp:'00:12.0',query:'cup drops on tile',action:'drops',surface:'tile',originalAudioHasSound:true}),entry({timestamp:'00:20.0',query:'dog barks',action:'barks'})]}),usage:{promptTokenCount:10000,candidatesTokenCount:200}};};
 const motion=async(_e,_v,time,o)=>{assert.equal(o.searchBefore,.3);return {present:true,time:time+.15,peak:20,base:5};};
 const deps={geminiKey:FAKE_KEY,geminiDescribe:describe,geminiProxy:async()=>f.proxyFile,motion};
 const r=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,deps);
 assert.equal(calls,1);assert.equal(r.provider,'gemini');assert.equal(r.events.length,1);
 assert.ok(Math.abs(r.events[0].time-3.55)<1e-6);assert.equal(r.events[0].approved,false);assert.equal(r.events[0].analysisSource,'Gemini');
 assert.ok(r.rejected.some(x=>/âm gốc/.test(x.reason)));assert.ok(r.rejected.some(x=>/dog barks/.test(x.query)));
 assert.ok(r.usage.usd>0);const ledger=await gemini.readLedger(f.dir);assert.deepEqual(ledger.clips,['video-fixture']);
 const again=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,deps);
 assert.equal(calls,1);assert.equal(again.events.length,1);assert.equal(again.usage.cacheHits,1);
});

test('no motion peak keeps the Gemini time instead of dropping the cue',async t=>{
 const f=await fixture(t);
 const r=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,{geminiKey:FAKE_KEY,geminiProxy:async()=>f.proxyFile,
  geminiDescribe:async()=>({text:JSON.stringify({events:[entry()]}),usage:{}}),motion:async()=>({present:false,peak:1,base:1})});
 assert.equal(r.events.length,1);assert.ok(Math.abs(r.events[0].time-3.4)<1e-6);assert.match(r.events[0].verification,/không có đỉnh chuyển động/);
});

test('guards stop before any request: missing key, cost cap, daily clip cap',async t=>{
 const f=await fixture(t);let calls=0;const deps={geminiProxy:async()=>f.proxyFile,geminiDescribe:async()=>{calls++;return {text:'{"events":[]}',usage:{}};}};
 await assert.rejects(ai.analyze(f.engine,f.video,f.options,new AbortController().signal,deps),/Chưa có key Gemini/);
 await assert.rejects(ai.analyze(f.engine,f.video,{...f.options,geminiMaxCostPerRunUsd:0.01},new AbortController().signal,{...deps,geminiKey:FAKE_KEY}),/vượt giới hạn/);
 await fs.writeFile(path.join(f.dir,'gemini-usage.json'),JSON.stringify({day:(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');})(),clips:['a','b'],usd:0.1}));
 await assert.rejects(ai.analyze(f.engine,f.video,{...f.options,geminiMaxClipsPerDay:2},new AbortController().signal,{...deps,geminiKey:FAKE_KEY}),/2 clip/);
 assert.equal(calls,0);
 const p=ai.publicPlan(await ai.plan(f.video,{...f.options,geminiMaxSecondsPerRequest:20}));
 assert.equal(p.segments,2);assert.equal(p.newRequests,2);assert.equal(p.localCalls,0);assert.match(p.upload,/Gemini/);
});

test('a failure after the first segment keeps finished segments (no automatic retry)',async t=>{
 const f=await fixture(t);let calls=0;
 const r=await ai.analyze(f.engine,f.video,{...f.options,geminiMaxSecondsPerRequest:15},new AbortController().signal,{geminiKey:FAKE_KEY,geminiProxy:async()=>f.proxyFile,motion:async()=>({present:false}),
  geminiDescribe:async()=>{if(++calls>1)throw Error('Gemini báo vượt hạn mức (HTTP 429).');return {text:JSON.stringify({events:[entry()]}),usage:{}};}});
 assert.equal(calls,2);assert.equal(r.partial,true);assert.equal(r.events.length,1);assert.match(r.warning,/429/);
});
