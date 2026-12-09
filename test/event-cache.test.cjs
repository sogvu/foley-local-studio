'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const ai=require('../src/ai.cjs');
async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-event-cache-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const video={cache:dir,key:'source-fixture',path:'fixture.mp4',duration:24,fps:4},options={model:'qwen3-vl:2b-instruct',verifyMode:'gate'};
 const engine={dataDir:dir,ffmpeg:'mock',progress(){},run:async(_bin,args)=>{const jpeg=Buffer.alloc(120);jpeg.writeUInt16BE(0xffd8);if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),jpeg);return {};}};
 return {dir,video,options,engine};
}
const event=(extra={})=>({time:1,query:'wooden footstep',layer:'foley',reason:'A foot contacts the floor',confidence:.9,kind:'contact',visibleCause:true,verified:true,verificationStatus:'confirmed',...extra});
// Detection answers cite a frame; verification answers are yes/no.
const ACTIVITY={yes:'foot or paw steps or lands on a surface',no:'being petted, touched, held or carried',unsure:'not one of the options'};
function modelFixture(onCall,answer='yes',entry={}){return async(_url,init)=>{onCall();const body=JSON.parse(init.body);
 if(body.format?.properties?.activity)return Response.json({message:{content:JSON.stringify({activity:ACTIVITY[answer],evidence:'fixture'})}});
 return Response.json({message:{content:JSON.stringify({events:[{frame:2,subject:'person',action:'stepping',surface:'wood floor',query:'wooden footstep',evidence:'A foot contacts the floor',confidence:.9,...entry}]})}});};}
