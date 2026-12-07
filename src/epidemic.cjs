'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const ENDPOINT='https://www.epidemicsound.com/a/mcp-service/mcp';
function failure(status){const messages={401:'Key Epidemic chưa được chấp nhận. Dùng key từ Account → API keys cho MCP cá nhân.',403:'Tài khoản Epidemic chưa có quyền cho thao tác này.',402:'Tài khoản Epidemic đã hết hạn mức.',429:'Epidemic đang giới hạn lượt gọi. Thử lại sau.'};const e=Error(messages[status]||'Epidemic tạm thời không phục vụ. Kết quả đã xong được giữ.');e.httpStatus=status;return e;}
function parseRpc(text){if(text.length>8*1024*1024)throw Error('Phản hồi Epidemic quá lớn.');if(text.trim().startsWith('{'))return JSON.parse(text);for(const block of text.split(/\r?\n\r?\n/)){const data=block.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n');if(data){try{const value=JSON.parse(data);if(value.result||value.error)return value;}catch{}}}throw Error('Phản hồi MCP không hợp lệ.');}
function unwrap(result){if(result?.isError)throw Error('Epidemic từ chối thao tác. Kiểm tra gói tài khoản và hạn mức; không tự thử lại.');if(result?.structuredContent)return result.structuredContent;const text=(result?.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');try{return JSON.parse(text);}catch{throw Error('Nội dung trả về của Epidemic không đúng định dạng.');}}
function walk(value,predicate,depth=0,out=[]){if(depth>12||!value||typeof value!=='object')return out;if(predicate(value))out.push(value);for(const child of Object.values(value))if(child&&typeof child==='object')walk(child,predicate,depth+1,out);return out;}
function soundEffects(data){return [...new Map(walk(data,v=>typeof v.id==='string'&&typeof v.title==='string'&&v.audioFile).map(v=>[v.id,{id:v.id,title:v.title,duration:Number(v.audioFile.durationInMilliseconds)/1000,tags:(v.tags||[]).map(t=>t.displayName||t.slug).filter(Boolean)}])).values()].filter(x=>Number.isFinite(x.duration)&&x.duration>0);}
function safeAssetUrl(raw){const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||!(url.hostname==='epidemicsound.com'||url.hostname.endsWith('.epidemicsound.com')))throw Error('Địa chỉ tải âm không thuộc CDN Epidemic được hỗ trợ.');return url.href;}
class EpidemicClient {
 constructor(key,{fetcher=fetch,signal}={}){if(typeof key!=='string'||key.length<16)throw Error('Chưa có key Epidemic hợp lệ.');this.key=key;this.fetcher=fetcher;this.signal=signal;this.session='';this.nextId=0;this.connected=false;}
 async rpc(method,params={},notification=false){
  const headers={Authorization:'Bearer '+this.key,'Content-Type':'application/json',Accept:'application/json, text/event-stream'};if(this.session)headers['Mcp-Session-Id']=this.session;
  let response;try{response=await this.fetcher(ENDPOINT,{method:'POST',headers,redirect:'error',signal:AbortSignal.any([...(this.signal?[this.signal]:[]),AbortSignal.timeout(45000)]),body:JSON.stringify({jsonrpc:'2.0',...(notification?{}:{id:this.nextId++}),method,params})});}catch{if(this.signal?.aborted)throw Error('Đã hủy kết nối Epidemic.');throw Error('Không kết nối được Epidemic. Không tự thử lại.');}
  if(!response.ok)throw failure(response.status);this.session=response.headers.get('mcp-session-id')||this.session;
  const text=await response.text();if(notification&&!text)return null;
  const body=parseRpc(text);if(body.error)throw Error('Epidemic từ chối yêu cầu MCP. Kiểm tra tài khoản; không tự thử lại.');return body.result;
 }
 async connect(){if(this.connected)return;await this.rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'FoleyLocalStudio',version:'0.4.0'}});await this.rpc('notifications/initialized',{},true);const listed=await this.rpc('tools/list');const names=(listed.tools||[]).map(t=>t.name);if(!names.includes('SearchSoundEffects')||!names.includes('DownloadSoundEffect'))throw Error('Kết nối Epidemic thiếu công cụ tìm/tải SFX.');this.connected=true;}
 async search(term){if(typeof term!=='string'||!term.trim()||term.length>500)throw Error('Mô tả âm cần từ 1–500 ký tự.');await this.connect();const data=unwrap(await this.rpc('tools/call',{name:'SearchSoundEffects',arguments:{query:{term:term.trim()},filter:{duration:{max:30000}},sort:{by:'RELEVANCE',order:'DESCENDING'},first:6}}));return soundEffects(data);}
 async downloadUrl(id){if(!/^[a-zA-Z0-9-]{1,100}$/.test(id))throw Error('ID SFX không hợp lệ.');await this.connect();const data=unwrap(await this.rpc('tools/call',{name:'DownloadSoundEffect',arguments:{id,options:{fileType:'WAV',bundle:false}}}));const found=walk(data,x=>typeof x.assetUrl==='string')[0];if(!found)throw Error('Epidemic chưa trả quyền tải file. Không dùng bản preview thay thế.');return safeAssetUrl(found.assetUrl);}
 async download(candidate,engine){
  const directory=path.join(engine.dataDir,'epidemic-sfx');await fs.mkdir(directory,{recursive:true});
  const file=path.join(directory,'epidemic-'+candidate.id+'.wav');
  const old=engine.library.find(a=>a.source==='epidemic'&&a.epidemicId===candidate.id);
  if(old){try{await fs.access(old.path);return {asset:old,reused:true};}catch{}}
  const url=await this.downloadUrl(candidate.id);let response;
  try{response=await this.fetcher(url,{redirect:'error',signal:AbortSignal.any([...(this.signal?[this.signal]:[]),AbortSignal.timeout(120000)])});}catch{throw Error('Không tải được file Epidemic. Không tự tải lại.');}
  if(!response.ok)throw failure(response.status);if(Number(response.headers.get('content-length'))>64*1024*1024)throw Error('SFX vượt giới hạn tải 64 MB.');
  const temporary=file+'.'+crypto.randomUUID()+'.part';let size=0,handle;
  try{handle=await fs.open(temporary,'wx');for await(const part of response.body){size+=part.length;if(size>64*1024*1024)throw Error('SFX vượt giới hạn tải 64 MB.');await handle.write(part);}await handle.close();handle=null;const meta=await engine.probe(temporary);if(!meta.hasAudio||meta.duration>31)throw Error('File Epidemic không phải SFX ngắn hợp lệ.');await fs.rename(temporary,file);
   const asset={id:'epidemic-'+candidate.id,epidemicId:candidate.id,path:file,name:candidate.title,relative:candidate.title,root:'',duration:meta.duration,size,mtimeMs:(await fs.stat(file)).mtimeMs,tags:candidate.tags.join(', '),source:'epidemic',acquiredAt:new Date().toISOString(),acquisition:'MCP DownloadSoundEffect',reviewRequired:true};
   const before=[...engine.library];engine.library=engine.library.filter(a=>a.id!==asset.id);engine.library.push(asset);try{await engine.saveLibrary();}catch(e){engine.library=before;throw e;}return {asset,reused:false};
  }finally{if(handle)await handle.close().catch(()=>{});await fs.rm(temporary,{force:true}).catch(()=>{});}
 }
}
module.exports={EpidemicClient,parseRpc,unwrap,soundEffects,safeAssetUrl};
