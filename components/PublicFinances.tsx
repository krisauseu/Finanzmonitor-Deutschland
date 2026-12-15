'use client';
import { useState } from 'react';
import { type Dataset, type Sector, type Ministry } from '@/lib/types';
import {
  latest,
  format,
  mrd,
  eur,
  monthNames,
  share,
  flows,
  expenseColors,
  sectors,
  shortPeriod,
  flagLabel,
  humanDate,
} from '@/lib/finance';
import { Choice, Provenance, YearPicker, Select, External } from './Controls';
import { Bars, DataTable, Donut, Metrics, Section, palette, Explanation } from './Charts';

export function Title({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children && <div className="toolbar">{children}</div>}
    </div>
  );
}
function delta(a: number, b: number) {
  return b > 0 ? (a >= b ? '+' : '') + format(share(a - b, b), 1) + ' %' : '–';
}
const byValue = (a: { value: number }, b: { value: number }) => b.value - a.value;

export function Taxes({ data }: { data: Dataset }) {
  const tax = data.taxes.data;
  const [mode, setMode] = useState<'month' | 'ytd'>('month');
  const prior = mode === 'month' ? 'previous' : 'previousYtd';
  const label = monthNames[tax.month - 1];
  const period = (mode === 'ytd' ? 'Januar bis ' : '') + label + ' ' + tax.year;
  const total = tax.total[mode];
  const types = tax.types.map((v) => ({ name: v.name, value: v[mode], previous: v[prior] })).sort(byValue);
  const levels = tax.levels.map((v) => ({ name: v.name, value: v[mode], previous: v[prior] }));
  const year = latest(data.national.data);
  return (
    <>
      <Title title="Steuereinnahmen" subtitle={'Kassen-Ist · ' + period + ' · ohne reine Gemeindesteuern'}>
        <Choice
          value={mode}
          options={{ month: label, ytd: 'Seit Januar' }}
          onChange={setMode}
          label="Steuerzeitraum"
        />
      </Title>
      <div className="detail-grid tax-grid">
        <Section title="Verteilung" extra={<span className="chip">{period}</span>}>
          <Donut values={levels.map((v) => v.value)}>
            <span>Steuern gesamt</span>
            <strong>{format(total / 1000, 2)}</strong>
            <span>Mrd. €</span>
          </Donut>
          <div className="legend-list">
            {levels.map((l, i) => (
              <div key={l.name}>
                <i style={{ background: palette[i] }} />
                {l.name}
                <small>{format(share(l.value, total), 1)} %</small>
                <b>{mrd(l.value)}</b>
              </div>
            ))}
          </div>
          <p className="footnote">
            Nach Bundesergänzungszuweisungen. Der Anteil der Gemeinden umfasst hier nur Gemeinschaftsteuern.
          </p>
        </Section>
        <Section title="Größte Steuerarten" extra={<span className="chip">Vor Verteilung</span>}>
          <Bars
            items={types.slice(0, 7).map((x) => ({ ...x, note: format(share(x.value, total), 1) + ' %' }))}
            accent="var(--green)"
          />
          <div className="headline-note">
            <strong>{delta(total, tax.total[prior])}</strong> gegenüber dem Vorjahreszeitraum mit{' '}
            {mrd(tax.total[prior])}.
          </div>
        </Section>
      </div>
      <Section title="Steuerarten im Einzelnen">
        <p className="footnote">
          Die Tabelle enthält auch negative Kassenwerte, etwa durch Erstattungen. Die Umsatzsteuer enthält die
          Einfuhrumsatzsteuer.
        </p>
        <DataTable
          title="Alle Steuerarten"
          headers={['Steuerart', 'Mio. € ' + tax.year, 'Mio. € ' + (tax.year - 1), 'Differenz in Mio. €']}
          source={'BMF · ' + period + ' · ohne reine Gemeindesteuern'}
          open
          rows={types.map((t) => [
            t.name,
            format(t.value, 3),
            format(t.previous, 3),
            format(t.value - t.previous, 3),
          ])}
        />
      </Section>
      <Explanation>
        Die Kassenstatistik erfasst Zahlungen zum Buchungszeitpunkt. Für den Gesamtstaat verwendet der
        Geldkreislauf periodengerechte VGR-Werte. Im Jahr {year.year} waren das {mrd(year.D2REC + year.D5REC)}{' '}
        Steuern. Die beiden Statistiken dürfen nicht addiert werden.
      </Explanation>
      <Provenance
        sources={[
          ['taxes', data.taxes],
          ['national', data.national],
        ]}
      >
        Stand der Steuerdatei {humanDate(data.taxes.updated)}. Die beiden Grafiken zeigen dieselben Einnahmen
        aus unterschiedlichen Blickwinkeln.
      </Provenance>
    </>
  );
}

