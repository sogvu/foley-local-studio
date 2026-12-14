'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {Settings,modelName}=require('../src/settings.cjs'),ai=require('../src/ai.cjs');
async function fixture(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-settings-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;}
function protection(){const secret=crypto.randomBytes(32);return {available:async()=>true,encrypt:async s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',secret,iv),data=Buffer.concat([c.update(s),c.final()]);return Buffer.concat([iv,c.getAuthTag(),data]);},decrypt:async b=>{const c=crypto.createDecipheriv('aes-256-gcm',secret,b.subarray(0,12));c.setAuthTag(b.subarray(12,28));return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString();}};}
test('Epidemic key is encrypted, masked, retained for blank input and independently deleted',async t=>{
 const dir=await fixture(t),p=protection(),s=new Settings(dir,p);await s.init();assert.equal((await s.public()).provider,'ollama');
 const key='fake-epidemic-test-secret-12345';await s.save({keys:{epidemic:key}});
 assert.ok(!(await fs.readFile(path.join(dir,'credentials.encrypted.json'),'utf8')).includes(key));assert.ok(!JSON.stringify(await s.public()).includes(key));
 const restored=new Settings(dir,p);await restored.init();await restored.save({keys:{epidemic:''}});assert.equal(await restored.getKey('epidemic'),key);
 await restored.removeKey('epidemic');await assert.rejects(restored.getKey('epidemic'));
});
test('migration removes Gemini credentials and cloud defaults without changing catalog',async t=>{
 const dir=await fixture(t),p=protection(),ep=Buffer.from(await p.encrypt('epidemic-retained-fake')).toString('base64');
 await fs.writeFile(path.join(dir,'credentials.encrypted.json'),JSON.stringify({version:1,keys:{gemini:{encrypted:'AAAA'},epidemic:{encrypted:ep,tail:'fake'}}}));
 await fs.writeFile(path.join(dir,'settings.json'),JSON.stringify({version:1,provider:'gemini',models:{gemini:'legacy',ollama:'qwen3-vl:2b'}}));await fs.writeFile(path.join(dir,'library.json'),'preserve');
 const s=new Settings(dir,p);await s.init();assert.equal(await s.getKey('epidemic'),'epidemic-retained-fake');assert.ok(!JSON.parse(await fs.readFile(path.join(dir,'credentials.encrypted.json'))).keys.gemini);
 assert.equal(s.value.models.ollama,'qwen3-vl:2b-instruct');assert.equal(await fs.readFile(path.join(dir,'library.json'),'utf8'),'preserve');
 await assert.rejects(s.save({provider:'gemini'}));await assert.rejects(s.save({keys:{gemini:'blocked'}}));
});
test('encryption unavailable never falls back to plaintext and invalid input preserves key',async t=>{
 const dir=await fixture(t),s=new Settings(dir,{available:async()=>false});await s.init();await assert.rejects(s.save({keys:{epidemic:'fake-test-secret-123456'}}));await assert.rejects(fs.access(path.join(dir,'credentials.encrypted.json')));
 const good=new Settings(dir,protection());await good.init();await good.save({keys:{epidemic:'fake-original-key-123456'}});await assert.rejects(good.save({keys:{epidemic:'short'}}));assert.equal(await good.getKey('epidemic'),'fake-original-key-123456');
});
test('local model and endpoint validation exclude cloud calls',async()=>{
 for(const name of ['../model?key=x','https://elsewhere','qwen-cloud'])assert.throws(()=>modelName(name));assert.throws(()=>modelName('abc','gemini'));
 let called=0;await ai.chat('qwen3-vl:2b-instruct',[{role:'user',content:'test'}],new AbortController().signal,async(url,init)=>{called++;assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(init.headers.Authorization,undefined);assert.equal(init.redirect,'error');return Response.json({message:{content:'{"events":[]}'}});});assert.equal(called,1);
});
test('natural event parser drops uncertain actions, animal presence, cartoons and malformed times',()=>{
 const segment={start:12,duration:6,key:'test-segment'};
 const events=ai.parseEvents(JSON.stringify({events:[{time:1,query:'cow moo',confidence:.95,visibleCause:true,kind:'vocalization',visibleVocalization:false},{time:null,query:'bad',confidence:.95,visibleCause:true},{time:2,query:'boing',confidence:.95,visibleCause:true},{time:3,query:'wooden footstep',confidence:.9,visibleCause:true,kind:'contact'},{time:4,query:'impact',confidence:.4,visibleCause:true},{time:1,query:'person holding a phone',confidence:.99,visibleCause:true,kind:'contact'},{time:1,query:'white cow holding a controller',confidence:.99,visibleCause:true,kind:'contact'}]}),segment);
 assert.equal(events.length,1);assert.equal(events[0].time,15);assert.equal(events[0].approved,false);assert.throws(()=>ai.parseEvents('null',segment));
});
test('parseEvents requires kind=contact and drops missing or wrong kind',()=>{
 const segment={start:0,duration:10,key:'kind-test'};
 const withContact=ai.parseEvents(JSON.stringify({events:[{time:1,query:'footstep',confidence:.9,visibleCause:true,kind:'contact'}]}),segment);
 assert.equal(withContact.length,1);
 const missingKind=ai.parseEvents(JSON.stringify({events:[{time:1,query:'footstep',confidence:.9,visibleCause:true}]}),segment);
 assert.equal(missingKind.length,0);
 const wrongKind=ai.parseEvents(JSON.stringify({events:[{time:1,query:'footstep',confidence:.9,visibleCause:true,kind:'vocalization'}]}),segment);
 assert.equal(wrongKind.length,0);
 const emptyKind=ai.parseEvents(JSON.stringify({events:[{time:1,query:'footstep',confidence:.9,visibleCause:true,kind:''}]}),segment);
 assert.equal(emptyKind.length,0);
});
test('parseEvents accepts expanded contact verb whitelist',()=>{
 const segment={start:0,duration:10,key:'verb-test'};
 const verbs=['slap','slapping','bang','banging','thump','thumping','clunk','clunking','bump','bumping','pat','patting','grind','grinding','crush','crushing','pop','popping','clang','clanging','ding','dinging'];
 for(const verb of verbs){
   const events=ai.parseEvents(JSON.stringify({events:[{time:1,query:verb,confidence:.9,visibleCause:true,kind:'contact'}]}),segment);
   assert.equal(events.length,1,`verb "${verb}" should be accepted`);
 }
 const rejected=['whoosh','swish','ambience','atmosphere','wind','boing','bonk'];
 for(const verb of rejected){
   const events=ai.parseEvents(JSON.stringify({events:[{time:1,query:verb,confidence:.9,visibleCause:true,kind:'contact'}]}),segment);
   assert.equal(events.length,0,`verb "${verb}" should be rejected`);
 }
});
test('HTTP failures do not retry and partial local inference is cacheable',async t=>{
 const dir=await fixture(t),video={cache:dir,key:'v',duration:24,path:'test'},engine={dataDir:dir,ffmpeg:'mock',cancelled:false,progress(){},run:async(_bin,args)=>{if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),'fake-image');return{};}};
 let calls=0;const options={model:'qwen3-vl:2b-instruct'};
 const result=await ai.analyze(engine,video,options,new AbortController().signal,{fetcher:async()=>{if(++calls===2)return new Response('{}',{status:503});return Response.json({message:{content:'{"events":[]}'}});}});
 assert.equal(result.partial,true);assert.equal(calls,2);assert.equal((await ai.plan(video,options)).segments.filter(s=>s.cached!==null).length,1);assert.equal(result.usage.requests,0);
});

