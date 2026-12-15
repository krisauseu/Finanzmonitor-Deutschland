import test from 'node:test';
import assert from 'node:assert/strict';
import { asCsv } from '../lib/csv';
import { operatorLinks } from '../lib/operator';

test('CSV schützt Zitate und Formelanfänge und bewahrt negative Zahlen', () => {
  const data = asCsv(
    ['Steuer', 'Wert'],
    [
      ['mit "Zitat"', '−1.234,56'],
      ['=Test', 0],
      ['+Wer', 5],
    ],
    'BMF',
  );
  assert.match(data, /^\ufeff"Steuer";"Wert"/);
  assert.ok(data.includes('"mit ""Zitat""";"-1.234,56"'));
  assert.ok(data.includes('"\u0027=Test";"0"'));
  assert.ok(data.includes('"\u0027+Wer";"5"'));
  assert.ok(data.endsWith('"Quelle";"BMF"'));
});

test('Nur gültige öffentliche HTTPS-Links erscheinen im Footer', (t) => {
  const original = { ...process.env };
  t.after(() => {
    process.env = original;
  });
  process.env.FINMON_IMPRINT_URL = 'https://example.org/impressum';
  process.env.FINMON_PRIVACY_URL = 'javascript:alert(0)';
  assert.deepEqual(operatorLinks(), [{ href: 'https://example.org/impressum', label: 'Impressum' }]);
  process.env.FINMON_IMPRINT_URL = 'https://name:password@example.org';
  assert.deepEqual(operatorLinks(), []);
});
