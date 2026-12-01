// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, esc } from './util.js';
import { GUIDE } from './config.js';
import { panes } from './state.js';
import { pairs, mapY, setTop, rebase } from './sync.js';

export function fillJump() {
  const A = panes[0];
  $('#jump').innerHTML =
    '<option value="">Ir a…</option>' +
    (A ? A.anchors.map((a, k) => `<option value="${k}">${esc(a.label)}</option>`).join('') : '');
  markJump();
}

export function markJump() {
  const A = panes[0];
  if (!A) return;
  const y = A.root.scrollTop + A.root.clientHeight * GUIDE;
  let k = -1;
  for (let i = 0; i < A.anchors.length && A.anchors[i].y <= y + 2; i++) k = i;
  const s = $('#jump'),
    v = k < 0 ? '' : String(k);
  if (s.value !== v) s.value = v;
}

export function initJump() {
  $('#jump').addEventListener('change', (e) => {
    const A = panes[0],
      a = A && A.anchors[+e.target.value];
    if (!a) return;
    setTop(A, a.y - A.root.clientHeight * GUIDE);
    for (const t of panes.slice(1)) {
      if (!t.kind) continue;
      const q = pairs(A, t).find((q) => q[0] === a);
      setTop(t, (q ? q[1].y : mapY(A, t, a.y)) - t.root.clientHeight * GUIDE);
    }
    rebase();
  });
}
