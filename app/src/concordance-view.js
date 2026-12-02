// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Ventana con la tabla de correspondencias: A frente a otro documento.
import { $, esc, toast } from './util.js';
import { GUIDE, LET } from './config.js';
import { state, panes } from './state.js';
import { mapY, setTop, rebase, links } from './sync.js';
import { changed } from './anchors.js';
import {
  buildConcordance,
  buildTrace,
  summary,
  traceSummary,
  TIPOS,
  ESTADOS,
  ESTADOS_ELEGIBLES,
} from './concordance.js';
import { exportConcordance, exportTrace, download } from './export.js';
import { addLink, removeLink, setStatus, autoOn, setAuto, exportRel, importRel } from './links.js';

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

// Documento con el que se compara A: el elegido en la cabecera o, si no vale, el primero con contenido.
const compared = () =>
  panes[state.cmpWith] && panes[state.cmpWith].kind
    ? panes[state.cmpWith]
    : panes.find((p, i) => i > 0 && p.kind);

// Artículo que está en la línea de lectura de un panel.
function current(p) {
  const y = p.root.scrollTop + p.root.clientHeight * GUIDE + 2;
  let cur = null;
  for (const a of p.anchors) {
    if (a.y > y) break;
    cur = a;
  }
  return cur;
}

// Botón de la cabecera: enlaza (o desenlaza) los artículos que están en la línea de lectura.
function linkCurrent() {
  const A = panes[0],
    X = compared();
  if (!A || !A.kind || !X) return toast('Abre al menos dos documentos para enlazar artículos.');
  const a = current(A),
    x = current(X),
    L = LET[panes.indexOf(X)];
  if (!a || !x) return toast('Coloca un artículo en la línea de lectura de cada documento.');
  const was = links(A, X).some((q) => q[0] === a && q[1] === x);
  if (!(was ? removeLink : addLink)(A, a, X, x))
    return toast('No se pueden enlazar: los dos paneles tienen el mismo archivo.');
  changed();
  toast(`${was ? 'Enlace quitado' : 'Enlazado'}: A «${a.label}» ↔ ${L} «${x.label}»`);
}

