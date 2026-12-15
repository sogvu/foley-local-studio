'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const style = require('../src/sfx-style.cjs'), policy = require('../src/sfx-policy.cjs'), ai = require('../src/ai.cjs');
const gemini = require('../src/gemini.cjs'), auto = require('../src/autosound.cjs'), {Settings} = require('../src/settings.cjs');

const asset = (name, extra = {}) => ({id: name, name, duration: 1, tags: '', relative: name, ...extra});
const base = {time: 2, kind: 'contact', visibleCause: true, confidence: .9, layer: 'foley'};

test('cartoon is the default style; natural stays selectable; unknown values fall back', () => {
  assert.equal(style.DEFAULT_STYLE, 'cartoon');
  assert.equal(style.sfxStyle({}), 'cartoon');
  assert.equal(style.sfxStyle({sfxStyle: 'natural'}), 'natural');
  assert.equal(style.sfxStyle({sfxStyle: 'meme'}), 'cartoon');
});

test('a comic action maps to its accent; ordinary contacts keep a natural sound', () => {
  const type = (action, query = action) => style.typeForEvent({action, query})?.id ?? null;
  assert.equal(type('jumps onto the sofa'), 'boing');
  assert.equal(type('slips on ice and falls'), 'slide_down');
  assert.equal(type('bumps head on glass door'), 'bonk');
  assert.equal(type('bolts out of the room'), 'zip');
  assert.equal(type('jumps back startled'), 'sting', 'a startle is a sting, not a boing');
  assert.equal(type('face plants into the snow'), 'splat');
  assert.equal(type('sneaks toward the bowl'), 'tiptoe');
  assert.equal(type('paw lands on wood floor'), null);
  assert.equal(type('claws scratch the carpet'), null);
  assert.equal(style.typeForEvent({action: 'cup falls off table', cartoon: 'none'}), null, 'the model may keep a contact natural');
  assert.equal(style.typeForEvent({action: 'walks', cartoon: 'bonk'}).id, 'bonk', 'the model pick wins');
});

test('cartoonize swaps the search words and layer but keeps time, evidence and the natural query', () => {
  const event = {...base, id: 'a', query: 'cat jumps onto sofa', action: 'jumps onto sofa', evidence: 'cat leaves the floor'};
  const out = style.cartoonize(event);
  assert.equal(out.cartoon, 'boing'); assert.equal(out.layer, 'sfx'); assert.equal(out.time, 2);
  assert.equal(out.naturalQuery, 'cat jumps onto sofa'); assert.match(out.query, /boing/);
  assert.equal(style.cartoonize({...base, query: 'paw lands on tile', action: 'lands'}).layer, 'foley');
});

test('a cartoon accent only takes a file that names that accent, never music or voices', () => {
  const boing = style.cartoonize({...base, query: 'dog jumps', action: 'jumps'});
  assert.equal(policy.compatible(boing, asset('Cartoon Boing 03.wav')), true);
  assert.equal(policy.compatible(boing, asset('spring_jaw_harp.wav')), true);
  assert.equal(policy.compatible(boing, asset('Slide Whistle Down.wav')), false, 'wrong accent');
  assert.equal(policy.compatible(boing, asset('dog paw wood floor.wav')), false);
  assert.equal(policy.compatible(boing, asset('Boing Song.mp3')), false, 'music');
  assert.equal(policy.compatible(boing, asset('cartoon boing.wav', {duration: 40})), false, 'long bed');
  assert.equal(policy.compatible(boing, asset('boing.wav', {relative: 'Meme/boing.wav'})), false, 'meme folder');
  const fall = style.cartoonize({...base, query: 'cat falls off bed', action: 'falls off bed'});
  assert.equal(policy.compatible(fall, asset('ES_Slide Whistle, Descending - Epidemic Sound.mp3')), true);
  // Natural style is unchanged: no cartoon files for a natural contact.
  assert.equal(policy.compatible({query: 'dog paw lands on wood floor'}, asset('Cartoon Boing 03.wav')), false);
});

test('cartoon style accepts visible comic actions that are not contacts; presence and looking never qualify', () => {
  const jump = {...base, query: 'cat jumps back startled', action: 'jumps back'};
  assert.equal(ai.validEvent(jump, 6, 'cartoon'), true);
  assert.equal(ai.validEvent(jump, 6, 'natural'), false);
  for (const action of ['looks at the camera', 'sits on the sofa', 'is petted by owner'])
    assert.equal(ai.validEvent({...base, query: 'cat ' + action, action}, 6, 'cartoon'), false, action);
  assert.equal(ai.validEvent({...jump, confidence: .5}, 6, 'cartoon'), false, 'low confidence');
  assert.equal(ai.validEvent({...jump, query: 'cat meows and jumps'}, 6, 'cartoon'), false, 'no animal calls');
});

