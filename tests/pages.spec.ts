import { AxeBuilder } from '@axe-core/playwright';
import { test, expect, visit } from './session';
import { pages, ids } from '../lib/types';
import { readFile } from 'node:fs/promises';

test('Daten und Prüfergebnis sind vollständig und per ETag abrufbar', async ({ request }) => {
  const d = await request.get('/api/data');
  expect(d.ok()).toBeTruthy();
  const etag = d.headers().etag;
  expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
  const data = await d.json();
  expect(Object.keys(data).sort()).toEqual([...ids].sort());
  for (const key of ids) {
    expect(data[key].files.length).toBeGreaterThan(0);
    expect(data[key].hash).toMatch(/^[a-f0-9]{64}$/);
  }
  const conditional = await request.get('/api/data', { headers: { 'If-None-Match': etag } });
  expect(conditional.status()).toBe(304);
  const health = await (await request.get('/api/health')).json();
  expect(health.sources).toBe(ids.length);
  expect(health.status).toEqual(ids.some((k) => data[k].error) ? 'degraded' : 'ok');
  expect((await request.get('/unbekannt')).status()).toBe(404);
});

test('Jahr, Einheiten, proportionaler Querschnitt und Dialog per Tastatur', async ({ page }) => {
  await visit(page, '/');
  await expect(page.locator('.digital')).toHaveText(/\d\d:\d\d:\d\d/);
  const scales = await page
    .locator('.pipe')
    .evaluateAll((nodes) =>
      nodes.map(
        (el) =>
          Number(el.querySelector('path')?.getAttribute('stroke-width')) /
          Number(el.getAttribute('data-value')),
      ),
    );
  expect(scales.length).toBe(10);
  expect(Math.max(...scales) - Math.min(...scales)).toBeLessThan(1e-10);
  await page.getByLabel('Bezugsjahr').selectOption('2019');
  await expect(page.locator('.flow-nodes.right')).toContainText('Überschuss');
  for (const unit of ['Minute', 'Stunde', 'Tag', 'Jahr']) {
    await page.getByRole('button', { name: unit, exact: true }).click();
    await expect(page.locator('.flow-unit')).toContainText(unit);
  }
  await page.getByLabel('Bezugsjahr').selectOption('2025');
  await expect(page.locator('.flow-nodes.left')).toContainText('Finanzierungslücke');
  const taxes = page.locator('.flow-item').filter({ hasText: 'Steuern' });
  await taxes.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('D.2 + D.5');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(taxes).toBeFocused();
  await page.getByLabel('Animation pausieren').click();
  await expect(page.locator('.current').first()).toHaveCSS('animation-play-state', 'paused');
  await page.getByLabel('Vollbild', { exact: true }).click();
  await expect(page.locator('.overview')).toHaveClass(/wide/);
  await page.getByLabel('Vollbild beenden').click();
  await expect(page.locator('.overview')).not.toHaveClass(/wide/);
});

test('Zähler zählen, lassen sich anhalten, der Schuldenbestand bleibt fest', async ({ page }) => {
  await visit(page, '/');
  await page.getByText('Alle Finanzuhren', { exact: true }).click();
  await expect(page.locator('.clock-card')).toHaveCount(8);
  const tax = page.locator('.clock-card strong').first(),
    debt = page.locator('.clock-card strong').last();
  const debtValue = await debt.innerText();
  await page.getByText('Seit Aufruf', { exact: true }).click();
  const value = await tax.innerText();
  await expect(tax).not.toHaveText(value);
  await page.getByLabel('Uhren anhalten').click();
  const paused = await tax.innerText();
  await page.waitForTimeout(700);
  await expect(tax).toHaveText(paused);
  await page.getByLabel('Uhren fortsetzen').click();
  await expect(tax).not.toHaveText(paused);
  await expect(debt).toHaveText(debtValue);
  await page.getByRole('button', { name: 'Pro Kopf' }).click();
  await expect(page.locator('.compare-summary')).toContainText('1. Januar');
  await page.getByRole('button', { name: 'Pro Tag' }).click();
  await expect(page.locator('.compare-summary')).toContainText('Tagesdurchschnitt');
});

test('Navigation, Steuerarten, kumulierter Kassenstand und CSV mit Quelle', async ({ page }) => {
  await visit(page, '/');
  await page.getByRole('navigation').getByText('Steuern').click();
  await expect(page).toHaveURL(/\/steuern$/);
  await expect(page.getByRole('rowheader', { name: 'Körperschaftsteuer' })).toBeVisible();
  await page.getByRole('button', { name: 'Seit Januar' }).click();
  await expect(page.locator('.page-title')).toContainText('Januar bis');
  const download = page.waitForEvent('download');
  await page.locator('a[download]').click();
  const csv = await readFile(await (await download).path(), 'utf-8');
  expect(csv).toContain('"Lohnsteuer"');
  expect(csv).toContain('Quelle');
  expect(csv).toContain('BMF');
});

