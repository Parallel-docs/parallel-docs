// Pruebas de caracterización: fijan lo que hacía el prototipo original.
// RECORD=1 graba la referencia; sin RECORD se compara con ella.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { pdfDePrueba, docxDePrueba } from './fixtures.js';

const RECORD = !!process.env.RECORD;
const TOLERANCIA_PX = 4; // el scroll depende de la tipografía; se admite una diferencia mínima

function contrastar(nombre, proyecto, obs) {
  const ruta = new URL(`./baseline/${nombre}.${proyecto}.json`, import.meta.url);
  if (RECORD) {
    fs.mkdirSync(new URL('./baseline/', import.meta.url), { recursive: true });
    fs.writeFileSync(ruta, JSON.stringify(obs, null, 2) + '\n');
    return;
  }
  const ref = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  const cmp = (a, b, camino) => {
    if (typeof b === 'number' && camino.includes('scroll'))
      expect(Math.abs(a - b), camino).toBeLessThanOrEqual(TOLERANCIA_PX);
    else if (Array.isArray(b)) {
      expect(a.length, camino).toBe(b.length);
      b.forEach((x, i) => cmp(a[i], x, `${camino}[${i}]`));
    } else if (b && typeof b === 'object') for (const k of Object.keys(b)) cmp(a[k], b[k], `${camino}.${k}`);
    else expect(a, camino).toEqual(b);
  };
  cmp(obs, ref, nombre);
}

const estado = (page) =>
  page.evaluate(() => ({
    paneles: [...document.querySelectorAll('.pane')].map((el) => ({
      letra: el.querySelector('.tag').textContent,
      archivo: el.querySelector('.fn').textContent,
      meta: el.querySelector('.meta').textContent,
      indice: el.querySelectorAll('[data-act=toc] option').length,
      notas: el.querySelector('.cnt').textContent,
    })),
    irA: [...document.querySelectorAll('#jump option')].map((o) => o.textContent),
    resaltados: {
      nuevo: CSS.highlights?.get('dins')?.size ?? null,
      eliminado: CSS.highlights?.get('ddel')?.size ?? null,
    },
  }));
const scrolls = (page) =>
  page.evaluate(() => [...document.querySelectorAll('.scroller')].map((s) => Math.round(s.scrollTop)));

// El selector de archivos moderno de Chrome no se puede manejar desde las pruebas: se desactiva
// para que la aplicación use el campo de archivo clásico, que es el que tienen los demás navegadores.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => delete window.showOpenFilePicker);
});

// La aplicación arranca vacía; estas pruebas trabajan sobre los documentos de ejemplo.
async function abrir(page) {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.pane').first().locator('[data-act=sample]').click();
  await expect(page.locator('.pane')).toHaveCount(2);
  await expect(page.locator('.pane .meta').nth(1)).toContainText('emparejados');
}
async function cargar(page, panel, archivo) {
  const [selector] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('.pane').nth(panel).locator('[data-act=open]').click(),
  ]);
  await selector.setFiles(archivo);
}

test('documentos de ejemplo: anclas, diferencias y sincronización', async ({ page }, info) => {
  await abrir(page);
  const obs = { inicial: await estado(page) };

  await page.selectOption('#jump', { label: 'Artículo 7. Evaluación' });
  await page.waitForTimeout(300);
  obs.scrollTrasIrA = await scrolls(page);

  for (const modo of ['anchor', 'prop', 'fixed']) {
    await page.click(`.seg button[data-m=${modo}]`);
    await page.evaluate(() => (document.querySelector('.scroller').scrollTop = 0));
    await page.waitForTimeout(300);
    await page.evaluate(() => (document.querySelector('.scroller').scrollTop = 500));
    await page.waitForTimeout(300);
    obs['scroll_' + modo] = await scrolls(page);
  }

  await page.click('#link');
  await page.evaluate(() => (document.querySelector('.scroller').scrollTop = 900));
  await page.waitForTimeout(300);
  obs.scrollDesvinculado = await scrolls(page);
  await page.click('#link');

  await page.selectOption('#preset', 'art');
  await page.waitForTimeout(500);
  obs.soloArticulos = await estado(page);

  await page.click('#diff');
  obs.sinResaltado = (await estado(page)).resaltados;
  contrastar('ejemplos', info.project.name, obs);
});

test('abre un PDF y un Word y los empareja', async ({ page }, info) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await abrir(page);
  await cargar(page, 1, { name: 'prueba.pdf', mimeType: 'application/pdf', buffer: await pdfDePrueba() });
  await expect(page.locator('.pane .meta').nth(1)).toContainText('PDF · 2 pág. · frente a A');
  await expect(page.locator('.pane').nth(1).locator('.page canvas').first()).toBeVisible();
  await expect(page.locator('.pane').nth(1).locator('.textLayer span').first()).toBeAttached();
  await page.waitForTimeout(400);
  const obs = { conPdf: await estado(page) };

  await cargar(page, 0, {
    name: 'prueba.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: await docxDePrueba(),
  });
  await expect(page.locator('.pane .meta').first()).toContainText('Word · referencia');
  await page.waitForTimeout(400);
  obs.conWord = await estado(page);

  await cargar(page, 1, { name: 'viejo.doc', mimeType: 'application/msword', buffer: Buffer.from('x') });
  await expect(page.locator('.pane').nth(1).locator('.msg.err')).toContainText('.doc antiguo');
  contrastar('archivos', info.project.name, obs);
  expect(errores, 'excepciones no capturadas en la página').toEqual([]);
});

