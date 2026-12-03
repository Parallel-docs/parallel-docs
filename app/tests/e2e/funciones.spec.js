// Funciones añadidas tras la primera versión pública: arranque vacío, varios archivos,
// orden de paneles, enlaces manuales, trazabilidad, búsqueda, referencias y segunda ventana.
import { test, expect } from '@playwright/test';
import { pdfDePrueba, docxDePrueba } from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => delete window.showOpenFilePicker);
});

const panel = (page, i) => page.locator('.pane').nth(i);
const letras = (page) => page.locator('.pane .tag').allTextContents();
const nombres = (page) => page.locator('.pane .fn').allTextContents();
const tamano = (page, nombre) => page.evaluate((n) => CSS.highlights.get(n)?.size ?? 0, nombre);

async function ejemplos(page) {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await panel(page, 0).locator('[data-act=sample]').click();
  await expect(page.locator('.pane .meta').nth(1)).toContainText('emparejados');
}
async function elegir(page, disparador, archivos) {
  const [selector] = await Promise.all([page.waitForEvent('filechooser'), disparador.click()]);
  await selector.setFiles(archivos);
}
const texto = (name, contenido) => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(contenido) });

test('arranca vacía, con dos huecos, y se puede volver a ese estado', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.pane')).toHaveCount(2);
  await expect(page.locator('.pane .vacio')).toHaveCount(2);
  expect(await nombres(page)).toEqual(['Vacío', 'Vacío']);

  await panel(page, 0).locator('[data-act=sample]').click();
  await expect(page.locator('.pane .vacio')).toHaveCount(0);

  await panel(page, 1).locator('[data-act=close]').click();
  await expect(page.locator('.pane')).toHaveCount(2);
  await expect(panel(page, 1).locator('.vacio')).toBeVisible();
  await panel(page, 0).locator('[data-act=close]').click();
  await expect(page.locator('.pane .vacio')).toHaveCount(2);
  expect(await letras(page)).toEqual(['A', 'B']);
});

test('abre varios archivos a la vez y los reparte en los huecos', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('/');
  const tres = [
    { name: 'uno.pdf', mimeType: 'application/pdf', buffer: await pdfDePrueba() },
    {
      name: 'dos.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: await docxDePrueba(),
    },
    texto('tres.md', '# Artículo 1. Objeto\n\nTexto de prueba.'),
  ];
  await elegir(page, page.locator('#add'), tres);
  await expect(page.locator('.pane')).toHaveCount(3);
  expect(await nombres(page)).toEqual(['uno.pdf', 'dos.docx', 'tres.md']);
  await expect(page.locator('.pane .meta').nth(1)).toContainText('frente a A');

  // Desde «Abrir» de un panel: el primero va a ese panel y el resto a huecos o paneles nuevos.
  await elegir(page, panel(page, 2).locator('[data-act=open]'), [
    texto('cuatro.md', '# Artículo 1. Objeto\n\nOtro.'),
    texto('cinco.md', '# Artículo 2. Fin\n\nOtro más.'),
    texto('seis.md', 'No cabe.'),
  ]);
  await expect(page.locator('.pane')).toHaveCount(4);
  expect(await nombres(page)).toEqual(['uno.pdf', 'dos.docx', 'cuatro.md', 'cinco.md']);
  await expect(page.locator('#toast')).toContainText('1 no se ha abierto');
  await expect(page.locator('#add')).toBeDisabled();
  expect(errores).toEqual([]);
});

test('el botón de diferencias apaga y enciende el resaltado', async ({ page }) => {
  await ejemplos(page);
  await expect.poll(() => tamano(page, 'dins')).toBeGreaterThan(0);
  await page.click('#diff');
  await expect(page.locator('#diff')).toHaveAttribute('aria-pressed', 'false');
  expect(await tamano(page, 'dins')).toBe(0);
  expect(await tamano(page, 'ddel')).toBe(0);
  await expect(page.locator('html')).toHaveClass(/nodiff/);
  // Sigue apagado aunque algo provoque un recálculo.
  await panel(page, 1)
    .locator('.scroller')
    .evaluate((s) => (s.scrollTop = 600));
  await page.waitForTimeout(500);
  expect(await tamano(page, 'dins')).toBe(0);
  await page.click('#diff');
  await expect.poll(() => tamano(page, 'dins')).toBeGreaterThan(0);
  await expect(page.locator('html')).not.toHaveClass(/nodiff/);
});

