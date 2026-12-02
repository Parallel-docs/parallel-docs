// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, $$, esc, toast } from './util.js';
import { GUIDE } from './config.js';
import { state, panes } from './state.js';
import { refresh } from './anchors.js';
import { reindex } from './load-html.js';

export function drawMarks(p, pg) {
  if (!pg) return;
  $$('.cmr', pg.div).forEach((x) => x.remove());
  const n = p.pages.indexOf(pg);
  for (const c of p.comments)
    if (c.page === n)
      for (const r of c.rects || []) {
        const d = document.createElement('div');
        d.className = 'cmr';
        d.dataset.c = c.id;
        d.style.cssText = `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%`;
        d.title = c.text;
        pg.div.appendChild(d);
      }
}

const store = (p) => 'lmd:' + p.fkey;

export function saveCm(p) {
  try {
    localStorage.setItem(
      store(p),
      JSON.stringify(
        p.comments.map(({ id, text, quote, date, page, rects, off, len }) => ({
          id,
          text,
          quote,
          date,
          page,
          rects,
          off,
          len,
        })),
      ),
    );
  } catch (e) {}
  $('.cnt', p.el).textContent = p.comments.length;
}

export function loadCm(p) {
  let a = [];
  try {
    a = JSON.parse(localStorage.getItem(store(p)) || '[]');
  } catch (e) {}
  p.comments = Array.isArray(a) ? a : [];
  if (p.kind === 'html') {
    for (const c of p.comments) c.ok = restoreHtml(p, c);
    reindex(p);
  } else p.comments.forEach((c) => (c.ok = true));
  $('.cnt', p.el).textContent = p.comments.length;
  listCm(p);
}

export function textNodes(root) {
  const w = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    a = [];
  let n;
  while ((n = w.nextNode())) a.push(n);
  return a;
}

export function textOffset(root, node, off) {
  let t = 0;
  for (const n of textNodes(root)) {
    if (n === node) return t + off;
    t += n.length;
  }
  return t;
}

export function rangeAt(root, off, len) {
  const r = root.ownerDocument.createRange();
  let t = 0,
    s = false;
  for (const n of textNodes(root)) {
    if (!s && off <= t + n.length) {
      r.setStart(n, off - t);
      s = true;
    }
    if (s && off + len <= t + n.length) {
      r.setEnd(n, off + len - t);
      return r;
    }
    t += n.length;
  }
  return null;
}

export function restoreHtml(p, c) {
  const paper = $('.paper', p.doc);
  if (!paper || !c.quote) return false;
  let r = c.off != null ? rangeAt(paper, c.off, c.len) : null;
  if (!r || r.toString() !== c.quote) {
    const i = paper.textContent.indexOf(c.quote);
    if (i < 0) return false;
    r = rangeAt(paper, i, c.quote.length);
    c.off = i;
    c.len = c.quote.length;
  }
  if (!r) return false;
  wrapRange(r, c.id);
  return true;
}

export function wrapRange(r, id) {
  const root =
    r.commonAncestorContainer.nodeType === 3
      ? r.commonAncestorContainer.parentNode
      : r.commonAncestorContainer;
  const ns = textNodes(root).filter((n) => r.intersectsNode(n)),
    sc = r.startContainer,
    so = r.startOffset,
    ec = r.endContainer,
    eo = r.endOffset;
  for (let n of ns) {
    const s = n === sc ? so : 0,
      e = n === ec ? eo : n.length;
    if (s >= e) continue;
    if (e < n.length) n.splitText(e);
    if (s > 0) n = n.splitText(s);
    const m = document.createElement('mark');
    m.className = 'cm';
    m.dataset.c = id;
    n.parentNode.insertBefore(m, n);
    m.appendChild(n);
  }
}

export function unwrap(p, id) {
  $$(`mark.cm[data-c="${id}"]`, p.doc).forEach((m) => {
    const par = m.parentNode;
    while (m.firstChild) par.insertBefore(m.firstChild, m);
    m.remove();
    par.normalize();
  });
}

