'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Engine}=require('../src/core.cjs'),{PreviewCache}=require('../src/preview.cjs'),auto=require('../src/autosound.cjs');
async function main(){
 const root=path.resolve(__dirname,'..','test-output','live-preview'),engine=new Engine({dataDir:path.join(root,'data'),...require('../src/binaries.cjs').paths()});await engine.init();await fs.mkdir(root,{recursive:true});
 const videoPath=path.join(root,'full-clip-360s.mp4'),source=path.join(root,'sine-90s.wav');
 await engine.run(engine.ffmpeg,['-v','error','-f','lavfi','-i','color=c=teal:size=160x90:rate=4:duration=360.25','-an','-c:v','libx264','-preset','ultrafast','-threads','2','-y',videoPath]);
 await engine.run(engine.ffmpeg,['-v','error','-f','lavfi','-i','sine=frequency=719:duration=90:sample_rate=48000','-ac','2','-c:a','pcm_s16le','-y',source]);
 const hash=async file=>crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'),before=await hash(source);
 const asset={id:'long-tone',path:source,name:'impact-natural.wav',relative:'impact-natural.wav',duration:90,size:(await fs.stat(source)).size};
 const worker=new Engine({dataDir:engine.dataDir,...require('../src/binaries.cjs').paths()}),cache=new PreviewCache(worker,()=>[asset]),video=await engine.video(videoPath);
 const chunk=await cache.chunk(video,{id:'long-event',sfxId:asset.id,time:330,trimIn:50,duration:30,gainDb:-9},1);
 const meta=await engine.probe(chunk.path);assert.equal(meta.duration,12);assert.equal(meta.sampleRate,48000);assert.equal(meta.channels,2);
 const raw=path.join(root,'after-60.f32');await engine.run(engine.ffmpeg,['-v','error','-i',chunk.path,'-f','f32le','-ac','1','-y',raw]);const b=await fs.readFile(raw);let power=0;for(let i=0;i<b.length;i+=4)power+=b.readFloatLE(i)**2;const rms=Math.sqrt(power/(b.length/4));assert.ok(rms>.03);
 assert.equal(await hash(source),before);
 // Exercise the actual FFmpeg preparation path for a clip longer than 300s, with mocked model decisions.
 const short=path.join(root,'impact.wav');await engine.run(engine.ffmpeg,['-v','error','-i',source,'-t','1','-c:a','pcm_s16le','-y',short]);
 engine.library=[{...asset,id:'hit',path:short,name:'impact.wav',relative:'impact.wav',duration:1,size:(await fs.stat(short)).size}];
 let calls=0;const fetcher=async(_url,init)=>{calls++;const m=JSON.parse(init.body).messages[0];return Response.json({message:{content:JSON.stringify(m.images?{events:[{time:.1,query:'impact',layer:'foley',confidence:.9,visibleCause:true,kind:'contact'}]}:{assetId:'hit',confidence:.9,trimIn:0,duration:.1,reason:'Synthetic fixture'})}});};
 const options={provider:'ollama',model:'qwen3-vl:2b-instruct',sfxSource:'local',useCache:true};
 const first=await auto.analyze(engine,video,options,new AbortController().signal,{key:'fake-only',fetcher});assert.equal(first.partial,false,first.warning);assert.ok(first.events.some(e=>e.time>360));
 const callCount=calls,second=await auto.analyze(engine,video,options,new AbortController().signal,{key:'fake-only',fetcher});assert.equal(calls,callCount);assert.equal(second.usage.requests,0);
 const result={ok:true,sourceDuration:video.duration,matched:first.matched,lastMarker:first.events.at(-1).time,requests:first.usage.requests,repeatRequests:second.usage.requests,previewTrimStartsAt:62,previewDuration:meta.duration,previewRms:rms,sourceUnchanged:true,mockedProvider:true,liveApiVerified:false};
 await fs.writeFile(path.join(root,'verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
