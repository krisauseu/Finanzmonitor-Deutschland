'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Database, Menu, Radio, X, Settings2 } from 'lucide-react';
import { type Dataset, type PageId, pages } from '@/lib/types';
import { Brand, Warning, useDataset } from './Controls';
import Overview from './Overview';
import Details from './Details';

export default function Dashboard({
  page,
  initial,
  links,
}: {
  page: PageId;
  initial: Dataset;
  links: { label: string; href: string }[];
}) {
  const [open, setOpen] = useState(false);
  const { data, offline } = useDataset(initial);
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);
  return (
    <>
      <a className="skip" href="#inhalt">
        Zum Inhalt
      </a>
      <header className="mast">
        <div className="shell mast-inner">
          <Brand />
          <nav aria-label="Hauptnavigation" id="nav" data-open={open}>
            {(Object.keys(pages) as PageId[]).map((k) => (
              <Link
                key={k}
                href={k === 'ueberblick' ? '/' : '/' + k}
                aria-current={page === k ? 'page' : undefined}
                prefetch={false}
                className={['quellen', 'studio'].includes(k) ? 'small-only' : ''}
                onClick={() => setOpen(false)}
              >
                {k === 'studio' ? 'Stream konfigurieren' : pages[k]}
              </Link>
            ))}
          </nav>
          <div className="mast-actions">
            <Link
              href="/quellen"
              prefetch={false}
              aria-label="Quellen und Methodik"
              title="Quellen und Methodik"
              aria-current={page === 'quellen' ? 'page' : undefined}
              className="plain-btn sources-btn"
            >
              <Database size={18} />
              <span>Quellen</span>
            </Link>
            <Link href="/studio" prefetch={false} className="stream-btn" title="Broadcast-Modus für OBS">
              <Radio size={18} />
              <span>Stream</span>
            </Link>
            <button
              className="plain-btn menu-btn"
              aria-controls="nav"
              aria-expanded={open}
              aria-label="Menü"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main id="inhalt" className="shell" onClick={() => open && setOpen(false)}>
        {offline && (
          <div className="warning" role="status">
            Verbindung unterbrochen. Der letzte geladene Datenstand bleibt sichtbar.
          </div>
        )}
        <Warning data={data} />
        {page === 'ueberblick' ? <Overview data={data} /> : <Details page={page} data={data} />}
      </main>
      <footer className="shell site-footer">
        <Brand />
        <p>Unabhängige Darstellung öffentlicher Finanzdaten</p>
        <a href="/quellen">Quellen & Methodik</a>
        <a href="/studio">
          <Settings2 size={15} /> Stream einrichten
        </a>
        <a href="https://github.com/krisauseu/Finanzmonitor-Deutschland">GitHub</a>
        {links.map(({ label, href }) => (
          <a href={href} key={label}>
            {label}
          </a>
        ))}
      </footer>
    </>
  );
}
