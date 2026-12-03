// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Saca un panel a otra ventana (por ejemplo, para un segundo monitor) y lo devuelve.
// La ventana secundaria carga esta misma página en un modo sin controles; el panel se traslada
// a ella tal cual, de modo que sigue siendo el mismo documento y sigue sincronizado.
import { $, toast } from './util.js';
import { APP_NAME } from './config.js';
import { state, wins } from './state.js';
import { arrange, relabel, watch } from './panes.js';
import { rebase } from './sync.js';
import { schedPaint } from './diff.js';
import { initFiles } from './files.js';
import { initComments } from './comments.js';
import { bindSearch } from './search.js';

export const PANEL_HASH = '#panel';
const waiting = new Map(); // ventana abierta, pendiente de avisar que ha cargado → panel

// Traslada el panel conservando su posición de lectura.
function move(p, place) {
  const top = p.root.scrollTop;
  place();
  watch(p);
  p.expect = top;
  p.root.scrollTop = top;
  $('[data-act=pop]', p.el).setAttribute('aria-pressed', !!p.pop);
  relabel();
  rebase();
  schedPaint();
}

export function popOut(p) {
  if (p.pop) return;
  const w = window.open(
    location.href.split('#')[0] + PANEL_HASH,
    'pd-panel-' + p.id,
    'popup,width=900,height=1000',
  );
  if (!w)
    return toast(
      'El navegador ha bloqueado la ventana nueva. Permite las ventanas emergentes para esta página.',
    );
  waiting.set(w, p);
}

function attach(w) {
  const p = waiting.get(w);
  waiting.delete(w);
  if (!p || p.pop) return;
  p.pop = w;
  wins.add(w);
  w.document.title = (p.fname || 'Documento') + ' · ' + APP_NAME;
  initFiles(w.document);
  initComments(w);
  bindSearch(w);
  w.addEventListener('keydown', (e) => e.key === 'Alt' && (state.alt = true));
  w.addEventListener('keyup', (e) => e.key === 'Alt' && (state.alt = false));
  w.addEventListener('blur', () => (state.alt = false));
  w.addEventListener('pagehide', () => dock(p)); // el usuario cierra la ventana
  move(p, () => w.document.querySelector('#main').appendChild(p.el));
}

// Devuelve el panel a la ventana principal.
export function dock(p) {
  const w = p.pop;
  if (!w) return;
  p.pop = null;
  wins.delete(w);
  move(p, arrange);
  if (!w.closed) w.close();
}

export function initPopout() {
  addEventListener('pd-panel-ready', (e) => attach(e.detail));
  addEventListener('pagehide', () => [...wins].forEach((w) => w.close()));
}

// Lo ejecuta la ventana secundaria al cargar: se queda sin controles y avisa a la principal.
export function startPanelWindow() {
  document.documentElement.classList.add('popout');
  opener.dispatchEvent(new opener.CustomEvent('pd-panel-ready', { detail: window }));
}
