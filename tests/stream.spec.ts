import { type Page } from '@playwright/test';
import { test, expect, visit } from './session';
import { sceneList } from '../lib/types';

async function screen(page: Page, width: number, height: number) {
  await expect(page.locator('.scene-wrap')).toHaveCSS('opacity', '1');
  const metrics = await page.evaluate(() => {
    const rect = (css: string) => document.querySelector(css)!.getBoundingClientRect();
    const stage = rect('.stage');
    return {
      width: stage.width,
      height: stage.height,
      left: stage.left,
      top: stage.top,
      scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      citation: rect('.tv-cite').bottom,
      counters: rect('.tv-counters').top,
      ticker: rect('.tv-news').bottom,
      overflow: Array.from(
        document.querySelectorAll<HTMLElement>(
          '.tv-title,.tv-block,.tv-body,.tv-cite,.tv-counters,.tv-counter,.tv-number,.bar-text,.social-nodes,.node-label',
        ),
      )
        .filter((el) => el.scrollWidth > el.clientWidth + 3 || el.scrollHeight > el.clientHeight + 3)
        .map((el) => el.className),
    };
  });
  expect(metrics.width).toBeCloseTo(width);
  expect(metrics.height).toBeCloseTo(height);
  expect(metrics.left).toBeCloseTo(0);
  expect(metrics.top).toBeCloseTo(0);
  expect(metrics.ticker).toBeCloseTo(height);
  expect(metrics.citation).toBeLessThanOrEqual(metrics.counters + 0.1);
  expect(metrics.scroll).toEqual([width, height]);
  expect(metrics.overflow).toEqual([]);
  await expect(
    page.locator(
      '.stage a, .stage button, .stage details, .stage input, .stage select, nav, [role=slider], [role=button]',
    ),
  ).toHaveCount(0);
  await expect(page.locator('.stage')).toHaveCSS('cursor', 'none');
  await expect(page.locator('.tv-cite')).toContainText(/\d{4}/);
  await expect(page.locator('.tv-counters')).toContainText('Hochrechnung');
  await expect(page.locator('.tv-news')).toContainText(/\d{2}\.\d{2}\.\d{4}/);
}

test('Kurzer Normallauf mit echten Uhren und Ticker ohne sekündliche Anfragen', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  let requests = 0;
  page.on('request', (r) => {
    if (['fetch', 'xhr'].includes(r.resourceType())) requests++;
  });
  await visit(page, '/stream');
  await screen(page, 1920, 1080);
  await expect(page.locator('.stage')).toHaveAttribute('data-scene', 'fluss');
  const counters = page.locator('.tv-counter strong');
  await expect(counters).toHaveCount(4);
  const start = await counters.allTextContents();
  const ticker = page.locator('.ticker-track');
  const initial = await ticker.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(3400);
  const current = await counters.allTextContents();
  expect(current.every((s, i) => s.includes('€') && s !== start[i])).toBeTruthy();
  expect(await ticker.evaluate((el) => getComputedStyle(el).transform)).not.toBe(initial);
  expect(requests).toBe(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(async () => Math.round((await page.locator('.stage').boundingBox())!.width)).toBe(1280);
  await screen(page, 1280, 720);
});

test('Vollständiger Standardzyklus mit beschleunigter Browseruhr und allen fünf Zweigen', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.clock.install({ time: new Date('2026-12-15T22:51:00Z') });
  let requests = 0;
  page.on('request', (req) => {
    if (req.url().endsWith('/api/data')) requests++;
  });
  await visit(page, '/stream');
  await expect(page.locator('.tv-clock')).toContainText(/\d\d:\d\d:\d\d/);
  await page.clock.pauseAt(new Date('2026-12-15T22:51:10Z'));
  const news = await page.locator('.tv-news').elementHandle();
  const band = await page.locator('.tv-counters').elementHandle();
  let previous = 0;
  const visited = new Set<string>();
  const steps = [
    [0, 'fluss', 0],
    [180, 'steuern', 0],
    [300, 'soziales', 0],
    [320, 'soziales', 1],
    [340, 'soziales', 2],
    [360, 'soziales', 3],
    [380, 'soziales', 4],
    [400, 'soziales', 5],
    [420, 'bund', 0],
    [540, 'schulden', 0],
    [600, 'zeitreise', 0],
    [720, 'fluss', 0],
  ] as const;
  for (const [second, scene, sub] of steps) {
    if (second > previous) await page.clock.fastForward((second - previous) * 1000);
    previous = second;
    await expect(page.locator('.stage')).toHaveAttribute('data-scene', scene);
    await expect(page.locator('.stage')).toHaveAttribute('data-subscene', String(sub));
    await screen(page, 1920, 1080);
    expect(await news!.evaluate((n) => n.isConnected)).toBeTruthy();
    expect(await band!.evaluate((n) => n.isConnected)).toBeTruthy();
    if (!visited.has(scene) && process.env.FINMON_SCREENSHOTS) {
      const path = process.env.FINMON_SCREENSHOTS + '/' + scene + '.png';
      await page.screenshot({ path });
      await info.attach(scene, { path, contentType: 'image/png' });
    }
    visited.add(scene);
  }
  expect([...visited]).toEqual(sceneList);
  expect(requests).toBeLessThanOrEqual(2);
  await expect(page.locator('.tv-clock')).toContainText('16.12.2026');
});

test('Feste Szene ohne Laufanimation und Ausfallhinweis in der Sendefläche', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await visit(page, '/stream?scene=schulden&pause=1&reduced=1');
  await screen(page, 1280, 720);
  await expect(page.locator('.stage')).toHaveAttribute('data-scene', 'schulden');
  await expect(page.locator('.ticker-track')).toHaveCount(0);
  await expect(page.locator('.headline')).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.locator('.tv-warning')).toContainText('letzter geprüfter Stand');
  await expect(page.locator('.tv-body')).toContainText('Maastricht');
  await expect(page.locator('.tv-news')).toBeVisible();
});

test('Optionale Länderkarte bleibt außerhalb der Standardrotation', async ({ page }, info) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await visit(page, '/stream?scene=laender');
  await screen(page, 1920, 1080);
  await expect(page.locator('.tv-rank')).toHaveCount(16);
  await expect(page.locator('.map path')).toHaveCount(16);
  await expect(page.locator('.tv-cite')).toContainText('BKG');
  await expect(page.locator('.tv-cite')).toContainText('Destatis');
  if (process.env.FINMON_SCREENSHOTS) {
    const path = process.env.FINMON_SCREENSHOTS + '/laender.png';
    await page.screenshot({ path });
    await info.attach('laender', { path, contentType: 'image/png' });
  }
});
