'use strict';
// SFX style presets. "natural": few real contact sounds, original audio first (docs/sfx-style-guide.md).
// "cartoon": comic accents (boing, slide whistle, bonk, zip…) on real, visible actions, the way funny-animal
// compilation channels cut them (docs/sfx-style-cartoon.md). Both styles stay evidence-based: an animal or object
// being visible is never a reason for a sound, and every AI cue stays unreviewed until the editor listens.
const STYLES = ['cartoon', 'natural'], DEFAULT_STYLE = 'cartoon';
function sfxStyle(options = {}) { return STYLES.includes(options.sfxStyle) ? options.sfxStyle : DEFAULT_STYLE; }

// Order matters: the first type whose trigger matches the action wins (startle before jump, fall before land).
// search: English words for the local index and Epidemic. file: what the file name/tags must say.
const CARTOON_TYPES = [
  {id: 'sting', vi: 'giật mình', hint: 'startled: jumps back, flinches, freezes in shock, puffs up',
    trigger: /\b(?:startl\w*|spook\w*|flinch\w*|recoil\w*|jump(?:s|ed|ing)? back|scared|frighten\w*|shock\w*|surpris\w*|puff(?:s|ed|ing)? up)\b/,
    search: 'cartoon surprise sting', file: /\b(?:surprise\w*|shock\w*|startle\w*|sting|stinger|dun dun\w*|alarm\w*|reveal)\b/, maxCue: 1.5},
  {id: 'slide_down', vi: 'còi trượt xuống', hint: 'falls, tumbles, slips and falls, rolls off, topples over (start of the fall)',
    trigger: /\b(?:fall(?:s|ing)?|fell|tumbl\w*|slip(?:s|ped|ping)?|trip(?:s|ped|ping)?|toppl\w*|flop(?:s|ped|ping)?|rolls? off|falls? off|loses? balance)\b/,
    search: 'slide whistle down cartoon fall', file: /\b(?:slide whistle\w*|whistle (?:down|descend\w*|fall\w*)|falling whistle|cartoon fall\w*|descend\w*)\b/, maxCue: 2},
  {id: 'bonk', vi: 'bonk / cốc đầu', hint: 'head or body bumps into a wall, door, glass or another animal; is hit by a falling object',
    trigger: /\b(?:bonk\w*|bump(?:s|ed|ing)?|collid\w*|crash(?:es|ed|ing)? into|walks? into|runs? into|head ?butt\w*|hit(?:s|ting)? (?:its |his |her |the )?head|smack\w*)\b/,
    search: 'cartoon bonk head hit', file: /\b(?:bonk\w*|bong|boink|cartoon (?:hit|impact|punch|knock)\w*|head (?:hit|bump)\w*|knock\w*)\b/, maxCue: 1},
  {id: 'splat', vi: 'splat', hint: 'face-plants or belly-flops into snow, mud, water, food or a cushion',
    trigger: /\b(?:splat\w*|face ?plant\w*|belly ?flop\w*|plops? into|lands? (?:face first|in (?:the )?(?:snow|mud|water|food)))\b/,
    search: 'cartoon splat', file: /\b(?:splat\w*|squish\w*|squelch\w*|plop\w*)\b/, maxCue: 1},
  {id: 'skid', vi: 'phanh trượt', hint: 'skids, brakes or slides to a sudden stop on floor or ice',
    trigger: /\b(?:skid\w*|brak(?:e|es|ed|ing)|stops? (?:suddenly|short)|slides? to a stop|screech\w*)\b/,
    search: 'cartoon skid stop', file: /\b(?:skid\w*|screech\w*|brake\w*|cartoon stop)\b/, maxCue: 1.5},
  {id: 'zip', vi: 'vút chạy', hint: 'dashes off, bolts away, zoomies, sprints out of frame',
    trigger: /\b(?:dash(?:es|ed|ing)?|bolt(?:s|ed|ing)?|zoom\w*|sprint\w*|runs? (?:off|away|out)|races? (?:off|away)|flees?|darts? (?:off|away))\b/,
    search: 'cartoon zip run away fast', file: /\b(?:zip\w*|zoom\w*|cartoon run\w*|run ?away|dash\w*|whoosh\w*|swoosh\w*|swish\w*)\b/, maxCue: 1.5},
  {id: 'boing', vi: 'boing / lò xo', hint: 'jumps up, leaps, pounces, bounces, springs onto something (take-off frame)',
    trigger: /\b(?:jump(?:s|ed|ing)?|leap(?:s|t|ed|ing)?|pounc\w*|hop(?:s|ped|ping)?|bounc\w*|spring(?:s|ing)? (?:up|onto)|sprang)\b/,
    search: 'cartoon boing jump spring', file: /\b(?:boing\w*|sproing\w*|spring\w*|bounce\w*|jaw harp|doing)\b/, maxCue: 1.2},
  {id: 'pop', vi: 'pop', hint: 'head pops out of a box, bag, blanket or hole; suddenly appears or peeks in',
    trigger: /\b(?:pops? (?:out|up|in)|peek\w*|emerg\w*|sticks? (?:its |his |her )?head (?:out|in|up)|appears? suddenly)\b/,
    search: 'cartoon pop', file: /\b(?:pop\w*|bloop\w*|blip\w*|plop\w*|cork)\b/, maxCue: .6},
  {id: 'tiptoe', vi: 'rón rén', hint: 'sneaks, tiptoes, creeps or stalks slowly toward something',
    trigger: /\b(?:sneak\w*|tiptoe\w*|creep(?:s|ing)?|crept|stalk(?:s|ed|ing)?|prowl\w*)\b/,
    search: 'cartoon tiptoe sneak pizzicato', file: /\b(?:tiptoe\w*|sneak\w*|pizzicato|creep\w*)\b/, maxCue: 3},
  {id: 'whoosh', vi: 'vụt / whoosh', hint: 'fast paw swipe, swat, spin, flip or whip-fast head turn',
    trigger: /\b(?:swip\w*|swat\w*|spin(?:s|ning)?|spun|flip(?:s|ped|ping)?|whips? (?:around|its head)|twirl\w*)\b/,
    search: 'fast whoosh swish', file: /\b(?:whoosh\w*|swoosh\w*|swish\w*|swipe\w*|whip\w*)\b/, maxCue: 1}
];
const TYPE_IDS = CARTOON_TYPES.map(type => type.id);
const CARTOON_ACTION = new RegExp(CARTOON_TYPES.map(type => type.trigger.source).join('|'));
function cartoonType(id) { return CARTOON_TYPES.find(type => type.id === id) || null; }
function lower(value) { return String(value || '').toLowerCase(); }

