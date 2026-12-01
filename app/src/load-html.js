// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, $$, esc, toast } from './util.js';
import { state } from './state.js';
import { refresh } from './anchors.js';
import { teardown } from './pane-utils.js';
import { textNodes } from './comments.js';

export function setHtml(p, html, meta) {
  teardown(p);
  p.kind = 'html';
  p.edit = false;
  p.dirty = false;
  p.doc.style.width = '';
  p.doc.style.setProperty('--z', state.zoom);
  p.doc.innerHTML = '<article class="paper">' + html + '</article>';
  p.metaBase = meta;
  reindex(p);
}

export function reindex(p) {
  const paper = $('.paper', p.doc);
  p.lines = [];
  p.toks = [];
  if (!paper) return;
  const sel = 'p,h1,h2,h3,h4,h5,h6,li,td,th,pre';
  for (const el of $$(sel, paper).filter((el) => !el.querySelector(sel))) {
    const tok = p.toks.length,
      ns = textNodes(el),
      st = [];
    let all = '';
    for (const n of ns) {
      st.push(all.length);
      all += n.data;
    }
    const at = (pos) => {
      let i = st.length - 1;
      while (i > 0 && st[i] > pos) i--;
      return i;
    };
    for (const m of all.matchAll(/\S+/g)) {
      const a = at(m.index),
        z = at(m.index + m[0].length - 1);
      p.toks.push({
        w: m[0],
        n: ns[a],
        s: m.index - st[a],
        n2: ns[z],
        e: m.index + m[0].length - st[z],
        b: p.lines.length,
      });
    }
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const b = $$('strong,b', el)
      .map((x) => x.textContent)
      .join('')
      .replace(/\s/g, '').length;
    p.lines.push({
      text: text.slice(0, 240),
      el,
      frac: 0,
      tok,
      tag: el.tagName,
      bold: text.length < 140 && b >= text.replace(/\s/g, '').length * 0.9,
    });
  }
}

export function txt2html(s, md) {
  return s
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const h = md && /^(#{1,6})\s+(.*)$/s.exec(b);
      return h
        ? `<h${h[1].length}>${esc(h[2])}</h${h[1].length}>`
        : `<p>${esc(b).replace(/\n/g, '<br>')}</p>`;
    })
    .join('');
}

export function toggleEdit(p) {
  const paper = $('.paper', p.doc);
  if (!paper) return;
  p.edit = !p.edit;
  paper.contentEditable = p.edit;
  $('[data-act=edit]', p.el).setAttribute('aria-pressed', p.edit);
  if (p.edit) {
    paper.focus();
    toast('Modo edición: escribe directamente. Pulsa «Editar» otra vez para terminar.');
  } else refresh(p);
}
