import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readData } from '../lib/data';
import { ids } from '../lib/types';
import verified from '../lib/verified.json';

test('Ohne Erstimport bleiben geprüfte Werte und Warnungen sichtbar', () => {
  const data = readData('/nicht-vorhanden/monitor.sqlite');
  for (const key of ids) {
    assert.deepEqual(data[key].data, verified[key].data);
    assert.match(data[key].error!, /Startdatensatz/);
  }
});

test('Geprüfte Revision bleibt bei Ausfall verfügbar, Alter und Hashfehler werden erkannt', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'finmon-test-'));
  const file = join(dir, 'monitor.sqlite');
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec(
    'CREATE TABLE revisions(source, hash, first_seen, payload); CREATE TABLE checks(source, revision,checked,success,error);',
  );
  const stamp = '2026-11-01T10:00:00Z';
  const raw = { ...verified.national, title: 'Testrevision' };
  const payload = JSON.stringify(raw);
  const hash = createHash('sha256').update(payload).digest('hex');
  db.prepare('INSERT INTO revisions VALUES(?,?,?,?)').run('national', hash, stamp, payload);
  db.prepare('INSERT INTO checks VALUES(?,?,?,?,?)').run('national', hash, stamp, stamp, null);
  const now = Date.parse(stamp);
  const ok = readData(file, now).national;
  assert.equal(ok.hash, hash);
  assert.equal(ok.error, null);
  assert.equal(ok.title, raw.title);
  assert.match(readData(file, now + 37 * 3600000).national.error!, /überfällig/);
  db.exec("UPDATE checks SET error='Abruf fehlgeschlagen'");
  const failure = readData(file, now).national;
  assert.equal(failure.hash, ok.hash);
  assert.equal(failure.success, stamp);
  assert.equal(failure.error, 'Abruf fehlgeschlagen');
  db.exec("UPDATE revisions SET payload='{}'");
  const corrupt = readData(file, now).national;
  assert.equal(corrupt.hash, verified.national.hash);
  assert.match(corrupt.error!, /Ungültig/);
});