// Which accent fits a detected action. The model's own pick wins when it names a known type; otherwise the
// action words decide; an action with no comic counterpart (a footstep, a scratch) keeps its natural sound.
function typeForEvent(event) {
  if (event?.cartoon === 'none') return null; // the model judged it a natural contact
  if (cartoonType(event?.cartoon)) return cartoonType(event.cartoon);
  const text = lower(event?.action) + ' | ' + lower(event?.query);
  return CARTOON_TYPES.find(type => type.trigger.test(text)) || null;
}

// The event keeps its time, evidence and the original (natural) query; only the sound request changes.
function cartoonize(event) {
  const type = typeForEvent(event);
  if (!type) return event;
  return {...event, cartoon: type.id, naturalQuery: event.naturalQuery || event.query, query: type.search, layer: 'sfx',
    reason: event.reason || event.evidence || ''};
}
// Accents go on the designed-SFX layer (A3 in Premiere), next to transitions; natural Foley stays on A2.
function isCartoon(event) { return !!cartoonType(event?.cartoon); }

// A cartoon accent must come from a file that says it is that accent; music, songs, voices and long beds never qualify.
function cartoonCompatible(event, asset, musicOrVoice) {
  const type = cartoonType(event?.cartoon);
  if (!type || !asset || !(Number.isFinite(asset.duration) && asset.duration > 0 && asset.duration <= 15)) return false;
  if (musicOrVoice && musicOrVoice(asset)) return false;
  const text = lower((asset.name || asset.title || '') + ' ' + (asset.tags || '') + ' ' + (asset.relative || ''));
  if (/\b(?:music|songs?|vocals?|voices?|speech|laugh\w*|bark\w*|meow\w*|ambien\w*|atmospher\w*)\b/.test(text)) return false;
  return type.file.test(text);
}

module.exports = {STYLES, DEFAULT_STYLE, sfxStyle, CARTOON_TYPES, TYPE_IDS, CARTOON_ACTION, cartoonType, typeForEvent, cartoonize, isCartoon, cartoonCompatible};
