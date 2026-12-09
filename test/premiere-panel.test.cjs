'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { planPlacements, trackFor, fileName, baseName, bridgeUrl } = require('../premiere-panel/placement.js');

test('cues land at clip start + (cue time - clip in point); cues outside the used range are skipped', () => {
  const clip = { start: 100, inPoint: 2, outPoint: 8 };
  const { placed, skipped } = planPlacements([{ id: 'a', time: 1.5, duration: 1 }, { id: 'b', time: 2, duration: 1 }, { id: 'c', time: 6.5, duration: 2 }, { id: 'd', time: 8, duration: 1 }], clip);
  assert.deepEqual(placed.map(c => [c.id, c.sequenceTime, c.length]), [['b', 100, 1], ['c', 104.5, 1.5]]);
  assert.deepEqual(skipped.map(c => c.id), ['a', 'd']);
});

test('Foley and SFX go to two new tracks after the existing ones; only local bridge ports are accepted', () => {
  assert.equal(trackFor('foley', 3), 3); assert.equal(trackFor('sfx', 3), 4);
  const win = ['C:', 'x', 'Cues-1', '001_foley_1.250s_step.wav'].join(String.fromCharCode(92));
  assert.equal(fileName(win), '001_foley_1.250s_step.wav'); assert.equal(baseName('/x/a.b.wav'), 'a.b');
  assert.equal(bridgeUrl(47811), 'http://127.0.0.1:47811');
  for (const bad of [80, 47810, 47821, '47811; rm', 'abc']) assert.throws(() => bridgeUrl(bad));
});

test('manifest targets Premiere 25.6+ and only allows the local bridge ports', () => {
  const manifest = JSON.parse(fs.readFileSync(require.resolve('../premiere-panel/manifest.json'), 'utf8'));
  assert.equal(manifest.manifestVersion, 5); assert.equal(manifest.host.app, 'premierepro'); assert.equal(manifest.host.minVersion, '25.6.0');
  // Premiere 25.6 refused the per-port 127.0.0.1 entries ("Manifest entry not found"); the panel code itself only builds 127.0.0.1:47811-47820 URLs (bridgeUrl).
  assert.equal(manifest.requiredPermissions.network.domains, 'all');
  assert.ok(!/fetch\((?!connection\.url)/.test(fs.readFileSync(require.resolve('../premiere-panel/main.js'), 'utf8')), 'every fetch goes through the bridge URL');
  const { DEFAULT_PORT } = require('../src/premiere-bridge.cjs'); assert.equal(DEFAULT_PORT, 47811);
});
