// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import '@fontsource/red-hat-display/600.css';
import '@fontsource/red-hat-display/700.css';
import '@fontsource/red-hat-text/400.css';
import '@fontsource/red-hat-text/500.css';
import '@fontsource/red-hat-text/600.css';
import './style.css';
import { initSync } from './sync.js';
import { initJump } from './jump.js';
import { initFiles } from './files.js';
import { initComments } from './comments.js';
import { initControls } from './controls.js';
import { initConcordance } from './concordance-view.js';
import { loadSamples } from './samples.js';
import { initPwa } from './pwa.js';
import { initAbout } from './about.js';

initSync();
initJump();
initFiles();
initComments();
initControls();
initConcordance();
loadSamples();
initPwa();
initAbout();
