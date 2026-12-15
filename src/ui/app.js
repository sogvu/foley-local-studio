'use strict';
const $ = selector => document.querySelector(selector);
const state = { video: null, events: [], selected: null, assets: new Map(), roots: [], count: 0, library: null, busy: false, dirty: false, output: null, models: [], localAvailable: false, settings: null, querySeq: 0, planSeq: 0, lastUsage: null, autoPlan: null, autoPlanSeq: 0, autoReport: null };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function clock(seconds) { seconds = Math.max(0, Number(seconds) || 0); const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = Math.floor(seconds % 60), ms = Math.floor((seconds % 1) * 1000); return `${h ? String(h).padStart(2, '0') + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`; }
function toast(message, success = false) { const node = $('#toast'); node.textContent = message; node.classList.toggle('success', success); node.hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { node.hidden = true; }, success ? 6000 : 16000); }
async function api(name, ...args) { const result = await window.foley.call(name, ...args); if (!result.ok) { const error = new Error(result.error); error.httpStatus = result.httpStatus; error.retryable = result.retryable === true; throw error; } return result.value; }

const liveMix = new FoleyLiveAudio.LiveMixer($('#video'), {
  load: async input => {
    const prepared = await api('preview:chunk', input);
    return new Uint8Array(prepared.bytes).buffer;
  },
  onState: info => {
    state.mixInfo = info;
    $('#playMix').textContent = info.playing ? (info.loading ? 'Ⅱ Đang chuẩn bị…' : 'Ⅱ Tạm dừng') : '▶ Phát bản dựng';
    $('#addedSound').checked = info.enabled;
    $('#addedSoundLabel').textContent = info.enabled ? 'BẬT' : 'TẮT';
    $('#mixStatus').classList.toggle('mix-error', !!info.failures.length);
    $('#mixStatus').textContent = info.failures.length ? `Có ${info.failures.length} đoạn âm chưa phát được. ${info.failures[0]}` : !info.enabled ? 'Đang so sánh: chỉ nghe âm gốc.' : info.loading ? 'Đang chuẩn bị âm quanh đầu phát…' : info.cues ? `Nghe trộn ${info.cues} mốc · gồm cả mốc chưa duyệt.` : 'Chưa có mốc gắn SFX. Video phát âm gốc.';
  }
});
let mixSignature = '', mixRefresh = 0;
async function refreshMix() {
  const revision=++mixRefresh, video=state.video, events=state.events.map(e=>({...e}));
  try {
    const missing=[...new Set(events.map(e=>e.sfxId).filter(id=>id&&!state.assets.has(id)))];
    if(missing.length) for(const asset of await api('preview:assets',missing)) state.assets.set(asset.id,asset);
    if(revision!==mixRefresh)return;
    const signature=JSON.stringify([video?.key,events.map(e=>[e.id,e.sfxId,e.time,e.trimIn,e.duration,e.gainDb,e.fadeMs,state.assets.get(e.sfxId)?.size,state.assets.get(e.sfxId)?.mtimeMs])]);
    if(signature!==mixSignature){mixSignature=signature;liveMix.setProject(video,events,state.assets);}
  }catch(error){$('#mixStatus').textContent='Chưa cập nhật được âm nghe thử: '+error.message;}
}
$('#playMix').addEventListener('click',()=>{ $('#audition').pause(); $('#exportAudio').pause(); liveMix.toggle().catch(e=>toast(e.message)); });
$('#addedSound').addEventListener('change',()=>liveMix.setEnabled($('#addedSound').checked));
window.addEventListener('beforeunload',()=>liveMix.dispose());
function dirty(value = true) { state.dirty = value; $('#dirty').textContent = state.video ? (value ? '● Có thay đổi chưa lưu' : 'Đã lưu / sẵn sàng') : 'Chưa có dự án'; api('project:dirty', value).catch(() => {}); }
function controls() {
 document.querySelectorAll('button:not(#cancel)').forEach(b=>b.disabled=state.busy);
 for(const id of ['saveProject','proxy','scenes','addEvent','export','playMix','openAnalysis','autoFullClip'])$('#'+id).disabled=state.busy||!state.video;
 const modelReady=state.localAvailable&&state.models.includes($('#model').value.trim());
 $('#analyzeAI').disabled=state.busy||!state.video||!modelReady;
 const source=$('#sfxSource').value,sourceReady=source==='local'?state.count>0:state.settings?.keys.epidemic.saved&&state.settings.keys.epidemic.usable!==false;
 const useGemini=state.settings?.visionProvider==='gemini',geminiReady=!useGemini||state.settings?.keys.gemini?.saved&&state.settings.keys.gemini.usable!==false;
 $('#autoSound').disabled=state.busy||!state.video||!(modelReady||useGemini)||!sourceReady||!geminiReady||!state.autoPlan||state.autoPlan.withinLimit===false;
 $('#autoSound').title=state.busy?'Đang xử lý tác vụ khác.':!state.video?'Chọn video ở bước 1.':!(modelReady||useGemini)?'AI local (Ollama) chưa sẵn sàng. Mở Cài đặt → Kiểm tra model đã cài, hoặc chọn Gemini.':!sourceReady?'Nguồn SFX chưa sẵn sàng (kho local trống hoặc chưa có key Epidemic).':!geminiReady?'Đang chọn Gemini nhưng chưa có key dùng được. Mở ⚙ Cài đặt → AI xem video, dán key rồi bấm Lưu.':state.autoPlan?.withinLimit===false?'Ước tính chi phí Gemini vượt giới hạn mỗi lần. Chọn khoảng ngắn hơn hoặc tăng giới hạn trong Cài đặt.':!state.autoPlan?'Đang lập kế hoạch khoảng clip, hoặc khoảng clip chưa hợp lệ.':'AI xem video, chọn và gắn SFX (mốc chưa duyệt).';
 $('#autoMatch').disabled=state.busy||!state.events.length||!state.count;
 $('#autoMatch').title=state.busy?'Đang xử lý tác vụ khác.':!state.events.length?'Chưa có mốc để gợi ý âm.':!state.count?'Chưa có kho SFX local. Thêm thư mục ở bước AI chọn SFX.':'Tìm SFX trong kho local cho các mốc chưa gắn âm.';
 for(const id of ['provider','model','aiStart','aiEnd','useCache','autoStart','autoEnd','sfxSource','maxSearches','maxDownloads'])$('#'+id).disabled=state.busy;
 for(const id of ['closeSettings','closeLibrary','closeAnalysis'])$('#'+id).disabled=false;
 for(const id of ['testEpidemic','deleteEpidemic'])$('#'+id).disabled=state.busy||!state.settings?.keys.epidemic.saved;
 for(const id of ['testGemini','deleteGemini'])$('#'+id).disabled=state.busy||!state.settings?.keys.gemini?.saved;
 for(const id of ['refreshLibrary','refreshAllLibraries'])$('#'+id).disabled=state.busy||!state.roots.length;
 $('#cancel').hidden=!state.busy;
 document.querySelectorAll('.asset button[data-use]').forEach(b=>b.disabled=state.busy||!state.selected);
 document.querySelectorAll('.events input,.events select,#keepOriginal').forEach(e=>e.disabled=state.busy);
 document.querySelectorAll('input[data-field=approved]').forEach(input=>{if(!state.events.find(e=>e.id===input.closest('.event').dataset.id)?.sfxId)input.disabled=true;});
 updateWorkflow();
}
const pageNames = ['video', 'library', 'edit', 'export'];
function setInspector(tab, focus = false) {
  const sound = tab === 'sound';
  $('#markerPanel').hidden = sound; $('#soundPanel').hidden = !sound;
  for (const [id, active] of [['markerTab', !sound], ['soundTab', sound]]) {
    $('#' + id).setAttribute('aria-selected', String(active)); $('#' + id).tabIndex = active ? 0 : -1;
  }
  if (sound) { $('#audition').controls = false; $('#audition').controls = true; }
  if (focus) $('#' + (sound ? 'soundTab' : 'markerTab')).focus();
}
$('#markerTab').addEventListener('click', () => setInspector('marker'));
$('#soundTab').addEventListener('click', () => setInspector('sound'));
$('.inspector-tabs').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  setInspector(event.key === 'Home' ? 'marker' : event.key === 'End' ? 'sound' : $('#soundPanel').hidden ? 'sound' : 'marker', true);
});
$('#timelineSeek').addEventListener('input', () => { if (state.video) { $('#video').currentTime = Number($('#timelineSeek').value); updatePlayhead(); } });

