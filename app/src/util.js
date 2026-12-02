// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Utilidades pequeñas sin estado.
import { wins } from './state.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
// El aviso se muestra en la ventana principal y en las secundarias.
export const toast = (m) => {
  const ts = [window, ...wins].map((w) => w.document.querySelector('#toast')).filter(Boolean);
  ts.forEach((t) => {
    t.textContent = m;
    t.hidden = false;
  });
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ts.forEach((t) => (t.hidden = true)), 4200);
};
