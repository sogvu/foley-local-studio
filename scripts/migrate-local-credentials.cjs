'use strict';
const {app,safeStorage}=require('electron'),fs=require('node:fs/promises'),path=require('node:path');
const {Settings,windowsProtection}=require('../src/settings.cjs');
const dir=path.join(process.env.LOCALAPPDATA,'FoleyLocalStudio');app.setPath('userData',path.join(dir,'runtime'));
let raw='';const input=Promise.resolve({key:process.env.FOLEY_EPIDEMIC_KEY});delete process.env.FOLEY_EPIDEMIC_KEY;
app.whenReady().then(async()=>{
 if(process.env.FOLEY_CONFIGURE_LOCAL_EP!=='1')throw Error('Use the credential wrapper');
 const settings=new Settings(dir,windowsProtection(safeStorage));await settings.init();
 await settings.removeKey('gemini');
 const value=await input;await settings.save({provider:'ollama',models:{ollama:'qwen3-vl:2b'},keys:{epidemic:value.key}});value.key='';raw='';
 const key=await settings.getKey('epidemic');
 const response=await fetch('https://api.epidemicsound.com/v0/sound-effects/search?term=natural%20footsteps%20on%20wooden%20floor&limit=3&sort=best-match&order=desc',{headers:{Authorization:'Bearer '+key,'x-partner-user-id':'foley-local-owner'},redirect:'error',signal:AbortSignal.timeout(20000)});
 let body={};if(response.ok)body=await response.json();
 const report={geminiKeyRemoved:!settings.keys.gemini,epidemicKeySavedEncrypted:!!settings.keys.epidemic,provider:settings.value.provider,httpStatus:response.status,searchResults:response.ok?(body.soundEffects||[]).map(x=>({id:x.id,title:x.title,length:x.length})):[],downloadPerformed:false};
 const file=path.join(__dirname,'../test-output/epidemic-live-check.json');await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));app.exit(0);
}).catch(e=>{console.error(e.name==='TimeoutError'?'Connection timed out':e.message);app.exit(1);});