test('comentario sobre texto seleccionado', async ({ page }, info) => {
  await abrir(page);
  await page.evaluate(() => {
    localStorage.clear();
    const p = document.querySelectorAll('.pane')[1].querySelectorAll('.paper p')[2];
    const r = document.createRange();
    r.setStart(p.firstChild, 0);
    r.setEnd(p.firstChild, 20);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });
  await page.click('#fab');
  await page.fill('.modal textarea', 'Revisar este punto');
  await page.click('.modal [data-ok]');
  const panel = page.locator('.pane').nth(1);
  await expect(panel.locator('.cnt')).toHaveText('1');
  await expect(panel.locator('mark.cm')).toHaveCount(1);
  const marcado = await panel.locator('mark.cm').textContent();

  await page.reload();
  await page.locator('.pane').first().locator('[data-act=sample]').click();
  await expect(page.locator('.pane').nth(1).locator('mark.cm')).toHaveText(marcado);
  await page.locator('.pane').nth(1).locator('[data-act=cm]').click();
  await expect(page.locator('.pane').nth(1).locator('.cl .t')).toHaveText('Revisar este punto');
  const obs = { marcado, trasRecargar: await estado(page) };
  await page.locator('.pane').nth(1).locator('[data-act=del]').click();
  await expect(page.locator('.pane').nth(1).locator('mark.cm')).toHaveCount(0);
  contrastar('comentarios', info.project.name, obs);
});

test('nombre de la aplicación y guardado como descarga', async ({ page }) => {
  await abrir(page);
  await expect(page).toHaveTitle('Parallel Docs');
  await expect(page.locator('header h1')).toHaveText('Parallel Docs');

  const esperaDocx = page.waitForEvent('download');
  await page.locator('.pane').nth(1).locator('[data-act=save]').click();
  const docx = await esperaDocx;
  expect(docx.suggestedFilename()).toBe('norma-2026 (revisado).docx');
  expect(
    fs
      .readFileSync(await docx.path())
      .subarray(0, 2)
      .toString(),
  ).toBe('PK'); // un .docx es un zip

  await cargar(page, 0, { name: 'prueba.pdf', mimeType: 'application/pdf', buffer: await pdfDePrueba() });
  await expect(page.locator('.pane .meta').first()).toContainText('PDF · 2 pág.');
  const esperaPdf = page.waitForEvent('download');
  await page.locator('.pane').first().locator('[data-act=save]').click();
  const pdf = await esperaPdf;
  expect(pdf.suggestedFilename()).toBe('prueba (comentado).pdf');
  expect(
    fs
      .readFileSync(await pdf.path())
      .subarray(0, 5)
      .toString(),
  ).toBe('%PDF-');
});

test('tabla de correspondencias: contenido, salto y exportación', async ({ page }) => {
  await abrir(page);
  await page.click('#table');
  const hoja = page.locator('.sheet');
  await expect(hoja.locator('.sum')).toHaveText(
    'Sin cambios: 5 · Modificados: 6 · Nuevos: 1 · Suprimidos: 1',
  );
  await expect(hoja.locator('tbody tr')).toHaveCount(13);
  const fila = (texto) => hoja.locator('tbody tr', { hasText: texto });
  await expect(fila('Artículo 4 bis').locator('.tp')).toHaveText('Nuevo');
  await expect(fila('Artículo 9. Disposición transitoria').locator('.tp')).toHaveText('Suprimido');
  await expect(fila('Artículo 8. Registro').locator('.d-ins')).toHaveText('y accesible');
  await expect(fila('Artículo 8. Registro').locator('td').nth(1).locator('.hd')).toHaveText(
    'Artículo 8. Registro',
  );

  await hoja.locator('[data-only]').check();
  await expect(hoja.locator('tbody tr')).toHaveCount(8);

  for (const [tipo, firma] of [
    ['xlsx', 'PK'],
    ['docx', 'PK'],
  ]) {
    const espera = page.waitForEvent('download');
    await hoja.locator(`[data-export=${tipo}]`).click();
    const archivo = await espera;
    expect(archivo.suggestedFilename()).toBe(`Correspondencias - norma-2019 - norma-2026.${tipo}`);
    expect(
      fs
        .readFileSync(await archivo.path())
        .subarray(0, 2)
        .toString(),
    ).toBe(firma);
  }

  await fila('Artículo 7. Evaluación').locator('[data-go]').click();
  await expect(hoja).toHaveCount(0);
  await page.waitForTimeout(300);
  const visible = await page.evaluate(() =>
    [...document.querySelectorAll('.pane')].map((el) => {
      const s = el.querySelector('.scroller'),
        linea = s.getBoundingClientRect().top + s.clientHeight * 0.25;
      const h = [...el.querySelectorAll('.paper h3')].find((x) => x.textContent.startsWith('Artículo 7'));
      return Math.round(h.getBoundingClientRect().top - linea);
    }),
  );
  for (const d of visible) expect(Math.abs(d)).toBeLessThanOrEqual(4); // el artículo queda en la línea de lectura
});

test('«Acerca de» muestra autor y licencia', async ({ page }) => {
  await abrir(page);
  await page.click('#about');
  const caja = page.locator('.about');
  await expect(caja).toContainText('© 2026 Roi Branco');
  await expect(caja).toContainText('AGPL-3.0');
  await page.keyboard.press('Escape');
  await expect(caja).toHaveCount(0);
});
