// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Referencias cruzadas: menciones como «artículo 12» dentro del texto, que al pulsarlas
// llevan a ese artículo del mismo documento.
import { norm, toast } from './util.js';
import { GUIDE } from './config.js';
import { panes, hooks } from './state.js';
import { setTop } from './sync.js';
import { tokRanges, publish } from './diff.js';
import { winOf } from './pane-utils.js';

const ARTICULO = /^(articulos?|arts?\.?|articles?|artigos?)$/;
const APARTADO = /^(apartados?|puntos?|seccion|secciones|sections?|points?|clausulas?)$/;
const NUMERO = /^(\d+(?:\.\d+)*)/;
const SUFIJO = /^(bis|ter|quater)\b/;
const bare = (w) => norm(w).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, '');

// Busca las menciones en la lista de palabras de un panel: { k0, k1, a } (palabras y ancla destino).
export function findRefs(p) {
  const out = [],
    byKey = new Map();
  for (const a of p.anchors) if (!byKey.has(a.key)) byKey.set(a.key, a);
  const starts = new Set(p.anchors.map((a) => a.tok));
  const next = (k) => {
    do k++;
    while (k < p.toks.length && !p.toks[k].w);
    return k < p.toks.length ? k : -1;
  };
  for (let k = 0; k < p.toks.length; k++) {
    const w = p.toks[k].w;
    if (!w || starts.has(k)) continue; // el encabezado del propio artículo no es una referencia
    const b = bare(w),
      kind = ARTICULO.test(b) ? 'a:' : APARTADO.test(b) ? 'n:' : null;
    if (!kind) continue;
    const j = next(k);
    if (j < 0) continue;
    const m = NUMERO.exec(p.toks[j].w);
    if (!m) continue;
    let key = kind + m[1],
      k1 = j;
    if (kind === 'a:') {
      const j2 = next(j),
        suf = j2 > 0 && SUFIJO.exec(norm(p.toks[j2].w));
      if (suf && byKey.has(key + ' ' + suf[1])) {
        key += ' ' + suf[1];
        k1 = j2;
      }
    }
    const a = byKey.get(key);
    if (a) out.push({ k0: k, k1, a });
  }
  return out;
}

function paintRefs() {
  publish(
    'xref',
    panes.map((p) => [
      p,
      tokRanges(
        p,
        p.xr.flatMap((r) => (r.k1 > r.k0 + 1 ? [r.k0, r.k0 + 1, r.k1] : [r.k0, r.k1])),
      ),
    ]),
  );
}

// ¿El clic ha caído sobre una referencia? Si es así, salta a su artículo.
export function xrefClick(p, e) {
  if (!p.xr.length) return;
  const W = winOf(p),
    D = W.document,
    sel = W.getSelection();
  if (sel && !sel.isCollapsed) return; // se está seleccionando texto, no pulsando
  let node, off;
  if (D.caretPositionFromPoint) {
    const c = D.caretPositionFromPoint(e.clientX, e.clientY);
    node = c && c.offsetNode;
    off = c && c.offset;
  } else if (D.caretRangeFromPoint) {
    const c = D.caretRangeFromPoint(e.clientX, e.clientY);
    node = c && c.startContainer;
    off = c && c.startOffset;
  }
  if (!node || node.nodeType !== 3) return;
  const on = (t) => {
    if (p.kind === 'pdf') {
      const pg = p.pages[t.pg],
        d = pg && pg.tl && pg.tl[t.k];
      return d && d.firstChild === node && off >= t.s && off <= t.e;
    }
    return (
      (t.n === node && off >= t.s && (t.n2 !== node || off <= t.e)) ||
      (t.n2 === node && t.n !== node && off <= t.e)
    );
  };
  for (const r of p.xr)
    for (let k = r.k0; k <= r.k1; k++)
      if (p.toks[k].w && on(p.toks[k])) {
        setTop(p, r.a.y - p.root.clientHeight * GUIDE);
        // setTop no avisa del desplazamiento; se lanza a mano para que los demás paneles sigan.
        p.expect = null;
        p.root.dispatchEvent(new W.Event('scroll'));
        toast('→ ' + r.a.label);
        return;
      }
}

export function initXref() {
  hooks.changed.push(() => {
    for (const p of panes) p.xr = p.kind ? findRefs(p) : [];
  });
  hooks.paint.push(paintRefs);
}