function movePanel(id, mountId) {
  const node = $('#' + id), mount = $('#' + mountId);
  if (node.parentElement === mount) return;
  // Preserve the video player's position and playback state when switching workspaces.
  if (mount.moveBefore) mount.moveBefore(node, null); else mount.append(node);
  // Chromium can leave native media controls unpainted after an atomic DOM move.
  for (const media of node.querySelectorAll('video,audio')) { media.controls = false; media.controls = true; }
}
function setPage(page, focus = true) {
  if (!pageNames.includes(page)) return;
  state.page = page; document.body.dataset.page = page;
  document.querySelectorAll('.workflow-page').forEach(node => { node.hidden = node.id !== 'page-' + page; });
  document.querySelectorAll('.step-link').forEach(button => {
    const active = button.dataset.page === page; button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
  });
  if (page === 'video' || page === 'edit') movePanel('previewPanel', page === 'video' ? 'videoPreviewMount' : 'editPreviewMount');
  else $('#video').pause();
  if (page === 'library' || page === 'edit') movePanel('sfxBrowser', page === 'library' ? 'libraryBrowserMount' : 'editBrowserMount');
  else $('#audition').pause();
  $('#browserTitle').textContent = page === 'edit' ? 'Chọn SFX cho mốc' : 'Nghe và tìm SFX';
  if (page === 'library') updateAutoPlan();
  updateWorkflow(); $('.page-host').scrollTop = 0;
  if (focus) { const heading = $('#page-' + page + ' h1'); heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
}
function updateWorkflow() {
  const withSound = state.events.filter(event => event.sfxId), total = withSound.length, approved = withSound.filter(event => event.approved).length, silent = state.events.length - total;
  $('#navLibraryCount').textContent = state.count ? `${state.count.toLocaleString('vi-VN')} âm thanh đã lưu` : 'Chưa thêm kho âm thanh';
  $('#videoStepHint').textContent = state.video ? 'Video đã sẵn sàng. Tiếp tục với kho âm thanh của anh.' : 'Có thể thêm kho SFX trước, hoặc chọn video để bắt đầu.';
  $('#editEmpty').hidden = !!state.video; $('#editorContent').hidden = !state.video;
  $('#exportVideoName').textContent = state.video?.name || 'Chưa chọn video';
  $('#exportSummary').innerHTML = [[total,'mốc có âm'],[approved,'đã duyệt'],[total - approved,'cần duyệt'],[silent,'chưa có âm · không xuất']].map(([value,label]) => `<div class="export-stat"><strong>${value}</strong><span>${label}</span></div>`).join('');
  const pending = !state.video || approved < total;
  $('#exportReadiness').classList.toggle('pending', pending);
  $('#exportReadiness').textContent = !state.video ? 'Chọn video ở bước 1 để bắt đầu.' : pending ? `Còn ${total - approved} mốc có âm cần nghe và duyệt trước khi xuất.${silent ? ` ${silent} mốc chưa có âm sẽ không được xuất.` : ''}` : total ? `Các mốc có âm đã được duyệt. Anh có thể xuất gói âm thanh.${silent ? ` ${silent} mốc chưa có âm sẽ không được xuất.` : ''}` : 'Chưa có mốc Foley / SFX. Có thể xuất track âm gốc hoặc trở lại để thêm mốc.';
  $('#reviewEvents').hidden = !state.video || !pending;
  $('#export').disabled = state.busy || !state.video || pending;
  $('#autoSource').textContent = state.video ? `${state.video.name} · ${clock(state.video.duration)}` : 'Chọn video ở bước 1 để bắt đầu.';
  $('#autoLibrary').textContent = state.count ? `✓ ${state.count.toLocaleString('vi-VN')} âm thanh đã có sẵn để AI lựa chọn.` : 'Chưa có kho âm. Mở phần Quản lý kho bên dưới để thêm thư mục một lần.';
  $('#autoLibrary').classList.toggle('empty', !state.count);
  $('#autoProviderLabel').textContent=state.settings?.visionProvider==='gemini'?'Gemini xem video và chọn SFX · '+state.settings.models.gemini+(state.settings.models.geminiFallback?' (dự phòng '+state.settings.models.geminiFallback+')':''):'AI local · '+(state.settings?.models.ollama||'qwen3-vl:2b-instruct');
  $('#autoLibrary').textContent=$('#sfxSource').value==='local'?(state.count+' âm đã lưu trên máy.'):'Epidemic MCP · key '+(keyBroken()?'đã lưu nhưng không giải mã được trên tài khoản Windows này — mở Cài đặt, xóa và nhập lại.':state.settings?.keys.epidemic.saved?'đã lưu; tải khi có quyền.':'chưa được nhập. Mở Cài đặt để nhập key, hoặc chọn nguồn Kho local.');
 $('#autoLibrary').classList.toggle('empty',$('#sfxSource').value==='local'?!state.count:!state.settings?.keys.epidemic.saved||keyBroken());
  $('#autoRangeNote').textContent = state.video && Number($('#autoStart').value) === 0 && Number($('#autoEnd').value) >= state.video.duration ? 'Toàn bộ clip · chia đoạn xử lý tuần tự, giữ cache để tiếp tục khi cần.' : 'Xử lý đúng khoảng đã chọn. Bấm Chọn toàn bộ clip để làm hết video.';
}
document.querySelectorAll('button[data-page],button[data-go]').forEach(button => button.addEventListener('click', () => setPage(button.dataset.page || button.dataset.go)));
$('#openAnalysis').addEventListener('click', () => { if (state.video && !$('#analysisDialog').open) $('#analysisDialog').showModal(); });
$('#closeAnalysis').addEventListener('click', () => $('#analysisDialog').close());
async function task(message, fn) {
  if (state.busy) return null;
  liveMix.pause();
  state.busy = true; $('#status').textContent = message; $('#progressBar').style.width = '0%'; controls();
  try { return await fn(); } catch (error) { toast(error.message); $('#status').textContent = error.message.split('\n')[0]; return null; }
  finally { state.busy = false; controls(); }
}
window.foley.onProgress(progress => { $('#status').textContent = progress.message; if (progress.percent !== null) $('#progressBar').style.width = `${Math.min(100, progress.percent)}%`; });
function resetOutput() { state.output = null; $('#exportResult').hidden = true; $('#exportAudio').removeAttribute('src'); }
function changed() { dirty(); resetOutput(); renderTimeline(); }
function canReplace() { return !state.dirty || window.confirm('Dự án hiện tại có thay đổi chưa lưu. Tiếp tục mở dữ liệu khác?'); }
function setVideo(video, events = [], keepOriginal = true) {
  state.video = video; state.events = events; state.selected = events[0]?.id || null;
  $('#video').src = video.url; $('#video').hidden = false; $('#video').poster = video.thumbnails[0]?.url || '';
  $('#emptyPreview').hidden = true; $('#codecError').hidden = true; $('#videoTitle').textContent = video.name;
  $('#videoMeta').textContent = `${video.width} × ${video.height} · ${video.fps.toFixed(3)} fps\n${clock(video.duration)} · ${(video.size / 1048576).toFixed(1)} MB\n${video.hasAudio ? 'Có audio: ' + video.audioCodec : 'Video không có luồng âm thanh'}`;
  $('#videoMeta').style.whiteSpace = 'pre-line'; $('#keepOriginal').checked = keepOriginal;
  $('#aiStart').value = 0; $('#aiEnd').value = String(video.duration);
  $('#autoStart').value = 0; $('#autoEnd').value = String(video.duration);
  state.autoPlan = null; state.autoReport = null; $('#autoResult').hidden = true;
  $('#filmstrip').innerHTML = video.thumbnails.map(t => `<button data-seek="${t.time}" title="${clock(t.time)}"><img src="${esc(t.url)}" alt="Khung hình tại ${clock(t.time)}"><span>${clock(t.time).slice(0, -4)}</span></button>`).join('');
  $('#scanResult').hidden = true; resetOutput(); renderEvents(); renderTimeline(); updatePlayhead(); controls(); updatePlan(); updateAutoPlan();
}
function updatePlayhead() {
  const time = $('#video').currentTime || 0, duration = state.video?.duration || 0;
  $('#playhead').innerHTML = `${clock(time)} <span>/ ${clock(duration)}</span>`;
  $('#timelineSeek').max = duration || 1; $('#timelineSeek').value = time;
  $('#timelineSeek').disabled = !duration;
  $('#timelineSeek').setAttribute('aria-valuetext', clock(time) + ' / ' + clock(duration));
  $('.timeline-lanes').style.setProperty('--playhead', (duration ? time / duration * 100 : 0) + '%');
}
function eventAsset(event) { return state.assets.get(event.sfxId)?.name || event.name || (event.sfxId ? 'SFX đã lưu trong dự án' : 'Chưa chọn âm thanh'); }
// Frame-check result from the local model: a listening priority hint, never an approval.
const CHECK_LABELS = { confirmed: ['Khung hình: có va chạm', 'confirmed'], disputed: ['Khung hình: nghi sai', 'disputed'], unclear: ['Khung hình: chưa rõ', 'unclear'] };
function checkBadge(event) {
  const label = CHECK_LABELS[event.verificationStatus]; if (!label) return '';
  return `<span class="event-check ${label[1]}" title="${esc('AI kiểm tra lại khung ' + (event.frame || '') + ': ' + (event.verification || '') + '. Chỉ là gợi ý để ưu tiên nghe, không thay cho duyệt.')}">${label[0]}</span>`;
}
function renderEvents() {
  $('#eventCount').textContent = state.events.length;
  if (!state.events.length) { $('#events').innerHTML = '<div class="empty-events">Chưa có mốc. Chạy Agent ở bước AI chọn SFX, hoặc phát video và bấm “＋ Thêm mốc”. Nút “Gợi ý cho mốc trống” mở khi có mốc chưa gắn âm và kho SFX local.</div>'; controls(); return; }
  $('#events').innerHTML = state.events.map((event, index) => `<article class="event ${event.id === state.selected ? 'selected' : ''}" data-id="${esc(event.id)}">
    <div class="event-top"><span class="event-number">${String(index + 1).padStart(2, '0')}</span><input class="query" data-field="query" value="${esc(event.query)}" placeholder="Mô tả âm: footsteps, impact, mèo…" aria-label="Mô tả SFX ${index + 1}"><span class="event-review ${event.approved ? 'approved' : ''}">${event.approved ? 'Đã duyệt' : 'Cần duyệt'}</span>${checkBadge(event)}<select data-field="layer" aria-label="Lớp âm"><option value="sfx" ${event.layer === 'sfx' ? 'selected' : ''}>SFX</option><option value="foley" ${event.layer === 'foley' ? 'selected' : ''}>Foley</option></select><button data-seek="${event.time}" title="Đến mốc">▷</button><button data-delete="${esc(event.id)}" title="Xóa mốc">×</button></div>
    <div class="event-controls"><label>Vị trí (giây)<input data-field="time" type="number" min="0" max="${state.video.duration}" step="0.01" value="${Number(event.time).toFixed(3)}"></label><label>Âm lượng (dB)<input data-field="gainDb" type="number" min="-60" max="12" step="1" value="${event.gainDb}"></label><label>Cắt đầu SFX (giây)<input data-field="trimIn" type="number" min="0" step="0.01" value="${event.trimIn || 0}"></label><label>Độ dài (giây)<input data-field="duration" type="number" min="0.001" step="0.01" placeholder="Hết file" value="${event.duration ?? ''}"></label></div>
    <div class="event-bottom"><span class="event-asset ${event.sfxId ? '' : 'missing'}" title="${esc(eventAsset(event))}">♫ ${esc(eventAsset(event))}</span>${event.sfxId ? `<button class="quiet event-preview" data-preview="${esc(event.sfxId)}">▷ Nghe SFX</button>` : `<button class="secondary event-find" data-find="${esc(event.id)}" ${event.query?.trim() ? '' : 'disabled title="Nhập mô tả âm trước"'}>✦ Tìm âm cho mốc này</button>`}<label class="check"><input data-field="approved" type="checkbox" ${event.approved ? 'checked' : ''} ${!event.sfxId ? 'disabled' : ''}>Đã duyệt</label></div>${event.autoAssigned ? `<p class="event-selection">✦ AI đã tự gắn file · ${esc(event.selectionReason || 'Chọn từ kho âm thanh trên máy.')}</p>` : ''}${!event.sfxId && event.origin === 'ai-unmatched' ? `<p class="event-reason no-sound">Chưa có âm · ${esc(event.unmatchedReason || 'Chưa có SFX phù hợp.')} Bấm Tìm âm, chọn file ở danh sách bên cạnh, hoặc xóa nếu mốc sai. Mốc chưa có âm không được xuất.</p>` : ''}${event.origin === 'vision' ? `<p class="event-reason">AI gợi ý${event.analysisSource ? ' (' + esc(event.analysisSource) + ')' : ''} · ${esc(event.reason || 'Cần kiểm tra thời điểm theo hình ảnh.')}</p>` : ''}
  </article>`).join('');
  $('#selectedHint').textContent = state.selected ? `Đang chọn âm cho mốc ${clock(state.events.find(e => e.id === state.selected)?.time)}.` : 'Chọn một mốc để đặt SFX.';
  controls();
  document.querySelectorAll('input[data-field=approved]').forEach(input => { if (!state.events.find(e => e.id === input.closest('.event').dataset.id)?.sfxId) input.disabled = true; });
}
function renderTimeline() {
  const duration = state.video?.duration || 1;
  $('#ruler').innerHTML = [0, .25, .5, .75, 1].map(f => `<span>${clock(f * duration).slice(0, -4)}</span>`).join('');
  for (const layer of ['foley', 'sfx']) $(`#${layer}Lane`).innerHTML = state.events.filter(e => e.layer === layer).map(e => {
    const length = e.duration || state.assets.get(e.sfxId)?.duration || .5;
    return `<button class="marker ${layer} ${e.id === state.selected ? 'selected' : ''} ${e.verificationStatus ? 'check-' + esc(e.verificationStatus) : ''} ${e.sfxId ? '' : 'no-sound'}" data-select="${esc(e.id)}" style="left:${Math.min(99, e.time / duration * 100)}%;width:${Math.max(.6, Math.min(length, duration - e.time) / duration * 100)}%" title="${esc(`${clock(e.time)} · ${e.query || eventAsset(e)}${CHECK_LABELS[e.verificationStatus] ? ' · ' + CHECK_LABELS[e.verificationStatus][0] : ''}${e.sfxId ? '' : ' · chưa có âm'}`)}">${esc(e.query)}</button>`;
  }).join('');
  refreshMix();
}
function selectEvent(id, search = true) {
  state.selected = id;
  document.querySelectorAll('.event').forEach(row => row.classList.toggle('selected', row.dataset.id === id));
  const e = state.events.find(e => e.id === id);
  $('#selectedHint').textContent = e ? `Đang chọn âm cho mốc ${clock(e.time)}.` : 'Chọn một mốc để đặt SFX.';
  renderTimeline(); controls();
  if (search && e?.query) { $('#search').value = e.query; searchAssets(e.query); }
}
async function searchAssets(query = $('#search').value) {
  const seq = ++state.querySeq;
  try {
    const assets = await api('library:search', query);
    if (seq !== state.querySeq) return;
    for (const asset of assets) state.assets.set(asset.id, asset);
    $('#libraryResults').innerHTML = assets.length ? assets.map(asset => `<article class="asset"><h3 class="asset-name">${esc(asset.name)}</h3><div class="asset-path">${esc(asset.relative)}</div><div class="asset-info"><span>${asset.duration.toFixed(2)} giây</span><span>${asset.score ? 'Điểm từ khóa: ' + asset.score : 'LOCAL'}</span></div><div class="asset-actions"><button class="quiet" data-preview="${asset.id}">▷ Nghe thử</button><button class="accent" data-use="${asset.id}">＋ Gắn vào mốc</button></div><details><summary>Thêm thẻ tìm kiếm</summary><input class="tags-input" data-tags="${asset.id}" value="${esc(asset.tags)}" placeholder="Ví dụ: chó sủa, dog bark"><button class="quiet" data-save-tags="${asset.id}">Lưu thẻ</button></details></article>`).join('') : `<div class="library-empty"><span>♫</span><h3>${state.count ? 'Chưa tìm thấy âm phù hợp' : 'Kho âm đang trống'}</h3><p>${state.count ? 'Thử từ khóa khác hoặc thêm thẻ cho SFX.<br>Điểm từ khóa không phải xác suất đúng.' : 'Thêm thư mục SFX bên trái.<br>Anh có thể dùng demo để thử trước.'}</p></div>`;
    controls();
  } catch (error) { toast(error.message); }
}
async function refreshStatus() {
  const status = await api('status'); state.count = status.libraryCount; state.roots = status.roots;
  $('#libraryStatus').textContent = state.count ? `${state.count.toLocaleString('vi-VN')} file âm thanh đã lưu · ${state.roots.length} thư mục` : 'Chưa có kho âm. Chỉ cần thêm một lần.';
  $('#roots').textContent = state.roots.join('\n'); $('#roots').style.whiteSpace = 'pre-line';
  state.library = status.library || { total: state.count, roots: state.roots.map(path => ({ path, count: 0 })) };
  renderLibrary();
  if (status.settings) applySettings(status.settings);
  setAI(status.vision); return status;
}
function renderLibrary() {
  const info = state.library || { total: 0, roots: [] };
  $('#manageLibrary').textContent = `Kho đã lưu · ${info.roots.length}`;
  $('#libraryRemembered').textContent = info.warning || (info.total ? '✓ Đã ghi nhớ kho. Mở lại app là dùng ngay.' : 'Thêm một lần, dùng lại mỗi khi mở ứng dụng.');
  $('#librarySummary').innerHTML = `<strong>${info.total.toLocaleString('vi-VN')}</strong><span>file trong ${info.roots.length} thư mục đã ghi nhớ</span>`;
  $('#savedRoots').innerHTML = info.roots.length ? info.roots.map((root, index) => `<article class="saved-root"><div><strong>${esc(root.path.split(/[\\/]/).filter(Boolean).pop())} · ${root.count.toLocaleString('vi-VN')} file</strong><p>${esc(root.path)}</p><small>${root.lastIndexedAt ? 'Cập nhật: ' + esc(new Date(root.lastIndexedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })) : 'Đã ghi nhớ từ kho hiện có'}</small></div><button class="secondary" data-refresh-root="${index}">↻ Cập nhật</button></article>`).join('') : '<div class="saved-root-empty">Chưa có kho. Bấm “Thêm thư mục SFX” ở cột trái để chọn kho một lần.</div>';
  $('#libraryFolders').innerHTML = info.roots.map(root => `<div class="folder-row" title="${esc(root.path)}"><strong>${esc(root.path.split(/[\\/]/).filter(Boolean).pop())}</strong><span>${root.count.toLocaleString('vi-VN')} âm thanh · đã ghi nhớ</span></div>`).join('');
  controls();
}
$('#manageLibrary').addEventListener('click', async () => { try { state.library = await api('library:info'); renderLibrary(); $('#libraryMessage').textContent = ''; $('#libraryDialog').showModal(); } catch (e) { toast(e.message); } });
$('#closeLibrary').addEventListener('click', () => $('#libraryDialog').close());
async function refreshLibrary(root) {
  await task('Đang cập nhật file mới / thay đổi trong kho đã lưu…', async () => {
    const result = await api('library:refresh', root); state.assets.clear(); liveMix.cache.clear(); await refreshStatus(); await searchAssets(); await refreshMix();
    const message = `Đã lưu ${result.total.toLocaleString('vi-VN')} file: ${result.added} mới, ${result.updated} thay đổi, ${result.unchanged} giữ nguyên.`;
    $('#status').textContent = message; $('#libraryMessage').textContent = message;
    if (result.errors.length) { const warning = `Có ${result.errors.length} mục chưa cập nhật được. Chỉ mục cũ ở vùng không truy cập vẫn được giữ.\n${result.errors.slice(0, 3).map(e => e.path + ': ' + e.error).join('\n')}`; $('#libraryMessage').textContent += '\n' + warning; toast(warning); }
  });
}
$('#refreshLibrary').addEventListener('click', () => refreshLibrary());
$('#refreshAllLibraries').addEventListener('click', () => refreshLibrary());
$('#savedRoots').addEventListener('click', event => { const button = event.target.closest('[data-refresh-root]'); if (button) refreshLibrary(state.library.roots[Number(button.dataset.refreshRoot)].path); });
function setAI(info) {state.models=info.models||[];state.localAvailable=!!info.available;state.localMessage=info.message||'';updateProvider();}
function applySettings(settings) {
 const old=state.settings;state.settings=settings;
 if(!old||old.sfxSource!==settings.sfxSource)$('#sfxSource').value=settings.sfxSource;
 if(!old||old.maxSearches!==settings.maxSearches)$('#maxSearches').value=settings.maxSearches;
 if(!old||old.maxDownloads!==settings.maxDownloads)$('#maxDownloads').value=settings.maxDownloads;
 $('#useCache').checked=settings.useCache;$('#provider').value='ollama';updateProvider();
}
function updateProvider() {
 $('#modelOptions').innerHTML=state.models.map(m=>'<option value="'+esc(m)+'"></option>').join('');
 $('#localModelOptions').innerHTML=$('#modelOptions').innerHTML;
 $('#model').value=state.settings?.models.ollama||'qwen3-vl:2b-instruct';
 const ready=state.localAvailable&&state.models.includes($('#model').value);
 $('#aiStatus').textContent=ready?'AI local đã sẵn sàng. Hình chỉ được đọc trên máy.':state.localMessage||'Model thị giác chưa sẵn sàng. Kiểm tra AI local trong cài đặt.';
 $('#localModelStatus').textContent=ready?'Đã có model trên máy':'Chưa sẵn sàng';
 controls();updatePlan();updateAutoPlan();
}
function autoInput(){return {model:$('#model').value.trim(),start:Number($('#autoStart').value),end:Number($('#autoEnd').value),useCache:$('#useCache').checked,sfxSource:$('#sfxSource').value,maxSearches:Number($('#maxSearches').value),maxDownloads:Number($('#maxDownloads').value)};}
async function updateAutoPlan(){
 const seq=++state.autoPlanSeq;state.autoPlan=null;
 if(!state.video){$('#autoPlan').textContent='Chọn video để bắt đầu.';controls();return;}
 try{const plan=await api('autosound:plan',autoInput());if(seq!==state.autoPlanSeq)return;state.autoPlan=plan;
 $('#autoPlan').textContent=(plan.provider==='gemini'?plan.segments+' đoạn gửi Gemini · '+plan.cacheHits+' đoạn đã lưu (không tính phí lại) · ước tính ~$'+plan.gemini.usd.toFixed(3)+' / giới hạn $'+plan.gemini.maxUsd+(plan.withinLimit?'':' — VƯỢT GIỚI HẠN, chọn khoảng ngắn hơn hoặc tăng giới hạn trong Cài đặt')+'. ':plan.segments+' đoạn hình trên máy · '+plan.cacheHits+' đoạn đã lưu. ')+(plan.source==='local'?'Chỉ dùng kho local.':'Epidemic: tối đa '+plan.maxSearches+' lượt tìm / '+plan.maxDownloads+' file tải mới.');}
 catch(e){if(seq===state.autoPlanSeq)$('#autoPlan').textContent=e.message;}
 finally{if(seq===state.autoPlanSeq)controls();}
}
$('#autoFullClip').addEventListener('click',()=>{if(state.video){$('#autoStart').value=0;$('#autoEnd').value=String(state.video.duration);updateWorkflow();updateAutoPlan();}});
$('#autoSettings').addEventListener('click',openSettings);
for(const name of ['autoStart','autoEnd','maxSearches','maxDownloads'])$('#'+name).addEventListener('input',updateAutoPlan);
$('#sfxSource').addEventListener('change',()=>{updateWorkflow();updateAutoPlan();});
$('#autoSound').addEventListener('click', () => task('AI đang xem video, chọn và gắn SFX từ kho…', async () => {
  let result; try { result = await api('autosound:run', autoInput()); } catch (error) { if (error.retryable) showAutoRecovery(error.message); throw error; }
  let added = 0, filled = 0;
  for (const asset of result.assets) state.assets.set(asset.id, asset);
  for (const event of result.events) {
    const old = state.events.find(e => e.id === event.id || Math.abs(e.time - event.time) < .25 && (e.query.toLowerCase().trim() === event.query.toLowerCase().trim() || e.sfxId === event.sfxId && e.layer === event.layer));
    if (old) { if (!old.sfxId && !old.approved) { Object.assign(old, { time: event.time, actionTime: event.actionTime, anchorSec: event.anchorSec, anchorKind: event.anchorKind, timingMethod: event.timingMethod, sfxId: event.sfxId, name: event.name, path: event.path, trimIn: event.trimIn, duration: event.duration, gainDb: event.gainDb, autoAssigned: true, selectionReason: event.selectionReason, selectionConfidence: event.selectionConfidence }); filled++; } }
    else { state.events.push(event); added++; }
  }
  let waiting = 0;
  for (const event of result.placeholders || []) if (!state.events.some(e => e.id === event.id || Math.abs(e.time - event.time) < .25 && e.query.toLowerCase().trim() === event.query.toLowerCase().trim())) { state.events.push(event); waiting++; }
  if (waiting && !added && !filled) changed();
  state.events.sort((a,b) => a.time - b.time); if (added || filled) { state.selected = state.events.find(e => e.id === result.events[0]?.id)?.id || state.selected || state.events[0]?.id; changed(); }
  renderEvents(); state.autoReport = result; state.lastUsage = result.usage;
  $('#autoResult').hidden = false;
  $('#autoResult').innerHTML = `<h3>${added + filled ? `Đã tự gắn ${added + filled} âm thanh` : result.matched ? 'Các âm đã có trên timeline được giữ nguyên' : 'Chưa tìm được âm đủ phù hợp'}</h3><p>${result.detected} hành động · ${result.matched} lựa chọn từ kho · ${result.unmatched.length} mục chưa có âm${waiting ? ` (${waiting} mốc đặt lên timeline dạng “chưa có âm” để anh tìm lại hoặc xóa)` : ''}. ${result.usage.localCalls||0} lượt AI local · ${result.usage.searches||0} tìm Epidemic · ${result.usage.downloads||0} file tải mới · ${result.usage.cacheHits||0} cache.</p>${result.partial ? `<p>${esc(result.warning)}</p>` : ''}${result.unmatched.length ? `<details><summary>Xem các âm chưa có lựa chọn phù hợp</summary><ul>${result.unmatched.map(e => `<li>${clock(e.time)} · ${esc(e.query)}: ${esc(e.reason)}</li>`).join('')}</ul></details>` : ''}<p>${esc(result.note)}</p><button class="secondary" id="autoReview">Nghe & chỉnh bản dựng →</button>`;
  $('#autoReview').addEventListener('click', () => setPage('edit'));
  if (result.partial && result.retryable) addAutoRecoveryActions();
  $('#status').textContent = `Đã tự gắn ${added + filled} âm từ kho. ${result.unmatched.length} mục bỏ qua. ${result.partial ? 'Kết quả một phần.' : 'Nghe và duyệt trước khi xuất.'}`;
  if (added || filled) { setPage('edit'); await searchAssets(state.events.find(e => e.id === state.selected)?.query || ''); }
  if (result.partial) toast(result.warning); else toast(`Đã tự chọn và gắn ${added + filled} SFX mới. Các âm đã sửa hoặc đã duyệt được giữ nguyên.`, true);
  updateAutoPlan();
}));
async function findSound(id) {
  const event = state.events.find(e => e.id === id); if (!event || event.sfxId) return;
  await task('Đang tìm âm cho mốc ' + clock(event.time) + '…', async () => {
    const result = await api('autosound:event', { ...event, time: Number.isFinite(event.actionTime) ? event.actionTime : event.time }, autoInput());
    for (const asset of result.assets) state.assets.set(asset.id, asset);
    const found = result.events[0], target = state.events.find(e => e.id === id);
    const used = `${result.usage.searches || 0} lượt tìm Epidemic · ${result.usage.downloads || 0} file tải mới`;
    if (found && target && !target.sfxId) {
      Object.assign(target, { time: found.time, actionTime: found.actionTime, anchorSec: found.anchorSec, anchorKind: found.anchorKind, sfxId: found.sfxId, name: found.name, path: found.path, trimIn: found.trimIn, duration: found.duration, gainDb: found.gainDb, fadeMs: found.fadeMs, approved: false, autoAssigned: true, selectionReason: found.selectionReason, selectionConfidence: found.selectionConfidence, unmatchedReason: undefined });
      changed(); renderEvents(); toast(`Đã gắn ${found.name || 'SFX'} cho mốc ${clock(target.time)} · ${used}. Nghe và duyệt trước khi xuất.`, true);
    } else {
      const reason = result.unmatched[0]?.reason || 'Chưa có SFX phù hợp.'; if (target) { target.unmatchedReason = reason; renderEvents(); }
      toast(`Chưa tìm được âm cho mốc ${clock(event.time)}: ${reason} (${used}). Có thể sửa mô tả âm rồi tìm lại, chọn file ở danh sách, hoặc xóa mốc.`);
    }
    updateAutoPlan();
  });
}
function addAutoRecoveryActions() {
  const actions = document.createElement('div'); actions.className = 'recovery-actions';
  const settings = document.createElement('button'); settings.className = 'secondary'; settings.textContent = 'Kiểm tra / đổi model'; settings.addEventListener('click', openSettings);
  const retry = document.createElement('button'); retry.className = 'quiet'; retry.textContent = 'Thử lại với cache'; retry.addEventListener('click', async () => {
    $('#useCache').checked = true; await updateAutoPlan();
    if ($('#autoSound').disabled) { toast('Kiểm tra model local, nguồn âm và key Epidemic trước khi thử lại.'); return; }
    $('#autoSound').click();
  });
  actions.append(settings,retry); $('#autoResult').append(actions);
}
function showAutoRecovery(message) {
  $('#autoResult').hidden = false;
  $('#autoResult').innerHTML = `<h3>Agent tạm thời chưa hoàn tất</h3><p>${esc(message)}</p><p>Ứng dụng giữ mốc hiện có và cache đã hoàn tất. Anh chủ động chọn model khác hoặc thử lại; lượt tìm/tải vẫn tuân theo giới hạn đã chọn.</p>`;
  addAutoRecoveryActions();
}
function aiInput(){return {provider:'ollama',model:$('#model').value.trim(),start:Number($('#aiStart').value),end:Number($('#aiEnd').value),useCache:$('#useCache').checked};}
async function updatePlan() {
  const seq = ++state.planSeq;
  if (!state.video || !$('#model').value.trim()) { $('#analysisPlan').textContent = 'Mở video và chọn model để xem số lượt dự kiến.'; return; }
  try { const p = await api('vision:plan', aiInput()); if (seq !== state.planSeq) return; $('#analysisPlan').classList.toggle('over-limit', !p.withinLimit); $('#analysisPlan').textContent = p.provider === 'ollama' ? `${p.segments} đoạn · ${p.cacheHits} đoạn đã lưu. ${p.upload}.` : `${p.newRequests} lượt API mới / giới hạn ${p.maxRequests} · ${p.cacheHits} đoạn đã lưu. ${p.upload}.`; }
  catch (e) { if (seq === state.planSeq) $('#analysisPlan').textContent = e.message; }
}
const BROKEN_KEY='Key đã lưu không giải mã được trên tài khoản Windows này — hãy xóa và nhập lại.';
function keyBroken(){return state.settings?.keys.epidemic.saved&&state.settings.keys.epidemic.usable===false;}
function showGeminiUsage(){api('gemini:usage').then(u=>{$('#geminiUsage').textContent='Hôm nay đã gửi '+u.clips.length+' clip tới Gemini, chi phí ước tính ~$'+u.usd.toFixed(3)+'.';}).catch(()=>{});}
function showKeyStatus(){const g=state.settings.keys.gemini||{};$('#geminiKeyStatus').textContent=!g.saved?'Chưa có key':g.usable===false?'⚠ '+g.mask+' · '+BROKEN_KEY:g.mask;$('#geminiKeyStatus').classList.toggle('error',g.usable===false);$('#geminiKey').placeholder=g.saved&&g.usable!==false?'Đã lưu '+g.mask+' · để trống để giữ':'Dán key từ Google AI Studio';const k=state.settings.keys.epidemic;$('#epidemicKeyStatus').textContent=!k.saved?'Chưa có key':k.usable===false?'⚠ '+k.mask+' · '+BROKEN_KEY:k.mask;$('#epidemicKeyStatus').classList.toggle('error',k.usable===false);$('#deleteEpidemic').textContent=k.usable===false?'Xóa key lỗi để nhập lại':'Xóa key';$('#epidemicKey').placeholder=k.saved&&k.usable!==false?'Đã lưu '+k.mask+' · để trống để giữ':'Nhập key MCP cá nhân';}
async function openSettings(){
 try{applySettings(await api('settings:get'));$('#epidemicKey').value='';showKeyStatus();
 $('#localModel').value=state.settings.models.ollama;$('#sourceDefault').value=state.settings.sfxSource;$('#verifyModeSetting').value=state.settings.verifyMode||'motion';$('#visionProviderSetting').value=state.settings.visionProvider||'ollama';$('#geminiModel').value=state.settings.models.gemini;$('#geminiFallback').value=state.settings.models.geminiFallback||'';$('#geminiFps').value=state.settings.geminiFps;$('#geminiSeconds').value=state.settings.geminiMaxSecondsPerRequest;$('#geminiMaxUsd').value=state.settings.geminiMaxCostPerRunUsd;$('#geminiMaxClips').value=state.settings.geminiMaxClipsPerDay;$('#geminiKey').value='';showGeminiUsage();$('#searchLimit').value=state.settings.maxSearches;$('#downloadLimit').value=state.settings.maxDownloads;
 $('#encryptionStatus').textContent=state.settings.encryptionAvailable?'✓ Key mã hóa Windows. Chỉ hiển thị trạng thái và phần đã che.':'Mã hóa Windows chưa sẵn sàng; không lưu key dạng văn bản.';
 $('#settingsMessage').textContent=keyBroken()?BROKEN_KEY+' Bấm “Xóa key lỗi để nhập lại”, dán key mới rồi bấm Lưu.':'';$('#settingsMessage').classList.toggle('error',keyBroken());if(!$('#settingsDialog').open)$('#settingsDialog').showModal();controls();}catch(e){toast(e.message);}
}
async function settingsTask(message,fn){$('#settingsMessage').textContent=message;$('#settingsMessage').classList.remove('error');return task(message,async()=>{try{await fn();}catch(e){$('#settingsMessage').textContent=e.message;$('#settingsMessage').classList.add('error');throw e;}});}
$('#settingsButton').addEventListener('click',openSettings);
$('#closeSettings').addEventListener('click',()=>$('#settingsDialog').close());
$('#settingsDialog').addEventListener('close',()=>{$('#epidemicKey').value='';$('#geminiKey').value='';});
$('#saveApiSettings').addEventListener('click',()=>settingsTask('Đang lưu Agent và mã hóa key…',async()=>{
 const input={provider:'ollama',visionProvider:$('#visionProviderSetting').value,geminiFps:Number($('#geminiFps').value),geminiMaxSecondsPerRequest:Number($('#geminiSeconds').value),geminiMaxCostPerRunUsd:Number($('#geminiMaxUsd').value),geminiMaxClipsPerDay:Number($('#geminiMaxClips').value),models:{ollama:$('#localModel').value.trim(),gemini:$('#geminiModel').value.trim(),geminiFallback:$('#geminiFallback').value.trim()},sfxSource:$('#sourceDefault').value,maxSearches:Number($('#searchLimit').value),maxDownloads:Number($('#downloadLimit').value),verifyMode:$('#verifyModeSetting').value,useCache:$('#useCache').checked,keys:{epidemic:$('#epidemicKey').value,gemini:$('#geminiKey').value}};
 const result=await api('settings:save',input);$('#epidemicKey').value='';$('#geminiKey').value='';applySettings(result);showKeyStatus();updateWorkflow();updateAutoPlan();$('#settingsMessage').textContent=keyBroken()?BROKEN_KEY:result.visionProvider==='gemini'&&!result.keys.gemini.saved?'Đã lưu. Đang chọn Gemini nhưng chưa có key: dán key Google AI Studio rồi bấm Lưu.':'Đã lưu. Bấm Kiểm tra key để xác thực.';
}));
$('#testGemini').addEventListener('click',()=>settingsTask('Đang kiểm tra key Gemini (không gửi video)…',async()=>{const result=await api('settings:test-gemini');$('#settingsMessage').textContent=result.message;}));
$('#deleteGemini').addEventListener('click',()=>settingsTask('Đang xóa key Gemini…',async()=>{applySettings(await api('settings:delete-key','gemini'));$('#geminiKey').value='';showKeyStatus();updateWorkflow();$('#settingsMessage').textContent='Đã xóa key Gemini.';}));
$('#testEpidemic').addEventListener('click',()=>settingsTask('Đang xác thực MCP Epidemic…',async()=>{const result=await api('settings:test');$('#settingsMessage').textContent=result.message;}));
$('#deleteEpidemic').addEventListener('click',()=>settingsTask('Đang xóa key Epidemic…',async()=>{applySettings(await api('settings:delete-key','epidemic'));$('#epidemicKey').value='';showKeyStatus();$('#settingsMessage').textContent='Đã xóa key Epidemic. Dán key mới vào ô Key rồi bấm Lưu.';setTimeout(()=>$('#epidemicKey').focus(),0);}));
$('#refreshLocal').addEventListener('click',()=>settingsTask('Đang kiểm tra AI local…',async()=>{setAI(await api('vision:status'));$('#settingsMessage').textContent=state.localAvailable?'Đã đọc danh sách model local.':'AI local chưa sẵn sàng.';}));
$('#model').addEventListener('change',()=>task('Lưu model local…',async()=>applySettings(await api('settings:save',{models:{ollama:$('#model').value.trim()}}))));
$('#useCache').addEventListener('change',()=>{updatePlan();updateAutoPlan();api('settings:save',{useCache:$('#useCache').checked}).then(applySettings).catch(e=>toast(e.message));});
for(const id of ['aiStart','aiEnd'])$('#'+id).addEventListener('input',updatePlan);
function addEvent(time) {
  if (!state.video) return;
  const event = { id: crypto.randomUUID(), time: Math.min(Math.max(0, time), Math.max(0, state.video.duration - .001)), query: '', layer: 'sfx', gainDb: -6, trimIn: 0, duration: null, fadeMs: 35, sfxId: '', approved: false, origin: 'manual' };
  state.events.push(event); state.events.sort((a, b) => a.time - b.time); state.selected = event.id; changed(); renderEvents();
  const row = [...document.querySelectorAll('.event')].find(e => e.dataset.id === event.id); row?.scrollIntoView({ block: 'nearest' }); row?.querySelector('.query')?.focus();
}
$('#openVideo').addEventListener('click', () => { if (canReplace()) task('Đọc video…', async () => { const video = await api('video:open'); if (video) { setVideo(video); dirty(); $('#status').textContent = 'Đã mở video. Tạo mốc hoặc quét cảnh để bắt đầu.'; } }); });
$('#demo').addEventListener('click', () => { if (canReplace()) task('Đang tạo dữ liệu demo…', async () => { const demo = await api('demo'); setVideo(demo.video, demo.events); await refreshStatus(); await searchAssets(''); dirty(); $('#status').textContent = 'Demo: SFX tại giây 2, Foley tại giây 4. Có thể xuất ngay.'; }); });
$('#openProject').addEventListener('click', () => { if (canReplace()) task('Đang mở dự án…', async () => { const project = await api('project:open'); if (!project) return; setVideo(project.video, project.events, project.keepOriginal); await refreshStatus(); await searchAssets(''); dirty(false); $('#status').textContent = 'Đã mở dự án.'; if (project.missing.length) toast(`Thiếu ${project.missing.length} file SFX. Hãy chọn lại âm cho các mốc đó.\n${project.missing.slice(0, 5).join('\n')}`); }); });
$('#saveProject').addEventListener('click', () => task('Lưu dự án…', async () => { const file = await api('project:save', { events: state.events, keepOriginal: $('#keepOriginal').checked }); if (file) { dirty(false); $('#status').textContent = `Đã lưu: ${file}`; } }));
async function scanLibrary(root) { await task('Đang lưu thư mục và lập chỉ mục âm thanh…', async () => { const result = await api('library:scan', root); if (!result) return; await refreshStatus(); await searchAssets(); $('#status').textContent = result.alreadySaved ? `Kho này đã được ghi nhớ (${result.count.toLocaleString('vi-VN')} file). Dùng nút Cập nhật khi có file mới.` : `Đã lưu ${result.count.toLocaleString('vi-VN')} SFX. Lần mở app sau dùng ngay, không cần thêm lại.`; if (result.errors.length) toast(`Bỏ qua ${result.errors.length} file/thư mục không đọc được.\n${result.errors.slice(0, 4).map(e => e.path + ': ' + e.error).join('\n')}`); }); }
$('#addLibrary').addEventListener('click', () => scanLibrary());
$('#scanPath').addEventListener('click', () => { const root = $('#libraryPath').value.trim().replace(/^"|"$/g, ''); if (root) scanLibrary(root); else toast('Nhập đường dẫn thư mục SFX.'); });
$('#keepOriginal').addEventListener('change', changed);
$('#addEvent').addEventListener('click', () => addEvent($('#video').currentTime || 0));
$('#video').addEventListener('timeupdate', updatePlayhead);
$('#video').addEventListener('error', () => { if (state.video) $('#codecError').hidden = false; });
$('#proxy').addEventListener('click', () => task('Đang tạo bản xem nhẹ, giữ nguyên file nguồn…', async () => { const time = $('#video').currentTime; const proxy = await api('video:proxy'); $('#video').src = proxy.url; $('#video').addEventListener('loadedmetadata', () => { $('#video').currentTime = time; }, { once: true }); $('#codecError').hidden = true; $('#status').textContent = 'Đã tạo bản preview. Khi xuất vẫn dùng video nguồn.'; }));
$('#scenes').addEventListener('click', () => task('Quét điểm cắt cảnh và đoạn gần im lặng…', async () => { const result = await api('video:scenes'); $('#scanResult').hidden = false; $('#scanResult').innerHTML = `<strong>${result.cuts.length} điểm cắt cảnh · ${result.silence.length} đoạn gần im lặng</strong><br>${esc(result.note)}<div>${result.cuts.slice(0, 100).map(time => `<button data-seek="${time}">${clock(time)}</button>`).join('')}</div><div>${result.silence.slice(0, 30).map(range => `<button data-seek="${range.start}">Im lặng ${clock(range.start)}–${clock(range.end)}</button>`).join('')}</div>`; $('#status').textContent = 'Đã quét cảnh và âm thanh.'; }));
$('#autoMatch').addEventListener('click', () => task('Tìm ứng viên SFX theo từ khóa…', async () => { const result = await api('suggest', state.events); let count = 0; for (const suggestion of result) { const e = state.events.find(x => x.id === suggestion.id); if (e.sfxId || !suggestion.candidates.length) continue; const best = suggestion.candidates[0]; state.assets.set(best.id, best); e.sfxId = best.id; e.name = best.name; e.approved = false; count++; } changed(); renderEvents(); toast(`Đã gợi ý ${count} SFX. Hãy nghe và duyệt từng mốc trước khi xuất.`, true); $('#status').textContent = 'Gợi ý dựa trên tên, thư mục và thẻ.'; }));
$('#refreshAI').addEventListener('click', () => task('Kiểm tra Ollama local…', async () => { setAI(await api('vision:status')); $('#status').textContent = 'Đã kiểm tra kết nối local.'; }));
$('#analyzeAI').addEventListener('click', () => task('Đang phân tích hình ảnh…', async () => {
  const result = await api('vision:analyze', aiInput()); let added = 0;
  for (const e of result.events) if (!state.events.some(old => old.id === e.id || old.query.toLowerCase().trim() === e.query.toLowerCase().trim() && Math.abs(old.time - e.time) < .25)) { state.events.push(e); added++; }
  state.events.sort((a, b) => a.time - b.time); state.selected ||= result.events[0]?.id || null;
  if (added) changed(); renderEvents(); state.lastUsage = result.usage;
  $('#aiUsage').textContent = `AI local · ${result.usage.localCalls||0} lượt xử lý · ${result.usage.cacheHits} đoạn cache. ${result.partial ? 'Kết quả một phần.' : ''}`;
  toast(result.partial ? result.warning : `Thêm ${added} mốc mới; bỏ qua mốc trùng. ${result.note}`, !result.partial);
  $('#status').textContent = result.partial ? 'Đã giữ kết quả AI một phần. Xem thông báo để tiếp tục.' : 'Đã thêm các mốc AI chưa duyệt.'; updatePlan();
  $('#analysisDialog').close(); setPage('edit');
}));
$('#cancel').addEventListener('click', async () => { try { await api('cancel'); $('#status').textContent = 'Đang dừng tác vụ…'; } catch (e) { toast(e.message); } });
$('#export').addEventListener('click', () => task('Chuẩn bị xuất track âm thanh…', async () => {
  const exportable = state.events.filter(e => e.sfxId);
  if (exportable.some(e => !e.approved)) throw new Error('Có mốc có âm chưa duyệt. Hãy nghe và duyệt, hoặc xóa mốc đó.');
  const result = await api('export', { events: exportable, keepOriginal: $('#keepOriginal').checked }); if (!result) return;
  state.output = result; $('#exportPath').textContent = result.output; $('#exportAudio').src = result.previewUrl; $('#exportResult').hidden = false; $('#exportResult').scrollIntoView({ block: 'nearest' }); $('#status').textContent = 'Đã xuất WAV và XML thử nghiệm. Đặt các WAV cùng điểm bắt đầu video.'; toast('Đã xuất xong. WAV là đầu ra chính; XML cần kiểm tra khi nhập Premiere.', true);
}));
$('#openOutput').addEventListener('click', () => { if (state.output) api('output:open', state.output.output).catch(e => toast(e.message)); });
let searchTimer;
$('#search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => searchAssets(), 180); });
$('#events').addEventListener('change', event => {
  const field = event.target.dataset.field, row = event.target.closest('.event'); if (!field || !row) return;
  const e = state.events.find(e => e.id === row.dataset.id); if (!e) return;
  let value = event.target.value;
  if (field === 'approved') value = event.target.checked;
  else if (['time', 'gainDb', 'trimIn', 'duration'].includes(field)) {
    value = field === 'duration' && value === '' ? null : Number(value);
    if (value !== null && !Number.isFinite(value)) { toast('Giá trị phải là số.'); renderEvents(); return; }
    if (field === 'time' && (value < 0 || value >= state.video.duration) || field === 'gainDb' && (value < -60 || value > 12) || field === 'trimIn' && value < 0 || field === 'duration' && value !== null && value <= 0) { toast('Giá trị nằm ngoài phạm vi cho phép.'); renderEvents(); return; }
  }
  // Keep the hit point of an anchored cue in step with the Editor's edits (moving or trimming the sound moves its hit).
  if (Number.isFinite(e.actionTime) && field === 'time') e.actionTime = +(e.actionTime + value - e.time).toFixed(3);
  if (Number.isFinite(e.actionTime) && field === 'trimIn') { e.anchorSec = Math.max(0, (e.anchorSec || 0) - (value - (e.trimIn || 0))); e.actionTime = +(e.time + e.anchorSec).toFixed(3); }
  e[field] = value; if (field !== 'approved') e.approved = false; changed();
  if (field === 'query') { $('#search').value = e.query; searchAssets(e.query); }
  renderEvents();
});
document.addEventListener('click', async event => {
  const seek = event.target.closest('[data-seek]'); if (seek && state.video) $('#video').currentTime = Number(seek.dataset.seek);
  const marker = event.target.closest('[data-select]'); if (marker) { selectEvent(marker.dataset.select); setInspector('marker'); return; }
  const del = event.target.closest('[data-delete]'); if (del && !state.busy) { state.events = state.events.filter(e => e.id !== del.dataset.delete); if (state.selected === del.dataset.delete) state.selected = state.events[0]?.id || null; changed(); renderEvents(); return; }
  const row = event.target.closest('.event'); if (row && row.dataset.id !== state.selected) selectEvent(row.dataset.id, !event.target.matches('input,select'));
  const find = event.target.closest('[data-find]'); if (find) { await findSound(find.dataset.find); return; }
  const preview = event.target.closest('[data-preview]');
  if (preview) { if (state.page === 'edit') setInspector('sound', true); const asset = state.assets.get(preview.dataset.preview); await task('Chuẩn bị nghe thử SFX…', async () => { const audio = await api('asset:preview', asset.id); $('#audition').src = audio.url; $('#auditionName').textContent = asset.name + (audio.limited ? ' · 60 giây đầu' : ''); await $('#audition').play(); $('#status').textContent = 'Đang nghe thử SFX.'; }); }
  const use = event.target.closest('[data-use]');
  if (use) { const e = state.events.find(e => e.id === state.selected), asset = state.assets.get(use.dataset.use); if (!e) { toast('Hãy chọn hoặc tạo một mốc trước.'); return; } if (Number.isFinite(e.actionTime)) e.time = e.actionTime; e.anchorSec = 0; e.anchorKind = ''; e.sfxId = asset.id; e.name = asset.name; e.trimIn = 0; e.duration = null; e.approved = false; e.autoAssigned = false; e.selectionReason = ''; e.selectionConfidence = null; changed(); renderEvents(); setInspector('marker', true); }
  const tagsButton = event.target.closest('[data-save-tags]');
  if (tagsButton) { const assetId = tagsButton.dataset.saveTags, input = [...document.querySelectorAll('[data-tags]')].find(i => i.dataset.tags === assetId); await task('Lưu thẻ tìm kiếm…', async () => { state.assets.set(assetId, await api('library:tags', assetId, input.value)); $('#status').textContent = 'Đã lưu thẻ SFX trong dữ liệu ứng dụng.'; }); }
});
window.foleyLiveAudioSmoke = async payload => {
  const errors=[],check=(ok,message)=>{if(!ok)errors.push(message);};
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function waitFor(test,label){const end=Date.now()+15000;while(!test()){if(Date.now()>end)throw new Error('Live audio timeout: '+label+' '+JSON.stringify({paused:$('#video').paused,time:$('#video').currentTime,readyState:$('#video').readyState,context:liveMix.ctx?.state,intent:liveMix.intent,priming:liveMix.priming,releasing:liveMix.releasing,cues:liveMix.cues.length,pending:liveMix.pending.size,failures:[...liveMix.failures.values()],voices:liveMix.voices.size}));await sleep(30);}}
  for(const asset of payload.assets)state.assets.set(asset.id,asset);
  const event={id:'live-review',sfxId:payload.soundId,time:.5,query:'Âm thử đồng bộ',trimIn:.1,duration:4,gainDb:-6,fadeMs:100,layer:'foley',approved:false};
  setVideo(payload.video,[event]);await refreshStatus();setPage('edit',false);await refreshMix();
  await waitFor(()=>$('#video').readyState>=2,'video ready');
  const video=$('#video');video.volume=.7;
  $('#playMix').click();await waitFor(()=>liveMix.ctx?.state==='running'&&!video.paused&&video.currentTime>.85&&liveMix.voices.size>0,'mixed playback');
  await sleep(80);const rmsOn=liveMix.rms();check(rmsOn>.01,'Added SFX must produce real samples in the playback graph');
  const originalVolume=video.volume,originalMuted=video.muted,timeBefore=video.currentTime;
  $('#addedSound').checked=false;$('#addedSound').dispatchEvent(new Event('change'));
  await sleep(150);const rmsOff=liveMix.rms();
  check(rmsOff<.0001,'Comparison switch must silence the added layer');
  check(!video.paused&&video.currentTime>timeBefore&&video.volume===originalVolume&&video.muted===originalMuted&&state.video.hasAudio,'Original video/audio must continue while added sound is off');
  check(!event.approved,'Listening must not auto-approve the cue');
  $('#addedSound').checked=true;$('#addedSound').dispatchEvent(new Event('change'));
  await waitFor(()=>liveMix.voices.size>0,'added layer resumes');await sleep(100);check(liveMix.rms()>.01,'Added sound must resume in the middle of its cue');
  $('#playMix').click();await sleep(120);check(video.paused&&liveMix.voices.size===0&&liveMix.rms()<.0001,'Pause must stop scheduled and active SFX');
  $('#timelineSeek').value=2;$('#timelineSeek').dispatchEvent(new Event('input'));
  await waitFor(()=>!video.seeking,'seeked');const timeAfterSeek=video.currentTime;$('#playMix').click();
  await waitFor(()=>!video.paused&&liveMix.voices.size>0,'seek resume');await sleep(100);
  check(liveMix.rms()>.01,'Seeking into a cue must play its corresponding source offset');
  const active=[...liveMix.voices.values()][0];const seekDiagnostic={timeAfterSeek,time:video.currentTime,seeking:video.seeking,paused:video.paused,context:liveMix.ctx.state,voices:[...liveMix.voices.values()].map(v=>({offset:v.offset,duration:v.duration,when:v.when})),rms:liveMix.rms(),waiting:liveMix.waiting,anchorVideo:liveMix.anchorVideo,anchorAudio:liveMix.anchorAudio,audioTime:liveMix.ctx.currentTime};check(active?.offset>1,'Resumed source must start at the timeline offset');
  video.playbackRate=1.25;await sleep(150);
  check([...liveMix.voices.values()].some(v=>v.source.playbackRate.value===1.25),'Added sound must follow playback speed');
  const beforeGain=liveMix.rms(),gain=$('.event.selected [data-field=gainDb]');
  gain.value=-18;gain.dispatchEvent(new Event('change',{bubbles:true}));
  await waitFor(()=>liveMix.voices.size>0,'edited cue');await sleep(120);
  const gainRatio=liveMix.rms()/beforeGain;check(gainRatio>.16&&gainRatio<.36,'Gain edits must change the live signal without exporting');
  const trim=$('.event.selected [data-field=trimIn]');trim.value=.2;trim.dispatchEvent(new Event('change',{bubbles:true}));
  await waitFor(()=>liveMix.pending.size===0&&liveMix.voices.size>0,'trim edit');
  check(liveMix.cues[0]?.trimIn===.2,'Edited trim must update the live cue');
  $('[data-delete="live-review"]').click();await sleep(120);
  check(liveMix.voices.size===0&&liveMix.rms()<.0001&&!video.paused,'Removing a playing cue must stop only its added sound');
  const missing={...event,id:'missing',sfxId:payload.missingId,time:0,duration:5};
  state.events=[missing];renderEvents();renderTimeline();await refreshMix();
  await waitFor(()=>liveMix.failures.size>0,'missing source reported');
  check(!video.paused&&$('#mixStatus').classList.contains('mix-error'),'Missing SFX must be explained without stopping original playback');
  liveMix.pause();video.playbackRate=1;
  state.events=[{...event,query:'Âm thử theo timeline',gainDb:-12}];state.selected=event.id;renderEvents();renderTimeline();
  video.currentTime=1;await refreshMix();
  $('#autoStart').value=2;$('#autoEnd').value=3;$('#autoFullClip').click();await updateAutoPlan();
  check(Number($('#autoStart').value)===0&&Number($('#autoEnd').value)===state.video.duration,'Full clip control must select the whole source');
  const savedBudget=state.settings.maxSearches;$('#maxSearches').value=savedBudget+1;await updateAutoPlan();
  check(state.settings.maxSearches===savedBudget,'Per-run search budget must not change saved settings');
  $('#maxSearches').value=savedBudget;await updateAutoPlan();setPage('edit',false);setInspector('marker');$('#toast').hidden=true;dirty(false);
  return {ok:!errors.length,errors,rmsOn,rmsOff,gainRatio,seekDiagnostic,originalAudioPreserved:true,physicalSpeakerListeningVerified:false,checks:['live SFX signal','original comparison while playing','mid-cue resume','pause and seek cancel old voices','playback speed sync','gain and trim edits without export','delete stops live cue','missing source is visible','unapproved cue stays unapproved','full clip selection','per-run budget keeps saved settings']};
};

// Premiere panel bridge: the main process names a clip; the Editor still reviews before anything goes back.
window.foleyBridgeState=()=>({videoPath:state.video?.path||null,events:state.events.map(e=>({id:e.id,sfxId:e.sfxId,time:e.time,trimIn:e.trimIn,duration:e.duration,gainDb:e.gainDb,fadeMs:e.fadeMs,layer:e.layer,query:e.query,approved:e.approved===true}))});
window.foley.onBridge(async message=>{
 if(message?.action!=='open')return;
 if(state.busy){toast('Premiere vừa gửi clip, nhưng app đang xử lý tác vụ khác. Chờ xong rồi bấm lại trong panel.');return;}
 if(!canReplace())return;
 await task('Đang mở clip từ Premiere…',async()=>{
  const video=await api('bridge:video');setVideo(video);dirty();
  if(Number.isFinite(message.start))$('#autoStart').value=String(Math.min(message.start,video.duration));
  if(Number.isFinite(message.end))$('#autoEnd').value=String(Math.min(message.end,video.duration));
  setPage('library',false);$('#status').textContent='Đã mở clip từ Premiere: '+video.name;
 });
 await updateAutoPlan();
 if(message.run){if(!$('#autoSound').disabled)$('#autoSound').click();else toast('Đã mở clip từ Premiere nhưng chưa chạy được Agent: '+$('#autoPlan').textContent+' '+$('#autoLibrary').textContent);}
});
window.foleyShowPage=page=>setPage(page,false);
window.foleyWorkflowLayout=()=>{const page=$('.workflow-page:not([hidden])'),host=$('.page-host');return {page:state.page,width:innerWidth,height:innerHeight,visiblePages:document.querySelectorAll('.workflow-page:not([hidden])').length,horizontalOverflow:document.documentElement.scrollWidth>innerWidth||host.scrollWidth>host.clientWidth+1||page.scrollWidth>page.clientWidth+1};};
movePanel('previewPanel', 'videoPreviewMount');
movePanel('sfxBrowser', 'libraryBrowserMount');
setPage('video', false);
refreshStatus().then(() => searchAssets('')).then(() => { $('#status').textContent = 'Sẵn sàng. Mở video hoặc dữ liệu demo để bắt đầu.'; }).catch(e => toast(e.message));
