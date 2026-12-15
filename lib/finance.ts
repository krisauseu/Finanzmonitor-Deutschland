import type { National, DataModel, Sector } from './types';

export type Unit = 'second' | 'minute' | 'hour' | 'day' | 'year';
export const units: Record<Unit, string> = {
  second: 'Sekunde',
  minute: 'Minute',
  hour: 'Stunde',
  day: 'Tag',
  year: 'Jahr',
};
export const unitNames: Record<Unit, string> = {
  second: 'pro Sekunde',
  minute: 'pro Minute',
  hour: 'pro Stunde',
  day: 'pro Tag',
  year: 'im Jahr',
};
export const sectors: Record<Sector, string> = {
  S1311: 'Bund',
  S1312: 'Länder',
  S1313: 'Gemeinden',
  S1314: 'Sozialversicherung',
};
export const monthNames =
  'Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.split(' ');
export const latest = <T>(series: T[]) => series[series.length - 1];
export function yearSeconds(year: number) {
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 1000;
}
export const perSecond = (millions: number, year: number) => (millions * 1e6) / yearSeconds(year);
export function toEuro(millions: number, year: number, unit: Unit) {
  if (unit === 'year') return millions * 1e6;
  return perSecond(millions, year) * { second: 1, minute: 60, hour: 3600, day: 86400 }[unit];
}
export function share(part: number, total: number) {
  if (!Number.isFinite(total) || total === 0) throw new RangeError('Bezugswert fehlt');
  return (part * 100) / total;
}
export function compare(
  millions: number,
  mode: 'nominal' | 'real' | 'gdp',
  economy: DataModel['economy'][number],
) {
  if (mode === 'gdp') return share(millions, economy.gdp);
  return mode === 'real' ? share(millions, economy.deflator) / 1000 : millions / 1000;
}
const numberFormats = Array.from(
  { length: 7 },
  (_, i) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: i, maximumFractionDigits: i }),
);
export const format = (x: number, digits = 0) =>
  Number.isFinite(x)
    ? numberFormats[digits].format(Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).replace('-', '−')
    : '–';
export const mrd = (value: number, digits = 2) => format(value / 1000, digits) + ' Mrd. €';
export const eur = (value: number, digits = 0) => format(value, digits) + ' €';
export function amountParts(millions: number, year: number, unit: Unit) {
  const value = toEuro(millions, year, unit);
  const [base, suffix, digits] =
    unit === 'year' || unit === 'day'
      ? ([1e9, 'Mrd. €', 2] as const)
      : unit === 'hour'
        ? ([1e6, 'Mio. €', 2] as const)
        : ([1, '€', 0] as const);
  return [
    format(value / base, Math.abs(value / base) > 0 && Math.abs(value / base) < 0.005 ? 4 : digits),
    suffix,
  ];
}
export const humanDate = (iso: string | null) => {
  if (!iso) return 'ohne Datumsangabe';
  if (iso.includes('-Q')) return iso.slice(-1) + '. Quartal ' + iso.slice(0, 4);
  if (iso.length === 4) return iso;
  if (iso.length === 7) return monthNames[Number(iso.slice(5)) - 1] + ' ' + iso.slice(0, 4);
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
};
export function quarterEnd(period: string) {
  const year = +period.slice(0, 4),
    month = +period.slice(-1) * 3;
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}
const berlinDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const berlinOffset = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  timeZoneName: 'shortOffset',
});
const berlinClock = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export const clockTime = (time: number) => berlinClock.format(time);
export function dayStart(time: number) {
  const fields = Object.fromEntries(berlinDate.formatToParts(time).map((p) => [p.type, +p.value]));
  const isoMidnight = Date.UTC(fields.year, fields.month - 1, fields.day);
  // European clock changes occur at 01:00 UTC, so the offset here is also the offset at local midnight.
  const zone = berlinOffset.formatToParts(isoMidnight).find((p) => p.type === 'timeZoneName')!.value;
  return isoMidnight - Number(zone.replace('GMT', '')) * 3600000;
}
export function flagLabel(flags: string) {
  const labels: Record<string, string> = {
    p: 'Vorläufig',
    e: 'Geschätzt',
    b: 'Zeitreihenbruch',
    d: 'Abweichende Definition',
  };
  return flags
    ? flags
        .split(' ')
        .map((k) => labels[k] ?? k)
        .join(' · ')
    : 'Amtlicher Wert';
}
export const shortPeriod = (t: string) =>
  t.includes('-Q') ? 'Q' + t.slice(-1) + ' ' + t.slice(0, 4) : humanDate(t);
