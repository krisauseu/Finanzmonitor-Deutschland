'use client';
import { useState } from 'react';
import { type Dataset, type Sector } from '@/lib/types';
import { useSearchParams } from 'next/navigation';
import {
  latest,
  format,
  mrd,
  share,
  compare,
  shortPeriod,
  flagLabel,
  humanDate,
  quarterEnd,
  sectors,
} from '@/lib/finance';
import { Choice, Provenance, YearPicker, Select } from './Controls';
import { Bars, DataTable, Metrics, Section, Explanation, Plot } from './Charts';
import { Title } from './PublicFinances';

export function DebtView({ data }: { data: Dataset }) {
  const series = data.debt.data;
  const end = latest(series);
  const [range, setRange] = useState<'five' | 'ten' | 'all'>('ten');
  const [period, choose] = useState(end.period);
  const rows = range === 'all' ? series : series.slice(range === 'five' ? -21 : -41);
  const current = rows.find((p) => p.period === period) ?? end;
  const date = humanDate(quarterEnd(current.period));
  const before = series.find(
    (p) => p.period === String(+current.period.slice(0, 4) - 1) + current.period.slice(4),
  );
  const diff = before ? current.GD - before.GD : 0;
  const years = data.national.data.slice(-11);
  const [i, change] = useState(years.length - 1);
  const selected = years[Math.min(i, years.length - 1)];
  const level = series.find((p) => p.period === selected.year + '-Q4');
  const economy = data.economy.data.find((e) => e.year === selected.year);
  return (
    <>
      <Title
        title="Schulden und Zinsen"
        subtitle="Konsolidierte Bruttoschulden des Gesamtstaats nach Maastricht"
      >
        <Choice
          value={range}
          options={{ five: '5 Jahre', ten: '10 Jahre', all: 'Seit 2000' }}
          onChange={(v) => {
            setRange(v);
            choose(end.period);
          }}
          label="Zeitraum Schulden"
        />
      </Title>
      <Section
        title="Schuldenstand"
        extra={
          <Select
            value={current.period}
            options={rows.toReversed().map((r) => ({ value: r.period, label: shortPeriod(r.period) }))}
            onChange={choose}
            label="Stichtag der Schulden"
          />
        }
      >
        <Metrics
          items={[
            {
              name: 'Bestand am ' + date,
              value: mrd(current.GD),
              color: 'var(--purple)',
              note: flagLabel(current.flags),
            },
            {
              name: 'Änderung zum Vorjahr',
              value: before ? (diff > 0 ? '+' : '') + mrd(diff) : '–',
              note: before ? 'Gegenüber ' + humanDate(quarterEnd(before.period)) : 'Kein Vergleichsquartal',
            },
            {
              name: 'Veränderungsrate',
              value: before ? format(share(diff, before.GD), 2) + ' %' : '–',
              note: 'Binnen vier Quartalen',
            },
          ]}
        />
        <Plot
          labels={rows.map((r) => r.period.slice(0, 4))}
          dates={rows.map((r) => shortPeriod(r.period))}
          lines={[{ name: 'Maastricht-Schulden', color: '#b294ff', values: rows.map((r) => r.GD / 1000) }]}
          unit="Mrd. €"
          at={rows.indexOf(current)}
          onSelect={(n) => choose(rows[n].period)}
          precision={2}
        />
        <div className="under">
          <small>Quartalsenden · Punkt im Diagramm wählen oder Pfeiltasten verwenden</small>
          <button className="text-link" onClick={() => choose(end.period)}>
            Aktuellster Stand
          </button>
        </div>
        <DataTable
          title="Schulden nach Quartal"
          headers={[
            'Stichtag',
            'Bestand in Mio. €',
            'Einlagen und Bargeld',
            'Wertpapiere',
            'Kredite',
            'Status',
          ]}
          source="Eurostat · gov_10q_ggdebt · GD in Mio. Euro"
          rows={rows
            .toReversed()
            .map((r) => [
              humanDate(quarterEnd(r.period)),
              ...[r.GD, r.F2, r.F3, r.F4].map((v) => format(v, 1)),
              flagLabel(r.flags),
            ])}
        />
      </Section>
      <div className="detail-grid">
        <Section title="Schuldenarten" extra={<span className="chip">{date}</span>}>
          <Bars
            max={current.GD}
            accent="var(--purple)"
            items={[
              { name: 'Schuldverschreibungen', value: current.F3 },
              { name: 'Kredite', value: current.F4 },
              { name: 'Bargeld und Einlagen', value: current.F2 },
            ].map((s) => ({ ...s, note: format(share(s.value, current.GD), 1) + ' %' }))}
          />
          <p className="footnote">
            Der Bestand ist ein Stichtagswert. Wir schreiben ihn nicht mit der Defizitrate fort. Auch
            Finanztransaktionen oder Veränderungen der Kassenbestände bewegen den Schuldenstand.
          </p>
        </Section>
        <Section title="Zinsausgaben" extra={<span className="chip">{selected.year}</span>}>
          <div className="headline-note">
            <strong>{mrd(selected.D41PAY)}</strong> {format(share(selected.D41PAY, selected.TE), 2)} % der
            Ausgaben
          </div>
          <Plot
            labels={years.map((r) => String(r.year))}
            lines={[{ name: 'Zinsen D.41', color: '#88b3ff', values: years.map((v) => v.D41PAY / 1000) }]}
            at={i}
            onSelect={change}
            unit="Mrd. € pro Jahr"
            precision={2}
          />
          {level && economy && (
            <p className="footnote">
              Schuldenquote Ende {selected.year} rechnerisch {format(share(level.GD, economy.gdp), 1)} % des
              nominalen BIP. {flagLabel(economy.flags)}.
            </p>
          )}
        </Section>
      </div>
      <Provenance
        sources={[
          ['debt', data.debt],
          ['national', data.national],
          ['economy', data.economy],
        ]}
      >
        Zinsen sind eine laufende Ausgabe und bereits in den Staatsausgaben enthalten. Für die Schulden der
        Bundesländer gilt eine andere statistische Abgrenzung.
      </Provenance>
    </>
  );
}

