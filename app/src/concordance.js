// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Tabla de correspondencias entre el documento de referencia (A) y otro (X).
// Solo calcula: no toca la página. La vista está en concordance-view.js.
import { chain, links } from './sync.js';
import { cmpSeg, WN } from './diff.js';
import { getStatus } from './links.js';

export const TIPOS = {
  igual: 'Sin cambios',
  modificado: 'Modificado',
  nuevo: 'Nuevo',
  suprimido: 'Suprimido',
  renumerado: 'Renumerado',
  renumeradoMod: 'Renumerado y modificado',
};

// Un artículo suprimido en A y otro nuevo en X se consideran el mismo, renumerado,
// si su texto (sin el encabezado) coincide al menos en esta proporción de palabras.
export const UMBRAL_RENUMERADO = 0.75;
const MIN_PALABRAS = 5; // textos más cortos no bastan para afirmar que son el mismo

// Trocea un documento en tramos: lo que hay antes del primer encabezado y uno por ancla.
// t0..t1 son posiciones en la lista de palabras; tBody es donde acaba la línea del encabezado.
function segments(p) {
  const segs = [];
  const first = p.anchors.length ? p.anchors[0].tok : p.toks.length;
  if (first > 0) segs.push({ anchor: null, t0: 0, tBody: 0, t1: first });
  p.anchors.forEach((a, i) => {
    const t1 = i + 1 < p.anchors.length ? p.anchors[i + 1].tok : p.toks.length;
    const next = p.lines.find((l) => l.tok > a.tok);
    segs.push({ anchor: a, t0: a.tok, tBody: Math.min(t1, next ? next.tok : t1), t1 });
  });
  return segs;
}

const words = (p, t0, t1, chg) => {
  const out = [];
  for (let k = t0; k < t1; k++) if (p.toks[k].w) out.push({ w: p.toks[k].w, chg: !!chg && chg.has(k) });
  return out;
};
const plain = (p, t0, t1) => words(p, t0, t1).map((x) => WN(x.w).toLowerCase());
const label = (seg) => (seg.anchor ? seg.anchor.label : '(antes del primer encabezado)');

// Proporción de palabras comunes entre dos listas, contando repeticiones (coeficiente de Dice).
export function similarity(a, b) {
  if (!a.length || !b.length) return 0;
  const left = new Map();
  for (const w of a) left.set(w, (left.get(w) || 0) + 1);
  let common = 0;
  for (const w of b) {
    const n = left.get(w);
    if (n) {
      common++;
      left.set(w, n - 1);
    }
  }
  return (2 * common) / (a.length + b.length);
}

function rowBoth(A, sa, X, sx) {
  const ca = new Set(),
    cx = new Set();
  cmpSeg(A, sa.t0, sa.t1, X, sx.t0, sx.t1, ca, cx);
  return {
    type: ca.size || cx.size ? 'modificado' : 'igual',
    labelA: label(sa),
    labelX: label(sx),
    wordsA: words(A, sa.t0, sa.t1, ca),
    wordsX: words(X, sx.t0, sx.t1, cx),
    headA: words(A, sa.t0, sa.tBody).length, // cuántas palabras iniciales son el encabezado
    headX: words(X, sx.t0, sx.tBody).length,
    changedA: ca.size,
    changedX: cx.size,
    a: sa.anchor,
    x: sx.anchor,
    sa,
    sx,
  };
}
const rowOnlyA = (A, sa) => ({
  type: 'suprimido',
  labelA: label(sa),
  labelX: '',
  wordsA: words(A, sa.t0, sa.t1),
  wordsX: [],
  headA: words(A, sa.t0, sa.tBody).length,
  headX: 0,
  changedA: 0,
  changedX: 0,
  a: sa.anchor,
  x: null,
  sa,
});
const rowOnlyX = (X, sx) => ({
  type: 'nuevo',
  labelA: '',
  labelX: label(sx),
  wordsA: [],
  wordsX: words(X, sx.t0, sx.t1),
  headA: 0,
  headX: words(X, sx.t0, sx.tBody).length,
  changedA: 0,
  changedX: 0,
  a: null,
  x: sx.anchor,
  sx,
});

// Une en una sola fila los «suprimido» y «nuevo» cuyo texto es el mismo.
function detectRenumbered(A, X, rows) {
  const gone = rows.filter((r) => r.type === 'suprimido'),
    added = rows.filter((r) => r.type === 'nuevo');
  const body = (p, s) => plain(p, s.tBody, s.t1);
  const cand = [];
  for (const g of gone) {
    const bg = body(A, g.sa);
    if (bg.length < MIN_PALABRAS) continue;
    for (const n of added) {
      const bn = body(X, n.sx);
      if (bn.length < MIN_PALABRAS) continue;
      const score = similarity(bg, bn);
      if (score >= UMBRAL_RENUMERADO) cand.push({ g, n, score, same: bg.join(' ') === bn.join(' ') });
    }
  }
  cand.sort((p, q) => q.score - p.score);
  const used = new Set();
  for (const { g, n, same } of cand) {
    if (used.has(g) || used.has(n)) continue;
    used.add(g).add(n);
    const merged = rowBoth(A, g.sa, X, n.sx);
    merged.type = same ? 'renumerado' : 'renumeradoMod';
    rows[rows.indexOf(n)] = merged; // queda en la posición que ocupa en X
    rows.splice(rows.indexOf(g), 1);
  }
}

