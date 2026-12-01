// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Ventana con la tabla de correspondencias: A frente a otro documento.
import { $, esc, toast } from './util.js';
import { GUIDE, LET } from './config.js';
import { state, panes } from './state.js';
import { mapY, setTop, rebase } from './sync.js';
import { buildConcordance, summary, TIPOS } from './concordance.js';
import { exportConcordance } from './export.js';

// Palabras de una celda, con las que cambian envueltas en una marca.
function spans(ws, cls) {
  let html = '',
    open = false;
  ws.forEach((x, i) => {
    if (x.chg !== open) {
      html += x.chg ? `<span class="${cls}">` : '</span>';
      open = x.chg;
    }
    html += esc(x.w) + (i < ws.length - 1 ? ' ' : '');
  });
  return html + (open ? '</span>' : '');
}

// El encabezado del artículo va en su propia línea, en negrita, y debajo el texto.
function cellHtml(ws, head, cls) {
  return (head ? `<b class="hd">${spans(ws.slice(0, head), cls)}</b>` : '') + spans(ws.slice(head), cls);
}

function goToRow(A, X, row) {
  const at = (p, y) => setTop(p, y - p.root.clientHeight * GUIDE);
  if (row.a) {
    at(A, row.a.y);
    at(X, row.x ? row.x.y : mapY(A, X, row.a.y));
  } else if (row.x) {
    at(X, row.x.y);
    at(A, mapY(X, A, row.x.y));
  }
  rebase();
}

function openConcordance() {
  const A = panes[0],
    others = panes.filter((p, i) => i > 0 && p.kind);
  if (!A || !A.kind || !others.length) {
    toast('Abre al menos dos documentos para ver la tabla de correspondencias.');
    return;
  }
  let X = panes[state.cmpWith] && panes[state.cmpWith].kind ? panes[state.cmpWith] : others[0];
  let model = null,
    onlyChanges = false;
  const letter = (p) => LET[panes.indexOf(p)];

  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Tabla de correspondencias">
    <div class="sh">
      <h2>Tabla de correspondencias</h2>
      <label class="shf">A frente a <select data-x>${others
        .map(
          (p) =>
            `<option value="${p.id}"${p === X ? ' selected' : ''}>${letter(p)} · ${esc(p.fname)}</option>`,
        )
        .join('')}</select></label>
      <label class="shf"><input type="checkbox" data-only> Solo cambios</label>
      <span class="sum"></span>
      <button class="ib" data-export="xlsx">Excel</button>
      <button class="ib" data-export="docx">Word</button>
      <button class="ib" data-close aria-label="Cerrar">×</button>
    </div>
    <div class="st"></div>
  </div>`;

  const render = () => {
    const rows = model.rows.filter((r) => !onlyChanges || r.type !== 'igual');
    $('.sum', m).textContent = summary(model.counts);
    $('.st', m).innerHTML = `<table>
      <thead><tr><th>Tipo</th><th>A · ${esc(A.fname)}</th><th>${letter(X)} · ${esc(X.fname)}</th><th></th></tr></thead>
      <tbody>${
        rows
          .map(
            (r) => `<tr data-i="${model.rows.indexOf(r)}">
        <td><span class="tp tp-${r.type}">${TIPOS[r.type]}</span></td>
        <td><div class="tx">${cellHtml(r.wordsA, r.headA, 'd-del')}</div></td>
        <td><div class="tx">${cellHtml(r.wordsX, r.headX, 'd-ins')}</div></td>
        <td><button class="ib" data-go title="Ir a este punto en los documentos">Ir</button></td></tr>`,
          )
          .join('') || '<tr><td colspan="4" class="empty">No hay cambios entre los dos documentos.</td></tr>'
      }</tbody></table>`;
  };
  const rebuild = () => {
    model = buildConcordance(A, X);
    render();
  };
  const close = () => {
    m.remove();
    removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  m.addEventListener('click', async (e) => {
    const t = e.target;
    if (t === m || t.closest('[data-close]')) return close();
    const kind = t.closest('[data-export]')?.dataset.export;
    if (kind) {
      const rows = model.rows.filter((r) => !onlyChanges || r.type !== 'igual');
      try {
        toast('Guardado: ' + (await exportConcordance(kind, { ...model, rows }, A, X, letter(X))));
      } catch (err) {
        toast((err && err.message) || 'No se pudo guardar.');
      }
      return;
    }
    if (t.closest('[data-go]')) {
      const row = model.rows[+t.closest('tr').dataset.i];
      close();
      goToRow(A, X, row);
    }
  });
  $('[data-x]', m).addEventListener('change', (e) => {
    X = panes.find((p) => p.id === +e.target.value) || X;
    rebuild();
  });
  $('[data-only]', m).addEventListener('change', (e) => {
    onlyChanges = e.target.checked;
    render();
  });
  addEventListener('keydown', onKey);
  document.body.appendChild(m);
  rebuild();
  $('[data-close]', m).focus();
}

export function initConcordance() {
  $('#table').addEventListener('click', openConcordance);
}