test('COFOG mit Untergruppen, Salden der vier Teilsektoren und Quartale', async ({ page }) => {
  await visit(page, '/ausgaben');
  await page.getByText('Aufgaben', { exact: true }).click();
  await expect(page.locator('.notice')).toContainText('Revisionsstand');
  await expect(page.locator('.spend-split details')).toHaveCount(10);
  await page.locator('.spend-split summary').first().click();
  await expect(page.locator('details[open] .bar-details')).toContainText('COFOG');
  await page.getByRole('button', { name: 'Je 100 €' }).click();
  await expect(page.locator('.spend-split summary').first()).not.toContainText('Mrd.');
  await page.getByText('Sektoren', { exact: true }).click();
  await expect(page.locator('.sector')).toHaveCount(4);
  await page.locator('details.sheet > summary').click();
  await expect(page.getByRole('table')).toContainText('2020');
});

test('Sozialbudget zeigt alle fünf Zweige, die Gesamtzeile und beide Berichtsjahre', async ({ page }) => {
  await visit(page, '/soziales');
  const select = page.getByLabel('Versicherungszweig', { exact: true });
  const titles = [
    'Sozialversicherungssysteme',
    'Rentenversicherung',
    'Krankenversicherung',
    'Pflegeversicherung',
    'Unfallversicherung',
    'Arbeitslosenversicherung',
  ];
  for (const [index, title] of titles.entries()) {
    await select.selectOption(String(index));
    await expect(page.locator('.social-panel h2')).toHaveText(title);
    expect(await page.locator('.social-chart .pipe').count()).toBeGreaterThan(1);
  }
  await page.getByLabel('Bezugsjahr').selectOption({ index: 1 });
  await expect(page.locator('.page-title p')).toContainText(await page.getByLabel('Bezugsjahr').inputValue());
  await expect(page.locator('#fachdaten')).toContainText('Krankenkassen');
});

test('Bund trennt Vollzug, Ist, Soll und ggf. Regierungsentwurf', async ({ page }) => {
  await visit(page, '/bundeshaushalt');
  const scope = page.getByRole('group', { name: 'Haushaltsstand' });
  await scope.getByText(/^Soll/).click();
  await expect(page.getByText(/Planwert · Soll/)).toBeVisible();
  await scope.getByText(/^Ist/).click();
  await expect(page.locator('.panel-title .chip').first()).toHaveText(/^Ist \d{4}$/);
  const select = page.getByLabel('Einzelplanjahr');
  for (const key of await select
    .locator('option')
    .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value))) {
    await select.selectOption(key);
    await expect(page.locator('.headline-note')).toContainText(
      key === 'draft' ? 'Regierungsentwurf' : key === 'actual' ? 'Ist' : 'Soll',
    );
  }
});

test('Karte per Tastatur, Schulden am Stichtag und reale Zeitreise', async ({ page }) => {
  await visit(page, '/laender');
  const map = page.locator('svg.map g[role=button]');
  await expect(map).toHaveCount(16);
  const state = page.locator('svg.map').getByRole('button', { name: /Bayern/ });
  await state.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.map-top')).toContainText('Bayern');
  await page.getByText('Absolut', { exact: true }).click();
  await expect(page.locator('.map-top')).toContainText('Mrd.');
  await page.getByLabel('Berichtsstichtag').selectOption({ index: 2 });
  await expect(page.locator('.rank-list button')).toHaveCount(16);
  await visit(page, '/schulden');
  await page.getByText('Seit 2000', { exact: true }).click();
  const first = page.getByRole('slider').first();
  await first.press('Home');
  await expect(page.getByLabel('Stichtag der Schulden')).toHaveValue('2000-Q1');
  await first.press('ArrowRight');
  await expect(first).toHaveAttribute('aria-valuetext', /Q2 2000/);
  await visit(page, '/zeitreise');
  await page.getByRole('button', { name: 'Preisbereinigt' }).click();
  await expect(page.locator('.notice')).toContainText('BIP-Deflator');
  await page.getByLabel('Startjahr').selectOption('1995');
  await page.getByRole('slider').press('Home');
  await expect(page.getByLabel('Bezugsjahr')).toHaveValue('1995');
  await page.getByRole('button', { name: 'BIP-Anteil' }).click();
  await page.getByRole('button', { name: 'Saldo', exact: true }).click();
  await expect(page.locator('.plot-unit')).toHaveText('% des BIP');
  await page.getByLabel('Staatssektor').selectOption('S1311');
  await expect(page).toHaveURL(/sektor=S1311/);
  await expect(page.locator('.panel-title h2').first()).toHaveText('Bund · 1995');
  await expect(page.locator('.notice').first()).toContainText('Extrahaushalte');
  await page.reload();
  await expect(page.getByLabel('Staatssektor')).toHaveValue('S1311');
  await page.getByLabel('Staatssektor').selectOption('S13');
  await expect(page.locator('.panel-title h2').first()).toContainText('Gesamtstaat');
});

