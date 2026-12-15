'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Clock3, Radio, Database, TriangleAlert } from 'lucide-react';
import { type Dataset, type Scene, ids } from '@/lib/types';
import { cueAt, type Programme } from '@/lib/broadcast';
import {
  latest,
  format,
  mrd,
  eur,
  humanDate,
  shortPeriod,
  quarterEnd,
  monthNames,
  clockTime,
  dayStart,
  tax,
  perSecond,
  share,
  flows,
  flagLabel,
} from '@/lib/finance';
import { Brand, useClock, useDataset } from './Controls';
import { Flow } from './Flow';
import { LandMap, mapData } from './LandMap';
import { SocialChart } from './Social';
import { Bars, Plot, Donut, palette } from './Charts';

function Clock() {
  const now = useClock();
  return (
    <div className="tv-clock">
      <span>{now ? humanDate(new Date(now).toISOString()) : ''}</span>
      <Clock3 size={23} />
      {now ? clockTime(now) : '–'}
    </div>
  );
}

function Headlines({ data, reduced }: { data: Dataset; reduced: boolean }) {
  const row = latest(data.national.data);
  const { taxes, labour, debt, federal, national } = data;
  const items = [
    {
      day: taxes.updated,
      text:
        'BMF · Steuern ohne reine Gemeindesteuern im ' +
        humanDate(taxes.period) +
        ' bei ' +
        mrd(taxes.data.total.month),
    },
    {
      day: labour.updated,
      text:
        'BA · Beitragshaushalt SGB III bis ' +
        humanDate(labour.period) +
        ' mit ' +
        mrd(labour.data.expenses) +
        ' Ausgaben',
    },
    {
      day: federal.updated,
      text:
        'BMF · Bundesausgaben bis ' + humanDate(federal.period) + ' bei ' + mrd(federal.data.ytd.expenses),
    },
    {
      day: debt.updated,
      text:
        'Eurostat · Maastricht-Schulden Ende ' +
        shortPeriod(debt.period) +
        ' bei ' +
        mrd(latest(debt.data).GD) +
        ' · ' +
        debt.status,
    },
    { day: national.updated, text: 'Eurostat · Staatseinnahmen im Jahr ' + row.year + ' bei ' + mrd(row.TR) },
  ]
    .filter((v) => v.day)
    .sort((a, b) => b.day!.localeCompare(a.day!));
  const [active, choose] = useState(0);
  useEffect(() => {
    if (!reduced || !items.length) return;
    const timer = setInterval(() => choose((n) => (n + 1) % items.length), 16000);
    return () => clearInterval(timer);
  }, [reduced, items.length]);
  const list = items.map(({ day, text }) => (
    <span className="headline" key={text}>
      <b>{humanDate(day)}</b>
      {text}
    </span>
  ));
  return (
    <div className="tv-news">
      <div className="tv-news-label">
        <Radio size={25} /> Datenstand
      </div>
      <div className="headline-space">
        {reduced ? (
          list[active % list.length]
        ) : (
          <div
            className="ticker-track"
            style={{
              animationDuration: Math.max(45, items.reduce((s, n) => n.text.length + s + 20, 0) / 6) + 's',
            }}
          >
            <div>{list}</div>
            <div aria-hidden="true">{list}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function CounterBand({ data }: { data: Dataset }) {
  const now = useClock(1000);
  const seconds = now ? (now - dayStart(now)) / 1000 : 0;
  const row = latest(data.national.data);
  return (
    <div className="tv-counters">
      <div className="tv-counter-title">
        <span>Seit 0 Uhr</span>
        <small>Hochrechnung · {row.year}</small>
      </div>
      {[
        { name: 'Steuern', v: tax(row), color: 'var(--green)' },
        { name: 'Staatsausgaben', v: row.TE, color: 'var(--blue)' },
        {
          name: row.B9 > 0 ? 'Überschuss' : 'Defizit',
          v: Math.abs(row.B9),
          color: row.B9 > 0 ? 'var(--green)' : 'var(--red)',
        },
        { name: 'Zinsen', v: row.D41PAY, color: 'var(--purple)' },
      ].map(({ name, v, color }) => (
        <div className="tv-counter" key={name}>
          <span>{name}</span>
          <strong style={{ color }}>{now ? eur(perSecond(v, row.year) * seconds) : '– €'}</strong>
        </div>
      ))}
    </div>
  );
}

type FrameProps = {
  title: string;
  period: string;
  source: string;
  note: string;
  children: ReactNode;
  className?: string;
};
function Frame({ title, period, source, note, children, className = '' }: FrameProps) {
  return (
    <section className={'tv-page ' + className}>
      <div className="tv-title">
        <h1>{title}</h1>
        <span>{period}</span>
      </div>
      <div className="tv-body">{children}</div>
      <div className="tv-cite">
        <div>
          <Database size={20} />
          {source}
        </div>
        <span>{note}</span>
      </div>
    </section>
  );
}

function MoneyScene({ data }: { data: Dataset }) {
  const row = latest(data.national.data);
  return (
    <Frame
      title="Wohin fließt unser Geld?"
      period={'Gesamtstaat · ' + row.year}
      className="stream-flow"
      source={'Eurostat · gov_10a_main · ' + humanDate(data.national.updated)}
      note={'Jahresdurchschnitt ' + row.year + ' · keine Live-Zahlungen'}
    >
      <Flow row={row} unit="second" broadcast />
    </Frame>
  );
}
function TaxScene({ data }: { data: Dataset }) {
  const t = data.taxes.data;
  const highest = t.types.toSorted((a, b) => b.month - a.month).slice(0, 5);
  const diff = t.total.previous > 0 ? share(t.total.month - t.total.previous, t.total.previous) : null;
  return (
    <Frame
      title="Steuereinnahmen"
      period={'Kassen-Ist · ' + humanDate(data.taxes.period)}
      className="stream-tax"
      source={'BMF · Übersichten 1 und 2 · ' + humanDate(data.taxes.updated)}
      note="Ohne reine Gemeindesteuern · vor und nach Verteilung"
    >
      <div className="tv-tax-left tv-block">
        <h2>Wer erhält die Einnahmen?</h2>
        <div className="tv-tax-chart">
          <Donut values={t.levels.map((l) => l.month)}>
            <span>Insgesamt</span>
            <strong>{format(t.total.month / 1000, 2)}</strong>
            <span>Mrd. €</span>
          </Donut>
          <div className="tax-split">
            {t.levels.map((v, i) => (
              <div key={v.name}>
                <i style={{ background: palette[i] }} />
                {v.name}
                <b>{format(share(v.month, t.total.month), 1)} %</b>
              </div>
            ))}
          </div>
        </div>
        <div className="tv-inset">
          <span>
            {monthNames[t.month - 1]} {t.year - 1} · {mrd(t.total.previous)}
          </span>
          <b>{diff !== null ? (diff > 0 ? '+' : '') + format(diff, 1) + ' %' : ''}</b>
        </div>
      </div>
      <div className="tv-block">
        <h2>Größte Steuerarten</h2>
        <Bars
          items={highest.map((v) => ({
            name: v.name.replace('Abgeltungsteuer auf Zins- und Veräußerungserträge', 'Abgeltungsteuer'),
            value: v.month,
          }))}
          accent="var(--green)"
        />
      </div>
    </Frame>
  );
}
function SocialScene({ data, index }: { data: Dataset; index: number }) {
  const report = latest(data.social.data);
  const system = report.systems[index - 1];
  return (
    <Frame
      title={system?.name ?? 'Sozialversicherung'}
      period={report.status + ' · ' + report.year}
      className="stream-social"
      source={'BMAS · Sozialbudget III-2 und III-3 · ' + humanDate(report.updated)}
      note={
        system
          ? 'Einzelzweig · einschließlich Zahlungen zwischen Trägern'
          : 'Fünf Zweige · um gegenseitige Zahlungen bereinigt'
      }
    >
      <SocialChart report={report} index={index} />
    </Frame>
  );
}
function FederalScene({ data }: { data: Dataset }) {
  const f = data.federal.data;
  const used = share(f.ytd.expenses, f.budget.expenses);
  return (
    <Frame
      title="Bundeshaushalt"
      period={'Kernhaushalt · Januar bis ' + monthNames[f.month - 1] + ' ' + f.year}
      className="stream-federal"
      source={'BMF · U7–U10 · ' + humanDate(data.federal.updated)}
      note="Ist bis zum Berichtsmonat · Soll für das Gesamtjahr"
    >
      <div className="tv-block">
        <h2>Ausgaben im Jahresverlauf</h2>
        <div className="federal-pie">
          <Donut values={[Math.min(used, 100), Math.max(0, 100 - used)]} colors={['#84aeff', '#25344b']}>
            <strong>{format(used, 1)} %</strong>
            <span>vom Soll</span>
          </Donut>
          <div>
            <p>Ist bis {monthNames[f.month - 1]}</p>
            <strong>{mrd(f.ytd.expenses)}</strong>
            <p>Soll {f.year}</p>
            <strong>{mrd(f.budget.expenses)}</strong>
          </div>
        </div>
        <div className="tv-inset">
          <span>Einnahmen bisher</span>
          <b>{mrd(f.ytd.income)}</b>
        </div>
      </div>
      <div className="tv-block">
        <h2>Größte Ausgabenbereiche · Ist</h2>
        <Bars items={f.ytd.tasks.toSorted((a, b) => b.value - a.value).slice(0, 5)} />
      </div>
    </Frame>
  );
}
function DebtScene({ data }: { data: Dataset }) {
  const series = data.debt.data.slice(-41);
  const debt = latest(series);
  const interest = data.national.data.slice(-11);
  const current = latest(interest);
  return (
    <Frame
      title="Schulden und Zinsen"
      period={'Gesamtstaat · ' + shortPeriod(debt.period)}
      className="stream-debt"
      source={
        'Eurostat · gov_10q_ggdebt ' +
        humanDate(data.debt.updated) +
        ' · gov_10a_main ' +
        humanDate(data.national.updated)
      }
      note="Bestand und Jahresausgabe getrennt"
    >
      <div className="tv-block">
        <h2>Maastricht-Schulden</h2>
        <strong className="tv-number" style={{ color: 'var(--purple)' }}>
          {mrd(debt.GD)}
        </strong>
        <p>
          Bestand am {humanDate(quarterEnd(debt.period))} · {flagLabel(debt.flags)}
        </p>
        <Plot
          labels={series.map((r) => r.period.slice(0, 4))}
          lines={[{ name: 'Quartalsende', values: series.map((r) => r.GD / 1000), color: '#af96ff' }]}
          unit="Mrd. €"
          at={series.length - 1}
          broadcast
        />
      </div>
      <div className="tv-block">
        <h2>Zinsausgaben</h2>
        <strong className="tv-number" style={{ color: 'var(--blue)' }}>
          {mrd(current.D41PAY)}
        </strong>
        <p>
          {current.year} · {format(share(current.D41PAY, current.TE), 2)} % der Staatsausgaben
        </p>
        <Plot
          labels={interest.map((r) => String(r.year))}
          lines={[{ name: 'Jahreswerte', values: interest.map((r) => r.D41PAY / 1000), color: '#83abff' }]}
          unit="Mrd. €"
          at={interest.length - 1}
          broadcast
        />
      </div>
    </Frame>
  );
}
function HistoryScene({ data }: { data: Dataset }) {
  const series = data.national.data.slice(-21),
    row = latest(series);
  const categories = flows(row).right.filter((f) => f.key !== 'surplus');
  return (
    <Frame
      title="Zwei Jahrzehnte Staatsfinanzen"
      period={series[0].year + ' – ' + row.year + ' · nominal'}
      className="stream-history"
      source={'Eurostat · gov_10a_main · ' + humanDate(data.national.updated)}
      note="Anteile gerundet · keine Zweckbindung einzelner Steuern"
    >
      <div className="tv-block">
        <h2>Gesamtstaat in Milliarden Euro</h2>
        <Plot
          labels={series.map((r) => String(r.year))}
          lines={[
            { name: 'Einnahmen', color: '#41dfb7', values: series.map((r) => r.TR / 1000) },
            { name: 'Ausgaben', color: '#83abff', values: series.map((r) => r.TE / 1000) },
          ]}
          unit="Mrd. €"
          at={series.length - 1}
          broadcast
        />
        <div className="tv-inset">
          <span>
            Ausgaben {series[0].year} bis {row.year}
          </span>
          <b>
            {row.TE > series[0].TE ? '+' : ''}
            {format(share(row.TE - series[0].TE, series[0].TE), 1)} %
          </b>
        </div>
      </div>
      <div className="tv-block">
        <h2>Je 100 € Ausgaben · {row.year}</h2>
        <Bars
          items={categories.map((v) => ({ name: v.name, color: v.color, value: share(v.value, row.TE) }))}
          print={(v) => eur(v, 2)}
        />
      </div>
    </Frame>
  );
}

function StateScene({ data }: { data: Dataset }) {
  const row = latest(data.states.data);
  const model = mapData(row.states, 'perHead');
  return (
    <Frame
      title="Schulden je Einwohner"
      period={humanDate(row.date) + ' · ' + data.states.status}
      className="stream-states"
      source={'Destatis · 71311-03 · ' + humanDate(data.states.updated)}
      note="Karte © BKG (2026) · govdata.de/dl-de/by-2-0 · bearbeitet · finmon.feichti.dev/laender"
    >
      <div className="tv-block tv-map">
        <LandMap model={model} />
      </div>
      <div className="tv-block tv-states">
        <h2>Länder einschließlich Gemeinden</h2>
        <div className="tv-ranks">
          {model.ordered.map((state, i) => (
            <div className="tv-rank" key={state.id}>
              <span>{i + 1}</span>
              <div>
                {state.name}
                <strong>{eur(state.perHead)}</strong>
                <i
                  style={{
                    width: share(state.perHead, model.highest) + '%',
                    background: model.color(state.perHead),
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="tv-inset">
          <span>Beim nicht-öffentlichen Bereich · alle Länder</span>
          <b>{eur(row.total.perHead)} je Einwohner</b>
        </div>
      </div>
    </Frame>
  );
}

function SceneBody({ scene, sub, data }: { scene: Scene; sub: number; data: Dataset }) {
  switch (scene) {
    case 'fluss':
      return <MoneyScene data={data} />;
    case 'steuern':
      return <TaxScene data={data} />;
    case 'soziales':
      return <SocialScene data={data} index={sub} />;
    case 'bund':
      return <FederalScene data={data} />;
    case 'schulden':
      return <DebtScene data={data} />;
    case 'zeitreise':
      return <HistoryScene data={data} />;
    case 'laender':
      return <StateScene data={data} />;
  }
}

export default function Broadcast({ initial, programme }: { initial: Dataset; programme: Programme }) {
  const { data, offline } = useDataset(initial);
  const [reduced, setReduced] = useState(programme.reduced);
  const [view, setView] = useState({ index: 0, sub: 0 });
  const screen = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const scene = programme.cues[view.index].scene;
  const warnings = ids.filter((k) => data[k].error);
  useLayoutEffect(() => {
    function resize() {
      screen.current?.style.setProperty(
        '--scale',
        String(Math.min(window.innerWidth / 1920, window.innerHeight / 1080)),
      );
    }
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    function update() {
      setReduced(programme.reduced || media.matches);
    }
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [programme.reduced]);
  useEffect(() => {
    if (programme.paused) return;
    const zero = performance.now();
    let index = 0,
      sub = 0;
    const advance = () => {
      const now = cueAt(programme, (performance.now() - zero) / 1000);
      const detail =
        now.scene === 'soziales' && programme.cues[now.index].seconds >= 60
          ? Math.min(5, Math.floor(now.progress * 6))
          : 0;
      progress.current?.style.setProperty('--position', String(now.progress));
      if (index !== now.index || detail !== sub) {
        index = now.index;
        sub = detail;
        setView({ index, sub });
      }
    };
    const timer = window.setInterval(advance, 250);
    return () => window.clearInterval(timer);
  }, [programme]);
  return (
    <main className={'broadcast' + (reduced ? ' reduced' : '')} aria-label="Finanzmonitor Broadcast">
      <div className="stage" ref={screen} data-scene={scene} data-subscene={view.sub}>
        <header className="tv-mast">
          <Brand broadcast />
          {warnings.length || offline ? (
            <div className="tv-warning">
              <TriangleAlert size={22} />
              {offline
                ? 'Offline'
                : warnings.length === 1
                  ? data[warnings[0]].publisher + ' · Abrufstörung'
                  : 'Abrufstörung'}{' '}
              · letzter geprüfter Stand
            </div>
          ) : (
            <div className="tv-progress" ref={progress}>
              {programme.cues.map((cue, i) => (
                <i
                  key={cue.scene}
                  data-state={i === view.index ? 'current' : i < view.index ? 'past' : 'next'}
                >
                  <span />
                </i>
              ))}
              <b>
                {String(view.index + 1).padStart(2, '0')} / {String(programme.cues.length).padStart(2, '0')}
              </b>
            </div>
          )}
          <Clock />
        </header>
        <div className="scene-wrap" key={scene + view.sub}>
          <SceneBody scene={scene} sub={view.sub} data={data} />
        </div>
        <CounterBand data={data} />
        <Headlines data={data} reduced={reduced} />
      </div>
    </main>
  );
}
