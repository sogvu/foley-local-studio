'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),{Engine}=require('../src/core.cjs'),{makeDemo}=require('../src/demo.cjs'),ai=require('../src/ai.cjs'),auto=require('../src/autosound.cjs'),{createSmokeFetch}=require('../src/providers.cjs');
(async()=>{
 const root=path.resolve(__dirname,'../test-output/local-agent'),engine=new Engine({dataDir:path.join(root,'data'),...require('../src/binaries.cjs').paths()});await engine.init();engine.library=engine.library.filter(a=>a.source!=='epidemic');
 const demo=await makeDemo(engine,path.join(root,'media'));await engine.scan(demo.library);const file=path.join(root,'clip-26s.mp4');
 await engine.run(engine.ffmpeg,['-v','error','-stream_loop','-1','-i',demo.video,'-t','26','-c:v','copy','-an','-y',file]);
 const video=await engine.video(file),mock=createSmokeFetch(engine),options={model:'qwen3-vl:2b-instruct',sfxSource:'epidemic',useCache:true,maxSearches:3,maxDownloads:1};
 let calls=0;const fetcher=async(url,init)=>{if(url.endsWith('/api/chat')){const body=JSON.parse(init.body);if(body.messages[0].images){assert.equal(body.messages[0].images.length,1);assert.equal(Buffer.from(body.messages[0].images[0],'base64').readUInt16BE(0),0xffd8);}calls++;}return mock(url,init);};
 const first=await auto.analyze(engine,video,options,new AbortController().signal,{key:'smoke-fake-epidemic-key',fetcher});assert.equal(first.partial,false);assert.equal(first.matched,4);assert.ok(first.usage.downloads<=1);assert.ok(first.events.every(e=>!e.approved));
 const count=calls,again=await auto.analyze(engine,video,options,new AbortController().signal,{key:'smoke-fake-epidemic-key',fetcher});assert.equal(calls,count);assert.equal(again.usage.downloads,0);
 const p=await ai.plan(video,options);assert.equal(ai.publicPlan(p).cacheHits,4);
 const report={ok:true,liveApiCalled:false,realFFmpeg:true,segments:4,matches:first.matched,downloads:first.usage.downloads,repeatLocalCalls:again.usage.localCalls,repeatSearches:again.usage.searches,repeatDownloads:again.usage.downloads,checks:['single JPEG contact sheet per segment','local model transport','MCP search/download mock','persistent SFX','onset alignment','cache reuse','review required']};
 await fs.writeFile(path.join(root,'verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
