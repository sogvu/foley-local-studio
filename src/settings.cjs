'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const MAX_API_REQUESTS=10000;
const UNUSABLE_KEY='Key đã lưu không giải mã được trên tài khoản Windows này — hãy xóa và nhập lại trong Cài đặt.';
const gemini=require('./gemini.cjs');
const KEY_PROVIDERS=['epidemic','gemini'];
const DEFAULTS=Object.freeze({provider:'ollama',visionProvider:'ollama',models:{ollama:'qwen3-vl:2b-instruct',embedding:'nomic-embed-text',gemini:gemini.DEFAULT_MODEL,geminiFallback:gemini.DEFAULT_FALLBACK},...Object.fromEntries(Object.entries(gemini.LIMITS).map(([k,v])=>[k,v.def])),maxRequests:5,useCache:true,verifyMode:'motion',sfxSource:'epidemic',sfxStyle:'cartoon',maxSearches:10,maxDownloads:5,loudnessTarget:-23,audioFeaturesVersion:'v1',materialFadeProfiles:{wood:{attackMs:5,decayMs:40,curve:'equal-power'},metal:{attackMs:15,decayMs:80,curve:'equal-power'},stone:{attackMs:10,decayMs:60,curve:'equal-power'},glass:{attackMs:5,decayMs:30,curve:'equal-power'},cloth:{attackMs:20,decayMs:100,curve:'equal-power'},water:{attackMs:30,decayMs:150,curve:'equal-power'},flesh:{attackMs:10,decayMs:50,curve:'equal-power'},generic:{attackMs:10,decayMs:50,curve:'equal-power'}}});
function modelName(value,provider='ollama'){if(provider!=='ollama')throw Error('Ứng dụng chỉ dùng AI local.');const model=String(value||'').trim();if(!/^[a-zA-Z0-9][a-zA-Z0-9._:\/-]{0,149}$/.test(model)||/cloud|:\/\/|\.\./i.test(model))throw Error('Chọn model local hợp lệ, không dùng model cloud.');return model;}
async function atomicJson(file,value){await fs.mkdir(path.dirname(file),{recursive:true});const temp=file+'.'+crypto.randomUUID()+'.tmp';try{await fs.writeFile(temp,JSON.stringify(value,null,2),{mode:0o600});await require('./utils.cjs').replaceFile(temp,file);}finally{await fs.rm(temp,{force:true}).catch(()=>{});}}
function limitOk(value,l){return typeof value==='number'&&Number.isFinite(value)&&(!l.integer||Number.isInteger(value))&&value>=l.min&&value<=l.max;}
class Settings {
 constructor(dataDir,protection){this.dataDir=dataDir;this.protection=protection;this.value=structuredClone(DEFAULTS);this.keys={};}
 async init(){
  let migrated=false,legacy=false;
  try{const raw=JSON.parse(await fs.readFile(path.join(this.dataDir,'settings.json'),'utf8'));if(raw.version!==1)throw Error('Sai phiên bản cài đặt.');
   if(raw.models?.ollama)this.value.models.ollama=modelName(raw.models.ollama==='qwen3-vl:2b'?'qwen3-vl:2b-instruct':raw.models.ollama);
   if(raw.models?.embedding)this.value.models.embedding=String(raw.models.embedding).trim();
   for(const name of ['maxRequests','maxSearches','maxDownloads'])if(Number.isInteger(raw[name])&&raw[name]>=1&&raw[name]<=(name==='maxRequests'?10000:1000))this.value[name]=raw[name];
   if(['local','epidemic','combined'].includes(raw.sfxSource))this.value.sfxSource=raw.sfxSource;
   if(['cartoon','natural'].includes(raw.sfxStyle))this.value.sfxStyle=raw.sfxStyle;
   if(['ollama','gemini'].includes(raw.visionProvider))this.value.visionProvider=raw.visionProvider;
   try{if(raw.models?.gemini&&raw.visionProvider)this.value.models.gemini=gemini.geminiModelName(raw.models.gemini);}catch{}
   if(raw.models?.geminiFallback==='')this.value.models.geminiFallback='';else try{if(raw.models?.geminiFallback)this.value.models.geminiFallback=gemini.geminiModelName(raw.models.geminiFallback);}catch{}
   for(const [name,l] of Object.entries(gemini.LIMITS))if(limitOk(raw[name],l))this.value[name]=raw[name];
   // Since 0.6.0-preview.3 the default only keeps cues the frame check confirmed. An old stored 'label' was the
   // previous default, not a choice: only an explicit choice (saved from 0.6.0-preview.3 on) keeps 'label'.
   // Default is 'motion' since 0.6.0-preview.6; a stored mode is kept only when the Editor chose it explicitly.
   if(['motion','gate','label'].includes(raw.verifyMode)&&raw.verifyModeExplicit===true){this.value.verifyMode=raw.verifyMode;if(raw.verifyModeExplicit===true)this.value.verifyModeExplicit=true;}
   if(raw.loudnessTarget!==undefined&&Number.isInteger(raw.loudnessTarget)&&raw.loudnessTarget>=-31&&raw.loudnessTarget<=-16)this.value.loudnessTarget=raw.loudnessTarget;
   if(raw.audioFeaturesVersion!==undefined&&typeof raw.audioFeaturesVersion==='string')this.value.audioFeaturesVersion=raw.audioFeaturesVersion;
   if(raw.materialFadeProfiles!==undefined&&typeof raw.materialFadeProfiles==='object')this.value.materialFadeProfiles={...this.value.materialFadeProfiles,...raw.materialFadeProfiles};
   this.value.useCache=raw.useCache!==false;legacy=!raw.visionProvider;migrated=raw.provider!=='ollama'||!!raw.models?.gemini&&!raw.visionProvider||raw.models?.ollama==='qwen3-vl:2b';
  }catch(e){if(e.code!=='ENOENT')throw Error('Không đọc được settings.json; dữ liệu cũ được giữ.');}
  try{const raw=JSON.parse(await fs.readFile(path.join(this.dataDir,'credentials.encrypted.json'),'utf8'));if(raw.version!==1||!raw.keys||typeof raw.keys!=='object')throw Error('Sai định dạng khóa.');
   // A Gemini key from the removed cloud era (before visionProvider existed) is dropped once; the Editor enters a new one.
   this.keys=raw.keys;if(legacy&&this.keys.gemini){delete this.keys.gemini;await atomicJson(path.join(this.dataDir,'credentials.encrypted.json'),{version:1,keys:this.keys});}
   for(const entry of Object.values(this.keys))if(typeof entry.encrypted!=='string'||entry.encrypted.length>20000||!/^[a-zA-Z0-9+/=]+$/.test(entry.encrypted))throw Error('Khóa mã hóa không hợp lệ.');
  }catch(e){if(e.code!=='ENOENT')throw Error('Không đọc được kho khóa; không ghi đè khóa cũ.');}
  if(migrated)await atomicJson(path.join(this.dataDir,'settings.json'),{version:1,...this.value});
 }
 async public(){return {...structuredClone(this.value),encryptionAvailable:await this.protection.available(),keys:Object.fromEntries(await Promise.all(KEY_PROVIDERS.map(async p=>[p,{saved:!!this.keys[p],usable:await this.keyUsable(p),mask:this.keys[p]?'••••••••'+String(this.keys[p].tail||'').slice(-4):''}])))};}
 // Whether the stored key still decrypts on this Windows account. The result is cached per ciphertext and
 // the decrypted value is dropped at once; null means there is no key or encryption is unavailable.
 async keyUsable(provider){const entry=this.keys[provider];if(!entry)return null;this.usableCache||={};if(this.usableCache[entry.encrypted]!==undefined)return this.usableCache[entry.encrypted];if(!await this.protection.available())return null;let ok;try{const key=await this.protection.decrypt(Buffer.from(entry.encrypted,'base64'));ok=typeof key==='string'&&key.length>0;}catch{ok=false;}this.usableCache[entry.encrypted]=ok;return ok;}
 async save(input){
  if(!input||typeof input!=='object')throw Error('Cài đặt không hợp lệ.');if(input.provider&&input.provider!=='ollama')throw Error('Đã bỏ API AI cloud; dùng Ollama local.');
  if(input.keys&&Object.keys(input.keys).some(k=>!KEY_PROVIDERS.includes(k)))throw Error('Chỉ nhập key Epidemic Sound hoặc Gemini.');
  const next=structuredClone(this.value),keys=structuredClone(this.keys);
  if(input.models?.ollama!==undefined)next.models.ollama=modelName(input.models.ollama);
  if(input.models?.embedding!==undefined)next.models.embedding=String(input.models.embedding).trim();
  for(const name of ['maxRequests','maxSearches','maxDownloads'])if(input[name]!==undefined){const max=name==='maxRequests'?10000:1000;if(!Number.isInteger(input[name])||input[name]<1||input[name]>max)throw Error('Giới hạn '+name+' phải từ 1 đến '+max);next[name]=input[name];}
  if(input.sfxStyle!==undefined){if(!['cartoon','natural'].includes(input.sfxStyle))throw Error('Phong cách âm phải là "cartoon" hoặc "natural".');next.sfxStyle=input.sfxStyle;}
  if(input.sfxSource!==undefined){if(!['local','epidemic','combined'].includes(input.sfxSource))throw Error('Nguồn SFX không hợp lệ.');next.sfxSource=input.sfxSource;}
  if(input.loudnessTarget!==undefined){if(!Number.isInteger(input.loudnessTarget)||input.loudnessTarget<-31||input.loudnessTarget>-16)throw Error('Mục tiêu loudness phải từ -31 đến -16 LUFS.');next.loudnessTarget=input.loudnessTarget;}
  if(input.audioFeaturesVersion!==undefined){if(typeof input.audioFeaturesVersion!=='string')throw Error('Phiên bản audio features phải là chuỗi.');next.audioFeaturesVersion=input.audioFeaturesVersion;}
  if(input.materialFadeProfiles!==undefined){if(typeof input.materialFadeProfiles!=='object')throw Error('Material fade profiles phải là object.');next.materialFadeProfiles={...next.materialFadeProfiles,...input.materialFadeProfiles};}
  if(input.verifyMode!==undefined){if(!['motion','label','gate'].includes(input.verifyMode))throw Error('Chế độ xác minh phải là motion, label hoặc gate.');next.verifyMode=input.verifyMode;next.verifyModeExplicit=true;}
  if(input.useCache!==undefined)next.useCache=input.useCache===true;
  if(input.visionProvider!==undefined){if(!['ollama','gemini'].includes(input.visionProvider))throw Error('AI xem video phải là Ollama hoặc Gemini.');next.visionProvider=input.visionProvider;}
  if(input.models?.gemini!==undefined)next.models.gemini=gemini.geminiModelName(input.models.gemini);
  if(input.models?.geminiFallback!==undefined)next.models.geminiFallback=String(input.models.geminiFallback).trim()===''?'':gemini.geminiModelName(input.models.geminiFallback);
  for(const [name,l] of Object.entries(gemini.LIMITS))if(input[name]!==undefined){if(!limitOk(input[name],l))throw Error('Giới hạn '+name+' phải từ '+l.min+' đến '+l.max+'.');next[name]=input[name];}
  let keysChanged=false;
  for(const provider of KEY_PROVIDERS){const raw=input.keys?.[provider];if(raw===undefined||raw==='')continue;const name=provider==='gemini'?'Gemini':'Epidemic';if(typeof raw!=='string'||raw.trim().length<16||raw.trim().length>512||/\s/.test(raw.trim()))throw Error('Key '+name+' không hợp lệ.');if(!await this.protection.available())throw Error('Mã hóa Windows chưa sẵn sàng.');const encrypted=await this.protection.encrypt(raw.trim());keys[provider]={encrypted:Buffer.from(encrypted).toString('base64'),tail:raw.trim().slice(-4)};keysChanged=true;}
  if(keysChanged){await atomicJson(path.join(this.dataDir,'credentials.encrypted.json'),{version:1,keys});this.keys=keys;}
 await atomicJson(path.join(this.dataDir,'settings.json'),{version:1,...next});this.value=next;return this.public();
 }
 async getKey(provider){if(!KEY_PROVIDERS.includes(provider))throw Error('Loại khóa không hợp lệ.');const entry=this.keys[provider];if(!entry)throw Error(provider==='gemini'?'Chưa có key Gemini. Mở Cài đặt để nhập.':'Chưa có key Epidemic.');if(!await this.protection.available())throw Error('Mã hóa Windows chưa sẵn sàng.');try{return await this.protection.decrypt(Buffer.from(entry.encrypted,'base64'));}catch{(this.usableCache||={})[entry.encrypted]=false;throw Error(UNUSABLE_KEY);}}
 async removeKey(provider){if(!KEY_PROVIDERS.includes(provider))throw Error('Loại khóa không hợp lệ.');const keys=structuredClone(this.keys);delete keys[provider];await atomicJson(path.join(this.dataDir,'credentials.encrypted.json'),{version:1,keys});this.keys=keys;return this.public();}
}
function windowsProtection(safeStorage){return {available:async()=>typeof safeStorage.isAsyncEncryptionAvailable==='function'?safeStorage.isAsyncEncryptionAvailable():safeStorage.isEncryptionAvailable(),encrypt:async key=>typeof safeStorage.encryptStringAsync==='function'?safeStorage.encryptStringAsync(key):safeStorage.encryptString(key),decrypt:async bytes=>{if(typeof safeStorage.decryptStringAsync!=='function')return safeStorage.decryptString(bytes);const value=await safeStorage.decryptStringAsync(bytes);return typeof value==='string'?value:value.result;}};}
module.exports={UNUSABLE_KEY,MAX_API_REQUESTS,DEFAULTS,Settings,modelName,atomicJson,windowsProtection};