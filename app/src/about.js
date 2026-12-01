// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Ventana «Acerca de»: autoría, licencia y dónde está el código.
// La AGPL exige ofrecer el código fuente a quien use la aplicación por la red; este es el sitio.
import { $, esc } from './util.js';
import { APP_NAME, AUTHOR, SOURCE_URL } from './config.js';

const LIBRERIAS = [
  ['pdf.js', 'Apache-2.0'],
  ['mammoth', 'BSD-2-Clause'],
  ['docx', 'MIT'],
  ['pdf-lib', 'MIT'],
  ['write-excel-file', 'MIT'],
  ['Workbox', 'MIT'],
  ['Red Hat Display y Red Hat Text', 'OFL-1.1'],
];

function openAbout() {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box about" role="dialog" aria-modal="true" aria-label="Acerca de">
    <h2>${esc(APP_NAME)}</h2>
    <p>Lector de concordancias: coteja hasta cuatro normas en paralelo, artículo por artículo. Los documentos se procesan en este equipo y no se envían a ningún sitio.</p>
    <p>© 2026 ${esc(AUTHOR)}</p>
    <p>Software libre bajo la licencia GNU Affero General Public License, versión 3 (AGPL-3.0). Puedes usarlo, copiarlo y modificarlo; si distribuyes una versión o la ofreces en una web, debes conservar este aviso, indicar los cambios y publicar su código con la misma licencia. Se ofrece sin garantía.</p>
    ${SOURCE_URL ? `<p><a href="${esc(SOURCE_URL)}" target="_blank" rel="noopener">Código fuente y licencia completa</a></p>` : ''}
    <p class="libs">Usa ${LIBRERIAS.map(([n, l]) => `${n} (${l})`).join(', ')}.</p>
    <div class="row"><button class="pri" data-x>Cerrar</button></div>
  </div>`;
  const close = () => {
    m.remove();
    removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  m.addEventListener('click', (e) => {
    if (e.target === m || e.target.hasAttribute('data-x')) close();
  });
  addEventListener('keydown', onKey);
  document.body.appendChild(m);
  $('[data-x]', m).focus();
}

export function initAbout() {
  $('#about').addEventListener('click', openAbout);
}