test('mover un panel cambia el documento de referencia', async ({ page }) => {
  await ejemplos(page);
  await expect(panel(page, 0).locator('[data-act=left]')).toBeDisabled();
  await panel(page, 0).locator('[data-act=right]').click();
  expect(await nombres(page)).toEqual(['norma-2026.docx', 'norma-2019.docx']);
  expect(await letras(page)).toEqual(['A', 'B']);
  await expect(page.locator('.pane .meta').first()).toContainText('referencia');
  await expect(page.locator('.pane .meta').nth(1)).toContainText('frente a A');
  // «Artículo 9» ahora solo existe en B (la edición de 2019).
  await expect(page.locator('.pane .meta').nth(1)).toContainText('solo aquí: Artículo 9');
});

test('trazabilidad: enlazar a mano, estado, nota, exportar y conservar', async ({ page }) => {
  await ejemplos(page);
  await page.click('#table');
  const hoja = page.locator('.sheet');
  await hoja.locator('[data-view=traza]').click();
  await expect(hoja.locator('h2')).toHaveText('Tabla de trazabilidad');
  const fila = (t) => hoja.locator('tbody tr', { hasText: t });

  const nueve = fila('Artículo 9. Disposición transitoria');
  await expect(nueve.locator('[data-st]')).toHaveValue('noRecogido');
  await expect(fila('Artículo 4 bis. Prácticas en simulador').locator('.tp')).toHaveText('Sin origen');
  await expect(fila('Artículo 1. Objeto').first().locator('.org')).toHaveText('Automático');

  // Se enlaza el artículo 9 de A con el 10 de B: un artículo puede tener varios orígenes.
  await nueve.locator('[data-add]').click();
  await nueve.locator('[data-pick]').selectOption({ label: 'Artículo 10. Entrada en vigor' });
  await expect(nueve.locator('.org')).toHaveText('Manual');
  await expect(nueve.locator('[data-st]')).toHaveValue('recogido');
  await nueve.locator('[data-st]').selectOption('parcial');
  await nueve.locator('[data-note]').fill('Revisar con el área');
  await nueve.locator('[data-note]').blur();
  await expect(hoja.locator('.sum')).toContainText('Recogido en parte: 1');

  // «Solo pendientes» oculta lo recogido.
  await hoja.locator('[data-only]').check();
  await expect(fila('Artículo 1. Objeto')).toHaveCount(0);
  await expect(nueve).toHaveCount(1);
  await hoja.locator('[data-only]').uncheck();

  for (const [tipo, firma] of [
    ['xlsx', 'PK'],
    ['docx', 'PK'],
  ]) {
    const espera = page.waitForEvent('download');
    await hoja.locator(`[data-export=${tipo}]`).click();
    const archivo = await espera;
    expect(archivo.suggestedFilename()).toBe(`Trazabilidad - norma-2019 - norma-2026.${tipo}`);
    const fs = await import('node:fs');
    expect(
      fs
        .readFileSync(await archivo.path())
        .subarray(0, 2)
        .toString(),
    ).toBe(firma);
  }

  // En la vista de cambios, el enlace manual no rompe la tabla.
  await hoja.locator('[data-view=cambios]').click();
  await expect(hoja.locator('tbody tr').first()).toBeVisible();

  // Las decisiones se conservan al volver a abrir los mismos documentos.
  await page.reload();
  await panel(page, 0).locator('[data-act=sample]').click();
  await page.click('#table');
  await page.locator('.sheet [data-view=traza]').click();
  const otra = page.locator('.sheet tbody tr', { hasText: 'Artículo 9. Disposición transitoria' });
  await expect(otra.locator('[data-st]')).toHaveValue('parcial');
  await expect(otra.locator('[data-note]')).toHaveValue('Revisar con el área');
  await expect(otra.locator('.org')).toHaveText('Manual');

  // Quitar el enlace lo devuelve a «No recogido» (el estado elegido a mano se mantiene).
  await otra.locator('[data-un]').click();
  await expect(otra.locator('.tg')).toHaveCount(0);

  // Sin enlaces automáticos, nada queda recogido salvo lo que se enlace a mano.
  await page.locator('.sheet [data-auto]').uncheck();
  await expect(page.locator('.sheet .org')).toHaveCount(0);
  await page.locator('.sheet [data-auto]').check();
  await expect(page.locator('.sheet .org').first()).toHaveText('Automático');
});

