import assert from 'node:assert/strict';
import test from 'node:test';
import {
  flows,
  grouping,
  share,
  toEuro,
  amountParts,
  yearSeconds,
  perSecond,
  dayStart,
  clockTime,
  quarterEnd,
  compare,
  format,
  tax,
} from '../lib/finance';
import verified from '../lib/verified.json';
import type { Dataset } from '../lib/types';
const sources = verified as unknown as Dataset;
const rows = sources.national.data;
const reference = rows.find((y) => y.year === 2025)!;
const total = (v: { value: number }[]) => v.reduce((sum, node) => sum + node.value, 0);
function near(a: number, b: number, tolerance = 1e-6) {
  assert.ok(Math.abs(a - b) <= tolerance, a + ' ≠ ' + b);
}

test('Perioden und Einheiten rechnen ohne Zwischenrundung', () => {
  assert.equal(yearSeconds(2024), 31622400);
  assert.equal(yearSeconds(2025), 31536000);
  assert.equal(yearSeconds(2100), 31536000);
  assert.equal(quarterEnd('2024-Q1'), '2024-03-31');
  assert.equal(quarterEnd('2025-Q4'), '2025-12-31');
  for (const { TE, year } of rows) {
    near(perSecond(TE, year), (TE * 1e6) / yearSeconds(year));
    near(toEuro(TE, year, 'minute'), perSecond(TE, year) * 60);
    near(toEuro(TE, year, 'hour'), perSecond(TE, year) * 3600);
    near(toEuro(TE, year, 'day'), (TE * 1e6) / (yearSeconds(year) / 86400), 0.00001);
    near(toEuro(TE, year, 'year'), TE * 1e6);
  }
  assert.deepEqual(amountParts(2270044, 2025, 'second'), ['71.983', '€']);
  assert.deepEqual(amountParts(2270044, 2025, 'year'), ['2.270,04', 'Mrd. €']);
  assert.equal(format(-132.104, 2), '−132,10');
  assert.equal(format(-0.001, 2), '0,00');
  assert.equal(format(NaN), '–');
  assert.equal(share(0, 20), 0);
  assert.throws(() => share(3, 0), RangeError);
  assert.throws(() => share(1, NaN), RangeError);
});

test('Berliner Mitternacht und echte Sekunden an beiden Zeitumstellungen', () => {
  for (const [date, expected] of [
    ['2026-03-29T18:17:00Z', '2026-03-28T23:00:00Z'],
    ['2026-10-25T18:17:00Z', '2026-10-24T22:00:00Z'],
    ['2026-12-31T23:01:00Z', '2026-12-31T23:00:00Z'],
    ['2026-08-15T21:59:59Z', '2026-08-14T22:00:00Z'],
  ]) {
    assert.equal(dayStart(Date.parse(date)), Date.parse(expected));
    assert.equal(clockTime(Date.parse(expected)), '00:00:00');
  }
  for (const [month, day, hours] of [
    [2, 29, 23],
    [9, 25, 25],
  ]) {
    const noon = Date.UTC(2026, month, day, 12);
    assert.equal(dayStart(noon + 86400000) - dayStart(noon), hours * 3600000);
  }
});

test('S.13 bleibt konsolidiert, jeder Euro gelangt genau einmal auf jede Seite', () => {
  assert.ok(rows.length >= 31);
  assert.ok(rows.some((x) => x.B9 > 0) && rows.some((x) => x.B9 < 0));
  for (const row of rows) {
    const { left, right, volume } = flows(row);
    assert.ok([...left, ...right].every((f) => f.value > 0));
    near(total(left), volume);
    near(total(right), volume);
    assert.equal(volume, Math.max(row.TE, row.TR));
    near(total(left.filter((i) => i.key !== 'gap')), row.TR);
    near(total(right.filter((i) => i.key !== 'surplus')), row.TE);
    near(share(total(right.filter((i) => i.key !== 'surplus')), row.TE), 100);
    near(left.find((i) => i.key === 'gap')?.value ?? 0, Math.max(0, -row.B9), 1);
    near(right.find((i) => i.key === 'surplus')?.value ?? 0, Math.max(0, row.B9), 1);
    near(
      row.B9,
      Object.values(row.sectors).reduce((a, r) => a + r.B9, 0),
      2,
    );
    assert.equal(tax(row), row.D2REC + row.D5REC);
  }
  const balanced = flows({ ...reference, TE: reference.TR, B9: 0 });
  assert.equal(
    [...balanced.left, ...balanced.right].some((f) => ['surplus', 'gap'].includes(f.key)),
    false,
  );
  assert.ok(Object.values(reference.sectors).reduce((s, y) => s + y.TE, 0) > reference.TE);
});

test('Nominal, preisbereinigt und BIP-Anteil haben unabhängige Nenner', () => {
  for (const row of rows) {
    const base = sources.economy.data.find((e) => e.year === row.year);
    if (!base) continue;
    near(compare(row.TE, 'nominal', base), row.TE / 1000);
    near(compare(row.TE, 'gdp', base), (row.TE / base.gdp) * 100);
    near(compare(row.TE, 'real', base), row.TE / 1000 / (base.deflator / 100));
    if (row.year === 2020) near(compare(row.TR, 'real', base), compare(row.TR, 'nominal', base));
  }
});

test('BMAS-Bänder erhalten Summen und trennen Zweige von der bereinigten Gesamtzeile', () => {
  for (const report of sources.social.data) {
    assert.equal(report.systems.length, 5);
    assert.notEqual(
      report.insurance,
      report.systems.reduce((s, n) => s + n.payments, 0),
    );
    for (const node of [report, ...report.systems]) {
      const income = grouping(node.sources, 4),
        expense = grouping(node.functions, 4);
      assert.ok(income.length <= 4 && expense.length <= 4);
      near(total(income), node.funding, 5);
      near(total(expense), 'payments' in node ? node.payments : report.insurance, 5);
    }
  }
});

test('Kassen-Ist stimmt sowohl nach Steuerarten als auch nach Empfänger', () => {
  const t = sources.taxes.data;
  for (const k of ['month', 'previous', 'ytd', 'previousYtd'] as const) {
    near(
      t.total[k],
      t.types.reduce((n, x) => n + x[k], 0),
      0.01,
    );
    near(
      t.total[k],
      t.levels.reduce((n, x) => n + x[k], 0),
      0.01,
    );
  }
  if (sources.taxes.period === '2026-10') assert.ok(t.types.some((x) => x.month < 0));
});

test('COFOG nutzt die eigene Revision, Länder und Maastricht bleiben getrennt', () => {
  for (const x of sources.functions.data) {
    assert.equal(x.groups.length, 10);
    near(x.total, total(x.groups), 5);
    for (const g of x.groups) near(g.value, total(g.items), 3);
  }
  for (const x of sources.states.data) {
    assert.equal(new Set(x.states.map((s) => s.id)).size, 16);
    near(
      x.total.amount,
      x.states.reduce((a, s) => a + s.amount, 0),
      0.5,
    );
  }
  for (const x of sources.debt.data) near(x.GD, x.F2 + x.F3 + x.F4, 1);
});
