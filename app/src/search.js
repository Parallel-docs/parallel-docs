// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Búsqueda de un texto: en todos los documentos abiertos a la vez o solo en uno.
import { norm } from './util.js';
import { GUIDE } from './config.js';
import { panes, hooks, wins } from './state.js';
import { tokRanges, publish } from './diff.js';
import { winOf } from './pane-utils.js';

// Palabra sin mayúsculas, acentos ni signos alrededor, para comparar.
const clean = (w) => norm(w).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

// Apariciones de la consulta en un panel: tramos [primera palabra, última palabra].
// Con una sola palabra basta con que esté contenida; con varias deben ir seguidas.
export function findIn(p, query) {
  const q = norm(query).split(' ').map(clean).filter(Boolean);
  if (!q.length) return [];
  const idx = [],
    ws = [];
  p.toks.forEach((t, k) => {
    if (!t.w) return;
    idx.push(k);
    ws.push(clean(t.w));
  });
  const out = [],
    n = q.length;
  for (let i = 0; i + n <= ws.length; i++) {
    let ok = true;
    for (let j = 0; ok && j < n; j++) {
      const w = ws[i + j];
      ok =
        n === 1
          ? w.includes(q[0])
          : j === 0
            ? w.endsWith(q[0])
            : j === n - 1
              ? w.startsWith(q[j])
              : w === q[j];
    }
    if (ok) out.push([idx[i], idx[i + n - 1]]);
  }
  return out;
}

// Hay una búsqueda general (en todos los documentos) y otra propia de cada panel (p.find).
// Cada una lleva su texto, sus resultados y cuál es el actual; se pintan todas juntas.
const S = { q: '', hits: [], cur: -1 };
const all = () => [S, ...panes.map((p) => p.find).filter(Boolean)];
const span = (h) => {
  const ks = [];
  for (let k = h.k0; k <= h.k1; k++) ks.push(k);
  return ks;
};

function paintFind() {
  const rest = new Map(),
    cur = new Map();
  for (const F of all())
    F.hits.forEach((h, i) => {
      const m = i === F.cur ? cur : rest;
      if (!m.has(h.p)) m.set(h.p, []);
      m.get(h.p).push(...span(h));
    });
  const out = (m) => [...m].map(([p, ks]) => [p, tokRanges(p, ks)]);
  publish('find', out(rest), 1);
  publish('findcur', out(cur), 2);
}

// Documentos de todas las ventanas abiertas: la principal y las de los paneles sacados fuera.
const docs = () => [document, ...[...wins].filter((w) => !w.closed).map((w) => w.document)];
const label = (F) => (F.q ? (F.hits.length ? `${F.cur + 1} de ${F.hits.length}` : 'Sin resultados') : '');

function count() {
  for (const d of docs()) {
    const n = d.querySelector('#findn');
    if (n) n.textContent = label(S);
  }
  for (const p of panes) if (p.find) p.el.querySelector('.pfn').textContent = label(p.find);
}

// Busca de nuevo. La general recorre todos los paneles; la de un panel, solo el suyo.
function run(F, keep) {
  F.hits = [];
  if (F.q)
    for (const p of F.p ? [F.p] : panes) for (const [k0, k1] of findIn(p, F.q)) F.hits.push({ p, k0, k1 });
  F.cur = F.hits.length ? (keep ? Math.min(Math.max(F.cur, 0), F.hits.length - 1) : 0) : -1;
  count();
  paintFind();
}

// Lleva el resultado actual a la línea de lectura de su panel. Los demás le siguen si están vinculados.
function reveal(F) {
  const h = F.hits[F.cur];
  if (!h) return;
  const p = h.p,
    R = p.root.getBoundingClientRect();
  let top = null;
  const rs = tokRanges(p, [h.k0]);
  if (rs.length) top = rs[0].getBoundingClientRect().top;
  else {
    // En un PDF la página puede no estar dibujada todavía: se usa la posición de su línea.
    let l = null;
    for (const x of p.lines) {
      if (x.tok > h.k0) break;
      l = x;
    }
    if (l) {
      const r = l.el.getBoundingClientRect();
      top = r.top + l.frac * r.height;
    }
  }
  if (top != null) p.root.scrollTop += top - R.top - p.root.clientHeight * GUIDE;
}

function step(F, d) {
  if (!F.hits.length) return;
  F.cur = (F.cur + d + F.hits.length) % F.hits.length;
  count();
  reveal(F);
  paintFind();
}

// Cambia el texto de una búsqueda. La general es una sola para todas las ventanas:
// el texto se copia a los demás cuadros de búsqueda general.
function setQuery(F, text, from) {
  F.q = text.trim();
  if (F === S)
    for (const d of docs()) {
      const b = d.querySelector('#find');
      if (b && b !== from) b.value = text;
    }
  run(F, false);
  reveal(F);
}

// Comportamiento común de un cuadro de búsqueda: buscar al escribir, Intro y Mayús + Intro
// para recorrer, Esc para borrar. W es la ventana en la que está el cuadro en ese momento.
function wire(F, box, prev, next, W, onEsc) {
  let t = 0;
  const stop = () => W().clearTimeout(t);
  box.addEventListener('input', () => {
    stop();
    t = W().setTimeout(() => setQuery(F, box.value, box), 200);
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      stop();
      if (F.q !== box.value.trim()) setQuery(F, box.value, box);
      else step(F, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      stop();
      box.value = '';
      setQuery(F, '', box);
      box.blur();
      if (onEsc) onEsc();
    }
  });
  prev.addEventListener('click', () => step(F, -1));
  next.addEventListener('click', () => step(F, 1));
}

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

// ⌘ + F en Mac, Ctrl + F en el resto. En Mac, Ctrl + F se deja libre: mueve el cursor en los textos.
export function isFindKey(e, mac = MAC) {
  return (
    (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) &&
    !e.altKey &&
    !e.shiftKey &&
    (e.key || '').toLowerCase() === 'f'
  );
}

// Conecta el cuadro de búsqueda general y el atajo de una ventana. La secundaria no tiene
// cabecera: el cuadro aparece al pulsar el atajo (clase «finding») y se va con Esc.
export function bindSearch(W = window) {
  const doc = W.document,
    root = doc.documentElement,
    box = doc.querySelector('#find');
  box.value = S.q;
  box.title = `Buscar en todos los documentos (${MAC ? '⌘F' : 'Ctrl + F'})`;
  wire(
    S,
    box,
    doc.querySelector('#findp'),
    doc.querySelector('#findx'),
    () => W,
    () => root.classList.remove('finding'),
  );
  // La búsqueda del navegador no sirve aquí: no ve las páginas de PDF sin dibujar ni las otras ventanas.
  W.addEventListener('keydown', (e) => {
    if (!isFindKey(e)) return;
    e.preventDefault();
    root.classList.add('finding');
    box.focus();
    box.select();
  });
  count();
}

// Conecta el cuadro de búsqueda propio de un panel: busca solo en ese documento.
// Va dentro del panel, así que le acompaña si se saca a otra ventana.
export function bindPaneSearch(p) {
  p.find = { p, q: '', hits: [], cur: -1 };
  const q = (s) => p.el.querySelector(s);
  wire(p.find, q('.pfq'), q('[data-act=pfp]'), q('[data-act=pfx]'), () => winOf(p));
}

export function initSearch() {
  bindSearch(window);
  hooks.changed.push(() => all().forEach((F) => F.q && run(F, true)));
  hooks.paint.push(paintFind);
}