async function writeCache(segment,events,version=ai.PROMPT_VERSION){
 await fs.mkdir(path.dirname(segment.file),{recursive:true});const text=JSON.stringify({version,events});await fs.writeFile(segment.file,text);return text;
}
test('old policy keys and old empty caches are left intact but do not suppress new analysis',async t=>{
 const f=await fixture(t),[s]=(await ai.plan(f.video,f.options)).segments,oldVersion='local-natural-v040-sheet-instruct4';
 const oldKey=crypto.createHash('sha256').update(JSON.stringify([oldVersion,f.video.key,f.options.model,0,12])).digest('hex');
 const oldFile=path.join(f.dir,'analysis',oldKey+'.json');await fs.mkdir(path.dirname(oldFile),{recursive:true});
 const old=JSON.stringify({version:oldVersion,events:[]});await fs.writeFile(oldFile,old);await writeCache(s,[],oldVersion);
 assert.notEqual(s.key,oldKey);assert.equal((await ai.plan(f.video,f.options)).segments[0].cached,null);
 let calls=0;const result=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,{fetcher:modelFixture(()=>calls++)});
 // 24 s at 8 s per segment: 3 detection calls plus one frame verification per candidate.
 assert.equal(calls,6);assert.equal(result.events.length,3);assert.ok(result.events.every(e=>e.verified===true&&e.approved===false));assert.equal(await fs.readFile(oldFile,'utf8'),old);
});
test('same-policy empty results are reusable; disabling cache explicitly reprocesses',async t=>{
 const f=await fixture(t),p=await ai.plan(f.video,f.options);for(const s of p.segments)await writeCache(s,[]);
 const cached=await ai.analyze(f.engine,f.video,f.options,new AbortController().signal,{fetcher:async()=>{throw Error('Must not call model');}});
 assert.equal(cached.events.length,0);assert.equal(cached.usage.cacheHits,3);assert.equal(cached.usage.localCalls,0);
 assert.equal(ai.publicPlan(await ai.plan(f.video,{...f.options,useCache:false})).cacheHits,0);
});
test('same-policy cache rechecks kind, types, bounds, confidence and actual contact vocabulary',async t=>{
 const f=await fixture(t),s=(await ai.plan(f.video,f.options)).segments[1];
 for(const extra of [{kind:undefined},{kind:'vocalization'},{time:'13'},{time:24},{time:7.9},{confidence:.5},{verified:false},{verified:undefined},{verificationStatus:undefined},{verificationStatus:'maybe'},{query:'man holding a dog',action:'holding'},{visibleCause:false},{query:'metal wood door kitchen'},{query:'wood impact ambience'}]){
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
 assert.deepEqual(actual,expected);assert.equal(actual[0].time,10);assert.equal(actual[0].approved,false);assert.equal(actual[0].sfxId,'');assert.equal(actual[0].path,undefined);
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

test('event time comes from the cited frame, and generic holding/petting never becomes a cue',()=>{
 const segment={start:8,duration:8,key:'frame-cited'},timestamps=[.5,1.5,2.5,3.5,4.5,5.5,6.5,7.5];
 const entry=(extra={})=>({frame:3,subject:'dog',action:'landing',surface:'wood floor',query:'dog paw lands on wood floor',evidence:'Paws touch floor in frame 3',confidence:.95,...extra});
 const [cue]=ai.parseEvents(JSON.stringify({events:[entry({time:0.1})]}),segment,timestamps);
 assert.equal(cue.time,10.5);assert.equal(cue.frame,3);assert.equal(cue.verified,false);assert.equal(cue.approved,false);
 for(const extra of [{frame:0},{frame:9},{frame:'3'},{frame:undefined}])assert.equal(ai.parseEvents(JSON.stringify({events:[entry(extra)]}),segment,timestamps).length,0,JSON.stringify(extra));
 for(const extra of [{action:'holding',query:'man holding a puppy'},{action:'petting',query:'hand petting dog fur'},{action:'looking',query:'dog looking at door'},{action:'hitting',query:'a man lying on the floor holding a dog'},{action:'touching',query:'hand on a dog'}])
  assert.equal(ai.parseEvents(JSON.stringify({events:[entry(extra)]}),segment,timestamps).length,0,JSON.stringify(extra));
 assert.equal(ai.parseEvents('{"events":[]}',segment,timestamps).length,0);
});
test('gate mode drops candidates the frame check does not confirm; cached checks are reused',async t=>{
 for(const [answer,status] of [['no','disputed'],['unsure','unclear']]){
  const f=await fixture(t),gate={...f.options,verifyMode:'gate'};let calls=0;
  const result=await ai.analyze(f.engine,f.video,gate,new AbortController().signal,{fetcher:modelFixture(()=>calls++,answer)});
  assert.equal(result.events.length,0,answer);assert.equal(result.rejected.length,3);assert.ok(result.rejected.every(r=>r.answer===answer));
  assert.equal(result.usage.verifyCalls,3);assert.equal(result.usage.verified,0);assert.equal(result.verifyMode,'gate');
  const again=await ai.analyze(f.engine,f.video,gate,new AbortController().signal,{fetcher:async()=>{throw Error('cached check must be reused');}});
  assert.equal(again.events.length,0);assert.equal(again.usage.cacheHits,3);
  // Switching to label mode reuses the same analysis and shows the events with their label.
  const label=await ai.analyze(f.engine,f.video,{...f.options,verifyMode:'label'},new AbortController().signal,{fetcher:async()=>{throw Error('no new model call');}});
  assert.equal(label.events.length,3);assert.ok(label.events.every(e=>e.verificationStatus===status&&e.verified===false&&e.approved===false));
 }
 assert.deepEqual(ai.parseVerification('not json'),{answer:'unsure',activity:null,evidence:'Không đọc được JSON xác minh.'});
 assert.equal(ai.parseVerification('{"activity":"maybe","evidence":"x"}').answer,'unsure');
 assert.equal(ai.parseVerification('{"activity":"resting, lying or sitting still","evidence":"x"}').answer,'no');
 assert.equal(ai.parseVerification('{"activity":"object hits, drops or slams onto a surface","evidence":"x"}').answer,'yes');
});
test('detection uses one labelled 8-frame sheet, no motion pre-pass, and >=360 px short side per frame',async t=>{
 const f=await fixture(t),seen=[];f.video.width=1080;f.video.height=1920;
 f.engine.run=async(_bin,args)=>{seen.push(args);const jpeg=Buffer.alloc(120);jpeg.writeUInt16BE(0xffd8);if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),jpeg);return {};};
 const [s]=(await ai.plan(f.video,f.options)).segments,media=await ai.prepareMedia(f.engine,f.video,s);
 assert.equal(s.duration,8);assert.equal(media.frameCount,8);assert.equal(media.images.length,1);assert.deepEqual(media.cell,{w:360,h:640});
 assert.deepEqual(media.timestamps,[.5,1.5,2.5,3.5,4.5,5.5,6.5,7.5]);
 assert.ok(!seen.some(a=>a.join(' ').includes('minterpolate')),'motion pre-pass removed');
 const sheet=seen.find(a=>a.includes('-filter_complex'));assert.ok(sheet.join(' ').includes('xstack=inputs=8'));
 assert.throws(()=>ai.mediaSettings({framesPerSegment:40}));assert.throws(()=>ai.mediaSettings({segmentSeconds:1}));
 const custom=(await ai.plan(f.video,{...f.options,segmentSeconds:6,framesPerSegment:6})).segments;assert.equal(custom.length,4);assert.notEqual(custom[0].key,s.key);
});

test('verification is a neutral multiple choice that never repeats the first pass claim',()=>{
 const contact=ai.ACTIVITY_CHOICES.filter(([,c])=>c).map(([l])=>l);assert.ok(contact.length>=2);
 assert.deepEqual(ai.VERIFY_SCHEMA.properties.activity.enum,ai.ACTIVITY_CHOICES.map(([l])=>l));
 assert.ok(!ai.ACTIVITY_CHOICES[0][1],'non-contact options come first');
});
test('a repeated frame from the model becomes one candidate',()=>{
 const segment={start:0,duration:8,key:'dup'},timestamps=[.5,1.5,2.5,3.5,4.5,5.5,6.5,7.5];
 const e={frame:7,subject:'person',action:'landing',surface:'carpet',query:'foot landing on carpeted floor',evidence:'foot on carpet',confidence:.8};
 const cues=ai.parseEvents(JSON.stringify({events:[e,{...e}]}),segment,timestamps);assert.equal(cues.length,1);assert.equal(cues[0].time,6.5);
});

test('motion mode (default) confirms with the picture motion check instead of a second model call and moves the cue',async t=>{
 const f=await fixture(t);let calls=0;const seen=[];
 const motion=async(_e,_v,time)=>{seen.push(time);return seen.length===1?{present:true,time:time+0.4,peak:19,base:6}:{present:false,time:null,peak:3,base:2};};
 const result=await ai.analyze(f.engine,f.video,{model:'qwen3-vl:2b-instruct'},new AbortController().signal,{fetcher:modelFixture(()=>calls++,'yes'),motion});
 assert.equal(result.verifyMode,'motion');assert.equal(seen.length,3);assert.equal(result.events.length,1);assert.equal(result.rejected.length,2);
 assert.ok(Math.abs(result.events[0].time-(seen[0]+0.4))<1e-6,'cue moved to the motion peak');assert.equal(result.events[0].verificationStatus,'confirmed');
});
test('label mode (opt-in) keeps detected events and attaches the frame-check result',async t=>{
 const f=await fixture(t);let calls=0;
 const result=await ai.analyze(f.engine,f.video,{...f.options,verifyMode:'label'},new AbortController().signal,{fetcher:modelFixture(()=>calls++,'no')});
 assert.equal(result.verifyMode,'label');assert.equal(result.events.length,3);assert.equal(result.rejected.length,0);
 for(const e of result.events){assert.equal(e.verificationStatus,'disputed');assert.equal(e.verified,false);assert.equal(e.approved,false);assert.match(e.verification,/^being petted/);}
 assert.throws(()=>ai.verifyMode({verifyMode:'strict'}));assert.equal(ai.verifyMode({}),'motion');
 await assert.rejects(ai.plan(f.video,{...f.options,verifyMode:'off'}));
});
