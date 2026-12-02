// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { GUIDE } from './config.js';
import { state, panes, pc } from './state.js';
import { markJump } from './jump.js';
import { allLinks, monotone } from './links.js';

export function recalc(p) {
  const base = p.root.getBoundingClientRect().top - p.root.scrollTop;
  for (const a of p.anchors) {
    const r = a.el.getBoundingClientRect();
    a.y = r.top - base + a.frac * r.height;
  }
}

export function lcs(A, B) {
  const n = A.length,
    m = B.length,
    out = [];
  if (!n || !m) return out;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i][j] = A[i].key === B[j].key ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0,
    j = 0;
  while (i < n && j < m) {
    if (A[i].key === B[j].key) {
      out.push([A[i], B[j]]);
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  return out;
}

// Todas las correspondencias entre s y t (automáticas y manuales), en cualquier orden.
export function links(s, t) {
  const k = 'l:' + s.id + '>' + t.id;
  if (!pc.has(k)) pc.set(k, allLinks(s, t));
  return pc.get(k);
}

// Correspondencias que no se cruzan, para comparar texto tramo a tramo.
// Sin enlaces manuales coincide con la lista completa.
export function chain(s, t) {
  const k = 'c:' + s.id + '>' + t.id;
  if (!pc.has(k)) {
    const L = links(s, t);
    pc.set(
      k,
      (L.some((q) => q[2]) ? monotone(L) : L).map((q) => [q[0], q[1]]),
    );
  }
  return pc.get(k);
}

// Una correspondencia por cada artículo de s, en el orden de s. Guía el desplazamiento y los saltos.
export function pairs(s, t) {
  const k = s.id + '>' + t.id;
  if (!pc.has(k)) {
    const L = links(s, t);
    if (!L.some((q) => q[2])) pc.set(k, chain(s, t));
    else {
      const first = new Map();
      for (const [a, b] of L) if (!first.has(a) || b.i < first.get(a).i) first.set(a, b);
      pc.set(
        k,
        [...first].sort((p, q) => p[0].i - q[0].i),
      );
    }
  }
  return pc.get(k);
}

export function mapY(s, t, y) {
  const P = pairs(s, t),
    Hs = s.root.scrollHeight,
    Ht = t.root.scrollHeight;
  if (!P.length) return (y / Hs) * Ht;
  if (y < P[0][0].y) return P[0][1].y - (P[0][0].y - y);
  let i = P.length - 1;
  while (i > 0 && P[i][0].y > y) i--;
  const last = i + 1 >= P.length,
    y0 = P[i][0].y,
    z0 = P[i][1].y,
    y1 = last ? Hs : P[i + 1][0].y;
  let z1 = last ? Ht : P[i + 1][1].y;
  if (z1 < z0) {
    // La siguiente correspondencia queda más arriba en t (enlace manual cruzado):
    // se recorre solo el artículo enlazado, hasta donde empieza el siguiente de t.
    const nx = t.anchors[P[i][1].i + 1];
    z1 = nx ? nx.y : Ht;
  }
  return z0 + ((y - y0) / Math.max(1, y1 - y0)) * (z1 - z0);
}

export function setTop(p, v) {
  const R = p.root;
  v = Math.max(0, Math.min(R.scrollHeight - R.clientHeight, v));
  if (Math.abs(v - R.scrollTop) > 0.5) {
    p.expect = v;
    R.scrollTop = v;
  }
}

export function rebase() {
  const b = panes[0] ? panes[0].root.scrollTop : 0;
  panes.forEach((p) => (p.off = p.root.scrollTop - b));
}

export function sync(s) {
  markJump();
  if (!state.linked || state.alt || !s.sync) {
    rebase();
    return;
  }
  const S = s.root,
    maxS = S.scrollHeight - S.clientHeight;
  for (const t of panes) {
    if (t === s || !t.kind || !t.sync) continue;
    const D = t.root;
    let v;
    if (state.mode === 'prop') v = maxS > 0 ? (S.scrollTop / maxS) * (D.scrollHeight - D.clientHeight) : 0;
    else if (state.mode === 'fixed') v = S.scrollTop - s.off + t.off;
    else v = mapY(s, t, S.scrollTop + S.clientHeight * GUIDE) - D.clientHeight * GUIDE;
    setTop(t, v);
  }
}

export function initSync() {
  addEventListener('keydown', (e) => {
    if (e.key === 'Alt') state.alt = true;
  });
  addEventListener('keyup', (e) => {
    if (e.key === 'Alt') state.alt = false;
  });
  addEventListener('blur', () => (state.alt = false));
}