test('media sampling clamps to final frame and regenerates invalid image cache',async t=>{
 const dir=await fixture(t),seen=[],engine={ffmpeg:'mock',run:async(_bin,args)=>{seen.push(args);const bytes=Buffer.alloc(120);bytes.writeUInt16BE(0xffd8);if(args.at(-1)!=='-')await fs.writeFile(args.at(-1),bytes);return{};}};
 const segment={start:360,duration:.25,key:'last'},video={cache:dir,duration:360.25,fps:4,path:'fixture'};
 await fs.writeFile(path.join(dir,'local-frame-360000.jpg'),'');
 const media=await ai.prepareMedia(engine,video,segment);assert.equal(media.images.length,1);assert.ok(seen.filter(a=>a.includes('-ss')).every(a=>Number(a[a.indexOf('-ss')+1])<=360));assert.ok(seen.every(a=>a.includes('yuvj420p')));
 const count=seen.length;await ai.prepareMedia(engine,video,segment);assert.equal(seen.length,count);
});

test('verification mode is a saved setting: motion by default, other modes only as an explicit choice, anything else rejected',async t=>{
 const fsp=require('node:fs/promises'),pth=require('node:path');
 const dir=await fixture(t),s=new Settings(dir,protection());await s.init();assert.equal((await s.public()).verifyMode,'motion');
 // Earlier defaults stored without an explicit choice ('label', 'gate') move to motion.
 for(const old of ['label','gate']){await fsp.writeFile(pth.join(dir,'settings.json'),JSON.stringify({version:1,verifyMode:old}));const o=new Settings(dir,protection());await o.init();assert.equal(o.value.verifyMode,'motion');}
 await s.save({verifyMode:'label'});const chosen=new Settings(dir,protection());await chosen.init();assert.equal(chosen.value.verifyMode,'label');
 await s.save({verifyMode:'gate'});const again=new Settings(dir,protection());await again.init();assert.equal(again.value.verifyMode,'gate');
 await assert.rejects(again.save({verifyMode:'off'}));assert.equal(again.value.verifyMode,'gate');
});

test('a stored key that no longer decrypts is reported as unusable without exposing it', async () => {
  const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
  const { Settings, UNUSABLE_KEY } = require('../src/settings.cjs');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-broken-key-'));
  try {
    const good = { available: async () => true, encrypt: async key => Buffer.from('enc:' + key), decrypt: async bytes => { const s = Buffer.from(bytes).toString(); if (!s.startsWith('enc:')) throw Error('bad'); return s.slice(4); } };
    const settings = new Settings(dir, good); await settings.init();
    await settings.save({ keys: { epidemic: 'fixture-key-0123456789abcdef' } });
    assert.equal((await settings.public()).keys.epidemic.usable, true);
    const other = new Settings(dir, { ...good, decrypt: async () => { throw Error('wrong account'); } }); await other.init();
    const pub = await other.public();
    assert.equal(pub.keys.epidemic.saved, true); assert.equal(pub.keys.epidemic.usable, false);
    assert.ok(!JSON.stringify(pub).includes('fixture-key-0123456789abcdef'));
    await assert.rejects(other.getKey('epidemic'), error => error.message === UNUSABLE_KEY);
    const cleared = await other.removeKey('epidemic'); assert.equal(cleared.keys.epidemic.saved, false); assert.equal(cleared.keys.epidemic.usable, null);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