type Price = 'nominal' | 'real' | 'gdp';
const scopes = { S13: 'Gesamtstaat', ...sectors };
type Scope = 'S13' | Sector;
export function History({ data }: { data: Dataset }) {
  const [metric, change] = useState<Price>('nominal');
  const query = useSearchParams();
  const requested = query.get('sektor');
  const scope: Scope = requested && Object.hasOwn(scopes, requested) ? (requested as Scope) : 'S13';
  function changeScope(next: string) {
    const url = new URL(window.location.href);
    if (next === 'S13') url.searchParams.delete('sektor');
    else url.searchParams.set('sektor', next);
    window.history.replaceState(null, '', url);
  }
  const [chart, screen] = useState<'flows' | 'balance'>('flows');
  const [from, pickStart] = useState<number>(2000);
  const macro = data.economy.data;
  const national = data.national.data.filter(
    (r) => metric === 'nominal' || macro.some((e) => e.year === r.year),
  );
  const [year, setYear] = useState<number | null>(null);
  const start = Math.min(from, national[national.length - 2].year);
  const rows = national.filter((r) => r.year >= start);
  const current = rows.find((r) => r.year === year) ?? latest(rows);
  function convert(k: 'TR' | 'TE' | 'B9') {
    return rows.map((v) => {
      const value = (scope === 'S13' ? v : v.sectors[scope])[k];
      return metric === 'nominal'
        ? value / 1000
        : compare(
            value,
            metric,
            macro.find((e) => e.year === v.year)!,
          );
    });
  }
  const revenue = convert('TR'),
    expenses = convert('TE'),
    balance = convert('B9');
  const at = rows.indexOf(current);
  const lines =
    chart === 'flows'
      ? [
          { name: 'Einnahmen', values: revenue, color: '#41dfb7' },
          { name: 'Ausgaben', values: expenses, color: '#83abff' },
        ]
      : [{ name: 'Finanzierungssaldo', values: balance, color: '#fca197' }];
  const unit = metric === 'gdp' ? '% des BIP' : 'Mrd. €';
  const print = (v: number) => format(v, 2) + (metric === 'gdp' ? ' %' : ' Mrd. €');
  const diff = expenses[at] - expenses[0];
  return (
    <>
      <Title
        title="Zeitreise"
        subtitle={'Die öffentlichen Finanzen von ' + national[0].year + ' bis ' + latest(national).year}
      >
        <Choice
          value={metric}
          options={{ nominal: 'Nominal', real: 'Preisbereinigt', gdp: 'BIP-Anteil' }}
          onChange={change}
          label="Vergleichsmaßstab"
        />
      </Title>
      <Section
        title={scopes[scope] + ' · ' + current.year}
        extra={
          <div className="tools">
            <Select
              label="Startjahr"
              value={String(start)}
              options={national.slice(0, -1).map((r) => ({ value: String(r.year), label: 'Ab ' + r.year }))}
              onChange={(v) => {
                pickStart(+v);
                setYear(null);
              }}
            />
            <YearPicker year={current.year} years={rows.map((v) => v.year)} onChange={setYear} />
          </div>
        }
      >
        <Metrics
          items={[
            { name: 'Einnahmen', value: print(revenue[at]), color: 'var(--green)' },
            { name: 'Ausgaben', value: print(expenses[at]), color: 'var(--blue)' },
            {
              name: 'Finanzierungssaldo',
              value: print(balance[at]),
              color: balance[at] >= 0 ? 'var(--green)' : 'var(--red)',
            },
          ]}
        />
        <div className="chart-mode">
          <Select
            calendar={false}
            label="Staatssektor"
            options={Object.entries(scopes).map(([value, label]) => ({ value, label }))}
            value={scope}
            onChange={changeScope}
          />
          <Choice
            value={chart}
            options={{ flows: 'Einnahmen & Ausgaben', balance: 'Saldo' }}
            onChange={screen}
            label="Zeitreihe"
          />
        </div>
        <Plot
          labels={rows.map((r) => String(r.year))}
          lines={lines}
          unit={unit}
          at={at}
          onSelect={(i) => setYear(rows[i].year)}
          includeZero={chart === 'balance'}
          precision={2}
        />
        <div className="under">
          <small>Jahr im Diagramm wählen oder Pfeiltasten verwenden</small>
          <button className="text-link" onClick={() => setYear(null)}>
            Zum letzten Jahr
          </button>
        </div>
        <div className="headline-note">
          <strong>
            {diff > 0 ? '+' : ''}
            {metric === 'gdp' ? format(diff, 2) + ' Prozentpunkte' : print(diff)}
          </strong>{' '}
          Veränderung der Ausgaben von {start} bis {current.year}
          {metric === 'real' ? ' in Preisen von 2020' : ''}.
        </div>
        <DataTable
          title="Jahresvergleich"
          headers={['Jahr', 'Einnahmen in ' + unit, 'Ausgaben in ' + unit, 'Saldo in ' + unit, 'Status VGR']}
          source={
            'Eurostat · gov_10a_main · ' +
            scope +
            ' · ' +
            scopes[scope] +
            (metric === 'nominal' ? '' : ' · nama_10_gdp') +
            (metric === 'real' ? ' · Preise von 2020' : '')
          }
          rows={rows
            .map((r, i) => [
              r.year,
              format(revenue[i], 3),
              format(expenses[i], 3),
              format(balance[i], 3),
              flagLabel(r.flags),
            ])
            .reverse()}
        />
      </Section>
      {scope !== 'S13' && (
        <Explanation>
          Teilsektor {scope} · {scopes[scope]} nach VGR. Die Einnahmen und Ausgaben enthalten gegenseitige
          Transfers. Nur die Salden der vier Teilsektoren lassen sich addieren.
          {scope === 'S1311' &&
            ' Der Bund in der VGR umfasst auch Extrahaushalte und weicht vom Kernhaushalt im Bereich Bund ab.'}
        </Explanation>
      )}
      <Explanation>
        {metric === 'real'
          ? 'Preisbereinigte Beträge in Euro von 2020. Der nominale Jahresbetrag wird durch den BIP-Deflator des Jahres geteilt und mit 100 multipliziert. Der Deflator bildet die Preise der gesamten inländischen Produktion ab.'
          : metric === 'gdp'
            ? 'Der jeweilige Jahresbetrag geteilt durch das nominale Bruttoinlandsprodukt desselben Jahres ergibt den BIP-Anteil. Unterschiede zwischen Quoten stehen in Prozentpunkten.'
            : 'Nominale Beträge stehen in Preisen des jeweiligen Jahres. Für eine Betrachtung ohne den allgemeinen Preisanstieg wähle „Preisbereinigt“.'}
        {metric !== 'nominal' && (
          <>
            {' '}
            BIP-Daten {current.year} · {flagLabel(macro.find((r) => r.year === current.year)!.flags)}.
          </>
        )}
      </Explanation>
      <Provenance
        sources={[
          ['national', data.national],
          ['economy', data.economy],
        ]}
      >
        Die Reihe verwendet den jeweils letzten geprüften Revisionsstand. Abweichungen zwischen
        unterschiedlichen Veröffentlichungen sind möglich. Vor 1999 in Euro umgerechnete Beträge.
      </Provenance>
    </>
  );
}
