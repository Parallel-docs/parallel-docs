// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import mammoth from 'mammoth/mammoth.browser.min.js';

import { $ } from './util.js';
import { state } from './state.js';
import { scan, changed } from './anchors.js';
import { updMeta, teardown } from './pane-utils.js';
import { loadPdf } from './load-pdf.js';
import { loadCm } from './comments.js';
import { setHtml, txt2html } from './load-html.js';

export async function openFile(p, file) {
  const ext = file.name.split('.').pop().toLowerCase();
  p.fname = file.name;
  p.fkey = file.name + ':' + file.size;
  $('.fn', p.el).textContent = file.name;
  $('.fn', p.el).title = file.name;
  p.doc.style.width = '';
  p.doc.innerHTML = '<p class="msg">Cargando…</p>';
  p.metaBase = '';
  p.sum = '';
  p.dirty = false;
  updMeta(p);
  try {
    if (ext === 'pdf') {
      const buf = await file.arrayBuffer();
      p.bytes = buf.slice(0);
      await loadPdf(p, buf);
    } else if (ext === 'docx') {
      const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      setHtml(p, r.value, 'Word');
    } else if (ext === 'txt' || ext === 'md') setHtml(p, txt2html(await file.text(), ext === 'md'), 'Texto');
    else if (ext === 'doc')
      throw new Error(
        'El formato .doc antiguo no se puede leer aquí. Ábrelo en Word y guárdalo como .docx o PDF.',
      );
    else throw new Error('Formato no admitido. Usa PDF, Word (.docx), .txt o .md.');
    p.root.scrollTop = 0;
    loadCm(p);
    scan(p);
  } catch (e) {
    teardown(p);
    p.kind = null;
    p.lines = [];
    p.toks = [];
    p.anchors = [];
    p.heads = [];
    p.comments = [];
    p.doc.innerHTML = '<p class="msg err"></p>';
    p.doc.firstChild.textContent = e.message || 'No se pudo abrir el archivo.';
  }
  $('[data-act=edit]', p.el).hidden = p.kind !== 'html';
  $('[data-act=save]', p.el).hidden = !p.kind;
  updMeta(p);
  changed();
}

export function initFiles() {
  $('#file').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f && state.target) openFile(state.target, f);
  });
}