test('«Enlazar artículos» une lo que está en la línea de lectura', async ({ page }) => {
  await ejemplos(page);
  // Con ⌥ cada panel se mueve solo: A en el artículo 9 y B en el 10.
  const colocar = (i, titulo) =>
    panel(page, i)
      .locator('.scroller')
      .evaluate((s, t) => {
        const h = [...s.querySelectorAll('h3')].find((x) => x.textContent.startsWith(t));
        s.scrollTop +=
          h.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight * 0.25 + 4;
      }, titulo);
  await page.click('#link'); // independiente
  await colocar(0, 'Artículo 9');
  await colocar(1, 'Artículo 10');
  await page.waitForTimeout(200);
  await page.click('#linkart');
  await expect(page.locator('#toast')).toContainText('Enlazado: A «Artículo 9');
  await expect(page.locator('.pane .meta').nth(1)).toContainText('11 emparejados');
  await page.click('#linkart');
  await expect(page.locator('#toast')).toContainText('Enlace quitado');
  await expect(page.locator('.pane .meta').nth(1)).toContainText('10 emparejados');
});

test('busca en todos los documentos y recorre los resultados', async ({ page }) => {
  await ejemplos(page);
  await page.fill('#find', 'simulador');
  await expect(page.locator('#findn')).toHaveText(/^1 de \d+$/);
  const total = +(await page.locator('#findn').textContent()).split(' de ')[1];
  expect(total).toBeGreaterThan(3);
  expect(await tamano(page, 'findcur')).toBe(1);
  expect((await tamano(page, 'find')) + 1).toBe(total);
  // Solo aparece en B: ese panel se ha desplazado hasta el resultado.
  expect(
    await panel(page, 1)
      .locator('.scroller')
      .evaluate((s) => s.scrollTop),
  ).toBeGreaterThan(100);
  await page.press('#find', 'Enter');
  await expect(page.locator('#findn')).toHaveText(`2 de ${total}`);
  await page.click('#findp');
  await expect(page.locator('#findn')).toHaveText(`1 de ${total}`);
  // Varias palabras seguidas, sin distinguir acentos ni mayúsculas.
  await page.fill('#find', 'FORMACION continua');
  await expect(page.locator('#findn')).toHaveText(/^1 de \d+$/);
  await page.fill('#find', 'zzzz');
  await expect(page.locator('#findn')).toHaveText('Sin resultados');
  await page.press('#find', 'Escape');
  await expect(page.locator('#findn')).toHaveText('');
  expect(await tamano(page, 'find')).toBe(0);
});

