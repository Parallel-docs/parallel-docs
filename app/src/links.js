// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Correspondencias entre los artículos de dos documentos.
// Las automáticas salen de comparar números y títulos. Aquí se guardan las decisiones de la
// persona: enlaces añadidos a mano, enlaces automáticos descartados, y el estado y la nota de
// cada artículo de origen. Solo calcula y guarda: no toca la página.
import { lcs } from './sync.js';

const mem = new Map(); // datos por pareja de documentos

const blank = () => ({ auto: true, links: [], cuts: [], st: {} });

// Los datos de una pareja se guardan una sola vez, sea cual sea el orden en que se pregunte.
// «flip» indica que s y t van al revés de como están guardados.
function slot(s, t) {
  if (!s.fkey || !t.fkey || s.fkey === t.fkey) return null;
  const flip = s.fkey > t.fkey,
    key = flip ? t.fkey + '|' + s.fkey : s.fkey + '|' + t.fkey;
  if (!mem.has(key)) {
    let d = null;
    try {
      d = JSON.parse(localStorage.getItem('pd-rel:' + key));
    } catch (e) {
      // sin almacenamiento (pruebas o modo privado): se trabaja en memoria
    }
    mem.set(key, { ...blank(), ...(d && typeof d === 'object' ? d : {}) });
  }
  return { d: mem.get(key), flip, key };
}
function save(sl) {
  try {
    localStorage.setItem('pd-rel:' + sl.key, JSON.stringify(sl.d));
  } catch (e) {
    // ver arriba
  }
}
const same = (q, u, v) => q[0] === u && q[1] === v;
const ord = (sl, u, v) => (sl.flip ? [v, u] : [u, v]);

export const autoOn = (s, t) => {
  const sl = slot(s, t);
  return sl ? sl.d.auto !== false : true;
};
export function setAuto(s, t, on) {
  const sl = slot(s, t);
  if (!sl) return;
  sl.d.auto = !!on;
  save(sl);
}

// Lista completa de correspondencias entre s y t: [anclaS, anclaT, manual].
export function allLinks(s, t) {
  const sl = slot(s, t),
    d = sl ? sl.d : blank(),
    out = [];
  if (d.auto !== false)
    for (const [a, b] of lcs(s.anchors, t.anchors)) {
      const [u, v] = sl ? ord(sl, a.uid, b.uid) : [a.uid, b.uid];
      if (!d.cuts.some((q) => same(q, u, v))) out.push([a, b, false]);
    }
  if (d.links.length) {
    const bs = new Map(s.anchors.map((a) => [a.uid, a])),
      bt = new Map(t.anchors.map((a) => [a.uid, a]));
    for (const q of d.links) {
      const [u, v] = sl.flip ? [q[1], q[0]] : q;
      const a = bs.get(u),
        b = bt.get(v);
      if (a && b && !out.some((o) => o[0] === a && o[1] === b)) out.push([a, b, true]);
    }
  }
  return out;
}

export function addLink(s, a, t, b) {
  const sl = slot(s, t);
  if (!sl) return false;
  const [u, v] = ord(sl, a.uid, b.uid);
  sl.d.cuts = sl.d.cuts.filter((q) => !same(q, u, v));
  if (!allLinks(s, t).some((o) => o[0] === a && o[1] === b)) sl.d.links.push([u, v]);
  save(sl);
  return true;
}

// Quita una correspondencia. Si era automática se recuerda, para que no vuelva a aparecer.
export function removeLink(s, a, t, b) {
  const sl = slot(s, t);
  if (!sl) return false;
  const [u, v] = ord(sl, a.uid, b.uid);
  const n = sl.d.links.length;
  sl.d.links = sl.d.links.filter((q) => !same(q, u, v));
  if (sl.d.links.length === n && !sl.d.cuts.some((q) => same(q, u, v))) sl.d.cuts.push([u, v]);
  save(sl);
  return true;
}

// Estado y nota que la persona ha puesto a un artículo del documento de origen.
export function getStatus(origin, other, a) {
  const sl = slot(origin, other);
  return (sl && sl.d.st[origin.fkey] && sl.d.st[origin.fkey][a.uid]) || null;
}
export function setStatus(origin, other, a, patch) {
  const sl = slot(origin, other);
  if (!sl) return;
  const m = (sl.d.st[origin.fkey] = sl.d.st[origin.fkey] || {});
  const v = { ...(m[a.uid] || {}), ...patch };
  if (!v.e) delete v.e;
  if (!v.n) delete v.n;
  if (Object.keys(v).length) m[a.uid] = v;
  else delete m[a.uid];
  save(sl);
}

// Copia de las decisiones de una pareja, para guardarlas en un archivo y recuperarlas después.
export function exportRel(s, t) {
  const sl = slot(s, t);
  if (!sl) return null;
  return { formato: 'parallel-docs-enlaces', version: 1, documentos: sl.key.split('|'), datos: sl.d };
}
export function importRel(s, t, obj) {
  const sl = slot(s, t);
  if (!sl || !obj || obj.formato !== 'parallel-docs-enlaces' || !obj.datos) return false;
  const d = obj.datos;
  // Si el archivo se guardó con los documentos en el otro orden, se da la vuelta a las parejas.
  const turned = Array.isArray(obj.documentos) && obj.documentos[0] === sl.key.split('|')[1];
  const fix = (arr) =>
    (Array.isArray(arr) ? arr : [])
      .filter((q) => Array.isArray(q) && q.length === 2)
      .map((q) => (turned ? [q[1], q[0]] : q));
  sl.d.auto = d.auto !== false;
  sl.d.links = fix(d.links);
  sl.d.cuts = fix(d.cuts);
  sl.d.st = d.st && typeof d.st === 'object' ? d.st : {};
  save(sl);
  return true;
}

// Subconjunto más largo de correspondencias que no se cruzan: avanza a la vez en los dos documentos.
// Es lo que permite comparar el texto tramo a tramo.
export function monotone(links) {
  const L = [...links].sort((p, q) => p[0].i - q[0].i || q[1].i - p[1].i),
    n = L.length,
    len = new Array(n).fill(1),
    prev = new Array(n).fill(-1);
  let best = -1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++)
      if (L[j][0].i < L[i][0].i && L[j][1].i < L[i][1].i && len[j] + 1 > len[i]) {
        len[i] = len[j] + 1;
        prev[i] = j;
      }
    if (best < 0 || len[i] > len[best]) best = i;
  }
  const out = [];
  for (let k = best; k >= 0; k = prev[k]) out.unshift(L[k]);
  return out;
}

export const _reset = () => mem.clear(); // para las pruebas
