// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Documentos recientes. Solo en navegadores que dan acceso duradero al archivo (Chrome y Edge):
// se guarda un «handle», una referencia al archivo del equipo, no su contenido.
import { $, esc, toast } from './util.js';
import { panes } from './state.js';
import { openFile } from './files.js';

const MAX = 6;
let dbp = null;

function db() {
  if (!dbp)
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('parallel-docs', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('recent', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  return dbp;
}
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('recent', mode),
      q = fn(t.objectStore('recent'));
    t.oncomplete = () => res(q && q.result);
    t.onerror = () => rej(t.error);
  });
};

export async function listRecent() {
  try {
    const all = (await tx('readonly', (s) => s.getAll())) || [];
    return all.sort((a, b) => b.t - a.t);
  } catch (e) {
    return [];
  }
}

export async function remember(file, handle) {
  try {
    await tx('readwrite', (s) =>
      s.put({ id: file.name + ':' + file.size, name: file.name, handle, t: Date.now() }),
    );
    const all = await listRecent();
    for (const old of all.slice(MAX)) await tx('readwrite', (s) => s.delete(old.id));
  } catch (e) {
    // Sin almacenamiento disponible: la aplicación funciona igual, sin lista de recientes.
  }
  renderRecent();
}

// Pinta la lista en los huecos vacíos.
export async function renderRecent() {
  const all = (await listRecent()).slice(0, MAX);
  for (const p of panes) {
    const box = $('.recent', p.el);
    if (!box) continue;
    box.innerHTML = all.length
      ? '<p class="rh">Recientes</p>' +
        all
          .map(
            (r) =>
              `<button class="rc" data-act="recent" data-id="${esc(r.id)}" title="${esc(r.name)}">${esc(r.name)}</button>`,
          )
          .join('')
      : '';
  }
}

export async function openRecent(id, p) {
  const r = (await listRecent()).find((x) => x.id === id);
  if (!r) return;
  try {
    const h = r.handle;
    if (h.queryPermission && (await h.queryPermission({ mode: 'read' })) !== 'granted')
      if ((await h.requestPermission({ mode: 'read' })) !== 'granted') return;
    openFile(p, await h.getFile(), h);
  } catch (e) {
    await tx('readwrite', (s) => s.delete(id)).catch(() => {});
    renderRecent();
    toast('No se encuentra el archivo: puede que se haya movido o borrado.');
  }
}
