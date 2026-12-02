// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, $$, toast } from './util.js';
import { APP_NAME } from './config.js';
import { toggleEdit } from './load-html.js';
import { TIPOS, ESTADOS, rowText, summary, traceSummary } from './concordance.js';

const LIBS = {
    docx: () => import('docx'),
    pdflib: () => import('pdf-lib'),
    xlsx: () => import('write-excel-file/browser'),
  },
  got = {};

const need = (k) =>
  got[k] ||
  (got[k] = LIBS[k]().catch(() => {
    got[k] = null;
    throw new Error('No se pudo cargar la librería de exportación.');
  }));

// Descarga estándar del navegador: un enlace temporal a los datos en memoria.
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function saveFile(p) {
  const base = (p.fname || 'documento').replace(/\.[^.]+$/, '');
  try {
    let blob, name;
    if (p.kind === 'pdf') {
      blob = await buildPdf(p);
      name = base + ' (comentado).pdf';
    } else {
      if (p.edit) toggleEdit(p);
      blob = await buildDocx(p);
      name = base + ' (revisado).docx';
    }
    download(blob, name);
    toast('Guardado: ' + name);
  } catch (e) {
    toast((e && e.message) || 'No se pudo guardar.');
  }
}

export async function buildDocx(p) {
  const D = await need('docx'),
    paper = $('.paper', p.doc);
  const cms = p.comments.filter((c) => c.ok && $(`mark.cm[data-c="${c.id}"]`, paper)),
    num = new Map(cms.map((c, i) => [c.id, i]));
  const lastFrag = new Map();
  $$('mark.cm', paper).forEach((m) => lastFrag.set(m.dataset.c, m));
  const started = new Set();
  function runs(node, f, out) {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) {
        const t = ch.data.replace(/\s+/g, ' ');
        if (t) out.push(new D.TextRun({ text: t, bold: f.b, italics: f.i, underline: f.u ? {} : undefined }));
        continue;
      }
      if (ch.nodeType !== 1) continue;
      const T = ch.tagName,
        g = { ...f };
      if (T === 'BR') {
        out.push(new D.TextRun({ text: '', break: 1 }));
        continue;
      }
      if (T === 'STRONG' || T === 'B') g.b = true;
      if (T === 'EM' || T === 'I') g.i = true;
      if (T === 'U') g.u = true;
      if (T === 'MARK' && ch.classList.contains('cm') && num.has(ch.dataset.c)) {
        const id = num.get(ch.dataset.c);
        if (!started.has(id)) {
          started.add(id);
          out.push(new D.CommentRangeStart(id));
        }
        runs(ch, g, out);
        if (lastFrag.get(ch.dataset.c) === ch) {
          out.push(new D.CommentRangeEnd(id));
          out.push(new D.TextRun({ children: [new D.CommentReference(id)] }));
        }
        continue;
      }
      runs(ch, g, out);
    }
    return out;
  }
  const BLK = /^(P|H[1-6]|UL|OL|TABLE|DIV|ARTICLE|SECTION|BLOCKQUOTE|PRE)$/;
  function blocks(el, out) {
    for (const ch of el.childNodes) {
      if (ch.nodeType === 3) {
        if (ch.data.trim()) out.push(new D.Paragraph({ children: runs({ childNodes: [ch] }, {}, []) }));
        continue;
      }
      if (ch.nodeType !== 1 || ch.classList.contains('note')) continue;
      const T = ch.tagName;
      if (/^H[1-6]$/.test(T))
        out.push(new D.Paragraph({ heading: D.HeadingLevel['HEADING_' + T[1]], children: runs(ch, {}, []) }));
      else if (T === 'UL' || T === 'OL')
        [...ch.children].forEach((li, i) =>
          out.push(
            new D.Paragraph({
              children: [...(T === 'OL' ? [new D.TextRun(`${i + 1}. `)] : []), ...runs(li, {}, [])],
              ...(T === 'UL' ? { bullet: { level: 0 } } : {}),
            }),
          ),
        );
      else if (T === 'TABLE') {
        const rows = $$('tr', ch)
          .map(
            (tr) =>
              new D.TableRow({
                children: [...tr.children].map((td) => {
                  const c = [];
                  blocks(td, c);
                  if (!c.length) c.push(new D.Paragraph(''));
                  return new D.TableCell({ children: c });
                }),
              }),
          )
          .filter((r) => r);
        if (rows.length) out.push(new D.Table({ rows }));
      } else if ([...ch.children].some((x) => BLK.test(x.tagName))) blocks(ch, out);
      else if (ch.textContent.trim()) out.push(new D.Paragraph({ children: runs(ch, {}, []) }));
    }
  }
  const body = [];
  blocks(paper, body);
  const doc = new D.Document({
    comments: {
      children: cms.map((c) => ({
        id: num.get(c.id),
        author: APP_NAME,
        date: new Date(c.date),
        children: [new D.Paragraph(c.text)],
      })),
    },
    sections: [{ children: body }],
  });
  return D.Packer.toBlob(doc);
}

