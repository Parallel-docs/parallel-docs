// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $ } from './util.js';

export function updMeta(p) {
  const m = $('.meta', p.el),
    t = [p.metaBase, p.dirty ? 'modificado' : '', p.sum].filter(Boolean).join(' · ');
  m.textContent = t;
  m.title = t;
}

export function teardown(p) {
  p.io && p.io.disconnect();
  p.io = null;
  p.pdf && p.pdf.destroy();
  p.pdf = null;
  p.pages = [];
  p.vis = new Set();
}
