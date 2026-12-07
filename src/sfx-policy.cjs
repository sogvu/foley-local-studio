'use strict';
const {normalize} = require('./core.cjs');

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
  ['footstep', /\b(?:footsteps?|footfalls?|steps?|walking|running|walk|run|hooves|hoofsteps?)\b/],
  ['impact', /\b(?:impact(?:s|ing)?|hit|hits|hitting|thud(?:s|ding)?|tap|taps|tapping|clack(?:s|ing)?|slam(?:s|ming)?|knock(?:s|ing)?|slap|slaps|slapping|bang|bangs|banging|thump|thumps|thumping|clunk|clunks|clunking|bump|bumps|bumping|pat|pats|patting|pop|pops|popping|clang|clangs|clanging|ding|dings|dinging|snap|snaps|snapping|crack|cracks|smack|smacks)\b/],
  ['friction', /\b(?:rustle|rustles|rustling|crinkle|crinkles|crinkling|scrape|scrapes|scraping|scratch|scratches|scratching|drag|dragging|grind|grinding|creak|creaks|creaking|squeak|squeaks|squeaking|crush|crushing|crunch|crunching)\b/],
  ['splash', /\b(?:splash|splashes|splashing|splat|splats|splatting)\b/],
  ['mechanism', /\b(?:click|clicks|clicking|rattle|rattles|rattling)\b/],
  ['flap', /\b(?:flap|flaps|flapping)\b/], ['roll', /\b(?:roll|rolls|rolling)\b/],
  ['engine', /\b(?:engine|motor|rev|revving|idling)\b/]
];
function categories(text, groups) { return groups.filter(([, pattern]) => pattern.test(text)).map(([name]) => name); }
function contradicts(a, b) { return a.length > 0 && b.length > 0 && !a.some(value => b.includes(value)); }
function natural(asset) {
  const text = normalize((asset.name || asset.title || '') + ' ' + (asset.tags || ''));
  return Number.isFinite(asset.duration) && asset.duration > 0 && asset.duration <= 30
    && !/\b(?:cartoon\w*|boing\w*|bonk\w*|whoosh\w*|swish\w*|memes?|music|songs?|interface|synth\w*|digital glitch)\b/.test(text);
}
function compatible(event, asset) {
  if (!natural(asset)) return false;
  const query = normalize(event.query), metadata = normalize((asset.name || asset.title || '') + ' ' + (asset.tags || ''));
  if (/\b(?:barking|meow\w*|chirp\w*|mooing|growl\w*|roar\w*|vocal\w*|speech|laugh\w*|ambien\w*|atmospher\w*)\b/.test(metadata)) return false;
  if (/\bbark\b/.test(metadata) && !/\b(?:tree|wood|wooden)\b/.test(metadata)) return false;
  if (contradicts(categories(query, MATERIALS), categories(metadata, MATERIALS))) return false;
  const subjects = categories(metadata, SUBJECTS);
  if (contradicts(categories(query, SUBJECTS), subjects)) return false;
  if (/\banimals?\b/.test(query) && subjects.includes('human') && subjects.length === 1) return false;
  return !contradicts(categories(query, ACTIONS), categories(metadata, ACTIONS));
}
module.exports = {natural, compatible};
