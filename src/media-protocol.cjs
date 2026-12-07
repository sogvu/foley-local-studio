'use strict';
const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),{Readable}=require('node:stream');
const TYPES={'.mp4':'video/mp4','.mov':'video/quicktime','.mkv':'video/x-matroska','.webm':'video/webm','.wav':'audio/wav','.mp3':'audio/mpeg','.m4a':'audio/mp4','.aac':'audio/aac','.ogg':'audio/ogg','.flac':'audio/flac','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png'};
function byteRange(header,size){
 if(!header)return null;
 const match=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!match||(!match[1]&&!match[2])||size<=0)return false;
 let start,end;
 if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return false;start=Math.max(0,size-suffix);end=size-1;}
 else {start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),size-1):size-1;}
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<size&&end>=start?{start,end}:false;
}
async function serveMedia(request,file){
 try{
  const stat=await fsp.stat(file);if(!stat.isFile())return new Response('Not found',{status:404});
  const range=byteRange(request.headers.get('range'),stat.size);
  const headers={'Accept-Ranges':'bytes','Content-Type':TYPES[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-cache'};
  if(range===false)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+stat.size}});
  const start=range?.start??0,end=range?.end??stat.size-1;
  headers['Content-Length']=String(Math.max(0,end-start+1));
  if(range)headers['Content-Range']=`bytes ${start}-${end}/${stat.size}`;
  const body=request.method==='HEAD'||stat.size===0?null:Readable.toWeb(fs.createReadStream(file,{start,end}));
  return new Response(body,{status:range?206:200,headers});
 }catch{return new Response('Not found',{status:404});}
}
module.exports={byteRange,serveMedia};
