import test from 'node:test';
import assert from 'node:assert/strict';
import { cueAt, defaultCues, duration, parseProgramme, programmeUrl, validSeconds } from '../lib/broadcast';
const parse = (q = '') => parseProgramme(new URL(q, 'https://finmon.feichti.dev').searchParams);
test('Der Regieplan ist exakt zwölf Minuten lang und schleifenfest', () => {
  const config = parse();
  assert.deepEqual(config.cues, defaultCues);
  assert.equal(duration(config.cues), 720);
  assert.equal(programmeUrl(config), '/stream');
  const boundaries = [0, 180, 300, 420, 540, 600, 720];
  const names = ['fluss', 'steuern', 'soziales', 'bund', 'schulden', 'zeitreise', 'fluss'];
  for (const [i, t] of boundaries.entries()) {
    assert.equal(cueAt(config, t).scene, names[i]);
    assert.equal(cueAt(config, t).progress, 0);
    if (i) assert.equal(cueAt(config, t - 0.001).scene, names[i - 1]);
    assert.equal(cueAt(config, t + 720 * 999).scene, names[i]);
  }
  assert.equal(cueAt(config, 240).progress, 0.5);
  assert.equal(cueAt(config, -2).progress, 0);
});
test('Studio-URL behält die Auswahl, die Dauer, Pause und reduzierte Bewegung', () => {
  const config = parse('?scenes=bund,fluss&seconds=15,2&pause=1&reduced=1');
  assert.deepEqual(config, {
    cues: [
      { scene: 'bund', seconds: 15 },
      { scene: 'fluss', seconds: 2 },
    ],
    paused: true,
    reduced: true,
  });
  assert.deepEqual(parse(programmeUrl(config)), config);
  assert.equal(cueAt(config, 16).scene, 'bund');
  assert.equal(cueAt({ ...config, paused: false }, 16).scene, 'fluss');
  assert.equal(parse('?scene=schulden').cues.length, 1);
});
test('Unbekannte oder doppelte Szenen und ungültige Zeiten werden verworfen', () => {
  assert.deepEqual(parse('?scenes=__proto__,constructor,hallo').cues, defaultCues);
  assert.deepEqual(parse('?scenes=bund,bund,zeitreise&seconds=1,10,3601').cues, [
    { scene: 'bund', seconds: 120 },
    { scene: 'zeitreise', seconds: 120 },
  ]);
  for (const x of [0, 1, -1, Infinity, NaN, 2.1, 3601]) assert.equal(validSeconds(x), false);
  assert.ok(validSeconds(2) && validSeconds(3600));
});