export async function buildPdf(p) {
  const { PDFDocument, PDFName, PDFHexString } = await need('pdflib');
  const d = await PDFDocument.load(p.bytes.slice(0), { ignoreEncryption: true }),
    pages = d.getPages(),
    ctx = d.context;
  for (const c of p.comments) {
    const pg = pages[c.page];
    if (!pg || !c.rects || !c.rects.length) continue;
    const b = pg.getCropBox(),
      q = [];
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const r of c.rects) {
      const a = b.x + r[0] * b.width,
        z = a + r[2] * b.width,
        top = b.y + (1 - r[1]) * b.height,
        bot = top - r[3] * b.height;
      q.push(a, top, z, top, a, bot, z, bot);
      x0 = Math.min(x0, a);
      x1 = Math.max(x1, z);
      y0 = Math.min(y0, bot);
      y1 = Math.max(y1, top);
    }
    const ref = ctx.register(
      ctx.obj({
        Type: 'Annot',
        Subtype: 'Highlight',
        Rect: [x0, y0, x1, y1],
        QuadPoints: q,
        C: [1, 0.85, 0.2],
        CA: 0.6,
        F: 4,
        Contents: PDFHexString.fromText(c.text),
        T: PDFHexString.fromText(APP_NAME),
      }),
    );
    const an = pg.node.Annots();
    if (an) an.push(ref);
    else pg.node.set(PDFName.of('Annots'), ctx.obj([ref]));
  }
  return new Blob([await d.save()], { type: 'application/pdf' });
}

/* ---------- tabla de correspondencias ---------- */
// Colores de la identidad gráfica para texto eliminado y añadido.
const ROJO = 'B2344F',
  VERDE = '148E82';

async function concordanceXlsx(model, A, X, letter) {
  const writeExcelFile = (await need('xlsx')).default;
  const head = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#e6e7e8', wrap: true });
  const cell = (value) => ({ value: value || null, wrap: true, alignVertical: 'top' });
  const data = [
    [
      'Artículo en A',
      `Artículo en ${letter}`,
      'Tipo',
      `Texto en A · ${A.fname}`,
      `Texto en ${letter} · ${X.fname}`,
      'Palabras distintas',
    ].map(head),
    ...model.rows.map((r) => [
      cell(r.labelA),
      cell(r.labelX),
      cell(TIPOS[r.type]),
      cell(rowText(r.wordsA)),
      cell(rowText(r.wordsX)),
      { value: r.changedA + r.changedX, type: Number, alignVertical: 'top' },
    ]),
  ];
  const columns = [{ width: 30 }, { width: 30 }, { width: 24 }, { width: 70 }, { width: 70 }, { width: 12 }];
  return writeExcelFile(data, { columns, stickyRowsCount: 1, sheet: 'Correspondencias' }).toBlob();
}

async function concordanceDocx(model, A, X, letter) {
  const D = await need('docx');
  const size = 18; // 9 pt
  // Agrupa palabras seguidas con el mismo estado para no crear un fragmento por palabra.
  const runs = (ws, mark) => {
    const out = [];
    let i = 0;
    while (i < ws.length) {
      let j = i;
      while (j < ws.length && ws[j].chg === ws[i].chg) j++;
      const text =
        (i ? ' ' : '') +
        ws
          .slice(i, j)
          .map((x) => x.w)
          .join(' ');
      out.push(new D.TextRun(ws[i].chg ? { text, size, ...mark } : { text, size }));
      i = j;
    }
    return out;
  };
  const pct = (n) => ({ size: n, type: D.WidthType.PERCENTAGE });
  const cell = (children, w) => new D.TableCell({ width: pct(w), children: [new D.Paragraph({ children })] });
  const txt = (text, bold) => [new D.TextRun({ text, size, bold })];
  const W = [12, 12, 12, 32, 32];
  const header = new D.TableRow({
    tableHeader: true,
    children: ['Artículo en A', `Artículo en ${letter}`, 'Tipo', 'Texto en A', `Texto en ${letter}`].map(
      (t, i) => cell(txt(t, true), W[i]),
    ),
  });
  const rows = model.rows.map(
    (r) =>
      new D.TableRow({
        children: [
          cell(txt(r.labelA), W[0]),
          cell(txt(r.labelX), W[1]),
          cell(txt(TIPOS[r.type]), W[2]),
          cell(runs(r.wordsA, { color: ROJO, strike: true }), W[3]),
          cell(runs(r.wordsX, { color: VERDE, underline: {} }), W[4]),
        ],
      }),
  );
  const doc = new D.Document({
    creator: APP_NAME,
    sections: [
      {
        properties: { page: { size: { orientation: D.PageOrientation.LANDSCAPE } } },
        children: [
          new D.Paragraph({
            heading: D.HeadingLevel.HEADING_1,
            children: [new D.TextRun('Tabla de correspondencias')],
          }),
          new D.Paragraph(`A: ${A.fname}`),
          new D.Paragraph(`${letter}: ${X.fname}`),
          new D.Paragraph(summary(model.counts)),
          new D.Paragraph(''),
          new D.Table({ width: pct(100), rows: [header, ...rows] }),
        ],
      },
    ],
  });
  return D.Packer.toBlob(doc);
}

