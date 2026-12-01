// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, $$ } from './util.js';
import { state, panes } from './state.js';
import { addPane, setZoom } from './panes.js';
import { rebase, sync } from './sync.js';
import { scan, changed } from './anchors.js';
import { runDiff, paint } from './diff.js';

export function applyCustom() {
  const s = $('#custom').value.trim();
  if (!s) {
    state.custom = null;
    return;
  }
  try {
    state.custom = new RegExp(s);
    $('#custom').style.borderColor = '';
    panes.forEach(scan);
    changed();
  } catch (e) {
    $('#custom').style.borderColor = '#e0115f';
  }
}

export function initControls() {
  $$('.seg button').forEach((b) =>
    b.addEventListener('click', () => {
      state.mode = b.dataset.m;
      $$('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      rebase();
      if (state.mode !== 'fixed' && panes[0]) sync(panes[0]);
    }),
  );
  $('#link').addEventListener('click', (e) => {
    state.linked = !state.linked;
    e.currentTarget.setAttribute('aria-pressed', state.linked);
    e.currentTarget.textContent = state.linked ? 'Vinculado' : 'Independiente';
    rebase();
  });
  $('#preset').addEventListener('change', (e) => {
    state.preset = e.target.value;
    $('#custom').hidden = state.preset !== 'custom';
    if (state.preset === 'custom') {
      $('#custom').focus();
      applyCustom();
    } else {
      panes.forEach(scan);
      changed();
    }
  });
  $('#custom').addEventListener('change', applyCustom);
  $('#diff').addEventListener('click', (e) => {
    state.showDiff = !state.showDiff;
    e.currentTarget.setAttribute('aria-pressed', state.showDiff);
    paint();
  });
  $('#cmp').addEventListener('change', (e) => {
    state.cmpWith = +e.target.value;
    runDiff();
  });
  $('#add').addEventListener('click', () => {
    const p = addPane();
    if (p) {
      state.target = p;
      $('#file').value = '';
      $('#file').click();
    }
  });
  $('#zm').addEventListener('click', () => setZoom(state.zoom - 0.1));
  $('#zp').addEventListener('click', () => setZoom(state.zoom + 0.1));
}
