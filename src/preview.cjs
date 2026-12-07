'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { validateEvents } = require('./core.cjs');
const CHUNK_SECONDS = 12;
class PreviewCache {
  constructor(worker, library) { this.worker = worker; this.library = library; this.queue = Promise.resolve(); this.pending = new Map(); this.generation = 0; }
  invalidate() { this.generation++; this.worker.cancel(); }
  async chunk(video, raw, index) {
    if (!Number.isInteger(index) || index < 0 || index > 7200) throw new Error('Đoạn nghe thử không hợp lệ.');
    const event = validateEvents([raw], video, this.library())[0];
    const offset = index * CHUNK_SECONDS, duration = Math.min(CHUNK_SECONDS, event.duration - offset);
    if (!(duration > 0)) throw new Error('Đoạn nghe thử nằm ngoài mốc âm.');
    const stat = await fs.stat(event.path);
    const key = crypto.createHash('sha256').update(JSON.stringify(['live-pcm-v1',event.path,stat.size,stat.mtimeMs,event.trimIn+offset,duration])).digest('hex');
    const directory = path.join(this.worker.dataDir,'live-preview'), target = path.join(directory,key+'.wav');
    const generation = this.generation, pendingKey = generation+':'+key;
    if (!this.pending.has(pendingKey)) {
      const task = this.queue.catch(()=>{}).then(async()=>{
        if (generation !== this.generation) throw new Error('Đã đổi video nghe thử.');
        await fs.mkdir(directory,{recursive:true});
        try { if ((await fs.stat(target)).size > 44) return; } catch {}
        const part = target+'.part.wav';
        try {
          await this.worker.job(()=>this.worker.run(this.worker.ffmpeg,['-hide_banner','-loglevel','error','-nostdin','-ss',String(event.trimIn+offset),'-i',event.path,'-map','0:a:0','-vn','-t',String(duration),'-af','asetpts=PTS-STARTPTS','-ar','48000','-ac','2','-c:a','pcm_s16le','-threads','2','-y',part]));
          if (generation !== this.generation) throw new Error('Đã đổi video nghe thử.');
          await fs.rename(part,target);
        } finally { await fs.rm(part,{force:true}).catch(()=>{}); }
      });
      this.queue=task; this.pending.set(pendingKey,task); task.finally(()=>this.pending.delete(pendingKey)).catch(()=>{});
    }
    await this.pending.get(pendingKey);
    return {key,path:target,offset,duration,eventId:event.id};
  }
}
module.exports={PreviewCache,CHUNK_SECONDS};
