'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
async function makeDemo(engine, root) {
  const library = path.join(root, 'SFX-demo'); await fs.mkdir(library, { recursive: true });
  const video = path.join(root, 'Video-demo-6-giay.mp4'), hit = path.join(library, 'cartoon_impact_bonk.wav'), splash = path.join(library, 'water_splash_noise.wav');
  await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=6', '-vf', "drawbox=x=220:y=100:w=200:h=160:color=yellow:t=fill:enable='between(t,2,2.18)',drawbox=x=220:y=100:w=200:h=160:color=blue:t=fill:enable='between(t,4,4.8)'", '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-threads', '2', '-y', video]);
  await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-f', 'lavfi', '-i', 'sine=frequency=280:duration=0.4:sample_rate=48000', '-af', 'afade=t=out:st=0:d=0.4', '-ac', '2', '-c:a', 'pcm_s16le', '-y', hit]);
  await engine.run(engine.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=0.8:sample_rate=48000:seed=42:amplitude=0.2', '-af', 'afade=t=in:st=0:d=0.02,afade=t=out:st=0.1:d=0.7', '-ac', '2', '-c:a', 'pcm_s16le', '-y', splash]);
  return { video, library, hit, splash };
}
module.exports = { makeDemo };
