// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

import { state } from './state.js';
import { schedPaint } from './diff.js';
import { updMeta, teardown, winOf } from './pane-utils.js';
import { drawMarks } from './comments.js';

export async function loadPdf(p, buf) {
  const pdf = await pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
  teardown(p);
  p.pdf = pdf;
  p.kind = 'pdf';
  p.doc.innerHTML = '';
  p.lines = [];
  p.toks = [];
  p.chg = new Set(); // las diferencias apuntaban a palabras del documento anterior
  p.anchors = [];
  p.heads = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n),
      vp = page.getViewport({ scale: 1 }),
      div = document.createElement('div');
    div.className = 'page';
    div.dataset.n = n;
    p.doc.appendChild(div);
    p.pages.push({ page, w: vp.width, h: vp.height, div, rw: 0, busy: false, tl: null, tc: null });
  }
  p.vis = new Set();
  layoutPdf(p);
  observePages(p);
  p.metaBase = `PDF · ${pdf.numPages} pág. · leyendo texto…`;
  updMeta(p);
  const hs = [];
  for (const [pi, pg] of p.pages.entries()) {
    const tc = await pg.page.getTextContent();
    pg.tc = tc;
    const rows = [];
    let k = -1;
    for (const t of tc.items) {
      if (t.str === undefined) continue;
      k++;
      if (!t.str.trim()) continue;
      const y = t.transform[5],
        h = Math.hypot(t.transform[2], t.transform[3]) || t.height || 0;
      let r = rows.find((r) => Math.abs(r.y - y) < 2.5);
      if (!r) {
        r = { y, h: 0, parts: [] };
        rows.push(r);
      }
      r.h = Math.max(r.h, h);
      r.parts.push({ x: t.transform[4], s: t.str, k });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      const tok = p.toks.length;
      for (const part of r.parts)
        for (const m of part.s.matchAll(/\S+/g))
          p.toks.push({ w: m[0], pg: pi, k: part.k, s: m.index, e: m.index + m[0].length });
      if (p.toks.length > tok) p.toks[p.toks.length - 1].eol = true;
      const text = r.parts
        .map((x) => x.s)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      p.lines.push({ text, el: pg.div, frac: Math.max(0, 1 - (r.y + r.h * 1.1) / pg.h), tok, h: r.h });
      hs.push(r.h);
    }
  }
  for (let i = 0; i < p.toks.length - 1; i++) {
    const t = p.toks[i],
      n = p.toks[i + 1];
    if (t.eol && /[a-záéíóúñ]-$/.test(t.w) && /^[a-záéíóúñ]/.test(n.w)) {
      t.w = t.w.slice(0, -1) + n.w;
      n.w = '';
      t.join = i + 1;
    }
  }
  hs.sort((a, b) => a - b);
  p.med = hs[hs.length >> 1] || 0;
  p.metaBase = `PDF · ${pdf.numPages} pág.`;
  for (const pg of p.vis) {
    pg.rw = 0;
    draw(p, pg);
  }
}

// Dibuja solo las páginas cercanas a la zona visible. El observador es de la ventana del panel.
export function observePages(p) {
  p.io && p.io.disconnect();
  p.vis = new Set();
  p.io = new (winOf(p).IntersectionObserver)(
    (es) => {
      for (const e of es) {
        const pg = p.pages[e.target.dataset.n - 1];
        if (!pg) continue;
        if (e.isIntersecting) {
          p.vis.add(pg);
          draw(p, pg);
        } else {
          p.vis.delete(pg);
          pg.div.replaceChildren();
          pg.rw = 0;
          pg.tl = null;
        }
      }
    },
    { root: p.root, rootMargin: '1200px 0px' },
  );
  p.pages.forEach((pg) => p.io.observe(pg.div));
}

export function layoutPdf(p) {
  const W = Math.max(200, (p.root.clientWidth - 28) * state.zoom);
  p.doc.style.width = W + 24 + 'px';
  for (const pg of p.pages) {
    pg.div.style.width = W + 'px';
    pg.div.style.height = (W * pg.h) / pg.w + 'px';
  }
  for (const pg of p.vis || []) draw(p, pg);
}

export async function draw(p, pg) {
  const W = parseFloat(pg.div.style.width);
  if (pg.busy || Math.abs(pg.rw - W) < 1) return;
  pg.busy = true;
  const dpr = Math.min(2, winOf(p).devicePixelRatio || 1),
    vp = pg.page.getViewport({ scale: (W / pg.w) * dpr }),
    c = document.createElement('canvas');
  c.width = vp.width | 0;
  c.height = vp.height | 0;
  try {
    await pg.page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    if (p.vis.has(pg)) {
      const tl = document.createElement('div'),
        v1 = pg.page.getViewport({ scale: W / pg.w }),
        divs = [];
      tl.className = 'textLayer';
      tl.style.setProperty('--scale-factor', v1.scale);
      if (pg.tc)
        await pdfjsLib.renderTextLayer({
          textContentSource: pg.tc,
          container: tl,
          viewport: v1,
          textDivs: divs,
        }).promise;
      pg.div.replaceChildren(c, tl);
      pg.tl = pg.tc ? divs : null;
      pg.rw = W;
      drawMarks(p, pg);
      schedPaint();
    }
  } catch (e) {}
  pg.busy = false;
  if (p.vis.has(pg)) draw(p, pg);
}
