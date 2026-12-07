(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FoleyLiveAudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const CHUNK = 12;
  function cue(event, asset, videoDuration) {
    if (!asset || !event.sfxId) return null;
    const time=Number(event.time), trim=Number(event.trimIn ?? 0), requested=event.duration == null ? asset.duration-trim : Number(event.duration);
    const duration=Math.min(requested,asset.duration-trim,videoDuration-time), gain=Number(event.gainDb ?? -6), fade=Number(event.fadeMs ?? 35)/1000;
    if (![time,trim,duration,gain,fade].every(Number.isFinite) || time<0 || time>=videoDuration || trim<0 || duration<=0 || gain < -60 || gain>12 || fade<0 || fade>2) return null;
    return {id:event.id,sfxId:event.sfxId,time,trimIn:trim,duration,gainDb:gain,fade:Math.min(fade,duration/2),assetRevision:[asset.size,asset.mtimeMs].join(':'),raw:{id:event.id,sfxId:event.sfxId,time,trimIn:trim,duration,gainDb:gain,fadeMs:fade*1000}};
  }
  function chunks(cues, time, horizon=3) {
    const out=[];
    for (const c of cues) {
      if (c.time+c.duration <= time || c.time > time+horizon) continue;
      const first=Math.floor(Math.max(0,time-c.time)/CHUNK), last=Math.floor(Math.max(0,Math.min(c.duration-.000001,time+horizon-c.time))/CHUNK);
      for(let index=first;index<=last;index++) {
        const offset=index*CHUNK,duration=Math.min(CHUNK,c.duration-offset),start=c.time+offset;
        if(duration<=0 || start+duration<=time) continue;
        const key=[c.sfxId,c.trimIn,offset,duration,c.assetRevision].join('|');
        out.push({cue:c,index,key,offset,duration,start,end:start+duration,voiceKey:[c.id,c.time,c.gainDb,c.fade,key].join('|')});
      }
    }
    return out;
  }
  function fadeAt(c, relative) {
    if (!c.fade) return relative>=0 && relative<c.duration ? 1 : 0;
    return Math.max(0,Math.min(1,relative/c.fade,(c.duration-relative)/c.fade));
  }
  function envelope(c,start,end) {
    const gain=Math.pow(10,c.gainDb/20), points=[[start,gain*fadeAt(c,start-c.time)]];
    for(const t of [c.time+c.fade,c.time+c.duration-c.fade,end]) if(t>start && t<=end) points.push([t,gain*fadeAt(c,t-c.time)]);
    return points.sort((a,b)=>a[0]-b[0]);
  }
  class BufferCache {
    constructor(limit=64*1024*1024) {this.limit=limit;this.bytes=0;this.items=new Map();}
    get(key) {const value=this.items.get(key);if(value){this.items.delete(key);this.items.set(key,value);}return value?.buffer;}
    set(key,buffer) {
      if(this.items.has(key)){this.bytes-=this.items.get(key).bytes;this.items.delete(key);}
      const bytes=buffer.length*buffer.numberOfChannels*4;
      if(bytes>this.limit)return;
      while(this.bytes+bytes>this.limit && this.items.size){const oldest=this.items.keys().next().value;this.bytes-=this.items.get(oldest).bytes;this.items.delete(oldest);}
      this.items.set(key,{buffer,bytes});this.bytes+=bytes;
    }
    clear(){this.items.clear();this.bytes=0;}
  }
  class LiveMixer {
    constructor(video,{load,onState=()=>{},contextFactory=()=>new AudioContext({sampleRate:48000})}={}) {
      this.video=video;this.load=load;this.onState=onState;this.contextFactory=contextFactory;
      this.cache=new BufferCache();this.pending=new Map();this.failures=new Map();this.voices=new Map();this.cues=[];
      this.enabled=true;this.intent=false;this.priming=false;this.releasing=false;this.revision=0;this.projectRevision=0;this.waiting=false;this.disposed=false;
      video.addEventListener('play',()=>this.begin().catch(e=>this.error(e)));
      video.addEventListener('pause',()=>{if(!this.priming&&!this.releasing){this.intent=false;this.revision++;this.stop();}this.notify();});
      video.addEventListener('ended',()=>this.pause());
      video.addEventListener('seeking',()=>{const resume=this.intent&&!video.paused || this.priming;this.revision++;this.priming=false;this.stop();if(resume)this.begin().catch(e=>this.error(e));});
      video.addEventListener('seeked',()=>{if(this.intent&&!video.paused)this.begin().catch(e=>this.error(e));});
      video.addEventListener('ratechange',()=>{this.stop();this.anchor();if(this.intent&&!video.paused)this.pump();});
      video.addEventListener('waiting',()=>{this.waiting=true;this.stop();});
      video.addEventListener('playing',()=>{this.waiting=false;this.anchor();this.pump();this.notify();});
      video.addEventListener('volumechange',()=>this.volume());
      this.timer=setInterval(()=>this.pump(),40);
    }
    context() {
      if(!this.ctx){
        this.ctx=this.contextFactory();this.master=this.ctx.createGain();this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=2048;
        this.limiter=this.ctx.createDynamicsCompressor();this.limiter.threshold.value=-1;this.limiter.knee.value=0;this.limiter.ratio.value=20;
        this.limiter.attack.value=.003;this.limiter.release.value=.1;
        this.master.connect(this.analyser);this.analyser.connect(this.limiter);this.limiter.connect(this.ctx.destination);this.volume();
      }
      return this.ctx;
    }
    volume(){if(this.master)this.master.gain.setTargetAtTime(this.enabled&&!this.video.muted?this.video.volume:0,this.ctx.currentTime,.004);}
    setProject(video,events,assets) {
      const changed=video?.key!==this.videoKey;this.videoKey=video?.key;
      if(changed){this.pause();this.projectRevision++;this.cache.clear();this.pending.clear();this.failures.clear();}
      this.failures.clear();
      this.cues=events.map(e=>cue(e,assets.get(e.sfxId),video?.duration||0)).filter(Boolean);
      this.stop();this.anchor();
      if(this.ctx && this.enabled)this.prepare(this.video.currentTime).catch(e=>this.error(e));
      this.notify();
    }
    anchor(){if(this.ctx){this.anchorVideo=this.video.currentTime;this.anchorAudio=this.ctx.currentTime;}}
    stop(){for(const {source,gain} of this.voices.values()){try{source.stop();}catch{}source.disconnect();gain.disconnect();}this.voices.clear();}
    pause(){this.intent=false;this.revision++;this.priming=false;this.releasing=false;this.video.pause();this.stop();this.notify();}
    async toggle(){if(this.intent||!this.video.paused)this.pause();else{await this.context().resume();await this.video.play();}}
    async release(token) {
      if(token!==this.revision||!this.intent||this.disposed)return;
      this.priming=false;this.releasing=true;
      try{await this.video.play();}catch(e){this.releasing=false;this.intent=false;this.error(e);}
    }
    async begin() {
      if(this.disposed)return;
      if(this.releasing){this.releasing=false;this.anchor();this.pump();this.notify();return;}
      if(this.priming)return;
      this.intent=true;const token=++this.revision;this.stop();
      if(!this.enabled||!this.cues.length){this.anchor();if(this.video.paused)await this.release(token);this.notify();return;}
      await this.context().resume();
      if(token!==this.revision||!this.intent)return;
      const needed=chunks(this.cues,this.video.currentTime,1).filter(d=>!this.cache.get(d.key)&&!this.failures.has(d.key));
      if(needed.length){
        this.priming=true;this.video.pause();this.notify();
        await Promise.allSettled(needed.map(d=>this.ensure(d)));
        await this.release(token);
      }else{this.anchor();if(this.video.paused)await this.release(token);this.pump();this.notify();}
    }
    setEnabled(value) {
      this.enabled=!!value;this.volume();this.stop();
      if(this.priming){const token=++this.revision;this.priming=false;this.release(token);}
      if(this.enabled&&this.intent&&!this.video.paused)this.begin().catch(e=>this.error(e));
      this.notify();
    }
    async ensure(d) {
      const buffered=this.cache.get(d.key);if(buffered)return buffered;
      if(this.failures.has(d.key))return null;
      if(this.pending.has(d.key))return this.pending.get(d.key);
      if(this.pending.size>=32)return null;
      const projectRevision=this.projectRevision,videoKey=this.videoKey;
      const request=(async()=>{
        try{
          const response=await this.load({videoKey,event:d.cue.raw,index:d.index});
          const audio=await this.context().decodeAudioData(response);
          if(projectRevision!==this.projectRevision||this.disposed)return null;
          this.cache.set(d.key,audio);return audio;
        }catch(e){if(projectRevision===this.projectRevision && this.cues.some(c=>c.id===d.cue.id&&c.sfxId===d.cue.sfxId&&c.trimIn===d.cue.trimIn))this.failures.set(d.key,e.message||String(e));return null;}
        finally{if(projectRevision===this.projectRevision)this.pending.delete(d.key);this.notify();}
      })();
      this.pending.set(d.key,request);this.notify();return request;
    }
    async prepare(time){if(!this.videoKey||!this.cues.length||!this.enabled)return;this.context();await Promise.allSettled(chunks(this.cues,time,3).map(d=>this.ensure(d)));}
    schedule(d,time) {
      if(this.voices.has(d.voiceKey))return;
      const buffer=this.cache.get(d.key);if(!buffer)return;
      const start=Math.max(time,d.start),offset=start-d.start,remaining=Math.min(buffer.duration-offset,d.end-start);
      if(remaining<=.005)return;
      const rate=this.video.playbackRate;
      if(!(rate>0))return;
      const now=this.ctx.currentTime,when=now+Math.max(0,(start-time)/rate),source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
      source.buffer=buffer;source.playbackRate.value=rate;source.connect(gain);gain.connect(this.master);
      const points=envelope(d.cue,start,start+remaining);
      gain.gain.setValueAtTime(points[0][1],when);
      for(const [t,value] of points.slice(1))gain.gain.linearRampToValueAtTime(value,when+(t-start)/rate);
      const voice={source,gain,eventId:d.cue.id,key:d.key,when,offset,duration:remaining};
      this.voices.set(d.voiceKey,voice);
      source.onended=()=>{if(this.voices.get(d.voiceKey)===voice)this.voices.delete(d.voiceKey);source.disconnect();gain.disconnect();};
      source.start(when,offset,remaining);
    }
    pump() {
      if(this.disposed||!this.ctx||!this.enabled||!this.intent||this.priming||this.waiting||this.video.paused||this.video.seeking||this.ctx.state!=='running')return;
      const time=this.video.currentTime,rate=this.video.playbackRate;
      const expected=this.anchorVideo+(this.ctx.currentTime-this.anchorAudio)*rate;
      if(Number.isFinite(expected)&&Math.abs(expected-time)>.12){this.stop();this.anchor();}
      for(const d of chunks(this.cues,time,3)){if(!this.voices.has(d.voiceKey))this.ensure(d);if(d.start<=time+.25*rate)this.schedule(d,time);}
    }
    error(error){this.failures.set('player',error.message||String(error));this.notify();}
    notify(){this.onState({enabled:this.enabled,playing:this.intent,loading:this.priming||this.pending.size>0,failures:[...this.failures.values()],cues:this.cues.length,cacheBytes:this.cache.bytes,voices:this.voices.size});}
    rms(){if(!this.analyser)return 0;const data=new Float32Array(this.analyser.fftSize);this.analyser.getFloatTimeDomainData(data);return Math.sqrt(data.reduce((n,x)=>n+x*x,0)/data.length);}
    dispose(){this.disposed=true;this.pause();clearInterval(this.timer);this.cache.clear();this.ctx?.close();}
  }
  return {CHUNK,cue,chunks,fadeAt,envelope,BufferCache,LiveMixer};
});