function openConcordance() {
  const A = panes[0],
    others = panes.filter((p, i) => i > 0 && p.kind);
  if (!A || !A.kind || !others.length) {
    toast('Abre al menos dos documentos para ver la tabla de correspondencias.');
    return;
  }
  let X = compared() || others[0];
  let model = null,
    only = false,
    view = 'cambios';
  const letter = (p) => LET[panes.indexOf(p)];
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Tabla de correspondencias">
    <div class="sh">
      <h2>Tabla de correspondencias</h2>
      <div class="seg2" role="group" aria-label="Tipo de tabla">
        <button data-view="cambios" aria-pressed="true" title="Qué ha cambiado entre dos versiones de una norma">Cambios</button>
        <button data-view="traza" aria-pressed="false" title="Dónde recoge una norma cada punto de otra">Trazabilidad</button>
      </div>
      <label class="shf">A frente a <select data-x>${others
        .map(
          (p) =>
            `<option value="${p.id}"${p === X ? ' selected' : ''}>${letter(p)} · ${esc(p.fname)}</option>`,
        )
        .join('')}</select></label>
      <label class="shf"><input type="checkbox" data-only> <span data-onlyt>Solo cambios</span></label>
      <label class="shf" data-autol hidden title="Si se desactiva, solo cuentan los enlaces hechos a mano. Útil cuando las dos normas numeran de forma distinta."><input type="checkbox" data-auto> Enlaces automáticos</label>
      <span class="sum"></span>
      <button class="ib" data-rel="save" hidden title="Guarda en un archivo los enlaces, estados y notas de esta pareja de documentos">Guardar enlaces</button>
      <button class="ib" data-rel="load" hidden title="Recupera enlaces guardados en un archivo">Cargar enlaces</button>
      <button class="ib" data-export="xlsx">Excel</button>
      <button class="ib" data-export="docx">Word</button>
      <button class="ib" data-close aria-label="Cerrar">×</button>
    </div>
    <div class="st"></div>
  </div>`;
  const hidden = (r) =>
    only && (view === 'cambios' ? r.type === 'igual' : r.estado === 'recogido' || r.estado === 'noAplica');
  const shown = () => model.rows.filter((r) => !hidden(r));

  const renderCambios = () => {
    $('.sum', m).textContent = summary(model.counts);
    $('.st', m).innerHTML = `<table>
      <thead><tr><th>Tipo</th><th>A · ${esc(A.fname)}</th><th>${letter(X)} · ${esc(X.fname)}</th><th></th></tr></thead>
      <tbody>${
        shown()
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
  const side = (o) =>
    `<b class="hd">${esc(o.label)}</b>${esc(
      o.words
        .slice(o.head)
        .map((x) => x.w)
        .join(' '),
    )}`;
  const renderTraza = () => {
    $('.sum', m).textContent = traceSummary(model.counts);
    $('.st', m).innerHTML = `<table class="tz">
      <thead><tr><th>Estado</th><th>Origen: A · ${esc(A.fname)}</th><th>Destino: ${letter(X)} · ${esc(X.fname)}</th><th>Nota</th><th></th></tr></thead>
      <tbody>${
        shown()
          .map((r) => {
            const i = model.rows.indexOf(r);
            const estado = r.a
              ? `<select data-st class="es es-${r.estado}" aria-label="Estado">${ESTADOS_ELEGIBLES.map(
                  (e) => `<option value="${e}"${e === r.estado ? ' selected' : ''}>${ESTADOS[e]}</option>`,
                ).join('')}</select>`
              : `<span class="tp es-sinOrigen">${ESTADOS.sinOrigen}</span>`;
            const targets = r.targets
              .map(
                (t, j) =>
                  `<div class="tg"><div class="tx">${side(t)}</div>${
                    r.a
                      ? `<span class="org ${t.manual ? 'man' : ''}">${t.manual ? 'Manual' : 'Automático'}</span><button class="ib" data-un="${j}" title="Quitar este enlace" aria-label="Quitar enlace con ${esc(t.label)}">×</button>`
                      : ''
                  }</div>`,
              )
              .join('');
            return `<tr data-i="${i}">
        <td>${estado}</td>
        <td>${r.a ? `<div class="tx">${side(r)}</div>` : ''}</td>
        <td>${targets}<button class="ib" data-add title="${r.a ? 'Añadir un artículo del destino que recoge este punto' : 'Indicar de qué punto del origen procede'}">+ Enlazar…</button></td>
        <td>${r.a ? `<input data-note value="${esc(r.nota)}" placeholder="Nota" aria-label="Nota">` : ''}</td>
        <td><button class="ib" data-go title="Ir a este punto en los documentos">Ir</button></td></tr>`;
          })
          .join('') || '<tr><td colspan="5" class="empty">No queda nada pendiente.</td></tr>'
      }</tbody></table>`;
  };
  const render = () => (view === 'cambios' ? renderCambios : renderTraza)();
  const rebuild = () => {
    model = (view === 'cambios' ? buildConcordance : buildTrace)(A, X);
    $('[data-auto]', m).checked = autoOn(A, X);
    render();
  };
  // Tras cambiar un enlace se recalculan la sincronización y las diferencias, y se rehace la tabla
  // conservando la posición.
  const relinked = () => {
    const top = $('.st', m).scrollTop;
    changed();
    rebuild();
    $('.st', m).scrollTop = top;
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
    const v = t.closest('[data-view]')?.dataset.view;
    if (v) {
      view = v;
      m.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v));
      $('h2', m).textContent = v === 'cambios' ? 'Tabla de correspondencias' : 'Tabla de trazabilidad';
      $('[data-onlyt]', m).textContent = v === 'cambios' ? 'Solo cambios' : 'Solo pendientes';
      for (const x of m.querySelectorAll('[data-autol],[data-rel]')) x.hidden = v === 'cambios';
      return rebuild();
    }
    const kind = t.closest('[data-export]')?.dataset.export;
    if (kind) {
      try {
        const fn = view === 'cambios' ? exportConcordance : exportTrace;
        toast('Guardado: ' + (await fn(kind, { ...model, rows: shown() }, A, X, letter(X))));
      } catch (err) {
        toast((err && err.message) || 'No se pudo guardar.');
      }
      return;
    }
    const rel = t.closest('[data-rel]')?.dataset.rel;
    if (rel === 'save') {
      const base = (p) => (p.fname || 'documento').replace(/\.[^.]+$/, '');
      const name = `Enlaces - ${base(A)} - ${base(X)}.json`;
      download(new Blob([JSON.stringify(exportRel(A, X), null, 2)], { type: 'application/json' }), name);
      return toast('Guardado: ' + name);
    }
    if (rel === 'load') {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
      inp.dataset.relfile = '';
      inp.hidden = true;
      inp.addEventListener('change', async () => {
        let ok;
        try {
          ok = importRel(A, X, JSON.parse(await inp.files[0].text()));
        } catch (err) {
          ok = false;
        }
        inp.remove();
        if (ok) relinked();
        toast(ok ? 'Enlaces cargados.' : 'El archivo no es un archivo de enlaces de esta aplicación.');
      });
      m.appendChild(inp);
      return inp.click();
    }
    const tr = t.closest('tr[data-i]'),
      row = tr && model.rows[+tr.dataset.i];
    if (!row) return;
    if (t.closest('[data-go]')) {
      close();
      return goToRow(A, X, view === 'cambios' ? row : { a: row.a, x: row.targets[0] && row.targets[0].x });
    }
    const un = t.closest('[data-un]');
    if (un) {
      removeLink(A, row.a, X, row.targets[+un.dataset.un].x);
      return relinked();
    }
    const add = t.closest('[data-add]');
    if (add) {
      // La lista se crea al pulsar, no para cada fila: en normas largas serían miles de opciones.
      const list = row.a ? X.anchors : A.anchors;
      const sel = document.createElement('select');
      sel.dataset.pick = '';
      sel.innerHTML =
        `<option value="">${row.a ? 'Artículo del destino…' : 'Punto del origen…'}</option>` +
        list.map((a) => `<option value="${a.i}">${esc(a.label)}</option>`).join('');
      add.replaceWith(sel);
      sel.focus();
    }
  });
  m.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-x]')) {
      X = panes.find((p) => p.id === +t.value) || X;
      return rebuild();
    }
    if (t.matches('[data-only]')) {
      only = t.checked;
      return render();
    }
    if (t.matches('[data-auto]')) {
      setAuto(A, X, t.checked);
      return relinked();
    }
    const tr = t.closest('tr[data-i]'),
      row = tr && model.rows[+tr.dataset.i];
    if (!row) return;
    if (t.matches('[data-pick]') && t.value !== '') {
      if (row.a) addLink(A, row.a, X, X.anchors[+t.value]);
      else addLink(A, A.anchors[+t.value], X, row.targets[0].x);
      return relinked();
    }
    if (t.matches('[data-st]')) {
      // Si se elige el estado que ya saldría solo, no se guarda nada.
      setStatus(A, X, row.a, { e: t.value === row.auto ? '' : t.value });
      return relinked();
    }
    if (t.matches('[data-note]')) {
      row.nota = t.value.trim();
      setStatus(A, X, row.a, { n: row.nota });
    }
  });
  addEventListener('keydown', onKey);
  document.body.appendChild(m);
  rebuild();
  $('[data-close]', m).focus();
}

export function initConcordance() {
  $('#table').addEventListener('click', openConcordance);
  $('#linkart').addEventListener('click', linkCurrent);
}
