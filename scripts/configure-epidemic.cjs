'use strict';
if(process.env.FOLEY_CONFIGURE_EPIDEMIC!=='1')throw Error('Set FOLEY_CONFIGURE_EPIDEMIC=1 for key import over stdin.');
const {app,safeStorage}=require('electron'),fs=require('node:fs/promises'),path=require('node:path');
const {Settings,windowsProtection}=require('../src/settings.cjs');const dir=path.join(process.env.LOCALAPPDATA,'FoleyLocalStudio');
app.setPath('userData',path.join(dir,'runtime'));
const input = new Promise((resolve, reject) => {
  let line = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    line += chunk;
    if (line.length > 2000) { reject(Error('Input too long')); return; }
    if (line.includes('\n')) {
      try { resolve(JSON.parse(line.split('\n')[0])); }
      catch { reject(Error('Invalid input')); }
    }
  });
  process.stdin.on('error', () => reject(Error('No secure input')));
});
app.whenReady().then(async()=>{
  const settings=new Settings(dir,windowsProtection(safeStorage));await settings.init();const raw=await input;
  await settings.save({keys:{epidemic:raw.key}});raw.key='';const key=await settings.getKey('epidemic');
  const checks=[];let kind='unknown';
  const rest=await fetch('https://api.epidemicsound.com/v0/sound-effects/categories?type=featured',{headers:{Authorization:'Bearer '+key,'x-partner-user-id':'foley-local-owner'},redirect:'error',signal:AbortSignal.timeout(20000)});
  let restBody=null;try{restBody=await rest.json();}catch{}
  checks.push({target:'developer-api',status:rest.status,topLevelFields:rest.ok?Object.keys(restBody||{}):[]});
  if(rest.ok)kind='api';
  else if([401,403].includes(rest.status)){
    const response=await fetch('https://www.epidemicsound.com/a/mcp-service/mcp',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},redirect:'error',signal:AbortSignal.timeout(20000),body:JSON.stringify({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'FoleyLocalStudio',version:'0.4.0'}}})});
    const session=response.headers.get('mcp-session-id');const body=await response.text();checks.push({target:'mcp',status:response.status,session:!!session,protocolResponse:/protocolVersion/.test(body)});if(response.ok&&/protocolVersion/.test(body))kind='mcp';
  }
  const report={keySavedEncrypted:true,kind,checks,searchPerformed:false,audioDownloaded:false};const file=path.resolve(__dirname,'..','test-output','epidemic-connection.json');await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));app.exit(0);
}).catch(error=>{console.error(error.name==='TimeoutError'?'Epidemic connection timed out.':error.message);app.exit(1);});