type Mode = 'economic' | 'tasks' | 'sectors';
export function Spending({ data }: { data: Dataset }) {
  const [mode, setMode] = useState<Mode>('economic');
  const [chosen, setYear] = useState<number | null>(null);
  const [view, setView] = useState<'amount' | 'share'>('amount');
  const years = (mode === 'tasks' ? data.functions : data.national).data.map((r) => r.year);
  const year = chosen && years.includes(chosen) ? chosen : latest(years);
  const nat = data.national.data.find((r) => r.year === year);
  const cof = data.functions.data.find((r) => r.year === year);
  const total = mode === 'tasks' ? cof!.total : nat!.TE;
  const print = (v: number) => (view === 'amount' ? mrd(v) : eur(share(v, total), 2));
  const quarter = latest(data.quarterly.data);
  const taskItems =
    cof?.groups.toSorted(byValue).map((g, i) => ({
      name: g.name,
      value: g.value,
      color: palette[i],
      note: format(share(g.value, total), 1) + ' %',
      detail: (
        <>
          <p>COFOG · {g.code} · Teilbereiche in Mrd. €</p>
          <Bars items={g.items.toSorted(byValue)} compact />
        </>
      ),
    })) ?? [];
  const economicItems = nat
    ? flows(nat)
        .right.filter((f) => f.key !== 'surplus')
        .map((f, i) => ({
          name:
            (
              {
                cash: 'Monetäre Sozialleistungen',
                services: 'Soziale Sachleistungen',
                wages: 'Arbeitnehmerentgelt',
                invest: 'Bruttoinvestitionen',
              } as Record<string, string>
            )[f.key] ?? f.name,
          value: f.value,
          color: expenseColors[i],
          note: format(share(f.value, total), 1) + ' %',
          detail: (
            <p>
              {f.detail} <b>{f.formula}</b>
              {f.key === 'otherOut' && <> Davon entfallen {mrd(nat.D41PAY)} auf Zinsen.</>}
            </p>
          ),
        }))
    : [];

  return (
    <>
      <Title
        title="Staatsausgaben"
        subtitle={
          'Deutschland · ' +
          (mode === 'tasks'
            ? 'Aufgaben nach COFOG'
            : mode === 'sectors'
              ? 'Staatliche Teilsektoren'
              : 'Gesamtstaat nach ESVG 2010') +
          ' · ' +
          flagLabel(mode === 'tasks' ? cof!.flags : nat!.flags)
        }
      >
        <YearPicker year={year} years={years} onChange={setYear} />
        <Choice
          value={mode}
          options={{ economic: 'Nach Art', tasks: 'Aufgaben', sectors: 'Sektoren' }}
          onChange={setMode}
          label="Gliederung der Ausgaben"
        />
      </Title>
      {mode === 'sectors' && nat ? (
        <Section title={'Einnahmen und Ausgaben ' + year}>
          <p className="footnote">
            Teilhaushalte enthalten Transfers untereinander. Nur die Salden lassen sich zum gesamtstaatlichen
            Saldo zusammenführen.
          </p>
          <div className="sector-grid">
            {(Object.keys(sectors) as Sector[]).map((k) => {
              const s = nat.sectors[k];
              return (
                <div className="sector" key={k}>
                  <h3>{sectors[k]}</h3>
                  <Bars
                    compact
                    max={Math.max(...Object.values(nat.sectors).flatMap((o) => [o.TE, o.TR]))}
                    items={[
                      { name: 'Einnahmen', value: s.TR, color: 'var(--green)' },
                      { name: 'Ausgaben', value: s.TE },
                    ]}
                  />
                  <div>
                    Saldo{' '}
                    <strong style={{ color: s.B9 < 0 ? 'var(--red)' : 'var(--green)' }}>{mrd(s.B9)}</strong>
                  </div>
                  <a className="text-link" href={'/zeitreise?sektor=' + k}>
                    Zeitreihe ansehen
                  </a>
                </div>
              );
            })}
          </div>
          <div className="headline-note">
            <strong>{mrd(nat.B9)}</strong> Finanzierungssaldo des Gesamtstaats
          </div>
        </Section>
      ) : (
        <>
          {mode === 'tasks' && (
            <Explanation>
              Die jüngste vollständige Aufteilung nach Aufgaben gilt für {latest(years)}. Ihr Revisionsstand
              ist eigenständig.
              {nat && nat.TE !== total && (
                <>
                  {' '}
                  Für {year} weist die VGR-Hauptreihe {mrd(nat.TE)} aus. Die folgenden Anteile beziehen sich
                  auf die COFOG-Summe von {mrd(total)}.
                </>
              )}
            </Explanation>
          )}
          <Section
            title={'Verwendung im Jahr ' + year}
            extra={
              <Choice
                value={view}
                options={{ amount: 'Betrag', share: 'Je 100 €' }}
                onChange={setView}
                label="Einheit der Ausgaben"
              />
            }
          >
            <div className="spend-split">
              <div className="spend-total">
                <Donut
                  values={(mode === 'tasks' ? taskItems : economicItems).map((v) => v.value)}
                  colors={mode === 'tasks' ? palette : expenseColors}
                >
                  <span>Gesamtausgaben</span>
                  <strong>{format(total / 1000, 2)}</strong>
                  <span>Mrd. €</span>
                </Donut>
                <p>
                  Öffne eine Position für {mode === 'tasks' ? 'ihre Untergruppen' : 'Details und Berechnung'}.
                </p>
              </div>
              <Bars items={mode === 'tasks' ? taskItems : economicItems} print={print} />
            </div>
          </Section>
        </>
      )}
      <Section
        title="Jüngstes Quartal"
        extra={
          <span className="chip">
            {shortPeriod(quarter.period)} · {flagLabel(quarter.flags)}
          </span>
        }
      >
        <Metrics
          items={[
            { name: 'Einnahmen', value: mrd(quarter.TR), color: 'var(--green)' },
            { name: 'Ausgaben', value: mrd(quarter.TE), color: 'var(--blue)' },
            { name: 'Saldo', value: mrd(quarter.B9), color: quarter.B9 < 0 ? 'var(--red)' : 'var(--green)' },
          ]}
        />
        <DataTable
          title="Quartale seit 2020"
          headers={['Quartal', 'Einnahmen in Mrd. €', 'Ausgaben in Mrd. €', 'Saldo in Mrd. €', 'Status']}
          source="Eurostat · gov_10q_ggnfa · S.13 · NSA"
          rows={data.quarterly.data
            .toReversed()
            .map((r) => [
              shortPeriod(r.period),
              format(r.TR / 1000, 3),
              format(r.TE / 1000, 3),
              format(r.B9 / 1000, 3),
              flagLabel(r.flags),
            ])}
        />
      </Section>
      <Provenance
        sources={
          mode === 'tasks'
            ? [
                ['functions', data.functions],
                ['national', data.national],
                ['quarterly', data.quarterly],
              ]
            : [
                ['national', data.national],
                ['quarterly', data.quarterly],
              ]
        }
      >
        VGR · Nominale Werte. Die Quartalswerte sind saisonal unbereinigt. Aufgaben und ökonomische Arten sind
        alternative Gliederungen.
      </Provenance>
    </>
  );
}

