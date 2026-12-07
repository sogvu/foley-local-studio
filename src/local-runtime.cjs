'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process');
let launching;
async function ensureService(fetcher=fetch){
 try{const r=await fetcher('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(1500),redirect:'error'});if(r.ok)return true;}catch{}
 if(fetcher!==fetch)return false;
 if(!launching)launching=(async()=>{
 const root=path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'FoleyLocalStudio','local-ai'),exe=path.join(root,'ollama','ollama.exe');
 try{await fs.access(exe);}catch{return false;}
 const child=spawn(exe,['serve'],{cwd:path.dirname(exe),windowsHide:true,stdio:'ignore',detached:true,env:{...process.env,OLLAMA_HOST:'127.0.0.1:11434',OLLAMA_MODELS:path.join(root,'models'),OLLAMA_NUM_PARALLEL:'1',OLLAMA_MAX_LOADED_MODELS:'1'}});child.on('error',()=>{});child.unref();
 for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,300));try{if((await fetcher('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(1000),redirect:'error'})).ok)return true;}catch{}}return false;
 })().finally(()=>{launching=null;});
 return launching;
}
async function localModels(fetcher=fetch){try{if(!await ensureService(fetcher))return {available:false,models:[],message:'Chưa có dịch vụ AI local. Cài Ollama và model thị giác qwen3-vl:2b-instruct.'};const r=await fetcher('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(3000),redirect:'error'});if(!r.ok)throw Error();const names=(await r.json()).models.map(x=>x.name).filter(x=>!/cloud/i.test(x));return {available:true,models:names,checked:true};}catch{return {available:false,models:[],message:'Không kết nối được AI local.'};}}
module.exports={ensureService,localModels};
