// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $ } from './util.js';
import { GUIDE, LET, MAXP, MINP } from './config.js';
import { state, panes } from './state.js';
import { recalc, rebase, sync } from './sync.js';
import { changed, refresh } from './anchors.js';
import { updMeta, teardown, winOf } from './pane-utils.js';
import { layoutPdf, observePages } from './load-pdf.js';
import { listCm, openDrawer, goCm, editCm, delCm, copyCm } from './comments.js';
import { toggleEdit } from './load-html.js';
import { placeFiles, pick, dropped } from './files.js';
import { saveFile } from './export.js';
import { loadSamples } from './samples.js';
import { openRecent } from './recent.js';
import { xrefClick } from './xref.js';
import { popOut, dock } from './popout.js';
import { bindPaneSearch } from './search.js';

// Los observadores pertenecen a una ventana. Al mover el panel a otra hay que crearlos de nuevo.
export function watch(p) {
  (p.obs || []).forEach((o) => o.disconnect());
  const W = winOf(p);
  p.obs = [
    new W.ResizeObserver(() => recalc(p)),
    new W.ResizeObserver(() => {
      const w = p.root.clientWidth;
      if (Math.abs(w - p.w) > 2) {
        p.w = w;
        relayout(p);
      }
    }),
  ];
  p.obs[0].observe(p.doc);
  p.obs[1].observe(p.root);
  if (p.kind === 'pdf') observePages(p);
}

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
    xr: [],
    sync: true,
    zoom: state.zoom,
    fr: 1,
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
        p.raf = winOf(p).requestAnimationFrame(() => {
          p.raf = 0;
          sync(p);
        });
    },
    { passive: true },
  );
  bindPinch(p);
  watch(p);
  bindPaneSearch(p);
  bindSplit(p);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'),
      mk = e.target.closest('mark.cm,.cmr');
    if (mk && !p.edit) {
      openDrawer(p, mk.dataset.c);
      return;
    }
    if (!b) {
      if (!p.edit) xrefClick(p, e);
      return;
    }
    if (b.tagName === 'SELECT') return;
    const a = b.dataset.act;
    if (a === 'open' || a === 'open2') pick(p);
    else if (a === 'sample') loadSamples();
    else if (a === 'recent') openRecent(b.dataset.id, p);
    else if (a === 'close') closePane(p);
    else if (a === 'left') movePane(p, -1);
    else if (a === 'right') movePane(p, 1);
    else if (a === 'pop') (p.pop ? dock : popOut)(p);
    else if (a === 'zout') setPaneZoom(p, p.zoom - 0.1);
    else if (a === 'zin') setPaneZoom(p, p.zoom + 0.1);
    else if (a === 'z0') setPaneZoom(p, state.zoom);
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
    dropped(e.dataTransfer).then((items) => placeFiles(items, p));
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

// Cierra un documento. Siempre quedan a la vista al menos MINP huecos, aunque estén vacíos.
export function closePane(p) {
  if (p.pop) {
    const w = p.pop;
    p.pop = null;
    w.close();
  }
  (p.obs || []).forEach((o) => o.disconnect());
  teardown(p);
  p.el.remove();
  panes.splice(panes.indexOf(p), 1);
  while (panes.length < MINP) addPane();
  relabel();
  changed();
}

// Coloca en la ventana principal, en su orden, los paneles que no están en otra ventana.
export function arrange() {
  const main = $('#main');
  for (const p of panes) if (!p.pop) main.appendChild(p.el);
}

// Mueve un panel una posición. El que queda primero (A) pasa a ser la referencia.
export function movePane(p, dir) {
  const i = panes.indexOf(p),
    j = i + dir;
  if (j < 0 || j >= panes.length) return;
  const tops = new Map(panes.map((q) => [q, q.root.scrollTop]));
  panes.splice(i, 1);
  panes.splice(j, 0, p);
  arrange();
  for (const q of panes) {
    q.expect = tops.get(q);
    q.root.scrollTop = tops.get(q);
  }
  relabel();
  changed();
}