const planLabels: Record<Ministry['kind'], string> = {
  target: 'Soll',
  actual: 'Ist',
  draft: 'Regierungsentwurf',
};
export function Federal({ data }: { data: Dataset }) {
  const f = data.federal.data,
    years = data.ministries.data;
  const [scope, setScope] = useState<'prior' | 'budget' | 'ytd'>('ytd');
  const [ministry, select] = useState('target');
  const plan = years.find((y) => y.kind === ministry) ?? latest(years);
  const cur = f[scope],
    month = monthNames[f.month - 1];
  const names = {
    prior: 'Ist ' + (f.year - 1),
    budget: 'Soll ' + f.year,
    ytd: 'Jan.–' + month + ' ' + f.year,
  };
  const expenses = share(f.ytd.expenses, f.budget.expenses);
  const income = share(f.ytd.income, f.budget.income);
  return (
    <>
      <Title
        title="Bundeshaushalt"
        subtitle={'Kernhaushalt des Bundes · Vollzug bis ' + month + ' ' + f.year}
      >
        <Choice value={scope} onChange={setScope} options={names} label="Haushaltsstand" />
      </Title>
      <Section
        title={scope === 'ytd' ? 'Bisher gebucht' : 'Gesamtjahr'}
        extra={
          <span className="chip">
            {scope === 'budget' ? 'Planwert · ' : scope === 'ytd' ? 'Ist · ' : ''}
            {names[scope]}
          </span>
        }
      >
        <Metrics
          items={[
            {
              name: 'Ausgaben',
              value: mrd(cur.expenses),
              note:
                scope === 'ytd'
                  ? delta(cur.expenses, f.previousYtd.expenses) + ' zum Vorjahreszeitraum'
                  : undefined,
              color: 'var(--blue)',
            },
            {
              name: 'Einnahmen',
              value: mrd(cur.income),
              note: 'Davon Steuern ' + mrd(cur.taxes),
              color: 'var(--green)',
            },
            {
              name: 'Finanzierungssaldo',
              value: mrd(cur.balance),
              note: 'Einnahmen minus Ausgaben',
              color: cur.balance < 0 ? 'var(--red)' : 'var(--green)',
            },
          ]}
        />
      </Section>
      <div className="detail-grid">
        <Section title="Haushaltsvollzug" extra={<span className="chip">{f.year}</span>}>
          <p className="footnote">Anteil am Jahressoll bis einschließlich {month}</p>
          <div className="budget-rings">
            {[
              { name: 'Ausgaben', value: expenses, color: 'var(--blue)', target: f.budget.expenses },
              { name: 'Einnahmen', value: income, color: 'var(--green)', target: f.budget.income },
            ].map((x) => (
              <div key={x.name}>
                <Donut
                  colors={[x.color, '#253349']}
                  values={[Math.min(x.value, 100), Math.max(0, 100 - x.value)]}
                >
                  <strong>{format(x.value, 1)} %</strong>
                  <span>{x.name}</span>
                </Donut>
                <small>Soll {mrd(x.target)}</small>
              </div>
            ))}
          </div>
          <h3>Ausgewählte Positionen</h3>
          <p className="footnote">{names[scope]}</p>
          <dl className="data-list">
            {[
              { name: 'Investitionen', value: cur.investments },
              { name: 'Zinsausgaben', value: cur.interest },
              { name: 'Verteidigung', value: cur.defence },
            ].map((i) => (
              <div key={i.name}>
                <dt>{i.name}</dt>
                <dd>{mrd(i.value)}</dd>
              </div>
            ))}
          </dl>
          <p className="footnote">
            Investitionen und Zinsen sind ökonomische Arten. Verteidigung ist eine Aufgabe. Die Positionen
            können sich überschneiden.
          </p>
        </Section>
        <Section title="Ausgaben nach Aufgaben" extra={<span className="chip">{names[scope]}</span>}>
          <Bars
            items={cur.tasks
              .toSorted(byValue)
              .map((t) => ({ ...t, note: format(share(t.value, cur.expenses), 1) + ' %' }))}
          />
        </Section>
      </div>
      <Section title="Vollzug im Vorjahresvergleich" extra={<span className="chip">Januar bis {month}</span>}>
        <p className="footnote">
          Kumuliertes Ist beider Jahre bis zum gleichen Berichtsmonat. Die erste Zeile enthält die neun
          folgenden Aufgabenbereiche.
        </p>
        <DataTable
          title="Ausgaben im Vergleich"
          headers={['Aufgabe', 'Mio. € ' + (f.year - 1), 'Mio. € ' + f.year, 'Änderung']}
          source={'BMF · U8 · Januar bis ' + month + ' · ' + f.year}
          open
          rows={[
            [
              'Insgesamt',
              format(f.previousYtd.expenses, 2),
              format(f.ytd.expenses, 2),
              delta(f.ytd.expenses, f.previousYtd.expenses),
            ],
            ...f.ytd.tasks.map((v) => {
              const prior = f.previousYtd.tasks.find((t) => t.name === v.name)!;
              return [v.name, format(prior.value, 2), format(v.value, 2), delta(v.value, prior.value)];
            }),
          ]}
        />
        <p className="footnote">
          Für die historische Entwicklung seit 1995 zeigt die{' '}
          <a href="/zeitreise?sektor=S1311">Zeitreise zum Bund</a> die weiter gefassten Volkswirtschaftlichen
          Gesamtrechnungen.
        </p>
      </Section>
      <Section
        title="Ministerien und Einzelpläne"
        extra={
          <Select
            value={plan.kind}
            label="Einzelplanjahr"
            options={years.map((p) => ({ value: p.kind, label: planLabels[p.kind] + ' ' + p.year }))}
            onChange={select}
          />
        }
      >
        <div className="headline-note">
          <strong>{mrd(plan.total)}</strong> {planLabels[plan.kind]} {plan.year} · Gesamtjahr
          {plan.kind === 'draft' ? ' · noch kein verabschiedetes Soll in dieser Quelle' : ''}
        </div>
        <Bars
          items={plan.plans
            .toSorted(byValue)
            .slice(0, 6)
            .map((p) => ({ ...p, name: p.id + ' · ' + p.name }))}
          accent="var(--purple)"
        />
        <DataTable
          title="Alle Einzelpläne"
          headers={['Nummer', 'Einzelplan', 'Ausgaben in Mio. €']}
          rows={plan.plans.map((p) => [p.id, p.name, format(p.value, 3)])}
          source={'Bundeshaushalt Digital · ' + planLabels[plan.kind] + ' ' + plan.year}
        />
        <p className="footnote">
          Eigene Auswertung der Ausgabetitel ohne Sondervermögen. Verbindlich sind die{' '}
          <External href={data.ministries.url}>offiziellen Haushaltsdokumente</External>.
        </p>
      </Section>
      <Provenance
        sources={[
          ['federal', data.federal],
          ['ministries', data.ministries],
        ]}
      >
        Stand der Monatsübersichten {humanDate(data.federal.updated)}. Das Soll ist der Haushaltsplan für das
        volle Jahr. Der Vollzug ist ein kumuliertes Kassenergebnis und erlaubt keine lineare Prognose.
      </Provenance>
    </>
  );
}