test('Quellennachweis, Abrufstörung und Wiederanbindung ohne Datenverlust', async ({ page }) => {
  await visit(page, '/quellen#national');
  await expect(page.locator('#source-national')).toBeVisible();
  await expect(page.locator('#source-national > .hash')).toContainText('Datenrevision · SHA-256');
  await page.locator('#source-national .proof summary').click();
  await expect(page.locator('#source-national .proof .hash')).toHaveText(
    /Original 1 · SHA-256 · [a-f0-9]{64}/,
  );
  await expect(page.locator('#source-national a').last()).toHaveAttribute(
    'href',
    /^https:\/\/ec.europa.eu\/eurostat\/api\//,
  );
  await visit(page, '/');
  await expect(page.locator('.digital')).toHaveText(/\d\d:\d\d:\d\d/);
  const main = page.locator('.amount-block.out strong');
  const initial = await main.innerText();
  const data = await (await page.request.get('/api/data')).json();
  for (const k of ids) data[k].error = null;
  const clean = structuredClone(data);
  data.national.error = 'Abruf fehlgeschlagen';
  const online = () => page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.route('**/api/data', (r) => r.fulfill({ json: data }));
  await online();
  await expect(page.locator('.warning')).toContainText('Abruf fehlgeschlagen');
  await expect(main).toHaveText(initial);
  await page.route('**/api/data', (r) => r.fulfill({ json: {} }));
  await online();
  await expect(page.getByText(/Verbindung unterbrochen/)).toBeVisible();
  await expect(main).toHaveText(initial);
  await page.route('**/api/data', (r) => r.fulfill({ json: clean }));
  await online();
  await expect(page.locator('.warning')).toHaveCount(0);
});

test('Mobiles Menü und Ansichten von 320 Pixeln bis Desktop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, '/');
  await page.getByLabel('Menü', { exact: true }).click();
  await page.getByRole('navigation').getByText('Länder').click();
  await expect(page).toHaveURL(/\/laender$/);
  for (const key of Object.keys(pages)) {
    await visit(page, key === 'ueberblick' ? '/' : '/' + key);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const excess = await page.evaluate(() =>
        Math.max(
          document.documentElement.scrollWidth - innerWidth,
          ...Array.from(
            document.querySelectorAll<HTMLElement>(
              '.toolbar,.clock-card strong,.bar-text,.metrics,.stage,.choice',
            ),
          ).map((e) => e.scrollWidth - e.clientWidth),
        ),
      );
      expect(excess, key + ' bei ' + width + 'px').toBeLessThanOrEqual(2);
    }
  }
});

test('Regie bietet eine validierte URL, Vorschau, Pause und Rücksetzen', async ({ page }) => {
  await visit(page, '/studio');
  const field = page.getByLabel('URL der Browserquelle');
  const seconds = page.getByLabel('Geldkreislauf in Sekunden');
  await expect(field).toHaveValue(page.url().replace('/studio', '/stream'));
  await seconds.fill('1');
  await expect(page.getByText('Lokale Vorschau starten')).toBeDisabled();
  await seconds.fill('45');
  await page.getByLabel('Länderkarte', { exact: true }).check();
  expect(new URL(await field.inputValue()).searchParams.get('scenes')?.split(',')).toHaveLength(7);
  await page.getByLabel('Steuereinnahmen nach oben').click();
  await page.getByLabel('Bewegung reduzieren').check();
  await page.getByLabel(/Rotation pausieren/).check();
  const url = new URL(await field.inputValue());
  expect(url.searchParams.get('scenes')?.split(',')[0]).toBe('steuern');
  expect(url.searchParams.get('seconds')?.split(',')[1]).toBe('45');
  expect(url.searchParams.get('pause')).toBe('1');
  expect(url.searchParams.get('reduced')).toBe('1');
  await page.getByText('Lokale Vorschau starten').click();
  const preview = page.frameLocator('iframe');
  await expect(preview.locator('.stage')).toHaveAttribute('data-scene', 'steuern');
  await expect(preview.locator('.broadcast')).toHaveClass(/reduced/);
  await page.getByText('Zurücksetzen').click();
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(field).toHaveValue(page.url().replace('/studio', '/stream'));
});

test('Automatisierte Barrierefreiheitsprüfung der zehn Hauptansichten', async ({ page }) => {
  test.setTimeout(90000);
  for (const key of Object.keys(pages)) {
    await visit(page, key === 'ueberblick' ? '/' : '/' + key);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    const violations = result.violations.map((v) => [v.id, v.nodes.slice(0, 2).map((node) => node.target)]);
    expect(violations, key).toEqual([]);
  }
});