// Genera y descarga la tabla; devuelve el nombre del archivo.
export async function exportConcordance(kind, model, A, X, letter) {
  const base = (p) => (p.fname || 'documento').replace(/\.[^.]+$/, '');
  const name = `Correspondencias - ${base(A)} - ${base(X)}.${kind}`;
  const blob = await (kind === 'xlsx' ? concordanceXlsx : concordanceDocx)(model, A, X, letter);
  download(blob, name);
  return name;
}

/* ---------- tabla de trazabilidad ---------- */
const origen = (t) => (t.manual ? 'Manual' : 'Automático');

async function traceXlsx(model, A, X, letter) {
  const writeExcelFile = (await need('xlsx')).default;
  const head = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#e6e7e8', wrap: true });
  const cell = (value) => ({ value: value || null, wrap: true, alignVertical: 'top' });
  // Una línea de la hoja por cada correspondencia: un artículo de A con varios destinos ocupa varias.
  const lines = [];
  for (const r of model.rows) {
    const ts = r.targets.length ? r.targets : [null];
    ts.forEach((t, i) =>
      lines.push([
        cell(r.label),
        cell(t ? t.label : ''),
        cell(ESTADOS[r.estado]),
        cell(t && r.a ? origen(t) : ''),
        cell(i ? '' : r.nota),
        cell(rowText(r.words)),
        cell(t ? rowText(t.words) : ''),
      ]),
    );
  }
  const data = [
    [
      `Punto en A · ${A.fname}`,
      `Recogido en ${letter} · ${X.fname}`,
      'Estado',
      'Enlace',
      'Nota',
      'Texto en A',
      `Texto en ${letter}`,
    ].map(head),
    ...lines,
  ];
  const columns = [
    { width: 30 },
    { width: 30 },
    { width: 20 },
    { width: 12 },
    { width: 30 },
    { width: 60 },
    { width: 60 },
  ];
  return writeExcelFile(data, { columns, stickyRowsCount: 1, sheet: 'Trazabilidad' }).toBlob();
}

async function traceDocx(model, A, X, letter) {
  const D = await need('docx');
  const size = 18;
  const pct = (n) => ({ size: n, type: D.WidthType.PERCENTAGE });
  const par = (text, bold) => new D.Paragraph({ children: [new D.TextRun({ text, size, bold })] });
  const cell = (children, w) =>
    new D.TableCell({ width: pct(w), children: children.length ? children : [par('')] });
  const body = (o) => [par(o.label, true), par(rowText(o.words.slice(o.head)))];
  const W = [14, 33, 33, 20];
  const header = new D.TableRow({
    tableHeader: true,
    children: ['Estado', 'Punto en A', `Recogido en ${letter}`, 'Nota'].map((t, i) =>
      cell([par(t, true)], W[i]),
    ),
  });
  const rows = model.rows.map(
    (r) =>
      new D.TableRow({
        children: [
          cell([par(ESTADOS[r.estado])], W[0]),
          cell(r.a ? body(r) : [], W[1]),
          cell(
            r.targets.flatMap((t) => [
              ...body(t),
              ...(r.a ? [par(`Enlace: ${origen(t).toLowerCase()}`)] : []),
            ]),
            W[2],
          ),
          cell([par(r.nota)], W[3]),
        ],
      }),
  );
  const doc = new D.Document({
    creator: APP_NAME,
    sections: [
      {
        properties: { page: { size: { orientation: D.PageOrientation.LANDSCAPE } } },
        children: [
          new D.Paragraph({
            heading: D.HeadingLevel.HEADING_1,
            children: [new D.TextRun('Tabla de trazabilidad')],
          }),
          new D.Paragraph(`Origen (A): ${A.fname}`),
          new D.Paragraph(`Destino (${letter}): ${X.fname}`),
          new D.Paragraph(traceSummary(model.counts)),
          new D.Paragraph(
            'Los enlaces automáticos se han deducido de la numeración y no han sido revisados uno a uno; los manuales los ha establecido una persona.',
          ),
          new D.Paragraph(''),
          new D.Table({ width: pct(100), rows: [header, ...rows] }),
        ],
      },
    ],
  });
  return D.Packer.toBlob(doc);
}

export async function exportTrace(kind, model, A, X, letter) {
  const base = (p) => (p.fname || 'documento').replace(/\.[^.]+$/, '');
  const name = `Trazabilidad - ${base(A)} - ${base(X)}.${kind}`;
  download(await (kind === 'xlsx' ? traceXlsx : traceDocx)(model, A, X, letter), name);
  return name;
}
