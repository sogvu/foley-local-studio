'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { searchLibrary, validateEvents, rateInfo, buildXml } = require('../src/core.cjs');
const { parseSuggestions } = require('../src/vision.cjs');
const library = [
  { id: 'cat', name: 'cat_meow.wav', path: 'D:\\SFX\\cat_meow.wav', relative: 'animals/cat_meow.wav', tags: '', duration: 2 },
  { id: 'dog', name: '012.wav', path: 'D:\\SFX\\012.wav', relative: 'animals/012.wav', tags: 'dog bark chó sủa', duration: 3 },
  { id: 'hit', name: 'impact_bonk.wav', path: 'D:\\SFX\\impact_bonk.wav', relative: 'cartoon/impact_bonk.wav', tags: '', duration: 1 }
];
test('Vietnamese queries find English filenames and user tags', () => {
  assert.equal(searchLibrary(library, 'mèo')[0].id, 'cat');
  assert.equal(searchLibrary(library, 'chó sủa')[0].id, 'dog');
  assert.equal(searchLibrary(library, 'va chạm')[0].id, 'hit');
  assert.deepEqual(searchLibrary(library, 'helicopter'), []);
});
test('trim and duration never spill past source or video end', () => {
  const [event] = validateEvents([{ sfxId: 'dog', time: 9, trimIn: 2, duration: 4, gainDb: -9 }], { duration: 10 }, library);
  assert.equal(event.duration, 1);
  assert.equal(event.path, library[1].path);
  assert.throws(() => validateEvents([{ sfxId: 'cat', time: 10 }], { duration: 10 }, library), /kết thúc/);
  assert.throws(() => validateEvents([{ sfxId: 'missing', time: 1 }], { duration: 10 }, library), /chưa chọn/);
  assert.throws(() => validateEvents([{ sfxId: 'cat', time: NaN }], { duration: 10 }, library), /Thời điểm/);
  assert.throws(() => validateEvents([{ sfxId: 'cat', time: 1, gainDb: 30 }], { duration: 10 }, library), /Âm lượng/);
});
test('NTSC rate stays rational and XML escapes media paths', () => {
  assert.deepEqual(rateInfo(30000 / 1001), { timebase: 30, ntsc: true, fps: 30000 / 1001 });
  const xml = buildXml({ duration: 10.01, fps: 30000 / 1001, width: 1920, height: 1080 }, [{ name: 'A & B', path: 'C:\\media\\a & b.wav' }], 'Test <one>');
  assert.match(xml, /<timebase>30<\/timebase><ntsc>TRUE/);
  assert.match(xml, /Test &lt;one&gt;/); assert.match(xml, /A &amp; B/);
  assert.match(xml, /<start>0<\/start>/); assert.match(xml, /<end>300<\/end>/);
});
test('vision output is bounded, offset correctly, and always unapproved', () => {
  const result = parseSuggestions('```json\n{"events":[{"time":2.5,"query":"water splash","layer":"foley"},{"time":99,"query":"bad"},{"time":-1,"query":"bad"}]}\n```', 12, 10);
  assert.equal(result.length, 1); assert.equal(result[0].time, 14.5); assert.equal(result[0].layer, 'foley'); assert.equal(result[0].approved, false);
  assert.throws(() => parseSuggestions('not json', 0, 10), /JSON/);
  assert.throws(() => parseSuggestions('{"foo":[]}', 0, 10), /events/);
});

test('descriptive catalog titles remain searchable when downloaded filenames are opaque IDs',()=>{
 const items=[{id:'epid-step',name:'Human footsteps wooden floor',path:'C:/fixture/epidemic-opaque-id.wav',relative:'epidemic-opaque-id.wav',tags:'',duration:2}];
 assert.equal(searchLibrary(items,'human footsteps wood')[0]?.id,'epid-step');
});
