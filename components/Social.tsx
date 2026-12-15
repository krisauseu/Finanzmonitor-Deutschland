'use client';
import { useState, type CSSProperties } from 'react';
import {
  ShieldCheck,
  HeartPulse,
  Accessibility,
  BriefcaseBusiness,
  HandHeart,
  UserRoundCheck,
  Pause,
  Play,
} from 'lucide-react';
import type { Dataset, Social } from '@/lib/types';
import { latest, format, mrd, grouping, humanDate, shortPeriod } from '@/lib/finance';
import { IconButton, Provenance, YearPicker, Select, SourceLink } from './Controls';
import { Conduits, Hub } from './Flow';
import { DataTable, Section, Explanation, Bars } from './Charts';
import { Title } from './PublicFinances';

const names = ['Alle Zweige', 'Rente', 'Krankenversicherung', 'Pflege', 'Unfall', 'Arbeitslosigkeit'];
const icons = [ShieldCheck, UserRoundCheck, HeartPulse, HandHeart, Accessibility, BriefcaseBusiness];

export function SocialChart({ report, index }: { report: Social; index: number }) {
  const branch = report.systems[index - 1],
    choice = branch ?? report;
  const left = grouping(choice.sources, 4).map((v, i) => ({
    ...v,
    key: 'funding' + i,
    color: ['#41deb5', '#44d8bf', '#39c5ce', '#55b2cd'][i],
  }));
  const right = grouping(choice.functions, 4).map((v, i) => ({
    ...v,
    key: 'payment' + i,
    color: ['#77acff', '#8595ff', '#9b8cff', '#b58ef4'][i],
  }));
  const Icon = icons[index];
  const out = branch ? branch.payments : report.insurance;
  const volume = Math.max(
    choice.funding,
    out,
    ...[left, right].map((arr) => (arr[0].value * arr.length * 148) / 395),
  );
  const legend = (items: typeof left) => (
    <div className="social-nodes">
      {items.map((v) => (
        <div key={v.key} style={{ '--accent': v.color } as CSSProperties}>
          <span>{v.name}</span>
          <b>{mrd(v.value)}</b>
        </div>
      ))}
    </div>
  );
  return (
    <div className="social-chart">
      <div className="social-totals">
        <div>
          Finanzierung <strong>{mrd(choice.funding)}</strong>
        </div>
        <div>
          Leistungen <strong>{mrd(out)}</strong>
        </div>
      </div>
      <div className="social-diagram">
        {legend(left)}
        <div className="pipe-space">
          <Conduits left={left} right={right} volume={volume} />
          <Hub>
            <Icon className="social-icon" strokeWidth={1.4} />
            <b>{index === 2 ? 'Gesundheit' : names[index]}</b>
            <span>BMAS · {report.year}</span>
          </Hub>
        </div>
        {legend(right)}
      </div>
    </div>
  );
}
export function SocialView({ data }: { data: Dataset }) {
  const [year, changeYear] = useState(latest(data.social.data).year);
  const [index, select] = useState(0);
  const [paused, pause] = useState(false);
  const report = data.social.data.find((r) => r.year === year) ?? latest(data.social.data);
  const branch = report.systems[index - 1];
  const choice = branch ?? report;
  const title = branch?.name ?? 'Sozialversicherungssysteme';
  const { pension, health, care, labour } = data;
  const specials = [
    {
      id: 'pension' as const,
      source: pension,
      title: 'Gesetzliche Rente',
      values: [
        ['Beiträge', pension.data.contributions],
        ['Rentenausgaben', pension.data.pensions],
      ] as const,
      period: pension.period,
    },
    {
      id: 'health' as const,
      source: health,
      title: 'Krankenkassen',
      values: [['Leistungsausgaben', health.data.services]] as const,
      period: 'Januar bis ' + shortPeriod(health.period),
    },
    {
      id: 'care' as const,
      source: care,
      title: 'Pflegeversicherung',
      values: [
        ['Beiträge', care.data.contributions],
        ['Leistungsausgaben', care.data.services],
      ] as const,
      period: care.period,
    },
    {
      id: 'labour' as const,
      source: labour,
      title: 'Arbeitsagentur · SGB III',
      values: [['Beiträge', labour.data.contributions]] as const,
      period: 'Januar bis ' + shortPeriod(labour.period),
    },
  ];
  return (
    <>
      <Title
        title="Sozialversicherung"
        subtitle={
          'BMAS-Sozialbudget · ' +
          report.status +
          ' für ' +
          report.year +
          ' · Stand ' +
          humanDate(report.updated)
        }
      >
        <YearPicker year={report.year} years={data.social.data.map((s) => s.year)} onChange={changeYear} />
        <Select
          calendar={false}
          value={String(index)}
          options={names.map((n, i) => ({ value: String(i), label: n }))}
          onChange={(v) => select(+v)}
          label="Versicherungszweig"
        />
      </Title>
      <Section
        title={title}
        variant={'social-panel ' + (paused ? 'paused' : '')}
        extra={
          <IconButton
            label={paused ? 'Animation fortsetzen' : 'Animation pausieren'}
            pressed={paused}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </IconButton>
        }
      >
        <SocialChart report={report} index={index} />
        <p className="footnote">
          Links stehen Finanzierungsquellen, rechts die Funktionen der Leistungen einschließlich Verwaltung.
          Finanzierung und Auszahlungen können voneinander abweichen. Die Bänder haben denselben Maßstab.
        </p>
        <div className="branch-tabs">
          {names.map((name, i) => (
            <button
              type="button"
              className="chip"
              key={name}
              onClick={() => select(i)}
              aria-pressed={i === index}
            >
              {name}
            </button>
          ))}
        </div>
      </Section>
      <Explanation>
        Die fünf Zweige erbrachten zusammen {mrd(report.insurance)} Leistungen. Im gesamten Sozialbudget waren
        es {mrd(report.total)}, einschließlich weiterer staatlicher und privater Leistungen. Das BMAS
        bereinigt die Gesamtsummen um Zahlungen zwischen Institutionen. Einzelzweige dürfen daher nicht
        aufaddiert werden.
      </Explanation>
      <div className="detail-grid even">
        <Section title="Wer finanziert?">
          <Bars compact accent="var(--green)" items={grouping(choice.sources, 20)} />
          <p className="footnote">
            Mittel der öffentlichen Hand können neben Zuschüssen auch Arbeitgeberbeiträge enthalten.
          </p>
        </Section>
        <Section title="Wofür wird gezahlt?">
          <Bars compact items={grouping(choice.functions, 20)} />
          <p className="footnote">
            Funktionale Zuordnung nach BMAS. So zählt ein Teil der Pflegeleistungen zur Funktion Alter.
          </p>
        </Section>
      </div>
      <Section
        title="Beiträge und Zuschüsse"
        extra={<span className="chip">Tabelle III-1 · {report.year}</span>}
      >
        <DataTable
          title="Je Versicherungszweig in Mio. €"
          headers={['Zweig', 'Versicherte', 'Arbeitgeber', 'Staatliche Zuschüsse']}
          open
          source={'BMAS · Sozialbudget III-1 · ' + report.year + ' · ' + report.status}
          rows={report.systems.map((s) => [
            s.name,
            format(s.insured),
            format(s.employers),
            format(s.subsidies),
          ])}
        />
        <p className="footnote">
          Finanzierungsarten sind ein anderer Blick auf die Mittelherkunft. Die Zuschüsse des Staates sind
          eine eigene Position neben den Beiträgen.
        </p>
      </Section>
      <div id="fachdaten" className="tile-section">
        <h2>Fachstatistiken der einzelnen Systeme</h2>
        <p>
          Eigene Rechnungsabschlüsse und unterjährige Ergebnisse. Die Zeiträume und Definitionen unterscheiden
          sich vom Sozialbudget.
        </p>
        <div className="specials">
          {specials.map((item) => (
            <section className="panel" key={item.id}>
              <h3>{item.title}</h3>
              <p className="footnote">
                {item.period} · {item.source.status}
              </p>
              <dl className="data-list">
                <div>
                  <dt>Einnahmen</dt>
                  <dd>{mrd(item.source.data.income)}</dd>
                </div>
                <div>
                  <dt>Ausgaben</dt>
                  <dd>{mrd(item.source.data.expenses)}</dd>
                </div>
                {item.values.map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{mrd(value)}</dd>
                  </div>
                ))}
              </dl>
              <SourceLink id={item.id} source={item.source} short />
            </section>
          ))}
        </div>
      </div>
      <Provenance sources={[['social', data.social]]}>
        Die BMAS-Matrizen liefern die Zuordnungen je Institution. Für abweichende Berichtsjahre gilt der Stand
        der ausgewählten Tabelle. Keine Hinzurechnung zum gesamtstaatlichen VGR-Kreislauf.
      </Provenance>
    </>
  );
}
