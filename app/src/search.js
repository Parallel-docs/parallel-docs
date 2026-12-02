// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Búsqueda de un texto en todos los documentos abiertos a la vez.
import { $, norm } from './util.js';
import { GUIDE } from './config.js';
import { panes, hooks } from './state.js';
import { tokRanges, publish } from './diff.js';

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

const S = { q: '', hits: [], cur: -1 };
const span = (h) => {
  const ks = [];
  for (let k = h.k0; k <= h.k1; k++) ks.push(k);
  return ks;
};

function paintFind() {
  const by = new Map();
  S.hits.forEach((h, i) => {
    if (i === S.cur) return;
    if (!by.has(h.p)) by.set(h.p, []);
    by.get(h.p).push(...span(h));
  });
  publish(
    'find',
    [...by].map(([p, ks]) => [p, tokRanges(p, ks)]),
    1,
  );
  const c = S.hits[S.cur];
  publish('findcur', c ? [[c.p, tokRanges(c.p, span(c))]] : [], 2);
}

function count() {
  $('#findn').textContent = S.q
    ? S.hits.length
      ? `${S.cur + 1} de ${S.hits.length}`
      : 'Sin resultados'
    : '';
}

function run(keep) {
  S.hits = [];
  if (S.q) for (const p of panes) for (const [k0, k1] of findIn(p, S.q)) S.hits.push({ p, k0, k1 });
  S.cur = S.hits.length ? (keep ? Math.min(Math.max(S.cur, 0), S.hits.length - 1) : 0) : -1;
  count();
  paintFind();
}

// Lleva el resultado actual a la línea de lectura de su panel. Los demás le siguen si están vinculados.
function reveal() {
  const h = S.hits[S.cur];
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

function step(d) {
  if (!S.hits.length) return;
  S.cur = (S.cur + d + S.hits.length) % S.hits.length;
  count();
  reveal();
  paintFind();
}

export function initSearch() {
  const box = $('#find');
  let t = 0;
  box.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      S.q = box.value.trim();
      run(false);
      reveal();
    }, 200);
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (S.q !== box.value.trim()) {
        clearTimeout(t);
        S.q = box.value.trim();
        run(false);
        reveal();
      } else step(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      box.value = '';
      S.q = '';
      run(false);
      box.blur();
    }
  });
  $('#findp').addEventListener('click', () => step(-1));
  $('#findx').addEventListener('click', () => step(1));
  // Ctrl/⌘ + F lleva a esta búsqueda: la del navegador no ve las páginas de PDF sin dibujar.
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      box.focus();
      box.select();
    }
  });
  hooks.changed.push(() => S.q && run(true));
  hooks.paint.push(paintFind);
}
