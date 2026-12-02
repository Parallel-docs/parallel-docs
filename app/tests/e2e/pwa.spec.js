// La PWA se prueba sobre la versión compilada (npm run build + preview), no sobre el servidor de desarrollo.
import { test, expect } from '@playwright/test';
import { pdfDePrueba } from './fixtures.js';

const URL_PWA = 'http://localhost:4173/';

test('manifiesto: nombre, iconos y tipos de archivo', async ({ page, request }) => {
  await page.goto(URL_PWA);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifiesto = await (await request.get(new URL(href, URL_PWA).href)).json();
  expect(manifiesto.name).toBe('Parallel Docs');
  expect(manifiesto.display).toBe('standalone');
  expect(Object.keys(manifiesto.file_handlers[0].accept)).toContain('application/pdf');
  for (const icono of manifiesto.icons)
    expect((await request.get(new URL(icono.src, URL_PWA).href)).status()).toBe(200);
  expect((await request.get(URL_PWA + 'apple-touch-icon.png')).status()).toBe(200);
});

test('una versión nueva sustituye a la anterior sin esperar', async ({ request }) => {
  // Sin estas dos órdenes, la versión nueva queda en espera hasta cerrar todas las ventanas.
  const sw = await (await request.get(URL_PWA + 'sw.js')).text();
  expect(sw).toMatch(/self\.skipWaiting\(\)[,;]/);
  expect(sw).toContain('clientsClaim()');
});

test('funciona sin conexión: recarga, abre un PDF y exporta', async ({ page, context, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'la simulación sin red con service worker solo es fiable en Chromium',
  );
  await page.addInitScript(() => delete window.showOpenFilePicker); // ver app.spec.js
  await page.goto(URL_PWA);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() =>
      page.evaluate(
        () => !!navigator.serviceWorker.controller || navigator.serviceWorker.ready.then((r) => !!r.active),
      ),
    )
    .toBe(true);
  await page.waitForTimeout(1500); // margen para que termine de guardar la copia local

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.pane')).toHaveCount(2);
  await page.locator('.pane').first().locator('[data-act=sample]').click();
  await expect(page.locator('.pane .meta').nth(1)).toContainText('emparejados');

  const [selector] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('.pane').nth(1).locator('[data-act=open]').click(),
  ]);
  await selector.setFiles({ name: 'prueba.pdf', mimeType: 'application/pdf', buffer: await pdfDePrueba() });
  await expect(page.locator('.pane .meta').nth(1)).toContainText('PDF · 2 pág. · frente a A');

  await page.click('#table');
  for (const tipo of ['xlsx', 'docx']) {
    const espera = page.waitForEvent('download');
    await page.locator(`.sheet [data-export=${tipo}]`).click();
    expect((await espera).suggestedFilename()).toContain('.' + tipo);
  }
  await page.locator('.sheet [data-close]').click();

  // La ventana secundaria también carga sin red, y un PDF se vuelve a dibujar en ella.
  const [ventana] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('.pane').nth(1).locator('[data-act=pop]').click(),
  ]);
  await expect(ventana.locator('.pane .fn')).toHaveText('prueba.pdf');
  await expect(ventana.locator('.page canvas').first()).toBeVisible();
  await expect(ventana.locator('.textLayer span').first()).toBeAttached();
  await ventana.close();
  await expect(page.locator('.pane')).toHaveCount(2);
  await expect(page.locator('.pane').nth(1).locator('.page canvas').first()).toBeVisible();
});