test('⌘/Ctrl + F lleva a la búsqueda, también desde la segunda ventana', async ({ page }) => {
  await ejemplos(page);
  await panel(page, 0)
    .locator('.scroller')
    .click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.locator('#find')).toBeFocused();
  await page.keyboard.type('simulador');
  await expect(page.locator('#findn')).toHaveText(/^1 de \d+$/);
  const total = (await page.locator('#findn').textContent()).split(' de ')[1];

  const [ventana] = await Promise.all([
    page.waitForEvent('popup'),
    panel(page, 1).locator('[data-act=pop]').click(),
  ]);
  await expect(ventana.locator('.pane')).toHaveCount(1);
  await expect(ventana.locator('#find')).toBeHidden();
  await ventana.locator('.scroller').click({ position: { x: 5, y: 5 } });
  await ventana.keyboard.press('ControlOrMeta+f');
  // El cuadro aparece con la consulta que ya había y el mismo recuento.
  await expect(ventana.locator('#find')).toBeFocused();
  await expect(ventana.locator('#find')).toHaveValue('simulador');
  await expect(ventana.locator('#findn')).toHaveText(`1 de ${total}`);
  await expect(ventana.locator('header h1')).toBeHidden();
  await ventana.keyboard.press('Enter');
  await expect(page.locator('#findn')).toHaveText(`2 de ${total}`);
  // Lo que se escribe en una ventana vale para todas.
  await ventana.locator('#find').fill('formación');
  await expect(page.locator('#find')).toHaveValue('formación');
  await expect(page.locator('#findn')).toHaveText(/^1 de \d+$/);
  await expect.poll(() => ventana.evaluate(() => CSS.highlights.get('find')?.size ?? 0)).toBeGreaterThan(0);
  await ventana.keyboard.press('Escape');
  await expect(ventana.locator('#find')).toBeHidden();
  await expect(page.locator('#find')).toHaveValue('');
  await expect(page.locator('#findn')).toHaveText('');
});

test('cada documento tiene su propia búsqueda, independiente de la general', async ({ page }) => {
  await ejemplos(page);
  const marcas = (i) =>
    page.evaluate((i) => {
      const s = document.querySelectorAll('.pane .scroller')[i];
      let n = 0;
      for (const nombre of ['find', 'findcur'])
        for (const r of CSS.highlights.get(nombre) ?? []) if (s.contains(r.startContainer)) n++;
      return n;
    }, i);
  const [A, B] = [panel(page, 0), panel(page, 1)];

  // Solo en B: A no se marca.
  await B.locator('.pfq').fill('simulador');
  await expect(B.locator('.pfn')).toHaveText(/^1 de \d+$/);
  await expect(A.locator('.pfn')).toHaveText('');
  await expect(page.locator('#findn')).toHaveText('');
  await expect.poll(() => marcas(1)).toBeGreaterThan(0);
  expect(await marcas(0)).toBe(0);
  const enB = +(await B.locator('.pfn').textContent()).split(' de ')[1];

  // Otro texto distinto en A, a la vez.
  await A.locator('.pfq').fill('formación');
  await expect(A.locator('.pfn')).toHaveText(/^1 de \d+$/);
  await expect(B.locator('.pfn')).toHaveText(`1 de ${enB}`);
  await expect.poll(() => marcas(0)).toBeGreaterThan(0);

  // La general sigue buscando en todos y no toca las de cada panel.
  await page.fill('#find', 'simulador');
  await expect(page.locator('#findn')).toHaveText(/^1 de \d+$/);
  const enTodos = +(await page.locator('#findn').textContent()).split(' de ')[1];
  expect(enTodos).toBeGreaterThanOrEqual(enB);
  await expect(A.locator('.pfq')).toHaveValue('formación');

  // Recorrer y borrar la de un panel no afecta a las demás.
  if (enB > 1) {
    await B.locator('.pfq').press('Enter');
    await expect(B.locator('.pfn')).toHaveText(`2 de ${enB}`);
    await B.locator('[data-act=pfp]').click();
    await expect(B.locator('.pfn')).toHaveText(`1 de ${enB}`);
  }
  await B.locator('.pfq').press('Escape');
  await expect(B.locator('.pfn')).toHaveText('');
  await expect(page.locator('#findn')).toHaveText(`1 de ${enTodos}`);
  await expect(A.locator('.pfn')).toHaveText(/^1 de \d+$/);
  await B.locator('.pfq').fill('zzzz');
  await expect(B.locator('.pfn')).toHaveText('Sin resultados');
});

