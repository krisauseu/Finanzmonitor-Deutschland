'use client';
import { useId, useState, useRef, useEffect, type ReactNode, type CSSProperties } from 'react';
import { ChevronRight, Download, FileSpreadsheet, ChevronDown, Info } from 'lucide-react';
import { asCsv } from '@/lib/csv';
import { format, share, mrd } from '@/lib/finance';
import type { Figure } from '@/lib/types';

export type Metric = { name: string; value: string; note?: ReactNode; color?: string };
export function Metrics({ items }: { items: Metric[] }) {
  return (
    <div className="metrics" style={{ '--columns': items.length } as CSSProperties}>
      {items.map(({ name, value, note, color }) => (
        <div className="metric" key={name}>
          <span>{name}</span>
          <strong style={{ color }}>{value}</strong>
          {note && <small>{note}</small>}
        </div>
      ))}
    </div>
  );
}
export function Explanation({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <Info size={17} />
      <div>{children}</div>
    </div>
  );
}
export function Section({
  title,
  extra,
  children,
  variant = '',
}: {
  title: string;
  extra?: ReactNode;
  children: ReactNode;
  variant?: string;
}) {
  return (
    <section className={'panel detail-panel ' + variant}>
      <div className="panel-title">
        <h2>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
export function DataTable({
  title,
  headers,
  rows,
  open = false,
  source,
}: {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  open?: boolean;
  source: string;
}) {
  const content = asCsv(headers, rows, source);
  return (
    <details className="sheet" open={open || undefined}>
      <summary>
        <FileSpreadsheet size={16} /> {title}
        <ChevronDown size={16} />
      </summary>
      <div className="table-box" role="region" tabIndex={0} aria-label={title}>
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) =>
                  j === 0 ? (
                    <th key={j} scope="row">
                      {v}
                    </th>
                  ) : (
                    <td key={j}>{v}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="under">
        <small>{source} · eigene Darstellung</small>
        <a
          className="text-link"
          download={'Finanzmonitor-' + title.replaceAll(' ', '-') + '.csv'}
          href={'data:text/csv;charset=utf-8,' + encodeURIComponent(content)}
        >
          CSV <Download size={15} />
        </a>
      </div>
    </details>
  );
}
type BarItem = Figure & { color?: string; note?: string; detail?: ReactNode };
export function Bars({
  items,
  print = mrdSingle,
  max,
  accent = 'var(--blue)',
  compact = false,
}: {
  items: BarItem[];
  print?: (n: number) => string;
  max?: number;
  accent?: string;
  compact?: boolean;
}) {
  const peak = max ?? Math.max(1, ...items.map((x) => Math.abs(x.value)));
  return (
    <div className={'bars' + (compact ? ' compact' : '')}>
      {items.map(({ name, value, color, detail, note }) => {
        const style = {
          '--bar-color': value < 0 ? 'var(--red)' : (color ?? accent),
          '--bar': Math.min(100, Math.abs(share(value, peak))) + '%',
        } as CSSProperties;
        const body = (
          <>
            <div className="bar-text">
              <span>
                {detail && <ChevronRight size={16} />}
                {name}
              </span>
              <strong>{print(value)}</strong>
              {note && <small>{note}</small>}
            </div>
            <div className="bar-track" data-negative={value < 0}>
              <span />
            </div>
          </>
        );
        return detail ? (
          <details className="bar-row" key={name} style={style}>
            <summary>{body}</summary>
            <div className="bar-details">{detail}</div>
          </details>
        ) : (
          <div className="bar-row" key={name} style={style}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
function mrdSingle(value: number) {
  return mrd(value);
}
export const palette = [
  '#4ce3bc',
  '#80abff',
  '#b095ff',
  '#efba68',
  '#6ed2ef',
  '#f28da9',
  '#d0df87',
  '#95a6cc',
  '#8cb7d8',
  '#739685',
];
export function Donut({
  values,
  children,
  colors = palette,
}: {
  values: number[];
  children: ReactNode;
  colors?: string[];
}) {
  const total = values.reduce((a, b) => a + b, 0);
  let shift = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 280 280" fill="none" aria-hidden="true">
        <circle cx="140" cy="140" r="137" stroke="#394863" strokeWidth="5" strokeDasharray="1 6.17" />
        <circle cx="140" cy="140" r="94" stroke="#34415a" />
        {values.map((v, i) => {
          const fraction = share(v, total);
          const position = shift;
          shift += fraction;
          return (
            <circle
              key={i}
              cx="140"
              cy="140"
              r="115"
              pathLength="100"
              stroke={colors[i % colors.length]}
              strokeWidth="28"
              strokeDasharray={Math.max(0, fraction - 0.38) + ' 100'}
              strokeDashoffset={-position}
              transform="rotate(-90 140 140)"
            />
          );
        })}
      </svg>
      <div>{children}</div>
    </div>
  );
}

export type Line = { name: string; values: number[]; color: string };
type PlotProps = {
  labels: string[];
  dates?: string[];
  lines: Line[];
  unit: string;
  at: number;
  onSelect?: (i: number) => void;
  broadcast?: boolean;
  includeZero?: boolean;
  precision?: number;
};
export function Plot({
  labels,
  dates,
  lines,
  unit,
  at,
  onSelect,
  broadcast = false,
  includeZero = false,
  precision = 0,
}: PlotProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const box = useRef<HTMLDivElement>(null);
  const [mobile, change] = useState(false);
  useEffect(() => {
    if (!box.current || broadcast) return;
    const ob = new ResizeObserver(([e]) => change(e.contentRect.width < 600));
    ob.observe(box.current);
    return () => ob.disconnect();
  }, [broadcast]);
  const width = broadcast ? 1170 : mobile ? 420 : 990;
  const height = broadcast ? 430 : mobile ? 295 : 320;
  const margin = {
    left: broadcast ? 105 : mobile ? 55 : 76,
    right: broadcast ? 50 : mobile ? 26 : 36,
    top: 25,
    bottom: broadcast ? 55 : 40,
  };
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;
  const values = lines.flatMap((l) => l.values);
  const lo = Math.min(...values, includeZero ? 0 : Infinity);
  const hi = Math.max(...values, includeZero ? 0 : -Infinity);
  const rough = (hi - lo || 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = (Math.ceil((rough / magnitude) * 2) * magnitude) / 2;
  const min = Math.floor(lo / step) * step;
  const max = Math.max(min + step, Math.ceil(hi / step) * step);
  const x = (i: number) => margin.left + (i * w) / Math.max(1, labels.length - 1);
  const y = (n: number) => margin.top + (h * (max - n)) / (max - min);
  const quarters = labels.length > 1 && new Set(labels).size < labels.length;
  const baseTick = Math.ceil(labels.length / (mobile ? 4 : broadcast ? 6 : 8));
  const tick = quarters ? Math.ceil(baseTick / 4) * 4 : baseTick;
  const index = Math.max(0, Math.min(labels.length - 1, at));
  function locate(clientX: number) {
    const b = box.current!.getBoundingClientRect();
    const pos = (((clientX - b.left) / b.width) * width - margin.left) / w;
    onSelect?.(Math.round(Math.max(0, Math.min(1, pos)) * (labels.length - 1)));
  }
  const desc =
    (dates ?? labels)[index] +
    ' · ' +
    lines.map((l) => l.name + ' ' + format(l.values[index], precision) + ' ' + unit).join(', ');
  return (
    <div className="plot">
      <div className="plot-legend">
        {lines.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color, borderRadius: s === lines[0] ? '50%' : 2 }} />
            {s.name}
          </span>
        ))}
        <span className="plot-unit">{unit}</span>
      </div>
      <div
        className="plot-box"
        ref={box}
        onPointerMove={(e) => {
          if (onSelect && e.pointerType === 'mouse') locate(e.clientX);
        }}
        onPointerDown={(e) => {
          if (onSelect) locate(e.clientX);
        }}
        role={onSelect ? 'slider' : 'img'}
        aria-label={onSelect ? 'Zeitpunkt auswählen' : desc}
        tabIndex={onSelect ? 0 : undefined}
        aria-valuetext={onSelect ? desc : undefined}
        aria-valuemin={onSelect ? 0 : undefined}
        aria-valuemax={onSelect ? labels.length - 1 : undefined}
        aria-valuenow={onSelect ? index : undefined}
        onKeyDown={(e) => {
          if (!onSelect) return;
          const nav: Record<string, number> = {
            ArrowLeft: index - 1,
            ArrowDown: index - 1,
            ArrowRight: index + 1,
            ArrowUp: index + 1,
            Home: 0,
            End: labels.length - 1,
          };
          if (Object.hasOwn(nav, e.key)) {
            e.preventDefault();
            onSelect(Math.min(labels.length - 1, Math.max(0, nav[e.key])));
          }
        }}
      >
        <svg viewBox={'0 0 ' + width + ' ' + height} aria-hidden="true">
          {Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => {
            const val = min + step * i;
            return (
              <g key={i}>
                <line
                  x1={x(0)}
                  x2={x(labels.length - 1)}
                  y1={y(val)}
                  y2={y(val)}
                  stroke={val === 0 ? '#687a93' : '#2a384e'}
                  strokeDasharray={val === 0 ? 'none' : '3 5'}
                />
                <text x={margin.left - 14} y={y(val)} textAnchor="end" dominantBaseline="middle">
                  {format(val, step < 1 ? 2 : step % 1 ? 1 : 0)}
                </text>
              </g>
            );
          })}
          {labels.map(
            (v, i) =>
              (i === labels.length - 1 || (i % tick === 0 && i < labels.length - 1 - tick * 0.55)) && (
                <text key={i} x={x(i)} y={height - 10} textAnchor="middle">
                  {v}
                </text>
              ),
          )}
          {lines.map(({ values, color, name }, i) => {
            const path = 'M' + values.map((v, j) => x(j) + ',' + y(v)).join(' L');
            return (
              <g key={name}>
                <defs>
                  <linearGradient id={uid + i} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop stopColor={color} stopOpacity=".22" />
                    <stop offset="1" stopColor={color} stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path
                  d={path + ' L' + x(labels.length - 1) + ',' + y(min) + ' L' + x(0) + ',' + y(min) + 'Z'}
                  fill={'url(#' + uid + i + ')'}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={color}
                  strokeDasharray={i > 0 ? '16 5' : undefined}
                  strokeLinejoin="round"
                  strokeWidth={broadcast ? 4 : mobile ? 2.4 : 3}
                />
              </g>
            );
          })}
          <line
            x1={x(index)}
            y1={margin.top}
            x2={x(index)}
            y2={y(min)}
            stroke="#b9c9e6"
            strokeDasharray="3 4"
          />
          {lines.map((s, i) =>
            i === 1 ? (
              <rect
                key={s.name}
                x={x(index) - (broadcast ? 7 : 4.7)}
                y={y(s.values[index]) - (broadcast ? 7 : 4.7)}
                width={broadcast ? 14 : 9.4}
                height={broadcast ? 14 : 9.4}
                fill={s.color}
                strokeWidth={2}
                stroke="#0e1624"
              />
            ) : (
              <circle
                key={s.name}
                cx={x(index)}
                cy={y(s.values[index])}
                r={broadcast ? 7 : 4.7}
                strokeWidth={2}
                fill={s.color}
                stroke="#0e1624"
              />
            ),
          )}
        </svg>
      </div>
    </div>
  );
}
