'use client';
import { useState, useRef, useEffect, type CSSProperties } from 'react';
import {
  Info,
  CircleHelp,
  Maximize,
  Minimize,
  ArrowRight,
  Pause,
  Play,
  Timer,
  Clock3,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Calculator,
  ReceiptText,
  Landmark,
  ChartNoAxesCombined,
  Percent,
  ShieldCheck,
  Banknote,
  CircleDollarSign,
  Wallet,
} from 'lucide-react';
import type { Dataset, National } from '@/lib/types';
import {
  flows,
  format,
  eur,
  mrd,
  latest,
  share,
  units,
  unitNames,
  perSecond,
  dayStart,
  clockTime,
  flagLabel,
  quarterEnd,
  humanDate,
  tax,
  type Unit,
  type FlowEntry,
} from '@/lib/finance';
import { Flow, Amount } from './Flow';
import { Choice, YearPicker, IconButton, SourceLink, Modal, useClock } from './Controls';

function FlowDetails({
  data,
  row,
  item,
  unit,
  close,
}: {
  data: Dataset;
  row: National;
  item: FlowEntry | null;
  unit: Unit;
  close: () => void;
}) {
  const source = data.national;
  const income = !!item && ['tax', 'social', 'otherIn', 'surplus'].includes(item.key);
  const total = income ? row.TR : row.TE;
  return (
    <Modal title={item?.name ?? 'So liest du den Geldkreislauf'} close={close}>
      {item ? (
        <>
          <div className="dialog-metric" style={{ color: item.color }}>
            <Amount value={item.value} year={row.year} unit={unit} /> <small>{unitNames[unit]}</small>
          </div>
          <p>{item.detail}</p>
          <dl className="data-list">
            <div>
              <dt>Jahresbetrag {row.year}</dt>
              <dd>{mrd(item.value, 3)}</dd>
            </div>
            <div>
              <dt>Je 100 € {income ? 'Einnahmen' : 'Ausgaben'}</dt>
              <dd>{eur(share(item.value, total), 2)}</dd>
            </div>
            <div>
              <dt>Rechnerisch pro Sekunde</dt>
              <dd>{eur(perSecond(item.value, row.year), 2)}</dd>
            </div>
            <div>
              <dt>VGR-Position</dt>
              <dd>{item.formula}</dd>
            </div>
          </dl>
          <a className="text-link" href={item.path}>
            Zum Themenbereich <ArrowRight size={16} />
          </a>
        </>
      ) : (
        <>
          <p>
            Die Breite jedes Bandes entspricht dem Betrag. Links stehen Einnahmen, rechts die Verwendung nach
            ökonomischer Art. Der gemeinsame Knoten zeigt den Gesamtstaat mit Bund, Ländern, Gemeinden und
            Sozialversicherung.
          </p>
          <p>
            {row.B9 < 0
              ? 'Die Finanzierungslücke gleicht den Fehlbetrag auf der Einnahmenseite aus. Sie ist keine gemessene Kreditaufnahme.'
              : row.B9 > 0
                ? 'Den Überschuss zeigen wir zum Ausgleich rechts neben den Ausgaben.'
                : 'Einnahmen und Ausgaben sind ausgeglichen.'}{' '}
            Einzelne Einnahmen werden keinem bestimmten Zweck zugeordnet.
          </p>
          <p>
            Die Lichtpunkte zeigen die Flussrichtung. Für die Durchschnittswerte teilen wir die Jahresbeträge
            durch die Zeit im Bezugsjahr. Tatsächliche Zahlungen können stark davon abweichen.
          </p>
        </>
      )}
      <p className="muted">
        {flagLabel(row.flags)} · {row.year} · Datenstand {humanDate(source.updated)}
        <br />
        Eigene Darstellung und Berechnung. Beträge einzeln gerundet.
      </p>
      <SourceLink id="national" source={source} short />
    </Modal>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const min = Math.min(...values),
    max = Math.max(...values);
  const id = 'spark' + color.substring(1);
  const points = values
    .map((v, i) => [(i * 260) / (values.length - 1), 42 - ((v - min) / (max - min || 1)) * 36].join(','))
    .join(' ');
  return (
    <svg viewBox="0 0 260 48" className="spark" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".23" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={'0,48 ' + points + ' 260,48'} fill={'url(#' + id + ')'} />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Clocks({ data, year }: { data: Dataset; year: number }) {
  const [paused, setPaused] = useState(false);
  const [mode, setMode] = useState<'day' | 'view'>('day');
  const [all, showAll] = useState(false);
  const [start, setStart] = useState(0);
  const [info, setInfo] = useState(false);
  const now = useClock(500, paused);
  useEffect(() => setStart(Date.now()), []);
  const seconds = now && start ? Math.max(0, now - (mode === 'day' ? dayStart(now) : start)) / 1000 : 0;
  const history = data.national.data.filter((r) => r.year <= year).slice(-12);
  const row = latest(history);
  const pension = data.pension.data;
  const debt = latest(data.debt.data);
  const cards = [
    { name: 'Steuereinnahmen', get: tax, color: '#43e0b7', icon: ReceiptText, href: '/steuern' },
    {
      name: 'Staatsausgaben',
      get: (x: National) => x.TE,
      color: '#80a9ff',
      icon: Landmark,
      href: '/ausgaben',
    },
    {
      name: row.B9 <= 0 ? 'Defizit' : 'Überschuss',
      get: (x: National) => (row.B9 <= 0 ? -x.B9 : x.B9),
      color: row.B9 <= 0 ? '#ff8b80' : '#52dfbc',
      icon: ChartNoAxesCombined,
      href: '/zeitreise',
    },
    {
      name: 'Zinsausgaben',
      get: (x: National) => x.D41PAY,
      color: '#b399ff',
      icon: Percent,
      href: '/schulden',
    },
    {
      name: 'Sozialbeiträge',
      get: (x: National) => x.D61REC,
      color: '#49cbc9',
      icon: ShieldCheck,
      href: '/soziales',
    },
    {
      name: 'Geldleistungen',
      get: (x: National) => x.D62PAY,
      color: '#88b8ff',
      icon: Banknote,
      href: '/ausgaben',
    },
  ];
  return (
    <section className="clocks tile-section">
      <div className="section-title">
        <h2>
          <Timer size={23} /> Finanzuhren
        </h2>
        <button className="chip soft" onClick={() => setInfo(true)}>
          Hochrechnung <Info size={13} />
        </button>
        <div className="tools">
          <span className="digital">
            <Clock3 size={15} />
            {now ? clockTime(now) : '--:--:--'}
          </span>
          <Choice
            value={mode}
            options={{ day: 'Seit 0 Uhr', view: 'Seit Aufruf' }}
            onChange={setMode}
            label="Start der Uhren"
          />
          <IconButton
            label={paused ? 'Uhren fortsetzen' : 'Uhren anhalten'}
            pressed={paused}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </IconButton>
        </div>
      </div>
      <div className="clock-grid">
        {cards.slice(0, all ? 6 : 4).map(({ name, get, color, icon: Icon, href }) => (
          <a key={name} href={href} className="clock-card" style={{ '--accent': color } as CSSProperties}>
            <div>
              <Icon size={18} />
              {name}
              <ArrowUpRight className="forward" size={16} />
            </div>
            <strong>{now ? eur(perSecond(get(row), year) * seconds) : '– €'}</strong>
            <span>{eur(perSecond(get(row), year))} / Sek.</span>
            {history.length > 1 && <Sparkline values={history.map(get)} color={color} />}
          </a>
        ))}
        {all && (
          <>
            <a
              className="clock-card"
              href="/soziales#fachdaten"
              style={{ '--accent': '#e0ad65' } as CSSProperties}
            >
              <div>
                <CircleDollarSign size={18} />
                Rentenausgaben
                <ArrowUpRight className="forward" size={16} />
              </div>
              <strong>{now ? eur(perSecond(pension.pensions, pension.year) * seconds) : '– €'}</strong>
              <span>
                {eur(perSecond(pension.pensions, pension.year))} / Sek. · DRV {pension.year}
              </span>
            </a>
            <a className="clock-card" href="/schulden" style={{ '--accent': '#e095b4' } as CSSProperties}>
              <div>
                <Wallet size={18} />
                Schuldenstand
                <ArrowUpRight className="forward" size={16} />
              </div>
              <strong>{mrd(debt.GD)}</strong>
              <span>Bestand · {humanDate(quarterEnd(debt.period))}</span>
            </a>
          </>
        )}
      </div>
      <div className="under">
        <small>
          Jahresmittel {year} · Linien zeigen Jahreswerte {history[0].year}–{year} je Kennzahl
        </small>
        <button onClick={() => showAll(!all)} className="text-link" aria-expanded={all}>
          {all ? 'Weniger anzeigen' : 'Alle Finanzuhren'}
          {all ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      {info && (
        <Modal title="Was zählen die Finanzuhren?" close={() => setInfo(false)}>
          <p>
            Jeder Zähler entspricht dem Durchschnitt pro Sekunde mal den seit Mitternacht in Berlin oder seit
            dem Öffnen verstrichenen Sekunden. Der Pausenknopf friert die Anzeige ein. Beim Fortsetzen holt
            sie die verstrichene Zeit nach.
          </p>
          <p>
            Die Zahlen sind Modellrechnungen auf Basis von {year}. Es werden keine Live-Zahlungen gemessen.
            Die Renten beruhen auf dem eigenen DRV-Berichtsjahr. Der Schuldenstand bleibt als Bestand zum
            Stichtag fest.
          </p>
          <SourceLink id="national" source={data.national} short />
        </Modal>
      )}
    </section>
  );
}

function Comparison({ row, data }: { row: National; data: Dataset }) {
  const [mode, setMode] = useState<'hundred' | 'head' | 'day'>('hundred');
  const people = data.population.data.find((p) => p.year === row.year);
  const items = flows(row).right.filter((f) => f.key !== 'surplus');
  const get = (v: number) =>
    mode === 'hundred'
      ? eur(share(v, row.TE), 2)
      : mode === 'head' && people
        ? eur((v * 1e6) / people.people)
        : mrd((perSecond(v, row.year) * 86400) / 1e6);
  return (
    <section className="comparison tile-section">
      <div className="section-title">
        <h2>
          <Calculator size={23} /> Ausgaben im Vergleich
        </h2>
        <div className="tools">
          <Choice
            value={mode}
            options={{ hundred: 'Je 100 €', head: 'Pro Kopf', day: 'Pro Tag' }}
            label="Größenvergleich"
            onChange={setMode}
          />
        </div>
      </div>
      <div className="panel compare-body">
        <div className="compare-summary">
          <strong>{mode === 'head' && !people ? '–' : get(row.TE)}</strong>
          <p>
            {mode === 'hundred'
              ? 'So verteilen sich 100 € Staatsausgaben.'
              : mode === 'head'
                ? people
                  ? 'Staatsausgaben je Einwohner bei ' + format(people.people) + ' Menschen am 1. Januar.'
                  : 'Bevölkerungsstand für das Jahr noch nicht verfügbar.'
                : 'So viel gab der Staat im Tagesdurchschnitt aus.'}{' '}
            <b>{row.year}</b>
          </p>
        </div>
        {!(mode === 'head' && !people) && (
          <div>
            <div className="comparison-band">
              {items.map((f) => (
                <div key={f.key} style={{ width: share(f.value, row.TE) + '%', background: f.color }} />
              ))}
            </div>
            <div className="comparison-list">
              {items.map((f) => (
                <div key={f.key}>
                  <i style={{ background: f.color }} />
                  {f.name}
                  <b>{get(f.value)}</b>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="under">
        <SourceLink
          id={mode === 'head' ? 'population' : 'national'}
          source={mode === 'head' ? data.population : data.national}
          short
        />
        <a href="/ausgaben" className="text-link">
          Ausgaben ansehen <ArrowRight size={15} />
        </a>
      </div>
    </section>
  );
}

export default function Overview({ data }: { data: Dataset }) {
  const rows = data.national.data;
  const [unit, setUnit] = useState<Unit>('second');
  const [year, setYear] = useState<number | null>(null);
  const row = rows.find((y) => y.year === year) ?? latest(rows);
  const [selectedKey, setSelectedKey] = useState<string | null | undefined>(undefined);
  const currentFlows = flows(row);
  const selected =
    selectedKey === null
      ? null
      : [...currentFlows.left, ...currentFlows.right].find((f) => f.key === selectedKey);
  const [paused, setPaused] = useState(false);
  const [wide, setWide] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    function exit() {
      if (!document.fullscreenElement) setWide(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setWide(false);
    }
    document.addEventListener('fullscreenchange', exit);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('fullscreenchange', exit);
      document.removeEventListener('keydown', key);
    };
  }, []);
  function maximize() {
    if (wide && document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (!wide) void box.current?.requestFullscreen?.().catch(() => {});
    setWide(!wide);
  }
  return (
    <>
      <section
        className={'overview ' + (paused ? 'paused ' : '') + (wide ? 'wide' : '')}
        ref={box}
        aria-label="Geldkreislauf"
      >
        <div className="page-title">
          <div>
            <h1>Wohin fließt unser Geld?</h1>
          </div>
          <div className="toolbar">
            <YearPicker year={row.year} years={rows.map((r) => r.year)} onChange={setYear} />
            <Choice value={unit} options={units} onChange={setUnit} label="Zeiteinheit" />
          </div>
        </div>
        <div className="panel flow-panel">
          <Flow row={row} unit={unit} onSelect={(node) => setSelectedKey(node.key)} />
          <div className="flow-footer">
            <button className="explain" onClick={() => setSelectedKey(null)}>
              <CircleHelp size={16} />
              {unit === 'year' ? 'So funktioniert die Grafik' : 'Rechnerischer Durchschnitt'}
              <span>{unit !== 'year' ? ' · keine Live-Zahlungen' : ''}</span>
            </button>
            <a className="source-inline" href="/quellen#national">
              Eurostat · VGR {row.year} <ArrowUpRight size={14} />
            </a>
            <div className="tools">
              <IconButton
                label={paused ? 'Animation fortsetzen' : 'Animation pausieren'}
                pressed={paused}
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </IconButton>
              <IconButton label={wide ? 'Vollbild beenden' : 'Vollbild'} pressed={wide} onClick={maximize}>
                {wide ? <Minimize size={16} /> : <Maximize size={16} />}
              </IconButton>
            </div>
          </div>
        </div>
        {selected !== undefined && (
          <FlowDetails
            row={row}
            data={data}
            unit={unit}
            item={selected}
            close={() => setSelectedKey(undefined)}
          />
        )}
      </section>
      <Clocks data={data} year={row.year} />
      <Comparison data={data} row={row} />
    </>
  );
}