test('Gemini cartoon prompt lists the accents, schema requires one, and an original sound does not drop an accent', () => {
  const prompt = gemini.prompt(8, 'cartoon');
  for (const id of style.TYPE_IDS) assert.match(prompt, new RegExp('- ' + id + ':'));
  assert.match(prompt, /merely being visible is never a reason/);
  assert.doesNotMatch(gemini.prompt(8), /boing/, 'natural prompt unchanged');
  assert.deepEqual(gemini.responseSchema('cartoon').properties.events.items.properties.cartoon.enum, [...style.TYPE_IDS, 'none']);
  assert.equal(gemini.responseSchema('natural'), gemini.RESPONSE_SCHEMA);
  const entries = gemini.entries(JSON.stringify({events: [
    {timestamp: '00:01.0', subject: 'cat', action: 'jumps onto sofa', surface: 'air', query: 'cat jumps onto sofa', evidence: 'leaves floor', placement: 'foreground', originalAudioHasSound: true, confidence: .9, cartoon: 'boing'},
    {timestamp: '00:04.0', subject: 'dog', action: 'paw lands', surface: 'tile', query: 'dog paw lands on tile', evidence: 'paw down', placement: 'foreground', originalAudioHasSound: true, confidence: .9, cartoon: 'none'},
    {timestamp: '00:06.0', subject: 'cat', action: 'jumps', surface: 'air', query: 'cat jumps', evidence: 'far away', placement: 'background', originalAudioHasSound: false, confidence: .9, cartoon: 'boing'}]}));
  const segment = {start: 10, duration: 8, key: 'k'.repeat(24)};
  const cartoon = ai.geminiEvents(entries, segment, 'cartoon');
  assert.equal(cartoon.kept.length, 1); assert.equal(cartoon.kept[0].cartoon, 'boing'); assert.equal(cartoon.kept[0].time, 11);
  assert.equal(cartoon.rejected.length, 2, 'natural contact with original sound and the distant jump are dropped');
  const natural = ai.geminiEvents(entries, segment, 'natural');
  assert.equal(natural.kept.length, 0);
});

test('Gemini file choice for an accent asks for that accent, not for a natural contact', () => {
  const event = style.cartoonize({...base, query: 'cat falls off bed', action: 'falls off bed'});
  assert.match(gemini.choicePrompt(event, [asset('Slide Whistle Down.wav')]), /cartoon accent/);
  assert.match(gemini.choicePrompt({...base, query: 'paw on tile'}, []), /No cartoon, comic or designed sounds/);
});

test('settings keep the style choice and reject unknown styles', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-style-')); t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const protection = {available: async () => true, encrypt: async s => Buffer.from(s), decrypt: async b => b.toString()};
  const settings = new Settings(dir, protection); await settings.init();
  assert.equal(settings.value.sfxStyle, 'cartoon');
  await settings.save({sfxStyle: 'natural'}); assert.equal(settings.value.sfxStyle, 'natural');
  await assert.rejects(() => settings.save({sfxStyle: 'loud'}), /Phong cách âm/);
  const again = new Settings(dir, protection); await again.init();
  assert.equal(again.value.sfxStyle, 'natural', 'the choice survives a restart');
});

test('end to end (mock): a jump gets a cartoon boing on the SFX layer, on top of a clear original sound, unreviewed', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'foley-cartoon-')); t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'Cartoon Boing 03.wav'); await fs.writeFile(file, 'fixture-wav');
  const natural = path.join(dir, 'dog paw wood.wav'); await fs.writeFile(natural, 'fixture-wav');
  const engine = {dataDir: dir, ffmpeg: 'mock', cancelled: false, progress() {}, saveLibrary: async () => {}, embeddingIndexError: true,
    library: [{id: 'boing', name: 'Cartoon Boing 03.wav', path: file, duration: 2.5, tags: 'cartoon boing', size: 11},
      {id: 'paw', name: 'dog paw wood.wav', path: natural, duration: .8, tags: 'dog paw wood footsteps', size: 11}],
    probe: async () => ({hasAudio: true, duration: 2.5}), run: async () => ({stderr: ''})};
  const jump = {...base, id: 'j', query: 'dog jumps onto sofa', action: 'jumps onto sofa', reason: 'dog leaves the floor'};
  let sawPrompt = '';
  const dependencies = {vision: {analyze: async () => ({events: [jump], usage: {localCalls: 1, cacheHits: 0}, partial: false})},
    originalSound: async () => ({present: true, peakDb: -20, bedDb: -45}),
    epidemic: {search: async () => { throw Error('no search'); }, download: async () => { throw Error('no download'); }},
    fetcher: async (_url, init) => { const content = JSON.parse(init.body).messages[0].content; sawPrompt = content;
      const data = JSON.parse(content.split('DATA_JSON\n')[1]);
      return Response.json({message: {content: JSON.stringify({assetId: data.candidates[0].assetId, confidence: .9, trimIn: 0, duration: 2, reason: 'fixture'})}}); }};
  const options = {model: 'qwen3-vl:2b-instruct', sfxSource: 'local', maxSearches: 1, maxDownloads: 1, useCache: false};
  const result = await auto.analyze(engine, {key: 'v', cache: dir, duration: 6, hasAudio: true}, options, new AbortController().signal, dependencies);
  assert.equal(result.events.length, 1);
  const cue = result.events[0];
  assert.equal(cue.sfxId, 'boing'); assert.equal(cue.layer, 'sfx'); assert.equal(cue.cartoon, 'boing'); assert.equal(cue.approved, false);
  assert.equal(cue.duration, style.cartoonType('boing').maxCue, 'accent is capped to a short one-shot'); assert.equal(cue.gainDb, -10);
  assert.match(sawPrompt, /cartoon accent/);
  // Natural style on the same clip: the jump is not a contact, so nothing is added.
  const off = await auto.analyze(engine, {key: 'v', cache: dir, duration: 6, hasAudio: true}, {...options, sfxStyle: 'natural'}, new AbortController().signal, dependencies);
  assert.equal(off.events.length, 0);
});