test('cada documento tiene su zoom y el general los mueve todos', async ({ page }) => {
  await ejemplos(page);
  const [A, B] = [panel(page, 0), panel(page, 1)];
  const letra = (P) =>
    P.locator('.paper').evaluate((e) => Math.round(parseFloat(getComputedStyle(e).fontSize) * 10) / 10);
  expect(await letra(A)).toBe(16);
  await B.locator('[data-act=zin]').click();
  await B.locator('[data-act=zin]').click();
  await expect(B.locator('[data-act=z0]')).toHaveText('120 %');
  await expect(A.locator('[data-act=z0]')).toHaveText('100 %');
  await expect(page.locator('#zv')).toHaveText('100 %');
  expect(await letra(B)).toBe(19.2);
  expect(await letra(A)).toBe(16);
  // El general mueve los dos y conserva la diferencia.
  await page.click('#zp');
  await expect(page.locator('#zv')).toHaveText('110 %');
  await expect(A.locator('[data-act=z0]')).toHaveText('110 %');
  await expect(B.locator('[data-act=z0]')).toHaveText('130 %');
  await A.locator('[data-act=zout]').click();
  await expect(A.locator('[data-act=z0]')).toHaveText('100 %');
  await expect(B.locator('[data-act=z0]')).toHaveText('130 %');
  // Pulsar el porcentaje devuelve ese documento al general.
  await B.locator('[data-act=z0]').click();
  await expect(B.locator('[data-act=z0]')).toHaveText('110 %');
  expect(await letra(B)).toBe(17.6);
  // Un panel nuevo nace con el zoom general.
  await page.click('#zm');
  await expect(B.locator('[data-act=z0]')).toHaveText('100 %');
  await expect(A.locator('[data-act=z0]')).toHaveText('90 %');
});

test('el gesto de pellizco amplía solo el documento sobre el que se hace', async ({ page }) => {
  await ejemplos(page);
  const [A, B] = [panel(page, 0), panel(page, 1)];
  const zoom = (P) =>
    P.locator('[data-act=z0]')
      .textContent()
      .then((t) => parseInt(t));
  // Chrome, Edge y Firefox: el pellizco llega como rueda con Ctrl. Se simula el evento.
  const rueda = (P, deltaY, veces) =>
    P.locator('.scroller').evaluate(
      (s, [deltaY, veces]) => {
        let anulado = true;
        for (let i = 0; i < veces; i++) {
          const e = new WheelEvent('wheel', { deltaY, ctrlKey: true, bubbles: true, cancelable: true });
          s.dispatchEvent(e);
          anulado &&= e.defaultPrevented;
        }
        return anulado;
      },
      [deltaY, veces],
    );
  expect(await rueda(B, -4, 5)).toBe(true); // se anula el zoom de página del navegador
  await expect.poll(() => zoom(B)).toBeGreaterThan(115);
  expect(await zoom(B)).toBeLessThan(130);
  expect(await zoom(A)).toBe(100);
  await expect(page.locator('#zv')).toHaveText('100 %');
  await rueda(B, 4, 12);
  await expect.poll(() => zoom(B)).toBeLessThan(100);
  // Una rueda de ratón (pasos de 100) no da saltos enormes, y hay tope.
  await rueda(A, -100, 1);
  await expect.poll(() => zoom(A)).toBeGreaterThan(120);
  expect(await zoom(A)).toBeLessThan(140);
  await rueda(A, -100, 20);
  await expect.poll(() => zoom(A)).toBe(250);
  // Sin Ctrl es un desplazamiento normal: no cambia el zoom ni se anula.
  const libre = await A.locator('.scroller').evaluate((s) => {
    const e = new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true });
    s.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(libre).toBe(false);
  // Safari: eventos «gesture» con la escala acumulada desde el inicio del gesto.
  await A.locator('[data-act=z0]').click();
  await expect.poll(() => zoom(A)).toBe(100);
  await A.locator('.scroller').evaluate((s) => {
    const gesto = (tipo, scale) => {
      const e = new Event(tipo, { bubbles: true, cancelable: true });
      e.scale = scale;
      s.dispatchEvent(e);
    };
    gesto('gesturestart', 1);
    gesto('gesturechange', 1.2);
    gesto('gesturechange', 1.5);
    gesto('gestureend', 1.5);
  });
  await expect.poll(() => zoom(A)).toBe(150);
});

