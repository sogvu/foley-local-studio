'use strict';
const fs=require('node:fs/promises');
function createSmokeFetch(engine){return async(url,init={})=>{
 if(url==='http://127.0.0.1:11434/api/version')return Response.json({version:'test-local'});
 if(url==='http://127.0.0.1:11434/api/tags')return Response.json({models:[{name:'qwen3-vl:2b-instruct'}]});
 if(url==='http://127.0.0.1:11434/api/chat'){const b=JSON.parse(init.body),m=b.messages[0];let out;if(m.images)out={events:[{time:Math.min(2,Number(/<([\d.]+)/.exec(m.content)?.[1]||6)/2),query:'natural water splash',layer:'foley',reason:'Nước tiếp xúc bề mặt trong fixture',confidence:.9,visibleCause:true,kind:'contact'}]};else{const data=JSON.parse(m.content.split('DATA_JSON\n')[1]),c=data.candidates[0];out={assetId:c?.assetId||'',confidence:c?.assetId?.includes('invented')?.1:.9,trimIn:0,duration:Math.min(.4,c?.duration||.4),reason:'Lựa chọn giả lập cho kiểm thử, cần nghe duyệt.'};}return Response.json({message:{content:JSON.stringify(out)},eval_count:30});}
 if(url==='https://www.epidemicsound.com/a/mcp-service/mcp'){const b=JSON.parse(init.body);let result={};if(b.method==='initialize')result={protocolVersion:'2025-03-26',capabilities:{}};else if(b.method==='notifications/initialized')return new Response(null,{status:202});else if(b.method==='tools/list')result={tools:[{name:'SearchSoundEffects'},{name:'DownloadSoundEffect'}]};else if(b.params.name==='SearchSoundEffects')result={content:[{type:'text',text:JSON.stringify({data:{searchSoundEffects:{nodes:[{soundEffect:{id:'mock-water',title:'Water, Splash, Natural 01',audioFile:{durationInMilliseconds:800},tags:[{displayName:'water splash'}]}}]}}})}]};else result={content:[{type:'text',text:JSON.stringify({data:{downloadSoundEffect:{assetUrl:'https://pdn.epidemicsound.com/mock.wav'}}})}]};return Response.json({jsonrpc:'2.0',id:b.id,result},{headers:{'Mcp-Session-Id':'mock-session'}});}
 if(url==='https://pdn.epidemicsound.com/mock.wav'){const source=engine.library.find(a=>/splash/i.test(a.name));return new Response(await fs.readFile(source.path),{headers:{'content-type':'audio/wav'}});}
 throw Error('Unexpected network destination in isolated smoke');
};}
module.exports={createSmokeFetch};