export const tax = (r: National) => r.D2REC + r.D5REC;
export type FlowEntry = {
  key: string;
  name: string;
  value: number;
  color: string;
  formula: string;
  detail: string;
  path: string;
};
export const incomeColors = ['#42e4bb', '#32d3bd', '#34bbc7'];
export const expenseColors = ['#78afff', '#729eff', '#868fff', '#9b8afa', '#ab85f8', '#be91f6'];
export const deficitColor = '#ff8278';
export function flows(row: National) {
  const left: FlowEntry[] = [
    {
      key: 'tax',
      name: 'Steuern',
      value: tax(row),
      color: incomeColors[0],
      formula: 'D.2 + D.5',
      detail:
        'Produktions- und Importabgaben sowie laufende Einkommen- und Vermögensteuern. Vermögenswirksame Steuern sind wie in der Destatis-Defizittabelle unter den übrigen Einnahmen erfasst.',
      path: '/steuern',
    },
    {
      key: 'social',
      name: 'Sozialbeiträge',
      value: row.D61REC,
      color: incomeColors[1],
      formula: 'D.61',
      detail:
        'Nettosozialbeiträge umfassen tatsächliche und unterstellte Beiträge nach den Volkswirtschaftlichen Gesamtrechnungen.',
      path: '/soziales',
    },
    {
      key: 'otherIn',
      name: 'Weitere Einnahmen',
      value: row.TR - tax(row) - row.D61REC,
      color: incomeColors[2],
      formula: 'TR − D.2 − D.5 − D.61',
      detail:
        'Berechneter Rest. Dazu gehören Verkäufe, Vermögenseinkommen, Transfers und vermögenswirksame Steuern.',
      path: '/quellen#national',
    },
  ];
  const right: FlowEntry[] = [
    {
      key: 'cash',
      name: 'Geldleistungen',
      value: row.D62PAY,
      color: expenseColors[0],
      formula: 'D.62',
      detail:
        'Monetäre Sozialleistungen wie Renten, Kindergeld und Arbeitslosengeld, die an private Haushalte ausgezahlt werden.',
      path: '/ausgaben',
    },
    {
      key: 'services',
      name: 'Sachleistungen',
      value: row.D632PAY,
      color: expenseColors[1],
      formula: 'D.632',
      detail:
        'Soziale Sachleistungen aus gekaufter Marktproduktion, etwa Behandlungen und Arzneimittel, die die Krankenkassen bezahlen.',
      path: '/ausgaben',
    },
    {
      key: 'wages',
      name: 'Personal',
      value: row.D1PAY,
      color: expenseColors[2],
      formula: 'D.1',
      detail:
        'Arbeitnehmerentgelt für Beschäftigte des Staates inklusive der Sozialbeiträge der Arbeitgeber.',
      path: '/ausgaben',
    },
    {
      key: 'goods',
      name: 'Vorleistungen',
      value: row.P2,
      color: expenseColors[3],
      formula: 'P.2',
      detail: 'Waren und Dienstleistungen, die der Staat für den laufenden Betrieb einkauft und verbraucht.',
      path: '/ausgaben',
    },
    {
      key: 'invest',
      name: 'Investitionen',
      value: row.P5,
      color: expenseColors[4],
      formula: 'P.5',
      detail:
        'Bruttoinvestitionen, etwa in Gebäude, Verkehrswege und Ausrüstung, einschließlich Vorratsveränderungen.',
      path: '/ausgaben',
    },
    {
      key: 'otherOut',
      name: 'Weitere Ausgaben',
      value: row.TE - row.D62PAY - row.D632PAY - row.D1PAY - row.P2 - row.P5,
      color: expenseColors[5],
      formula: 'TE − D.62 − D.632 − D.1 − P.2 − P.5',
      detail: 'Berechneter Nettorest. Dazu zählen unter anderem Zinsen, Subventionen und Transfers.',
      path: '/ausgaben',
    },
  ];
  const diff = row.TE - row.TR;
  if (diff > 0)
    left.push({
      key: 'gap',
      name: 'Finanzierungslücke',
      value: diff,
      color: deficitColor,
      formula: 'TE − TR',
      detail:
        'Die Ausgaben übersteigen die Einnahmen. Die Lücke gleicht die Grafik rechnerisch aus. Sie misst keine neue Kreditaufnahme.',
      path: '/schulden',
    });
  if (diff < 0)
    right.push({
      key: 'surplus',
      name: 'Überschuss',
      value: -diff,
      color: incomeColors[0],
      formula: 'TR − TE',
      detail:
        'Die Einnahmen übersteigen die Ausgaben. Der Überschuss ist der positive Finanzierungssaldo und keine Ausgabe.',
      path: '/zeitreise',
    });
  return { left, right, volume: Math.max(row.TE, row.TR) };
}
export function grouping(items: Record<string, number>, count: number) {
  const sorted = Object.entries(items)
    .map(([name, value]) => ({ name, value }))
    .filter((f) => f.value > 0)
    .sort((a, b) => b.value - a.value);
  return sorted.length <= count
    ? sorted
    : [
        ...sorted.slice(0, count - 1),
        { name: 'Weitere', value: sorted.slice(count - 1).reduce((a, b) => a + b.value, 0) },
      ];
}
