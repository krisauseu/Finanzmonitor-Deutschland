'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, ChevronDown, FileJson, ExternalLink } from 'lucide-react';
import { ids, type SourceId, type Dataset } from '@/lib/types';
import { format, humanDate, shortPeriod, latest, yearSeconds, tax, eur, perSecond } from '@/lib/finance';
import { External } from './Controls';
import { Title } from './PublicFinances';
import { Section, Explanation } from './Charts';

export function Credit({ id }: { id: SourceId }) {
  switch (id) {
    case 'states':
    case 'destatis':
      return (
        <>
          © Statistisches Bundesamt (Destatis) ·{' '}
          <External href="https://www.destatis.de/DE/Service/Impressum/copyright-allgemein.html">
            Quellennachweis
          </External>
        </>
      );
    case 'federal':
      return (
        <>
          Bundesministerium der Finanzen ·{' '}
          <External href="https://www.govdata.de/dl-de/by-2-0">
            Datenlizenz Deutschland – Namensnennung 2.0
          </External>
        </>
      );
    case 'taxes':
      return <>Bundesministerium der Finanzen · kassenmäßige Steuereinnahmen, Übersichten 1 und 2</>;
    case 'ministries':
      return (
        <>
          Bundesministerium der Finanzen · öffentliche Haushaltsdaten. Verbindlich sind die{' '}
          <External href="https://www.bundeshaushalt.de/DE/Download-Portal/download-portal.html">
            offiziellen Dokumente
          </External>
          .
        </>
      );
    case 'social':
      return <>Bundesministerium für Arbeit und Soziales · CSV-Tabellen als Open Data zum Sozialbudget</>;
    case 'pension':
      return (
        <>
          <External href="https://www.deutsche-rentenversicherung.de/DRV/DE/Service/Footer/Impressum">
            Deutsche Rentenversicherung Bund
          </External>{' '}
          · ausgewählte Kennzahlen aus „Rentenversicherung in Zahlen“
        </>
      );
    case 'health':
    case 'care':
      return (
        <>
          <External href="https://www.bundesgesundheitsministerium.de/impressum">
            Bundesministerium für Gesundheit
          </External>{' '}
          · ausgewählte Rechnungsergebnisse
        </>
      );
    case 'labour':
      return (
        <>
          <External href="https://statistik.arbeitsagentur.de/">
            © Statistik der Bundesagentur für Arbeit
          </External>{' '}
          · eigene Berechnung aus Finanzdaten der BA
        </>
      );
    default:
      return (
        <>
          Europäische Union, Eurostat ·{' '}
          <External href="https://ec.europa.eu/eurostat/help/copyright-notice">
            Weiterverwendung mit Quellenangabe
          </External>
        </>
      );
  }
}
export function Sources({ data }: { data: Dataset }) {
  const [active, setActive] = useState<string>('');
  useEffect(() => {
    const focus = () => {
      const hash = window.location.hash.slice(1);
      if (ids.includes(hash as SourceId)) {
        setActive(hash);
        requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
      }
    };
    focus();
    window.addEventListener('hashchange', focus);
    return () => window.removeEventListener('hashchange', focus);
  }, []);
  const year = latest(data.national.data);
  const failed = ids.filter((k) => data[k].error);
  const ref = latest(data.destatis.data);
  const euro = data.national.data.find((r) => r.year === ref.year);
  const matched =
    euro &&
    Math.max(
      ...[
        euro.TE - ref.expenses,
        euro.TR - ref.income,
        euro.B9 - ref.balance,
        tax(euro) - ref.taxes,
        euro.D61REC - ref.contributions,
      ].map(Math.abs),
    ) <= 5.1;
  return (
    <>
      <Title
        title="Quellen und Methodik"
        subtitle="Herkunft, Datenstände und Rechenwege der veröffentlichten Zahlen"
      >
        <a className="stream-btn" href="/api/data" download="finanzmonitor.json">
          <FileJson size={18} /> Daten als JSON
        </a>
      </Title>
      <div className="detail-grid even">
        <Section title="Welche Zahlen siehst du?">
          <dl className="concepts">
            <dt>Amtliche Werte und Ist</dt>
            <dd>
              Veröffentlichte Jahres- oder Quartalsdaten und gebuchte Zahlungen. Vorläufige Ergebnisse können
              revidiert werden.
            </dd>
            <dt>Soll und Entwurf</dt>
            <dd>
              Das Soll bezeichnet den Haushaltsplan. Ein Regierungsentwurf ist ein früherer Planungsstand und
              keine Ausgabenermächtigung.
            </dd>
            <dt>Schätzung und Hochrechnung</dt>
            <dd>
              Beim BMAS kennzeichnet „s“ eine Schätzung der Quelle. Die Sekundenzahlen und laufenden Uhren
              beruhen auf unseren eigenen Durchschnittsrechnungen.
            </dd>
          </dl>
        </Section>
        <Section title="Wie entstehen die Zähler?">
          <p>
            Für {year.year} weist Eurostat Staatsausgaben von {format(year.TE, 1)} Mio. € aus.{' '}
            {yearSeconds(year.year) / 86400} Kalendertage entsprechen {format(yearSeconds(year.year))}{' '}
            Sekunden.
          </p>
          <div className="method-example">
            {format(year.TE * 1e6)} € ÷ {format(yearSeconds(year.year))} s
            <strong>{eur(perSecond(year.TE, year.year), 2)} pro Sekunde</strong>
          </div>
          <p>
            Für Minute, Stunde und Tag multiplizieren wir die ungerundete Rate mit 60, 3.600 oder 86.400. Die
            Uhren zählen die tatsächlich verstrichenen Sekunden seit dem gewählten Start in der Zeitzone
            Europe/Berlin.
          </p>
        </Section>
      </div>
      <Section title="Was gehört zusammen?">
        <div className="methods">
          <p>
            <b>Gesamtstaat</b>Die Volkswirtschaftlichen Gesamtrechnungen (VGR) konsolidieren Zahlungen
            innerhalb von S.13. Die Teilsektoren Bund, Länder, Gemeinden und Sozialversicherung enthalten
            gegenseitige Transfers. Einnahmen und Ausgaben der Teilsektoren deshalb nicht summieren.
          </p>
          <p>
            <b>Ausgaben und Anteile</b>Alle Bänder nutzen je Grafik einen gemeinsamen Maßstab. Die
            Finanzierungslücke entspricht dem Mehrbetrag der Ausgaben. Je 100 € rechnen wir Teilbetrag ÷
            Gesamtausgaben × 100. Pro Kopf teilen wir durch die Bevölkerung am 1. Januar des Bezugsjahres.
          </p>
          <p>
            <b>Abgrenzung</b>Steuerkasse, Sozialbudget und Bundeshaushalt sind eigene Rechnungen. Die
            gesamtstaatliche Schuldenstatistik misst Bestände zu Stichtagen. Weder der Saldo noch die
            Nettokreditaufnahme geben deren Veränderung direkt an.
          </p>
        </div>
        <Explanation>
          {matched
            ? 'Für ' +
              ref.year +
              ' stimmen Einnahmen, Ausgaben, Saldo, Steuern und Sozialbeiträge von Eurostat mit der auf 0,01 Mrd. € gerundeten Destatis-Defizittabelle überein.'
            : 'Die aktuellen Revisionsstände von Eurostat und Destatis unterscheiden sich. Für den Geldkreislauf gilt durchgehend Eurostat.'}{' '}
          Die Einzelwerte können durch Rundung geringfügig von der Summe abweichen.
        </Explanation>
      </Section>
      <section className="tile-section">
        <div className="section-title">
          <h2>Datenverzeichnis</h2>
          <span className="chip">
            {ids.length - failed.length} von {ids.length} ohne Abrufhinweis
          </span>
        </div>
        <p>
          Die Quellen werden täglich geprüft. Bei Störungen bleiben die letzten geprüften Daten sichtbar.
          Veröffentlichung, Bezugsperiode und Abruf sind unterschiedliche Zeitpunkte. Alle Umrechnungen und
          Darstellungen sind eigene Arbeiten.
        </p>
        <div className="source-list">
          {ids.map((k) => {
            const v = data[k];
            return (
              <article className="panel source-row" id={k} key={k}>
                <button
                  className="source-toggle"
                  onClick={() => setActive(active === k ? '' : k)}
                  aria-expanded={active === k}
                  aria-controls={'source-' + k}
                >
                  {v.error ? (
                    <AlertTriangle size={18} color="var(--gold)" />
                  ) : (
                    <CheckCircle2 size={18} color="var(--green)" />
                  )}
                  <span>
                    <b>{v.title}</b>
                    <small>
                      {v.publisher} · {v.dataset}
                    </small>
                  </span>
                  <span>
                    {shortPeriod(v.period)}
                    <small>{v.status}</small>
                  </span>
                  <span>
                    {v.updated ? humanDate(v.updated) : 'Nicht ausgewiesen'}
                    <small>Quellenstand</small>
                  </span>
                  <ChevronDown size={18} />
                </button>
                {v.error && (
                  <p className="source-error">
                    {v.error} · Letzter erfolgreicher Abruf am {humanDate(v.success)}
                  </p>
                )}
                <div id={'source-' + k} hidden={active !== k} className="source-info">
                  <p>{v.method}</p>
                  <p>
                    <Credit id={k} />
                  </p>
                  <div className="source-links">
                    <External href={v.url}>Zur Veröffentlichung</External>
                    {v.files.map((file, i) => (
                      <a
                        key={file.sha256 + i}
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={file.url}
                      >
                        Original {i + 1} <ExternalLink size={13} />
                      </a>
                    ))}
                  </div>
                  <small>
                    Letzter erfolgreicher Abruf{' '}
                    {new Date(v.success).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} Uhr · Erste
                    Erfassung dieser Version {humanDate(v.firstSeen)}
                  </small>
                  <small className="hash">Datenrevision · SHA-256 · {v.hash}</small>
                  <details className="proof">
                    <summary>Prüfsummen der Originaldateien</summary>
                    {v.files.map((file, i) => (
                      <small className="hash" key={file.url}>
                        Original {i + 1} · SHA-256 · {file.sha256}
                      </small>
                    ))}
                  </details>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section className="provenance">
        <h2>Projekt und Betrieb</h2>
        <p>
          Der Finanzmonitor ist eine unabhängige Visualisierung. Kein amtliches Angebot.{' '}
          <External href="https://github.com/krisauseu/Finanzmonitor-Deutschland">
            Quellcode und Dokumentation
          </External>
        </p>
        <p>
          Die Anwendung bindet Schriften lokal ein und verwendet keine Werbe- oder Analyse-Cookies. Beim Abruf
          erhält der Webserver technisch erforderliche Verbindungsdaten. Verlinkte Quellen werden erst beim
          Öffnen im Browser aufgerufen.
        </p>
      </section>
    </>
  );
}
