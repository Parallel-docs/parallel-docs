// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { LET } from './config.js';
import { state, panes, hooks } from './state.js';
import { chain, links } from './sync.js';
import { updMeta, winOf } from './pane-utils.js';

let dT = 0,
  pT = 0;

export const schedDiff = () => {
  clearTimeout(dT);
  dT = setTimeout(runDiff, 250);
};

export const schedPaint = () => {
  clearTimeout(pT);
  pT = setTimeout(paint, 80);
};

export const WN = (w) =>
  w
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-');

export function mark(p, k, set) {
  set.add(k);
  const t = p.toks[k];
  if (t.join != null) set.add(t.join);
}

export function cmpSeg(A, a0, a1, X, x0, x1, ca, cx) {
  const ia = [],
    ix = [];
  for (let k = a0; k < a1; k++) if (A.toks[k].w) ia.push(k);
  for (let k = x0; k < x1; k++) if (X.toks[k].w) ix.push(k);
  const a = ia.map((k) => WN(A.toks[k].w)),
    b = ix.map((k) => WN(X.toks[k].w));
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length,
    eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  const n = ea - s,
    m = eb - s,
    mA = (i) => mark(A, ia[i], ca),
    mB = (j) => mark(X, ix[j], cx);
  if (!n && !m) return;
  if (!n || !m || n * m > 4e6) {
    for (let i = s; i < ea; i++) mA(i);
    for (let j = s; j < eb; j++) mB(j);
    return;
  }
  const M = m + 1,
    L = new Uint16Array((n + 1) * M);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i * M + j] =
        a[s + i] === b[s + j] ? L[(i + 1) * M + j + 1] + 1 : Math.max(L[(i + 1) * M + j], L[i * M + j + 1]);
  let i = 0,
    j = 0;
  while (i < n && j < m) {
    if (a[s + i] === b[s + j]) {
      i++;
      j++;
    } else if (L[(i + 1) * M + j] >= L[i * M + j + 1]) mA(s + i++);
    else mB(s + j++);
  }
  while (i < n) mA(s + i++);
  while (j < m) mB(s + j++);
}

// Palabra donde termina el artículo que empieza en el ancla a.
export const endTok = (p, a) => (p.anchors[a.i + 1] ? p.anchors[a.i + 1].tok : p.toks.length);

export function runDiff() {
  panes.forEach((p) => {
    p.chg = new Set();
    p.sum = '';
  });
  const A = panes[0];
  if (A && A.kind)
    for (const [i, X] of panes.entries()) {
      if (!i || !X.kind) continue;
      const P = chain(A, X),
        all = links(A, X),
        ca = new Set(),
        cx = new Set(),
        ba = [0, ...P.map((q) => q[0].tok), A.toks.length],
        bx = [0, ...P.map((q) => q[1].tok), X.toks.length];
      for (let k = 0; k < ba.length - 1; k++) cmpSeg(A, ba[k], ba[k + 1], X, bx[k], bx[k + 1], ca, cx);
      // Enlaces manuales que se cruzan con los demás: esos dos artículos se comparan entre sí,
      // y su resultado sustituye al de la comparación por tramos.
      if (all.length > P.length) {
        const inA = new Set(P.map((q) => q[0])),
          inX = new Set(P.map((q) => q[1]));
        for (const [a, x] of all) {
          if (P.some((q) => q[0] === a && q[1] === x)) continue;
          const ta = new Set(),
            tx = new Set(),
            a1 = endTok(A, a),
            x1 = endTok(X, x);
          cmpSeg(A, a.tok, a1, X, x.tok, x1, ta, tx);
          if (!inA.has(a)) {
            for (let k = a.tok; k < a1; k++) ca.delete(k);
            ta.forEach((k) => ca.add(k));
            inA.add(a);
          }
          if (!inX.has(x)) {
            for (let k = x.tok; k < x1; k++) cx.delete(k);
            tx.forEach((k) => cx.add(k));
            inX.add(x);
          }
        }
      }
      X.chg = cx;
      if (i === state.cmpWith) A.chg = ca;
      const used = new Set(all.flatMap((q) => [q[0], q[1]])),
        lab = (arr) =>
          arr.filter((a) => !used.has(a) && !a.key.startsWith('h:')).map((a) => a.label.split(/[.:]/)[0]);
      const only = lab(X.anchors),
        miss = lab(A.anchors);
      X.sum =
        `frente a A: ${new Set(all.map((q) => q[0])).size} emparejados · ${cx.size} palabras distintas` +
        (only.length ? ` · solo aquí: ${only.slice(0, 4).join(', ')}${only.length > 4 ? '…' : ''}` : '') +
        (miss.length ? ` · falta: ${miss.slice(0, 4).join(', ')}${miss.length > 4 ? '…' : ''}` : '');
      if (i === state.cmpWith) A.sum = `referencia · ${ca.size} palabras no están en ${LET[i]}`;
    }
  panes.forEach(updMeta);
  paint();
}

// Dónde está en pantalla una palabra: sus nodos de texto, o null si su página no está dibujada.
function spot(p, t) {
  let node, n2, blk;
  if (p.kind === 'pdf') {
    const pg = p.pages[t.pg],
      d = pg && pg.tl && pg.tl[t.k];
    node = n2 = d && d.firstChild;
    blk = t.pg + ':' + t.k;
  } else {
    node = t.n;
    n2 = t.n2;
    blk = t.b;
  }
  if (!node || !node.isConnected || !n2.isConnected || t.s > node.length || t.e > n2.length) return null;
  return { node, n2, blk };
}

// Convierte una lista de palabras (por su posición) en tramos de texto de la página.
// Las palabras seguidas del mismo bloque se unen en un solo tramo.
export function tokRanges(p, ks) {
  const out = [];
  let last = null,
    lk = -2;
  for (const k of [...ks].sort((a, b) => a - b)) {
    const t = p.toks[k],
      sp = t && spot(p, t); // sin palabra: índice de un documento anterior, se recalcula después
    if (!sp) {
      last = null;
      continue;
    }
    if (last && lk === k - 1 && last.blk === sp.blk) last.setEnd(sp.n2, t.e);
    else {
      last = sp.node.ownerDocument.createRange();
      last.setStart(sp.node, t.s);
      last.setEnd(sp.n2, t.e);
      last.blk = sp.blk;
      out.push(last);
    }
    lk = k;
  }
  return out;
}

// Publica un resaltado con nombre. Cada ventana tiene su propio registro de resaltados.
export function publish(name, list, priority = 0) {
  const per = new Map([window, ...panes.map(winOf)].map((w) => [w, []]));
  for (const [p, rs] of list) per.get(winOf(p)).push(...rs);
  for (const [w, rs] of per) {
    if (!w.CSS || !w.CSS.highlights || typeof w.Highlight === 'undefined') continue;
    const h = new w.Highlight(...rs);
    h.priority = priority;
    w.CSS.highlights.set(name, h);
  }
}

export function paint() {
  if (typeof window === 'undefined') return;
  const ins = [],
    del = [];
  if (state.showDiff) panes.forEach((p, i) => (i === 0 ? del : ins).push([p, tokRanges(p, p.chg)]));
  publish('dins', ins);
  publish('ddel', del);
  // Segundo interruptor, por estilos: algunos navegadores no repintan al vaciar el registro.
  for (const w of new Set([window, ...panes.map(winOf)]))
    w.document.documentElement.classList.toggle('nodiff', !state.showDiff);
  hooks.paint.forEach((f) => f());
}