test('el zoom propio también vale para un PDF', async ({ page }) => {
  await page.goto('/');
  await elegir(page, page.locator('#add'), [
    { name: 'uno.pdf', mimeType: 'application/pdf', buffer: await pdfDePrueba() },
    texto('dos.md', '# Artículo 1. Objeto\n\nTexto de prueba.'),
  ]);
  const pagina = panel(page, 0).locator('.page').first();
  await expect(pagina).toBeVisible();
  const ancho = () => pagina.evaluate((e) => e.getBoundingClientRect().width);
  const antes = await ancho();
  await panel(page, 0).locator('[data-act=zin]').click();
  await panel(page, 0).locator('[data-act=zin]').click();
  await expect.poll(async () => Math.round(((await ancho()) / antes) * 100)).toBe(120);
  await expect(panel(page, 1).locator('[data-act=z0]')).toHaveText('100 %');
});

test('el separador entre documentos se arrastra y el doble clic reparte por igual', async ({ page }) => {
  await ejemplos(page);
  const ancho = (i) => panel(page, i).evaluate((e) => e.getBoundingClientRect().width);
  const sep = panel(page, 1).locator('.split');
  await expect(panel(page, 0).locator('.split')).toBeHidden();
  const [a0, b0] = [await ancho(0), await ancho(1)];
  expect(Math.abs(a0 - b0)).toBeLessThanOrEqual(1);
  const caja = await sep.boundingBox();
  const [x, y] = [caja.x + caja.width / 2, caja.y + 200];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 4 });
  await page.mouse.move(x + 150, y, { steps: 4 });
  await page.mouse.up();
  expect(Math.abs((await ancho(0)) - (a0 + 150))).toBeLessThanOrEqual(2);
  expect(Math.abs((await ancho(1)) - (b0 - 150))).toBeLessThanOrEqual(2);
  await expect(page.locator('html')).not.toHaveClass(/resizing/);
  // No deja a un documento sin sitio.
  await page.mouse.move(x + 150, y);
  await page.mouse.down();
  await page.mouse.move(x + 5000, y, { steps: 3 });
  await page.mouse.up();
  expect(await ancho(1)).toBeGreaterThanOrEqual(159);
  // Con el teclado.
  const antes = await ancho(0);
  await sep.focus();
  await page.keyboard.press('ArrowLeft');
  expect(Math.abs((await ancho(0)) - (antes - 24))).toBeLessThanOrEqual(2);
  // El reparto se mantiene en proporción al cambiar el tamaño de la ventana, y la sincronización sigue.
  await sep.dblclick();
  expect(Math.abs((await ancho(0)) - (await ancho(1)))).toBeLessThanOrEqual(1);
  await expect(page.locator('.pane .meta').nth(1)).toContainText('emparejados');
});

