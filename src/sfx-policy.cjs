'use strict';
const {normalize} = require('./core.cjs');
const {isCartoon, cartoonCompatible} = require('./sfx-style.cjs');

// These are explicit metadata contradictions, not proof of what the file sounds like.
const MATERIALS = [
  ['wood', /\b(?:wood|wooden|timber)\b/], ['metal', /\b(?:metal|metallic|steel|iron|copper|aluminium|aluminum)\b/],
  ['stone', /\b(?:stone|rock|gravel|pebble|concrete|asphalt)\b/], ['paper', /\b(?:paper|cardboard)\b/],
  ['glass', /\bglass\b/], ['plastic', /\bplastic\b/], ['fabric', /\b(?:fabric|cloth|clothing)\b/],
  ['grass', /\b(?:grass|grassy)\b/], ['earth', /\b(?:dirt|mud|sand|soil)\b/]
];
const SUBJECTS = [
  ['human', /\b(?:human|person|people|man|woman|shoes?|boots?|sneakers?)\b/],
  ['dog', /\b(?:dog|canine|puppy)\b/], ['cat', /\b(?:cat|feline|kitten)\b/],
  ['cow', /\b(?:cow|cattle|bovine)\b/], ['horse', /\b(?:horse|equine)\b/],
  ['bird', /\b(?:bird|chicken|duck|goose)\b/]
];
const ACTIONS = [
  ['footstep', /\b(?:footsteps?|footfalls?|steps?|walking|running|walk|run|hooves|hoofsteps?|lands?|landing|landed)\b/],
  ['impact', /\b(?:impact(?:s|ing)?|lands?|landing|landed|drops?|dropped|dropping|hit|hits|hitting|thud(?:s|ding)?|tap|taps|tapping|clack(?:s|ing)?|slam(?:s|ming)?|knock(?:s|ing)?|slap|slaps|slapping|bang|bangs|banging|thump|thumps|thumping|clunk|clunks|clunking|bump|bumps|bumping|pat|pats|patting|pop|pops|popping|clang|clangs|clanging|ding|dings|dinging|snap|snaps|snapping|crack|cracks|smack|smacks)\b/],
  ['friction', /\b(?:rustle|rustles|rustling|crinkle|crinkles|crinkling|scrape|scrapes|scraping|scratch|scratches|scratching|drag|dragging|grind|grinding|creak|creaks|creaking|squeak|squeaks|squeaking|crush|crushing|crunch|crunching)\b/],
  ['splash', /\b(?:splash|splashes|splashing|splat|splats|splatting)\b/],
  ['mechanism', /\b(?:click|clicks|clicking|rattle|rattles|rattling)\b/],
  ['flap', /\b(?:flap|flaps|flapping)\b/], ['roll', /\b(?:roll|rolls|rolling)\b/],
  ['engine', /\b(?:engine|motor|rev|revving|idling)\b/]
];
// One-shot contacts: a library file longer than this is almost always a music bed or a montage.
const ONE_SHOT = ['footstep', 'impact', 'splash', 'mechanism', 'flap'];
const ONE_SHOT_MAX_SOURCE_SECONDS = 15, ONE_SHOT_MAX_CUE_SECONDS = 1.5;
function categories(text, groups) { return groups.filter(([, pattern]) => pattern.test(text)).map(([name]) => name); }
function contradicts(a, b) { return a.length > 0 && b.length > 0 && !a.some(value => b.includes(value)); }
function baseName(asset) { return String(asset.name || asset.title || '').replace(/\.[a-z0-9]{2,5}$/i, ''); }
function folders(asset) { return String(asset.relative || '').split(/[\/]+/).slice(0, -1).map(normalize).filter(Boolean); }
// Music, memes and voice clips are not Foley. Judged from file and folder names only: "ES_Title - Artist"
// is Epidemic's music naming (their SFX end in " - Epidemic Sound"); a music folder ("nhạc", "music", "bgm")
// counts only when no deeper folder is an SFX folder.
function musicOrVoice(asset) {
  const base = baseName(asset), text = normalize(base + ' ' + (asset.tags || '')), dirs = folders(asset);
  if (/^ES_.+ - .+$/i.test(base) && !/ - Epidemic Sound$/i.test(base)) return true;
  if (/\b(?:memes?|instrumental|remix|intro|outro|jingle|voices?|says|saying|mouth|songs?|music|musical|y2mate|ringtone)\b/.test(text)) return true;
  if (dirs.some(d => /\b(?:memes?|voices?|vocals?)\b/.test(d))) return true;
  const sfxDir = dirs.some(d => /\b(?:sfx\w*|sounds?|effects?|soundeffects?|foley)\b/.test(d));
  return !sfxDir && dirs.some(d => /^(?:nhac|music|bgm|songs?)\b/.test(d));
}
function natural(asset) {
  const text = normalize((asset.name || asset.title || '') + ' ' + (asset.tags || ''));
  return Number.isFinite(asset.duration) && asset.duration > 0 && asset.duration <= 30 && !musicOrVoice(asset)
    && !/\b(?:cartoon\w*|boing\w*|bonk\w*|whoosh\w*|swish\w*|memes?|music|songs?|interface|synth\w*|digital glitch)\b/.test(text);
}
function oneShot(event) { return categories(normalize(event.query || ''), ACTIONS).some(action => ONE_SHOT.includes(action)); }
function compatible(event, asset) {
  // A cartoon accent (sfx-style.cjs) is matched on its own terms: the file must name that accent.
  if (isCartoon(event)) return cartoonCompatible(event, asset, musicOrVoice);
  if (!natural(asset)) return false;
  const query = normalize(event.query), metadata = normalize((asset.name || asset.title || '') + ' ' + (asset.tags || ''));
  if (/\b(?:barking|meow\w*|chirp\w*|mooing|growl\w*|roar\w*|vocal\w*|speech|laugh\w*|ambien\w*|atmospher\w*)\b/.test(metadata)) return false;
  if (/\bbark\b/.test(metadata) && !/\b(?:tree|wood|wooden)\b/.test(metadata)) return false;
  if (contradicts(categories(query, MATERIALS), categories(metadata, MATERIALS))) return false;
  const subjects = categories(metadata, SUBJECTS);
  if (contradicts(categories(query, SUBJECTS), subjects)) return false;
  if (/\banimals?\b/.test(query) && subjects.includes('human') && subjects.length === 1) return false;
  // A subject word ("dog") is not enough: when the event names a physical action, the file must name it too.
  const wanted = categories(query, ACTIONS), offered = categories(metadata, ACTIONS);
  if (wanted.length && !wanted.some(action => offered.includes(action))) return false;
  if (oneShot(event) && asset.duration > ONE_SHOT_MAX_SOURCE_SECONDS) return false;
  return true;
}
// The same file copied into several folders must not fill the candidate list.
function dedupe(assets) {
  const seen = new Set();
  return assets.filter(asset => {
    const key = [normalize(baseName(asset)), asset.size ?? '', Number.isFinite(asset.duration) ? asset.duration.toFixed(2) : ''].join('|');
    if (seen.has(key)) return false; seen.add(key); return true;
  });
}
module.exports = {natural, compatible, musicOrVoice, oneShot, dedupe, ONE_SHOT_MAX_SOURCE_SECONDS, ONE_SHOT_MAX_CUE_SECONDS};
