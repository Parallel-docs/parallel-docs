// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Estado compartido por todos los módulos. Antes eran variables globales sueltas.
export const state = {
  mode: 'anchor', // modo de sincronización: anchor | prop | fixed
  linked: true, // desplazamiento conjunto activado
  alt: false, // tecla ⌥ pulsada: mueve solo un panel
  zoom: 1,
  preset: 'auto', // qué se usa para alinear: auto | art | num | custom
  custom: null, // expresión regular propia
  showDiff: true,
  cmpWith: 1, // índice del panel con el que se compara A
  uid: 0, // contador para identificadores
  target: null, // panel que recibirá el archivo elegido
};
export const wins = new Set(); // ventanas secundarias abiertas (paneles sacados a otro monitor)
// Avisos entre módulos sin que se importen unos a otros.
export const hooks = { changed: [], paint: [] };
export const panes = []; // paneles abiertos, en orden A, B, C, D
export const pc = new Map(); // caché de parejas de anclas entre dos paneles
