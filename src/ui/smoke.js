'use strict';
window.foleyLocalSmoke=async()=>{
 const errors=[],check=(ok,msg)=>{if(!ok)errors.push(msg);},wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function done(label){const end=Date.now()+60000;while(state.busy){if(Date.now()>end)throw Error('Smoke timeout '+label);await wait(40);}}
 await refreshStatus();
 check(state.settings.provider==='ollama','Provider must be local');
 check(document.querySelector('#geminiKey')?.type==='password'&&!document.querySelector('#openaiKey'),'Gemini key field is masked; no other cloud key UI');check(state.settings.visionProvider==='ollama'&&!state.settings.keys.gemini.saved,'Gemini is opt-in: default stays local with no key');
 await api('settings:save',{keys:{epidemic:'foley-demo-epidemic-key-never-valid'}});
 await refreshStatus();await openSettings();
 check(!$('#epidemicKey').value&&$('#epidemicKeyStatus').textContent.includes('••'),'Key remains masked');
 const connected=await api('settings:test');check(connected.connected,'MCP auth smoke');
 $('#closeSettings').click();
 const demo=await api('demo');setVideo(demo.video,[]);await refreshStatus();await searchAssets('');await updateAutoPlan();
 const result=await api('autosound:run',autoInput());
 check(result.matched===1&&result.usage.downloads===1,'Local vision selects and downloads fixture Epidemic SFX');
 check(result.events.every(e=>!e.approved&&e.source==='epidemic'),'Automatic cues need review');
 state.events=result.events;state.selected=result.events[0]?.id;for(const asset of result.assets)state.assets.set(asset.id,asset);renderEvents();
 const again=await api('autosound:run',autoInput());
 check(again.matched===1&&again.usage.downloads===0&&again.usage.searches===0&&again.usage.localCalls===0,'Cached rerun skips inference/search/download');
 let blocked=false;try{await api('export',{events:state.events,keepOriginal:true});}catch{blocked=true;}check(blocked,'Unreviewed export blocked');
 await api('project:save',{events:state.events,keepOriginal:true});
 const project=await api('project:open');check(project.events.length===1&&project.events[0].sfxId===state.events[0].sfxId,'Project roundtrip retains chosen asset');
 state.events.forEach(e=>e.approved=true);renderEvents();
 const output=await api('export',{events:state.events,keepOriginal:true});
 check(!!output.output&&!!output.preview,'WAV export after review');
 const before=state.events.length;setPage('library',false);await updateAutoPlan();
 $('#autoSound').click();await wait(50);await done('UI agent');
 check(state.events.length===before,'Rerun through UI does not duplicate edited or approved cues');
 check(state.events[0].approved,'Rerun keeps approval');
 $('#toast').hidden=true;dirty(false);
 return {ok:!errors.length,errors,liveApiCalled:false,geminiRemoved:true,agent:result.usage,cached:again.usage,exported:true,checks:['local-only UI','masked encrypted key','mock MCP search/download','automatic timeline cue','cache reuse','review gate','project roundtrip','WAV export','no duplicate cues']};
};