export function ask(title, init, quote, doc = document) {
  return new Promise((res) => {
    const m = doc.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><h2></h2><q></q><textarea></textarea><div class="row"><button data-x>Cancelar</button><button class="pri" data-ok>Guardar</button></div></div>`;
    $('h2', m).textContent = title;
    const q = $('q', m);
    if (quote) q.textContent = quote;
    else q.remove();
    const ta = $('textarea', m);
    ta.value = init || '';
    doc.body.appendChild(m);
    ta.focus();
    const done = (v) => {
      m.remove();
      res(v);
    };
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.hasAttribute('data-x')) done(null);
      if (e.target.hasAttribute('data-ok')) done(ta.value.trim() || null);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') done(null);
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) done(ta.value.trim() || null);
    });
  });
}

export function createComment(p, r, text) {
  const c = {
    id: 'c' + Date.now().toString(36) + state.uid++,
    text,
    quote: r.toString().replace(/\s+/g, ' ').trim().slice(0, 600),
    date: Date.now(),
    ok: true,
  };
  if (p.kind === 'pdf') {
    const pd = (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer).closest(
      '.page',
    );
    if (!pd) return;
    const R = pd.getBoundingClientRect();
    c.page = +pd.dataset.n - 1;
    c.rects = [...r.getClientRects()]
      .filter((x) => x.width > 1 && x.bottom > R.top && x.top < R.bottom)
      .map((x) =>
        [(x.left - R.left) / R.width, (x.top - R.top) / R.height, x.width / R.width, x.height / R.height].map(
          (v) => +v.toFixed(5),
        ),
      );
    p.comments.push(c);
    drawMarks(p, p.pages[c.page]);
  } else {
    const paper = $('.paper', p.doc);
    c.quote = r.toString();
    c.off = textOffset(paper, r.startContainer, r.startOffset);
    c.len = c.quote.length;
    wrapRange(r, c.id);
    p.comments.push(c);
    refresh(p);
  }
  saveCm(p);
  listCm(p);
}

export function cmY(p, c) {
  if (p.kind === 'pdf') {
    const pg = p.pages[c.page];
    if (!pg) return null;
    const R = p.root.getBoundingClientRect(),
      r = pg.div.getBoundingClientRect();
    return r.top - R.top + p.root.scrollTop + (c.rects?.[0]?.[1] || 0) * r.height;
  }
  const m = $(`mark.cm[data-c="${c.id}"]`, p.doc);
  if (!m) return null;
  return m.getBoundingClientRect().top - p.root.getBoundingClientRect().top + p.root.scrollTop;
}

export function listCm(p) {
  const ol = $('.cl', p.el);
  const arr = p.comments
    .map((c) => [c, cmY(p, c) ?? 1e9])
    .sort((a, b) => a[1] - b[1])
    .map((x) => x[0]);
  ol.innerHTML = arr.length
    ? arr
        .map(
          (
            c,
          ) => `<li data-id="${esc(c.id)}"><q>${esc(c.quote)}</q><div class="t">${esc(c.text)}</div>${c.ok ? '' : '<div class="lost">No se encontró el texto original en esta versión.</div>'}
    <div class="row"><button class="ib" data-act="go" data-c="${esc(c.id)}">Ir</button><button class="ib" data-act="ed" data-c="${esc(c.id)}">Editar</button><button class="ib" data-act="del" data-c="${esc(c.id)}">Borrar</button></div></li>`,
        )
        .join('')
    : '<li class="empty">Aún no hay comentarios. Selecciona texto en el documento y pulsa «Comentar».</li>';
}

export function openDrawer(p, id) {
  const d = $('.drawer', p.el);
  d.hidden = false;
  listCm(p);
  const li = $(`li[data-id="${id}"]`, d);
  if (li) {
    li.classList.add('flash');
    li.scrollIntoView({ block: 'nearest' });
    setTimeout(() => li.classList.remove('flash'), 1500);
  }
}

export function goCm(p, c) {
  const y = cmY(p, c);
  if (y != null) p.root.scrollTop = y - p.root.clientHeight * GUIDE;
}

export async function editCm(p, id) {
  const c = p.comments.find((c) => c.id === id);
  if (!c) return;
  const t = await ask('Editar comentario', c.text, c.quote, p.el.ownerDocument);
  if (t) {
    c.text = t;
    saveCm(p);
    listCm(p);
    if (p.kind === 'pdf') drawMarks(p, p.pages[c.page]);
  }
}

export function delCm(p, id) {
  const c = p.comments.find((c) => c.id === id);
  if (!c) return;
  p.comments = p.comments.filter((x) => x !== c);
  if (p.kind === 'pdf') drawMarks(p, p.pages[c.page]);
  else {
    unwrap(p, id);
    refresh(p);
  }
  saveCm(p);
  listCm(p);
}

export async function copyCm(p) {
  const txt =
    `Comentarios · ${p.fname || 'documento'}\n\n` +
    p.comments
      .map((c, i) => `${i + 1}. «${c.quote}»${c.page != null ? ` (pág. ${c.page + 1})` : ''}\n   ${c.text}`)
      .join('\n\n');
  try {
    await navigator.clipboard.writeText(txt);
    toast('Comentarios copiados al portapapeles.');
  } catch (e) {
    toast('No se pudo copiar.');
  }
}

// Botón «Comentar» que aparece junto al texto seleccionado. Cada ventana tiene el suyo.
export function initComments(W = window) {
  const D = W.document,
    fab = $('#fab', D);
  let selR = null,
    selP = null,
    sT = 0;
  const checkSel = () => {
    const s = W.getSelection();
    if (!s.rangeCount || s.isCollapsed) {
      fab.hidden = true;
      return;
    }
    const r = s.getRangeAt(0),
      p = panes.find((p) => p.kind && p.doc.contains(r.commonAncestorContainer));
    const sp = r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer;
    if (!p || !r.toString().trim() || (p.kind === 'pdf' && !sp.closest('.textLayer'))) {
      fab.hidden = true;
      return;
    }
    selR = r.cloneRange();
    selP = p;
    const b = r.getBoundingClientRect();
    fab.style.left = Math.min(W.innerWidth - 130, Math.max(8, b.left)) + 'px';
    fab.style.top = Math.min(W.innerHeight - 50, b.bottom + 8) + 'px';
    fab.hidden = false;
  };
  D.addEventListener('selectionchange', () => {
    clearTimeout(sT);
    sT = setTimeout(checkSel, 150);
  });
  fab.addEventListener('mousedown', (e) => e.preventDefault());
  fab.addEventListener('click', async () => {
    fab.hidden = true;
    const r = selR,
      p = selP;
    if (!r || !p) return;
    const t = await ask('Nuevo comentario', '', r.toString().slice(0, 300), D);
    if (t) createComment(p, r, t);
    W.getSelection().removeAllRanges();
  });
}