export function buildConcordance(A, X) {
  const segA = segments(A),
    segX = segments(X),
    rows = [];
  const preA = segA[0] && !segA[0].anchor ? segA.shift() : null,
    preX = segX[0] && !segX[0].anchor ? segX.shift() : null;
  const empty = { anchor: null, t0: 0, tBody: 0, t1: 0 };
  if (preA || preX) rows.push(rowBoth(A, preA || empty, X, preX || empty));

  const partner = new Map(chain(A, X));
  let j = 0;
  for (const sa of segA) {
    const xa = partner.get(sa.anchor);
    if (!xa) {
      rows.push(rowOnlyA(A, sa));
      continue;
    }
    while (segX[j].anchor !== xa) rows.push(rowOnlyX(X, segX[j++]));
    rows.push(rowBoth(A, sa, X, segX[j++]));
  }
  while (j < segX.length) rows.push(rowOnlyX(X, segX[j++]));

  // Enlaces hechos a mano que se cruzan con los demás: la persona ha dicho que ese artículo
  // suprimido y ese nuevo son el mismo, así que se funden sin exigir parecido.
  for (const [a, x] of links(A, X)) {
    if (partner.get(a) === x) continue;
    const g = rows.find((r) => r.type === 'suprimido' && r.a === a),
      n = rows.find((r) => r.type === 'nuevo' && r.x === x);
    if (!g || !n) continue;
    const merged = rowBoth(A, g.sa, X, n.sx);
    const same = plain(A, g.sa.tBody, g.sa.t1).join(' ') === plain(X, n.sx.tBody, n.sx.t1).join(' ');
    merged.type = same ? 'renumerado' : 'renumeradoMod';
    merged.manual = true;
    rows[rows.indexOf(n)] = merged;
    rows.splice(rows.indexOf(g), 1);
  }
  detectRenumbered(A, X, rows);
  const counts = Object.fromEntries(Object.keys(TIPOS).map((t) => [t, 0]));
  for (const r of rows) counts[r.type]++;
  return { rows, counts };
}

const RESUMEN = {
  igual: 'Sin cambios',
  modificado: 'Modificados',
  nuevo: 'Nuevos',
  suprimido: 'Suprimidos',
  renumerado: 'Renumerados',
  renumeradoMod: 'Renumerados y modificados',
};
export const rowText = (ws) => ws.map((x) => x.w).join(' ');
export const summary = (counts) =>
  Object.keys(TIPOS)
    .filter((t) => counts[t])
    .map((t) => `${RESUMEN[t]}: ${counts[t]}`)
    .join(' · ');

/* ---------- trazabilidad ---------- */
// Para una adaptación (una norma que recoge los requisitos de otra) la pregunta no es qué ha
// cambiado, sino dónde está recogido cada punto del documento de origen.
export const ESTADOS = {
  recogido: 'Recogido',
  parcial: 'Recogido en parte',
  restrictivo: 'Más restrictivo',
  noRecogido: 'No recogido',
  noAplica: 'No aplica',
  sinOrigen: 'Sin origen',
};
// Estados que puede elegir la persona para un punto del origen.
export const ESTADOS_ELEGIBLES = ['recogido', 'parcial', 'restrictivo', 'noRecogido', 'noAplica'];

// Una fila por cada artículo de A con los artículos de X que le corresponden (ninguno, uno o
// varios), y al final los artículos de X que no vienen de ninguno de A.
export function buildTrace(A, X) {
  const segA = new Map(segments(A).map((s) => [s.anchor, s])),
    segX = new Map(segments(X).map((s) => [s.anchor, s]));
  const side = (p, seg) => ({
    label: seg.anchor.label,
    words: words(p, seg.t0, seg.t1),
    head: words(p, seg.t0, seg.tBody).length,
  });
  const byA = new Map(),
    usedX = new Set();
  for (const [a, x, manual] of links(A, X)) {
    if (!byA.has(a)) byA.set(a, []);
    byA.get(a).push({ x, manual, ...side(X, segX.get(x)) });
    usedX.add(x);
  }
  const rows = A.anchors.map((a) => {
    const targets = (byA.get(a) || []).sort((p, q) => p.x.i - q.x.i),
      st = getStatus(A, X, a) || {},
      auto = targets.length ? 'recogido' : 'noRecogido';
    return { a, ...side(A, segA.get(a)), targets, auto, estado: st.e || auto, nota: st.n || '' };
  });
  for (const x of X.anchors)
    if (!usedX.has(x))
      rows.push({
        a: null,
        label: '',
        words: [],
        head: 0,
        targets: [{ x, manual: false, ...side(X, segX.get(x)) }],
        auto: 'sinOrigen',
        estado: 'sinOrigen',
        nota: '',
      });
  const counts = Object.fromEntries(Object.keys(ESTADOS).map((e) => [e, 0]));
  for (const r of rows) counts[r.estado]++;
  return { rows, counts };
}
export const traceSummary = (counts) =>
  Object.keys(ESTADOS)
    .filter((e) => counts[e])
    .map((e) => `${ESTADOS[e]}: ${counts[e]}`)
    .join(' · ');
