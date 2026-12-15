'use client';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, ExternalLink, MonitorPlay, RotateCcw, Check } from 'lucide-react';
import { defaultCues, duration, programmeUrl, validSeconds, type Cue } from '@/lib/broadcast';
import { defaultDurations, sceneTitles, type Scene } from '@/lib/types';

import { Title } from './PublicFinances';

const available: Cue[] = [...defaultCues, { scene: 'laender', seconds: defaultDurations.laender }];
export default function Studio() {
  const [all, setAll] = useState<Cue[]>(available);
  const [disabled, toggle] = useState<Scene[]>(['laender']);
  const [reduced, reduce] = useState(false);
  const [paused, pause] = useState(false);
  const [origin, define] = useState('https://finmon.feichti.dev');
  const [copied, mark] = useState(false);
  const cues = all.filter((c) => !disabled.includes(c.scene));
  const valid = cues.every((c) => validSeconds(c.seconds));
  const total = duration(cues);
  const href = programmeUrl({ cues, reduced, paused });
  const url = origin + href;
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => define(location.origin), []);
  useEffect(() => {
    mark(false);
  }, [url]);
  function move(i: number, by: number) {
    const next = all.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    setAll(next);
  }
  function reset() {
    setAll(available);
    toggle(['laender']);
    reduce(false);
    pause(false);
    setPreview(null);
  }
  return (
    <>
      <Title
        title="Broadcast-Studio"
        subtitle="Browserquelle für OBS und YouTube · 16:9 · 1920 × 1080 Pixel"
      />
      <div className="studio">
        <section className="panel detail-panel">
          <div className="panel-title">
            <h2>Szenenfolge</h2>
            <button className="text-link" onClick={reset}>
              <RotateCcw size={15} /> Zurücksetzen
            </button>
          </div>
          <div>
            {all.map(({ scene, seconds }, i) => {
              const checked = !disabled.includes(scene);
              return (
                <div key={scene} className="cue">
                  <label>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={checked && cues.length === 1}
                      onChange={() =>
                        toggle(checked ? [...disabled, scene] : disabled.filter((s) => s !== scene))
                      }
                    />
                    {sceneTitles[scene]}
                  </label>
                  <label>
                    <input
                      aria-label={sceneTitles[scene] + ' in Sekunden'}
                      type="number"
                      min={2}
                      max={3600}
                      step={1}
                      value={seconds || ''}
                      disabled={!checked}
                      onChange={(e) =>
                        setAll(all.map((c) => (c.scene === scene ? { scene, seconds: +e.target.value } : c)))
                      }
                    />{' '}
                    s
                  </label>
                  <div>
                    <button
                      className="icon-btn"
                      disabled={!i}
                      aria-label={sceneTitles[scene] + ' nach oben'}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      className="icon-btn"
                      disabled={i === all.length - 1}
                      aria-label={sceneTitles[scene] + ' nach unten'}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="studio-options">
            <label>
              <input type="checkbox" checked={paused} onChange={(e) => pause(e.target.checked)} /> Rotation
              pausieren und erste aktive Szene halten
            </label>
            <label>
              <input type="checkbox" checked={reduced} onChange={(e) => reduce(e.target.checked)} /> Bewegung
              reduzieren
            </label>
          </div>
          <p className="footnote" role="status">
            {valid
              ? paused
                ? 'Feste Szene · ' + sceneTitles[cues[0].scene]
                : cues.length +
                  ' Szenen · ' +
                  Math.floor(total / 60) +
                  ' min ' +
                  (total % 60) +
                  ' s pro Durchlauf'
              : 'Bitte 2 bis 3.600 ganze Sekunden je Szene wählen.'}
          </p>
        </section>
        <div>
          <div className="monitor">
            {preview ? (
              <iframe src={preview} tabIndex={-1} title="Vorschau der Browserquelle" />
            ) : (
              <button onClick={() => setPreview(href)} disabled={!valid}>
                <MonitorPlay size={46} />
                Lokale Vorschau starten
              </button>
            )}
          </div>
          {preview && (
            <div className="under">
              <button className="text-link" onClick={() => setPreview(null)}>
                Vorschau beenden
              </button>
              {preview !== href && (
                <button disabled={!valid} className="text-link" onClick={() => setPreview(href)}>
                  Änderungen anzeigen
                </button>
              )}
            </div>
          )}
          <div className="panel detail-panel studio-url">
            <h2>Browserquelle</h2>
            <input
              type="text"
              readOnly
              aria-label="URL der Browserquelle"
              value={valid ? url : ''}
              onFocus={(e) => e.target.select()}
            />
            <div className="tools">
              <button
                disabled={!valid}
                className="stream-btn"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    mark(true);
                  } catch {
                    document.querySelector<HTMLInputElement>('.studio-url input')?.select();
                  }
                }}
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? 'Kopiert' : 'URL kopieren'}
              </button>
              {valid && (
                <a href={href} target="_blank" rel="noopener noreferrer" className="text-link">
                  Stream öffnen <ExternalLink size={15} />
                </a>
              )}
            </div>
            <p className="footnote">
              Lege in OBS eine Browserquelle mit dieser URL an. Stelle Breite 1920, Höhe 1080 und 30 Bilder
              pro Sekunde ein. Die Vorschau startet keine Liveübertragung.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