test('una mención a otro artículo lleva a ese artículo', async ({ page }) => {
  await page.goto('/');
  const relleno = Array.from({ length: 40 }, (_, i) => `Párrafo de relleno número ${i}.`).join('\n\n');
  await elegir(page, panel(page, 0).locator('[data-act=open]'), [
    texto(
      'remisiones.md',
      `# Artículo 1. Objeto\n\nSe aplicará lo dispuesto en el artículo 3 de esta norma.\n\n${relleno}\n\n# Artículo 2. Ámbito\n\n${relleno}\n\n# Artículo 3. Requisitos\n\nTexto final.\n\n${relleno}`,
    ),
  ]);
  await expect(panel(page, 0).locator('.meta')).toContainText('Texto');
  await expect.poll(() => tamano(page, 'xref')).toBe(1);
  const punto = await page.evaluate(() => {
    const r = [...CSS.highlights.get('xref')][0].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(punto.x, punto.y);
  await expect(page.locator('#toast')).toContainText('Artículo 3. Requisitos');
  const desfase = await panel(page, 0)
    .locator('.scroller')
    .evaluate((s) => {
      const h = [...s.querySelectorAll('h1')].find((x) => x.textContent.startsWith('Artículo 3'));
      return h.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight * 0.25;
    });
  expect(Math.abs(desfase)).toBeLessThanOrEqual(4);
});

test('un panel se saca a otra ventana, sigue sincronizado y vuelve', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await ejemplos(page);
  const [ventana] = await Promise.all([
    page.waitForEvent('popup'),
    panel(page, 1).locator('[data-act=pop]').click(),
  ]);
  ventana.on('pageerror', (e) => errores.push(e.message));
  await expect(ventana.locator('.pane')).toHaveCount(1);
  await expect(ventana.locator('.pane .fn')).toHaveText('norma-2026.docx');
  await expect(ventana.locator('.pane .tag')).toHaveText('B');
  await expect(ventana.locator('header')).toBeHidden();
  await expect(page.locator('.pane')).toHaveCount(1);
  await expect(ventana.locator('.paper h3').first()).toBeVisible();

  // Las diferencias se pintan también en la otra ventana.
  await expect.poll(() => ventana.evaluate(() => CSS.highlights.get('dins')?.size ?? 0)).toBeGreaterThan(0);

  // Al desplazar A en la principal, B se mueve en la suya hasta el mismo artículo.
  await panel(page, 0)
    .locator('.scroller')
    .evaluate((s) => {
      const h = [...s.querySelectorAll('h3')].find((x) => x.textContent.startsWith('Artículo 7'));
      s.scrollTop += h.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight * 0.25;
    });
  await expect
    .poll(() =>
      ventana.locator('.scroller').evaluate((s) => {
        const h = [...s.querySelectorAll('h3')].find((x) => x.textContent.startsWith('Artículo 7'));
        return Math.abs(
          h.getBoundingClientRect().top - s.getBoundingClientRect().top - s.clientHeight * 0.25,
        );
      }),
    )
    .toBeLessThanOrEqual(4);

  // Y al revés: desplazar en la ventana secundaria mueve A.
  const antes = await panel(page, 0)
    .locator('.scroller')
    .evaluate((s) => s.scrollTop);
  await ventana.locator('.scroller').evaluate((s) => (s.scrollTop = 0));
  await expect
    .poll(() =>
      panel(page, 0)
        .locator('.scroller')
        .evaluate((s) => s.scrollTop),
    )
    .toBeLessThan(antes);

  // Al cerrar la ventana, el panel vuelve a su sitio.
  await ventana.close();
  await expect(page.locator('.pane')).toHaveCount(2);
  expect(await nombres(page)).toEqual(['norma-2019.docx', 'norma-2026.docx']);
  await expect(panel(page, 1).locator('[data-act=pop]')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => tamano(page, 'dins')).toBeGreaterThan(0);
  expect(errores).toEqual([]);
});

test('documentos recientes: se recuerdan y se reabren', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'Solo Chrome y Edge dan acceso duradero a los archivos');
  await page.goto('/');
  // Se simula el selector de archivos del sistema con un archivo real del almacén privado del navegador.
  await page.evaluate(async () => {
    const dir = await navigator.storage.getDirectory();
    const h = await dir.getFileHandle('reciente.md', { create: true });
    const w = await h.createWritable();
    await w.write('# Artículo 1. Objeto\n\nDocumento reciente.');
    await w.close();
    window.showOpenFilePicker = async () => [h];
  });
  await page.click('#add');
  await expect(panel(page, 0).locator('.fn')).toHaveText('reciente.md');
  await expect(panel(page, 1).locator('.rc')).toHaveText('reciente.md');
  await panel(page, 0).locator('[data-act=close]').click();
  await expect(page.locator('.pane .vacio')).toHaveCount(2);
  // Tras recargar, la lista sigue ahí y el archivo se abre con un clic.
  await page.reload();
  await panel(page, 1).locator('.rc').click();
  await expect(panel(page, 1).locator('.fn')).toHaveText('reciente.md');
  await expect(panel(page, 1).locator('.paper')).toContainText('Documento reciente.');
});
