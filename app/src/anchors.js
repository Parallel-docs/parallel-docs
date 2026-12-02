// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
const ART =
  /^\s*(?:Art[ií]culo|ART[IÍ]CULO|Artigo|ARTIGO|Article|ARTICLE|Art\.)\s*(\d+(?:\.\d+)*(?:\s*(?:bis|ter|quater|BIS|TER|QUATER))?)/;
const KW =
  /^\s*(?:T[IÍ]TULO|T[ií]tulo|CAP[IÍ]TULO|Cap[ií]tulo|SECCI[OÓ]N|Secci[oó]n|ANEXO|Anexo|AP[EÉ]NDICE|Ap[eé]ndice|DISPOSICI[OÓ]N|Disposici[oó]n|PRE[AÁ]MBULO|Pre[aá]mbulo|DEFINICIONES|Definiciones|CHAPTER|Chapter|ANNEX|Annex|APPENDIX|Appendix|SECTION|Section)(?![\wáéíóú])/;
const NUM = /^\s*(\d{1,2}(?:\.\d{1,3}){1,4})\.?\s+[A-ZÁÉÍÓÚÑ]/;

import { $, esc, norm } from './util.js';
import { state, pc, hooks } from './state.js';
import { recalc, rebase } from './sync.js';
import { fillJump } from './jump.js';
import { schedDiff } from './diff.js';
import { reindex } from './load-html.js';

export function isHead(p, l) {
  const t = l.text;
  if (t.length > 140) return false;
  if (ART.test(t) || KW.test(t)) return true;
  if (p.kind === 'pdf')
    return (
      (p.med && l.h >= p.med * 1.18 && t.length > 2) ||
      (t.length >= 4 && t === t.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(t))
    );
  return /^H[1-6]$/.test(l.tag) || !!l.bold;
}

export function keyFor(p, l) {
  const t = l.text;
  if (state.preset === 'custom') {
    if (!state.custom) return null;
    const m = state.custom.exec(t);
    return m ? 'c:' + norm(m[1] ?? m[0]) : null;
  }
  if (state.preset === 'num') {
    const m = NUM.exec(t);
    return m ? 'n:' + m[1] : null;
  }
  const m = ART.exec(t);
  if (m) return 'a:' + norm(m[1]).replace(/\.$/, '');
  if (state.preset === 'art') return null;
  if (KW.test(t))
    return (
      'k:' +
      norm(t)
        .split(/[.:–—]| - /)[0]
        .split(' ')
        .slice(0, 4)
        .join(' ')
    );
  return isHead(p, l) ? 'h:' + norm(t).slice(0, 80) : null;
}

export function scan(p) {
  p.anchors = [];
  p.heads = [];
  const seen = new Map();
  for (const l of p.lines) {
    if (/\.{4,}|…{2,}|_{4,}/.test(l.text)) continue;
    const k = keyFor(p, l);
    if (k || isHead(p, l)) p.heads.push(l);
    if (k && !(p.anchors.length && p.anchors[p.anchors.length - 1].key === k))
      p.anchors.push({ key: k, label: l.text.slice(0, 70), el: l.el, frac: l.frac, tok: l.tok, y: 0 });
  }
  // Posición e identificador estable de cada ancla: su clave y el número de vez que aparece.
  p.anchors.forEach((a, i) => {
    seen.set(a.key, (seen.get(a.key) || 0) + 1);
    a.i = i;
    a.uid = a.key + '#' + seen.get(a.key);
  });
  recalc(p);
  $('[data-act=toc]', p.el).innerHTML =
    '<option value="">Índice…</option>' +
    p.heads.map((l, i) => `<option value="${i}">${esc(l.text.slice(0, 80))}</option>`).join('');
}

export function changed() {
  pc.clear();
  fillJump();
  schedDiff();
  rebase();
  hooks.changed.forEach((f) => f());
}

export function refresh(p) {
  if (p.kind === 'html') reindex(p);
  scan(p);
  changed();
}
