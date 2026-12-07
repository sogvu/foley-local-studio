'use strict';
const {app,safeStorage}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {Settings,windowsProtection}=require('../src/settings.cjs'),{Engine}=require('../src/core.cjs'),{EpidemicClient}=require('../src/epidemic.cjs'),vision=require('../src/ai.cjs');
const data=path.join(process.env.LOCALAPPDATA,'FoleyLocalStudio');app.setPath('userData',path.join(data,'runtime'));
app.whenReady().then(async()=>{
 const settings=new Settings(data,windowsProtection(safeStorage));await settings.init();const engine=new Engine({dataDir:path.join(os.tmpdir(),'Foley-local-040-live'),...require('../src/binaries.cjs').paths()});await engine.init();
 const client=new EpidemicClient(await settings.getKey('epidemic'));const report={geminiKeyRemoved:!settings.keys.gemini,epidemicAuthenticated:false,searchResults:0,downloadVerified:false,localModelVerified:false};
 try{const items=await client.search('natural footsteps on wooden floor');report.epidemicAuthenticated=true;report.searchResults=items.length;report.sampleTitles=items.slice(0,3).map(x=>x.title);if(items.length){const candidate=items.find(x=>x.duration<=10)||items[0];const downloaded=await client.download(candidate,engine);report.downloadVerified=true;report.downloadedTitle=downloaded.asset.name;report.downloadedDuration=downloaded.asset.duration;report.reused=downloaded.reused;}}catch(e){report.epidemicError=e.message;report.epidemicStatus=e.httpStatus||null;}
 console.log(JSON.stringify({phase:'epidemic',...report}));
 const sourceRoot=process.env.FOLEY_SOURCE_ROOT;
 try{const saved=JSON.parse(await fs.readFile(path.join(sourceRoot,'artifacts/real-video-test-2026-12-04/AI-tu-dong/draft.foley.json'),'utf8'));const video=await engine.video(saved.videoPath);const start=Date.now();const result=await vision.analyze(engine,video,{provider:'ollama',model:'qwen3-vl:2b-instruct',start:0,end:Math.min(6,video.duration),useCache:false},new AbortController().signal);report.localModelVerified=true;report.localSeconds=(Date.now()-start)/1000;report.detectedEvents=result.events.map(x=>({time:x.time,query:x.query,reason:x.reason}));report.testedVideoSeconds=Math.min(6,video.duration);}catch(e){report.localError=e.message;}
 await fs.writeFile(path.join(__dirname,'../test-output/local-epidemic-live-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));app.exit(0);
}).catch(e=>{console.error(e.message);app.exit(1);});