export function relabel() {
  panes.forEach((p, i) => {
    $('.tag', p.el).textContent = LET[i];
    $('[data-act=left]', p.el).disabled = i === 0;
    $('[data-act=right]', p.el).disabled = i === panes.length - 1;
  });
  cols();
  showZoom();
  $('#add').disabled = panes.length >= MAXP && panes.every((p) => p.kind || p.busy);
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

// Reparto del ancho entre los paneles de la ventana principal. Cada uno tiene un peso (fr):
// con todos a 1 se reparten por igual. Son proporciones, así que siguen al tamaño de la ventana.
function cols() {
  const d = panes.filter((p) => !p.pop),
    main = $('#main');
  main.style.setProperty('--n', Math.max(1, d.length));
  main.style.setProperty('--cols', d.map((p) => `minmax(0, ${p.fr}fr)`).join(' '));
  d.forEach((p, i) => ($('.split', p.el).hidden = i === 0));
}

// Separador en el borde izquierdo de cada panel (menos el primero). Al arrastrarlo se reparte
// el ancho entre ese panel y el anterior; los demás no cambian. Doble clic: todos por igual.
function bindSplit(p) {
  const s = $('.split', p.el);
  const pair = () => {
    const d = panes.filter((q) => !q.pop),
      i = d.indexOf(p);
    return i > 0 ? [d[i - 1], p] : null;
  };
  const width = (q) => q.el.getBoundingClientRect().width;
  // Da al panel izquierdo el ancho pedido, sin dejar a ninguno de los dos por debajo de un mínimo.
  const share = (L, R, wL, total) => {
    const min = Math.min(160, total / 4),
      sum = L.fr + R.fr,
      w = Math.max(min, Math.min(total - min, wL));
    L.fr = (sum * w) / total;
    R.fr = sum - L.fr;
    cols();
  };
  s.addEventListener('pointerdown', (e) => {
    const pr = pair();
    if (!pr || e.button) return;
    e.preventDefault();
    const [L, R] = pr,
      wL = width(L),
      total = wL + width(R),
      x0 = e.clientX,
      root = s.ownerDocument.documentElement;
    const move = (ev) => share(L, R, wL + ev.clientX - x0, total);
    const end = () => {
      s.removeEventListener('pointermove', move);
      s.removeEventListener('pointerup', end);
      s.removeEventListener('pointercancel', end);
      root.classList.remove('resizing');
    };
    // Con la captura, el separador sigue recibiendo el movimiento aunque el cursor se salga de él.
    s.setPointerCapture(e.pointerId);
    root.classList.add('resizing');
    s.addEventListener('pointermove', move);
    s.addEventListener('pointerup', end);
    s.addEventListener('pointercancel', end);
  });
  s.addEventListener('dblclick', () => {
    panes.forEach((q) => (q.fr = 1));
    cols();
  });
  s.addEventListener('keydown', (e) => {
    const pr = pair();
    if (!pr || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const wL = width(pr[0]);
    share(pr[0], pr[1], wL + (e.key === 'ArrowLeft' ? -24 : 24), wL + width(pr[1]));
  });
}

export function relayout(p) {
  const f = p.root.scrollHeight ? p.root.scrollTop / p.root.scrollHeight : 0;
  if (p.kind === 'pdf') layoutPdf(p);
  else p.doc.style.setProperty('--z', p.zoom);
  recalc(p);
  p.expect = f * p.root.scrollHeight;
  p.root.scrollTop = p.expect;
}

// Cada panel tiene su propio zoom (p.zoom). El de la cabecera (state.zoom) es el general:
// mueve todos el mismo paso, de modo que se conserva la diferencia entre ellos, y es el valor
// con el que nacen los paneles nuevos y al que vuelve un panel al pulsar su porcentaje.
// d = 10 redondea a décimas (botones); d = 100, a centésimas (gesto del trackpad).
const clampZ = (z, d = 10) => Math.round(Math.max(0.5, Math.min(2.5, z)) * d) / d;
const pct = (z) => Math.round(z * 100) + ' %';

function showZoom() {
  $('#zv').textContent = pct(state.zoom);
  for (const p of panes) $('[data-act=z0]', p.el).textContent = pct(p.zoom);
}

export function setZoom(z) {
  const d = clampZ(z) - state.zoom;
  state.zoom = clampZ(z);
  for (const p of panes) {
    p.zoom = clampZ(p.zoom + d);
    relayout(p);
  }
  showZoom();
}

export function setPaneZoom(p, z, d = 10) {
  z = clampZ(z, d);
  if (z === p.zoom) return;
  p.zoom = z;
  relayout(p);
  showZoom();
}

// Zoom de un solo documento con el gesto de pellizco del trackpad (o Ctrl + rueda del ratón).
// Chrome, Edge y Firefox entregan el pellizco como una rueda con Ctrl; Safari, como eventos
// «gesture» propios. En ambos casos se anula el zoom de página del navegador.
function bindPinch(p) {
  let goal = 0, // valor sin redondear mientras dura el gesto
    base = 1,
    raf = 0,
    t = 0;
  const apply = (z) => {
    const W = winOf(p);
    goal = Math.max(0.5, Math.min(2.5, z));
    // Como mucho un redibujado por fotograma, aunque lleguen muchos eventos.
    if (!raf)
      raf = W.requestAnimationFrame(() => {
        raf = 0;
        setPaneZoom(p, goal, 100);
      });
    // Al terminar: un PDF puede haberse quedado dibujado a un tamaño intermedio.
    W.clearTimeout(t);
    t = W.setTimeout(() => {
      goal = 0;
      if (p.kind === 'pdf') relayout(p);
    }, 250);
  };
  p.root.addEventListener(
    'wheel',
    (e) => {
      state.alt = e.altKey;
      if (!e.ctrlKey) return;
      e.preventDefault();
      // Un pellizco da pasos pequeños; una rueda de ratón, de 100 en 100: se limita cada paso.
      const dy = Math.max(-30, Math.min(30, e.deltaY));
      apply((goal || p.zoom) * Math.exp(-dy * 0.01));
    },
    { passive: false },
  );
  p.root.addEventListener('gesturestart', (e) => {
    e.preventDefault();
    base = p.zoom;
  });
  p.root.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    apply(base * e.scale);
  });
  p.root.addEventListener('gestureend', (e) => e.preventDefault());
}
