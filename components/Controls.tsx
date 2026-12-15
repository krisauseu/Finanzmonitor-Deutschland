'use client';
import { useState, useRef, useEffect, useLayoutEffect, type ReactNode } from 'react';
import {
  CalendarDays,
  ChevronDown,
  Database,
  ArrowUpRight,
  ExternalLink,
  X,
  TriangleAlert,
} from 'lucide-react';
import type { Dataset, Metadata, SourceId } from '@/lib/types';
import { ids } from '@/lib/types';
import { humanDate, shortPeriod } from '@/lib/finance';

export function Brand({ broadcast = false }: { broadcast?: boolean }) {
  const mark = (
    <>
      <svg viewBox="0 0 38 32" width="38" height="32" fill="none" aria-hidden="true">
        <path d="M1 23V12Q1 3 10 3H37L30 10H12C9 10 8 11 8 14V16Z" fill="var(--green)" />
        <path d="M1 30L18 13H32L25 20H21L11 30Z" fill="var(--blue)" />
      </svg>
      <span>
        Finanzmonitor{' '}
        <small>
          Deutschland <i className="flag" aria-hidden="true" />
        </small>
      </span>
    </>
  );
  return broadcast ? (
    <div className="brand">{mark}</div>
  ) : (
    <a className="brand" href="/" title="Startseite">
      {mark}
    </a>
  );
}

export function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
  extra = '',
}: {
  value: T;
  options: Record<T, string>;
  onChange: (k: T) => void;
  label: string;
  extra?: string;
}) {
  return (
    <div className={'choice ' + extra} role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((k) => (
        <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>
          {options[k]}
        </button>
      ))}
    </div>
  );
}
export function Select({
  value,
  options,
  onChange,
  label,
  calendar = true,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  label: string;
  calendar?: boolean;
}) {
  return (
    <label className="select">
      {calendar && <CalendarDays size={16} />}
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} />
    </label>
  );
}
export function YearPicker({
  year,
  years,
  onChange,
}: {
  year: number;
  years: number[];
  onChange: (v: number) => void;
}) {
  return (
    <Select
      value={String(year)}
      options={years.toSorted((a, b) => b - a).map((y) => ({ value: String(y), label: String(y) }))}
      onChange={(v) => onChange(+v)}
      label="Bezugsjahr"
    />
  );
}
export function IconButton({
  label,
  onClick,
  children,
  pressed,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
}) {
  return (
    <button
      className="icon-btn"
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
    >
      {children}
    </button>
  );
}
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-inner">
        <div className="row-between">
          <h2>{title}</h2>
          <IconButton label="Schließen" onClick={close}>
            <X size={20} />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function SourceLink({
  id,
  source,
  short = false,
}: {
  id: SourceId;
  source: Metadata;
  short?: boolean;
}) {
  return (
    <a className="src-link" href={'/quellen#' + id}>
      <Database size={14} />
      <span>
        {source.publisher} · {source.dataset}
        {short ? '' : ' · ' + shortPeriod(source.period)}
      </span>
      <ArrowUpRight size={14} />
    </a>
  );
}
export function Provenance({ sources, children }: { sources: [SourceId, Metadata][]; children?: ReactNode }) {
  return (
    <aside className="provenance">
      <div>
        {sources.map(([id, s]) => (
          <SourceLink key={id} id={id} source={s} />
        ))}
      </div>
      {children && <p>{children}</p>}
    </aside>
  );
}
export function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={13} aria-hidden="true" />
    </a>
  );
}
export function Warning({ data }: { data: Dataset }) {
  const warnings = ids.filter((k) => data[k].error);
  if (!warnings.length) return null;
  const first = warnings[0];
  return (
    <div className="warning" role="status">
      <TriangleAlert size={18} />
      <span>
        {warnings.length === 1
          ? data[first].publisher +
            ' · ' +
            data[first].dataset +
            ' – ' +
            data[first].error +
            '. Letzter geprüfter Abruf am ' +
            humanDate(data[first].success) +
            '.'
          : warnings.length +
            ' Datenquellen mit Abrufhinweis. Die letzten geprüften Werte bleiben sichtbar.'}{' '}
        <a href={'/quellen#' + first}>Details</a>
      </span>
    </div>
  );
}

export function useClock(period = 1000, paused = false) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (paused) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), period);
    return () => window.clearInterval(id);
  }, [period, paused]);
  return now;
}

export function useDataset(initial: Dataset) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let pending: AbortController | undefined;
    let disposed = false;
    const disconnected = () => setOffline(true);
    const refresh = async () => {
      pending?.abort();
      const cancel = new AbortController();
      pending = cancel;
      const timeout = setTimeout(() => cancel.abort(), 20000);
      try {
        const answer = await fetch('/api/data', { signal: cancel.signal });
        if (!answer.ok) throw new Error();
        const next = (await answer.json()) as Dataset;
        if (disposed || pending !== cancel) return;
        if (!ids.every((k) => next[k]?.schema === 1 && next[k]?.data)) throw new Error();
        setOffline(false);
        setData((current) =>
          ids.every(
            (k) =>
              current[k].hash === next[k].hash &&
              current[k].error === next[k].error &&
              current[k].checked === next[k].checked,
          )
            ? current
            : next,
        );
      } catch {
        if (!disposed && pending === cancel) setOffline(true);
      } finally {
        clearTimeout(timeout);
        if (pending === cancel) pending = undefined;
      }
    };
    const id = window.setInterval(refresh, 5 * 60 * 1000);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', disconnected);
    return () => {
      disposed = true;
      window.clearInterval(id);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', disconnected);
      pending?.abort();
    };
  }, []);
  return { data, offline };
}
