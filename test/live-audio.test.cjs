'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {cue,chunks,envelope,BufferCache}=require('../src/ui/live-audio.js');
const asset={id:'a',duration:90,size:4,mtimeMs:1};
const make=(over={})=>cue({id:'e',sfxId:'a',time:2,trimIn:1,duration:30,gainDb:-6,fadeMs:100,...over},asset,200);
test('live cues honor trim, source/video tail, gain and unapproved events',()=>{
  const c=cue({id:'x',sfxId:'a',time:199,trimIn:89,gainDb:-12,approved:false},asset,200);
  assert.equal(c.duration,1);assert.equal(c.trimIn,89);assert.equal(c.gainDb,-12);
  assert.equal(make({trimIn:100}),null);assert.equal(make({gainDb:99}),null);
});
test('chunk planning seeks into the source, crosses chunk boundaries and plays past 60 seconds',()=>{
  const c=make({duration:80});
  const list=chunks([c],73,3);assert.deepEqual(list.map(x=>x.index),[5,6]);
  assert.equal(list[0].start,62);assert.equal(list[1].start,74);
  assert.equal(chunks([c],82,3).length,0);
  const late=cue({id:'late',sfxId:'a',time:350,duration:2},asset,400);assert.equal(chunks([late],349,3)[0].start,350);
});
test('live envelopes resume inside fades and preserve decibel gain',()=>{
  const c=make({duration:1,fadeMs:100});
  const p=envelope(c,2.05,2.95);assert.ok(Math.abs(p[0][1]-Math.pow(10,-6/20)*.5)<1e-10);
  assert.ok(p.some(([t,v])=>Math.abs(t-2.1)<1e-10&&Math.abs(v-Math.pow(10,-6/20))<1e-10));
  assert.ok(Math.abs(p.at(-1)[1]-Math.pow(10,-6/20)*.5)<1e-10);
});
test('decoded preview cache evicts least recently used buffers within its memory budget',()=>{
  const cache=new BufferCache(32),buffer={length:2,numberOfChannels:2};
  cache.set('a',buffer);cache.set('b',buffer);cache.get('a');cache.set('c',buffer);
  assert.equal(cache.get('b'),undefined);assert.equal(cache.bytes,32);assert.equal(cache.get('a'),buffer);
  cache.clear();assert.equal(cache.bytes,0);
});
