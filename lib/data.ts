import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import verified from './verified.json';
import { ids, type Dataset, type SourceId } from './types';

type Check = {
  source: SourceId;
  revision: string | null;
  payload: string | null;
  checked: string;
  success: string | null;
  first_seen: string;
  error: string | null;
};
const seed = verified as unknown as Dataset;
const MAX_CHECK_AGE = 36 * 60 * 60 * 1000;

export function readData(file = process.env.FINMON_DB || 'data/monitor.sqlite', now = Date.now()): Dataset {
  const sources = { ...seed };
  const rows = new Map<SourceId, Check>();
  // Die Datenbank liegt im Laufzeit-Volume und gehört nicht in das Next.js-Bundle.
  if (existsSync(/* turbopackIgnore: true */ file)) {
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(file, { readOnly: true });
      db.exec('PRAGMA busy_timeout=1500; PRAGMA query_only=ON;');
      const checks = db
        .prepare(
          'SELECT c.*,r.payload,r.first_seen FROM checks c LEFT JOIN revisions r ON r.source=c.source AND r.hash=c.revision',
        )
        .all() as unknown as Check[];
      for (const check of checks) rows.set(check.source, check);
    } catch (e) {
      console.error('Statistikdatenbank nicht lesbar', e instanceof Error ? e.message : 'SQLite');
    } finally {
      db?.close();
    }
  }
  for (const key of ids) {
    const row = rows.get(key);
    let source = { ...seed[key], error: 'Geprüfter Startdatensatz – Import ausstehend' as string | null };
    if (row?.payload && row.revision && row.success) {
      try {
        if (createHash('sha256').update(row.payload).digest('hex') !== row.revision) throw new Error();
        const raw = JSON.parse(row.payload);
        if (raw.schema !== 1 || raw.dataset !== seed[key].dataset || !raw.data) throw new Error();
        source = {
          ...raw,
          hash: row.revision,
          firstSeen: row.first_seen,
          checked: row.checked,
          success: row.success,
          error:
            row.error || (now - Date.parse(row.success) > MAX_CHECK_AGE ? 'Aktualisierung überfällig' : null),
        };
      } catch {
        source.error = 'Ungültiger Datenstand – geprüfter Startdatensatz';
      }
    } else if (row?.error) {
      source.error = row.error + ' – geprüfter Startdatensatz';
      source.checked = row.checked;
    }
    Object.assign(sources, { [key]: source });
  }
  return sources;
}
