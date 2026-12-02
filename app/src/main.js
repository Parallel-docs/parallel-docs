// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import '@fontsource/red-hat-display/600.css';
import '@fontsource/red-hat-display/700.css';
import '@fontsource/red-hat-text/400.css';
import '@fontsource/red-hat-text/500.css';
import '@fontsource/red-hat-text/600.css';
import './style.css';
import { MINP } from './config.js';
import { initSync } from './sync.js';
import { initJump } from './jump.js';
import { initFiles } from './files.js';
import { initComments } from './comments.js';
import { initControls } from './controls.js';
import { initConcordance } from './concordance-view.js';
import { addPane } from './panes.js';
import { renderRecent } from './recent.js';
import { initSearch } from './search.js';
import { initXref } from './xref.js';
import { initPopout, startPanelWindow, PANEL_HASH } from './popout.js';
import { initPwa } from './pwa.js';
import { initAbout } from './about.js';

if (location.hash === PANEL_HASH && window.opener) {
  // Ventana secundaria: no arranca la aplicación; la principal le pasará un panel.
  startPanelWindow();
} else {
  initSync();
  initJump();
  initFiles();
  initComments();
  initControls();
  initConcordance();
  initSearch();
  initXref();
  initPopout();
  // Se arranca sin documentos: solo los huecos donde irán.
  for (let i = 0; i < MINP; i++) addPane();
  renderRecent();
  initPwa();
  initAbout();
}
