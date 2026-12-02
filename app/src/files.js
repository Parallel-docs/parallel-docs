// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import mammoth from 'mammoth/mammoth.browser.min.js';

import { $, toast } from './util.js';
import { MAXP } from './config.js';
import { state, panes } from './state.js';
import { addPane, relabel } from './panes.js';
import { remember } from './recent.js';
import { scan, changed } from './anchors.js';
import { updMeta, teardown, winOf } from './pane-utils.js';
import { loadPdf } from './load-pdf.js';
import { loadCm } from './comments.js';
import { setHtml, txt2html } from './load-html.js';

export async function openFile(p, file, handle) {
  p.busy = true;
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
    if (handle) remember(file, handle);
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
  p.busy = false;
  updMeta(p);
  relabel();
  changed();
}

// Reparte uno o varios archivos: el primero en el panel indicado (si lo hay), los demás en los
// huecos vacíos y, si no quedan, en paneles nuevos hasta el máximo.
// Cada elemento es un File o un par { file, handle }; el handle permite reabrirlo desde «Recientes».
export function placeFiles(items, target) {
  items = [...items].map((x) => (x && x.file ? x : { file: x, handle: null }));
  if (!items.length) return;
  const slots = target ? [target] : [];
  for (const p of panes) if (p !== target && !p.kind && !p.busy) slots.push(p);
  let left = 0;
  items.forEach((it, i) => {
    const p = slots[i] || addPane();
    if (p) openFile(p, it.file, it.handle);
    else left++;
  });
  if (left) toast(`Caben ${MAXP} documentos como máximo: ${left} no se ${left > 1 ? 'han' : 'ha'} abierto.`);
}

// Archivos soltados sobre un panel. En Chrome y Edge se obtiene además su handle.
export async function dropped(dt) {
  const files = [...dt.files];
  const hs = [...dt.items]
    .filter((i) => i.kind === 'file')
    .map((i) => (i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : null));
  const handles = await Promise.all(hs);
  return files.map((file, i) => ({
    file,
    handle: handles[i] && handles[i].kind === 'file' ? handles[i] : null,
  }));
}

const TIPOS_ARCHIVO = [
  {
    description: 'Documentos',
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'text/markdown': ['.md'],
    },
  },
];

// Abre el selector de archivos del sistema, con selección múltiple.
// En Chrome y Edge se usa el selector que devuelve handles; en el resto, el campo de archivo clásico.
export async function pick(target) {
  const W = target ? winOf(target) : window;
  if (W.showOpenFilePicker) {
    try {
      const hs = await W.showOpenFilePicker({ multiple: true, types: TIPOS_ARCHIVO });
      placeFiles(
        await Promise.all(hs.map(async (handle) => ({ file: await handle.getFile(), handle }))),
        target,
      );
    } catch (e) {
      if (e.name !== 'AbortError') toast('No se pudo abrir el selector de archivos.');
    }
    return;
  }
  state.target = target || null;
  const inp = W.document.querySelector('#file');
  inp.value = '';
  inp.click();
}

// Atiende el campo de archivo de una ventana (la principal o una secundaria).
export function initFiles(doc = document) {
  $('#file', doc).addEventListener('change', (e) => {
    placeFiles(e.target.files, state.target && panes.includes(state.target) ? state.target : null);
    state.target = null;
  });
}