// Click-through of the main flow with the real buttons (dialogs and models are stubbed in smoke mode):
// open video → Agent → edit time/gain/trim/length → replace SFX → delete → save/open project → approve → export.
// Also records, for every locked main button, the on-screen text that explains why it is locked.
window.foleyWalkthrough=async()=>{
 const errors=[],steps=[],locks=[],check=(ok,msg)=>{if(!ok)errors.push(msg);},wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function idle(label){const end=Date.now()+60000;await wait(30);while(state.busy){if(Date.now()>end)throw Error('Walkthrough timeout '+label);await wait(40);}}
 const visible=sel=>{const n=$(sel);return !!n&&!n.hidden&&!!n.offsetParent&&n.textContent.trim();};
 const reasons={autoSound:['#autoPlan','#autoLibrary','#aiStatus'],export:['#exportReadiness'],analyzeAI:['#aiStatus','#analysisPlan'],autoMatch:['.empty-events']};
 function audit(stage){for(const id of ['autoSound','export','saveProject','playMix','addEvent','autoMatch']){const b=$('#'+id);if(!b?.disabled)continue;
  const page=b.closest('.workflow-page')?.id.replace('page-','');if(page&&page!==state.page)setPage(page,false);
  const why=(reasons[id]||[]).map(s=>visible(s)?$(s).textContent.trim():'').filter(Boolean);
  const noVideo=!state.video&&/video/i.test($('#autoSource')?.textContent+$('#exportReadiness')?.textContent);
  locks.push({stage,id,label:b.textContent.trim(),reason:why[0]||(noVideo?'(chưa có video)':''),explained:!!why.length||noVideo});}}
 const field=(id,name)=>[...document.querySelectorAll('.event')].find(r=>r.dataset.id===id)?.querySelector(`[data-field=${name}]`);
 function setField(id,name,value){const input=field(id,name);check(!!input,'Field '+name+' exists');if(!input)return;if(input.type==='checkbox')input.checked=value;else input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));}
 state.events=[];state.video=null;dirty(false);renderEvents();updateWorkflow();controls();
 audit('trước khi mở video');
 $('#openVideo').click();await idle('open video');check(state.video?.name==='Video-demo-6-giay.mp4','Open video button loads the chosen file');steps.push('mở video');
 setPage('library',false);await updateAutoPlan();audit('đã mở video, trước Agent');
 check(!$('#autoSound').disabled,'Agent enabled with video, model, source and plan');
 $('#autoSound').click();await idle('agent');
 check(state.events.length>0&&state.events.every(e=>!e.approved),'Agent places unapproved cues');steps.push('Agent gắn '+state.events.length+' mốc');
 check(state.page==='edit','Agent result opens Nghe & chỉnh');audit('sau Agent, chưa duyệt');
 const cue=state.events[0];selectEvent(cue.id,false);
 setField(cue.id,'time',1.25);setField(cue.id,'gainDb',-12);setField(cue.id,'trimIn',.05);setField(cue.id,'duration',.4);
 check(cue.time===1.25&&cue.gainDb===-12&&cue.trimIn===.05&&cue.duration===.4&&!cue.approved,'Edits apply and keep the cue unapproved');steps.push('sửa thời điểm/âm lượng/cắt đầu/độ dài');
 const before=cue.sfxId;await searchAssets('');await wait(50);
 const other=[...document.querySelectorAll('.asset button[data-use]')].find(b=>b.dataset.use!==before&&b.dataset.use!=='live-smoke-missing');
 check(!!other&&!other.disabled,'A different SFX can be chosen for the selected cue');
 if(other){other.click();await idle('replace');check(cue.sfxId===other.dataset.use&&!cue.approved,'Replace SFX changes the asset and needs review again');steps.push('thay SFX');}
 $('#addEvent').click();await wait(30);const extra=state.events.find(e=>e.origin==='manual');
 check(!!extra&&field(extra.id,'approved')?.disabled,'A cue without SFX cannot be approved');
 check($('#export').disabled&&/cần chọn âm|duyệt/.test($('#exportReadiness').textContent),'Export lock explains pending cues');
 document.querySelector(`[data-delete="${extra?.id}"]`)?.click();await wait(30);check(!state.events.some(e=>e.id===extra?.id),'Delete removes the cue');steps.push('thêm và xóa mốc');
 const hole={id:'walk-hole',time:3.5,query:state.events[0].query,layer:'foley',sfxId:'',approved:false,gainDb:-6,trimIn:0,duration:null,fadeMs:35,origin:'ai-unmatched',unmatchedReason:'fixture: chưa có SFX'};
 state.events.push(hole);state.events.sort((a,b)=>a.time-b.time);changed();renderEvents();
 check(!!document.querySelector('.marker.no-sound')&&!!document.querySelector('.event-reason.no-sound'),'No-sound cue is visible on the timeline and in the list');
 document.querySelector('[data-find="walk-hole"]')?.click();await idle('find sound');
 check(!!hole.sfxId&&!hole.approved,'Tìm âm cho mốc này assigns an unapproved SFX');steps.push('tìm âm cho mốc chưa có âm');
 const silent={...hole,id:'walk-silent',time:4.5,sfxId:''};state.events.push(silent);state.events.sort((a,b)=>a.time-b.time);changed();renderEvents();
 $('#saveProject').click();await idle('save');check(!state.dirty,'Save clears the unsaved flag');
 const saved=JSON.stringify(state.events.map(e=>[e.id,e.time,e.gainDb,e.trimIn,e.duration,e.sfxId]));
 cue.gainDb=0;state.dirty=false;$('#openProject').click();await idle('open project');
 check(JSON.stringify(state.events.map(e=>[e.id,e.time,e.gainDb,e.trimIn,e.duration,e.sfxId]))===saved,'Open project restores the Editor edits');steps.push('lưu và mở lại dự án');
 for(const e of state.events)if(e.sfxId)setField(e.id,'approved',true);
 check(state.events.filter(e=>e.sfxId).every(e=>e.approved)&&!$('#export').disabled&&/không được xuất/.test($('#exportReadiness').textContent),'Export unlocks when every cue with sound is approved; no-sound cues are named as not exported');
 setPage('export',false);$('#export').click();await idle('export');
 check(!!state.output?.output&&!$('#exportResult').hidden,'Export button writes stems and shows the result');
 check(state.output?.events===undefined||state.output.events===state.events.filter(e=>e.sfxId).length,'No-sound cues are left out of the export');steps.push('duyệt và xuất WAV');
 audit('sau khi xuất');
 const unexplained=locks.filter(l=>!l.explained);
 return {ok:!errors.length,errors,steps,locks,unexplained,output:state.output?.output||null,stems:(state.output?.stems||[]).map(s=>s.path)};
};
