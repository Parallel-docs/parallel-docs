// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Aplicación instalable: funcionamiento sin conexión, botón «Instalar» y «Abrir con».
import { registerSW } from 'virtual:pwa-register';
import { $ } from './util.js';
import { MAXP } from './config.js';
import { placeFiles } from './files.js';

export function initPwa() {
  // El service worker guarda una copia de la aplicación en el equipo para abrirla sin red.
  registerSW({ immediate: true });

  // Chrome y Edge avisan cuando la aplicación se puede instalar; entonces se muestra el botón.
  const button = $('#install');
  let offer = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e;
    button.hidden = false;
  });
  button.addEventListener('click', async () => {
    if (!offer) return;
    offer.prompt();
    await offer.userChoice;
    offer = null;
    button.hidden = true;
  });
  addEventListener('appinstalled', () => (button.hidden = true));

  // Archivos recibidos desde «Abrir con» del sistema.
  if (window.launchQueue)
    window.launchQueue.setConsumer(async (launch) => {
      if (!launch.files || !launch.files.length) return;
      placeFiles(
        await Promise.all(
          launch.files.slice(0, MAXP).map(async (handle) => ({ file: await handle.getFile(), handle })),
        ),
        null,
      );
    });
}
