'use client';
import { useState, type CSSProperties } from 'react';
import { MapPinned } from 'lucide-react';
import type { Dataset } from '@/lib/types';
import { latest, format, mrd, eur, share, humanDate } from '@/lib/finance';
import { LandMap, mapData } from './LandMap';
import { Choice, Provenance, Select, External } from './Controls';
import { DataTable, Section, Plot } from './Charts';
import { Title } from './PublicFinances';

export function Regions({ data }: { data: Dataset }) {
  const series = data.states.data;
  const [date, changeDate] = useState(latest(series).date);
  const [mode, setMode] = useState<'amount' | 'perHead'>('perHead');
  const [region, setRegion] = useState('05');
  const current = series.find((s) => s.date === date) ?? latest(series);
  const model = mapData(current.states, mode);
  const { ordered, highest, color, amount } = model;
  const selected = ordered.find((r) => r.id === region)!;
  const all = current.total[mode];
  const labels = series.map((x) => x.date.slice(0, 4));
  const values = series.map(
    (s) => s.states.find((r) => r.id === region)![mode] / (mode === 'perHead' ? 1 : 1000),
  );
  return (
    <>
      <Title
        title="Schulden der Bundesländer"
        subtitle="Länder einschließlich Gemeinden und Gemeindeverbänden · vorläufige Stichtagswerte"
      >
        <Select
          label="Berichtsstichtag"
          value={current.date}
          options={series.toReversed().map((x) => ({ value: x.date, label: humanDate(x.date) }))}
          onChange={changeDate}
        />
        <Choice
          value={mode}
          options={{ perHead: 'Pro Kopf', amount: 'Absolut' }}
          onChange={setMode}
          label="Darstellung der Schulden"
        />
      </Title>
      <div className="detail-grid map-grid">
        <section className="panel map-panel">
          <div className="map-top">
            <MapPinned size={20} />
            <span>{selected.name}</span>
            <strong>{amount(selected[mode])}</strong>
          </div>
          <LandMap model={model} selected={region} onSelect={setRegion} />
          <p className="map-credit">
            © <External href="https://www.bkg.bund.de">BKG</External> (2026){' '}
            <External href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</External> ·{' '}
            <External href="https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf">
              Datenquellen
            </External>{' '}
            · VG2500, 31.12.2025. Grenzen vereinfacht, beschriftet und eingefärbt.
          </p>
        </section>
        <Section title="Die 16 Länder" extra={<span className="chip">{humanDate(current.date)}</span>}>
          <div className="map-average">
            {mode === 'perHead' ? 'Länder und Gemeinden pro Kopf' : 'Länder und Gemeinden gesamt'}{' '}
            <b>{amount(all)}</b>
          </div>
          <div className="rank-list">
            {ordered.map((state, i) => (
              <button
                key={state.id}
                aria-pressed={state.id === region}
                onClick={() => setRegion(state.id)}
                onMouseEnter={() => setRegion(state.id)}
                style={
                  {
                    '--rank-width': share(state[mode], highest) + '%',
                    '--rank-color': color(state[mode]),
                  } as CSSProperties
                }
              >
                <span>{i + 1}</span>
                <span>{state.name}</span>
                <span className="rank-bar">
                  <i />
                </span>
                <b>{amount(state[mode])}</b>
              </button>
            ))}
          </div>
        </Section>
      </div>
      <Section
        title={selected.name + ' seit 2016'}
        extra={
          <Select
            value={region}
            options={current.states
              .map((s) => ({ value: s.id, label: s.name }))
              .sort((a, b) => a.label.localeCompare(b.label, 'de'))}
            onChange={setRegion}
            label="Bundesland"
            calendar={false}
          />
        }
      >
        <div className="headline-note">
          <strong>{amount(selected[mode])}</strong> am {humanDate(current.date)} ·{' '}
          {mode === 'perHead' ? mrd(selected.amount) + ' insgesamt' : eur(selected.perHead) + ' pro Kopf'}
        </div>
        <Plot
          labels={labels}
          dates={series.map((s) => humanDate(s.date))}
          lines={[{ name: selected.name, values, color: '#41dfb7' }]}
          unit={mode === 'perHead' ? '€ je Einwohner' : 'Mrd. €'}
          at={series.indexOf(current)}
          onSelect={(v) => changeDate(series[v].date)}
          precision={mode === 'perHead' ? 0 : 2}
        />
        <DataTable
          title="Ländervergleich"
          source={'Statistisches Bundesamt (Destatis) · 71311-03 · ' + humanDate(current.date)}
          headers={['Land', 'Schulden in Mio. €', '€ pro Kopf']}
          rows={ordered.map((r) => [r.name, format(r.amount, 3), format(r.perHead, 2)])}
        />
      </Section>
      <Provenance sources={[['states', data.states]]}>
        Schulden beim nicht-öffentlichen Bereich zum Quartalsende. Der Bund und die Sozialversicherung bleiben
        außen vor. Keine Addition mit den Maastricht-Schulden. Die Bevölkerungsbasis stammt direkt aus der
        Schuldenstatistik.
      </Provenance>
    </>
  );
}
