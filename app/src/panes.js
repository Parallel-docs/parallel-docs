// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, toast } from './util.js';
import { GUIDE, LET, MAXP } from './config.js';
import { state, panes } from './state.js';
import { recalc, rebase, sync } from './sync.js';
import { changed, refresh } from './anchors.js';
import { updMeta, teardown } from './pane-utils.js';
import { layoutPdf } from './load-pdf.js';
import { listCm, openDrawer, goCm, editCm, delCm, copyCm } from './comments.js';
import { toggleEdit } from './load-html.js';
import { openFile } from './files.js';
import { saveFile } from './export.js';

export function addPane() {
  if (panes.length >= MAXP) return null;
  const el = $('#tpl').content.firstElementChild.cloneNode(true);
  $('#main').appendChild(el);
  const p = {
    id: state.uid++,
    el,
    root: $('.scroller', el),
    doc: $('.doc', el),
    kind: null,
    lines: [],
    toks: [],
    anchors: [],
    heads: [],
    pages: [],
    comments: [],
    chg: new Set(),
    sync: true,
    off: 0,
    expect: null,
    raf: 0,
    w: 0,
    fname: '',
    metaBase: '',
    sum: '',
  };
  p.root.addEventListener(
    'scroll',
    () => {
      if (p.expect != null) {
        const e = p.expect;
        p.expect = null;
        if (Math.abs(p.root.scrollTop - e) <= 1.5) return;
      }
      if (!p.raf)
        p.raf = requestAnimationFrame(() => {
          p.raf = 0;
          sync(p);
        });
    },
    { passive: true },
  );
  p.root.addEventListener(
    'wheel',
    (e) => {
      state.alt = e.altKey;
    },
    { passive: true },
  );
  new ResizeObserver(() => recalc(p)).observe(p.doc);
  new ResizeObserver(() => {
    const w = p.root.clientWidth;
    if (Math.abs(w - p.w) > 2) {
      p.w = w;
      relayout(p);
    }
  }).observe(p.root);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'),
      mk = e.target.closest('mark.cm,.cmr');
    if (mk && !p.edit) {
      openDrawer(p, mk.dataset.c);
      return;
    }
    if (!b || b.tagName === 'SELECT') return;
    const a = b.dataset.act;
    if (a === 'open') {
      state.target = p;
      $('#file').value = '';
      $('#file').click();
    } else if (a === 'close') closePane(p);
    else if (a === 'sync') {
      p.sync = !p.sync;
      b.setAttribute('aria-pressed', p.sync);
      rebase();
    } else if (a === 'cm' || a === 'cmx') {
      const d = $('.drawer', el);
      d.hidden = !d.hidden;
      if (!d.hidden) listCm(p);
    } else if (a === 'edit') toggleEdit(p);
    else if (a === 'save') saveFile(p);
    else if (a === 'copy') copyCm(p);
    else if (a === 'go') {
      const c = p.comments.find((c) => c.id === b.dataset.c);
      if (c) goCm(p, c);
    } else if (a === 'del') delCm(p, b.dataset.c);
    else if (a === 'ed') editCm(p, b.dataset.c);
  });
  $('[data-act=toc]', el).addEventListener('change', (e) => {
    const l = p.heads[+e.target.value];
    e.target.value = '';
    if (!l) return;
    const R = p.root.getBoundingClientRect(),
      r = l.el.getBoundingClientRect();
    p.root.scrollTop += r.top + l.frac * r.height - R.top - p.root.clientHeight * GUIDE + 4;
  });
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.classList.add('over');
  });
  el.addEventListener('dragleave', (e) => {
    if (!el.contains(e.relatedTarget)) el.classList.remove('over');
  });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    const f = e.dataTransfer.files[0];
    if (f) openFile(p, f);
  });
  p.doc.addEventListener('input', () => {
    if (!p.edit) return;
    p.dirty = true;
    clearTimeout(p.it);
    p.it = setTimeout(() => {
      refresh(p);
      updMeta(p);
    }, 700);
  });
  panes.push(p);
  relabel();
  return p;
}

export function closePane(p) {
  if (panes.length <= 1) {
    toast('Debe quedar al menos un documento.');
    return;
  }
  teardown(p);
  p.el.remove();
  panes.splice(panes.indexOf(p), 1);
  relabel();
  changed();
}

export function relabel() {
  panes.forEach((p, i) => ($('.tag', p.el).textContent = LET[i]));
  $('#main').style.setProperty('--n', panes.length);
  $('#add').disabled = panes.length >= MAXP;
  if (state.cmpWith >= panes.length) state.cmpWith = Math.max(1, panes.length - 1);
  $('#cmp').innerHTML = panes
    .slice(1)
    .map(
      (p, i) =>
        `<option value="${i + 1}"${i + 1 === state.cmpWith ? ' selected' : ''}>${LET[i + 1]}</option>`,
    )
    .join('');
  $('#cmpg').hidden = panes.length < 3;
}

export function relayout(p) {
  const f = p.root.scrollHeight ? p.root.scrollTop / p.root.scrollHeight : 0;
  if (p.kind === 'pdf') layoutPdf(p);
  else p.doc.style.setProperty('--z', state.zoom);
  recalc(p);
  p.expect = f * p.root.scrollHeight;
  p.root.scrollTop = p.expect;
}

export function setZoom(z) {
  state.zoom = Math.round(Math.max(0.5, Math.min(2.5, z)) * 10) / 10;
  $('#zv').textContent = Math.round(state.zoom * 100) + ' %';
  panes.forEach(relayout);
}
