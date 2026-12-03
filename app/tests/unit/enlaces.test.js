import { describe, it, expect, beforeEach } from 'vitest';
import { pc } from '../../src/state.js';
import { links, chain, pairs, mapY } from '../../src/sync.js';
import {
  addLink,
  removeLink,
  setAuto,
  setStatus,
  getStatus,
  exportRel,
  importRel,
  monotone,
  _reset,
} from '../../src/links.js';
import { buildConcordance, buildTrace } from '../../src/concordance.js';
import { findIn, isFindKey } from '../../src/search.js';
import { findRefs } from '../../src/xref.js';

let nextId = 500;
// Panel falso a partir de [clave, encabezado, texto]. Cada artículo ocupa 100 px de alto.
function panel(fkey, ...arts) {
  const p = { id: nextId++, fkey, toks: [], lines: [], anchors: [], root: { scrollHeight: 0 } };
  const linea = (texto) => {
    const tok = p.toks.length;
    for (const w of texto.split(' ')) p.toks.push({ w });
    p.lines.push({ tok, text: texto });
    return tok;
  };
  const veces = {};
  arts.forEach(([key, titulo, texto], i) => {
    veces[key] = (veces[key] || 0) + 1;
    p.anchors.push({ key, label: titulo, tok: linea(titulo), y: i * 100, i, uid: key + '#' + veces[key] });
    if (texto) linea(texto);
  });
  p.root.scrollHeight = arts.length * 100;
  return p;
}
const etiquetas = (L) => L.map(([a, b, manual]) => [a.label, b.label, !!manual]);
const tras = (fn) => {
  fn();
  pc.clear(); // lo que hace la aplicación tras cada cambio de enlaces
};

let A, X;
beforeEach(() => {
  pc.clear();
  _reset();
  // Origen con numeración propia y destino con otra: solo «1» coincide por número.
  A = panel(
    'origen.pdf:1',
    ['n:4.1', '4.1 Formación', 'El personal recibirá formación inicial y continua adecuada'],
    ['n:4.2', '4.2 Registro', 'Se conservará un registro de la formación impartida al personal'],
    ['a:1', 'Artículo 1', 'Texto común a los dos documentos sin cambios'],
    ['n:4.3', '4.3 Evaluación', 'La competencia se evaluará de forma periódica'],
  );
  X = panel(
    'destino.docx:2',
    ['a:1', 'Artículo 1', 'Texto común a los dos documentos sin cambios'],
    ['a:20', 'Artículo 20', 'La competencia se evaluará de forma periódica y documentada'],
    ['a:30', 'Artículo 30', 'El personal recibirá formación inicial adecuada'],
    ['a:31', 'Artículo 31', 'El personal recibirá formación continua adecuada'],
  );
});

describe('enlaces manuales', () => {
  it('sin intervención solo hay enlaces automáticos por clave', () => {
    expect(etiquetas(links(A, X))).toEqual([['Artículo 1', 'Artículo 1', false]]);
  });

  it('un punto del origen puede enlazarse con varios artículos del destino', () => {
    tras(() => {
      addLink(A, A.anchors[0], X, X.anchors[2]);
      addLink(A, A.anchors[0], X, X.anchors[3]);
    });
    expect(etiquetas(links(A, X))).toEqual([
      ['Artículo 1', 'Artículo 1', false],
      ['4.1 Formación', 'Artículo 30', true],
      ['4.1 Formación', 'Artículo 31', true],
    ]);
    // Visto desde el otro documento es la misma información.
    expect(etiquetas(links(X, A))).toContainEqual(['Artículo 31', '4.1 Formación', true]);
  });

  it('enlazar dos veces lo mismo no duplica', () => {
    tras(() => {
      addLink(A, A.anchors[0], X, X.anchors[2]);
      addLink(X, X.anchors[2], A, A.anchors[0]);
    });
    expect(links(A, X)).toHaveLength(2);
  });

  it('quitar un enlace automático lo descarta de forma permanente; volver a enlazar lo recupera', () => {
    tras(() => removeLink(A, A.anchors[2], X, X.anchors[0]));
    expect(links(A, X)).toEqual([]);
    tras(() => addLink(A, A.anchors[2], X, X.anchors[0]));
    expect(etiquetas(links(A, X))).toEqual([['Artículo 1', 'Artículo 1', false]]);
  });

  it('se pueden desactivar los enlaces automáticos de una pareja', () => {
    tras(() => {
      setAuto(A, X, false);
      addLink(A, A.anchors[3], X, X.anchors[1]);
    });
    expect(etiquetas(links(A, X))).toEqual([['4.3 Evaluación', 'Artículo 20', true]]);
  });

  it('no se enlaza un documento consigo mismo', () => {
    const B = panel('origen.pdf:1', ['a:1', 'Artículo 1', 'x']);
    expect(addLink(A, A.anchors[0], B, B.anchors[0])).toBe(false);
  });

  it('estado y nota se guardan por artículo de origen', () => {
    setStatus(A, X, A.anchors[1], { e: 'noAplica', n: 'Fuera del ámbito' });
    expect(getStatus(A, X, A.anchors[1])).toEqual({ e: 'noAplica', n: 'Fuera del ámbito' });
    setStatus(A, X, A.anchors[1], { e: '', n: '' });
    expect(getStatus(A, X, A.anchors[1])).toBe(null);
  });

  it('se exportan y se recuperan, también con los documentos en el otro orden', () => {
    tras(() => {
      addLink(A, A.anchors[0], X, X.anchors[2]);
      setStatus(A, X, A.anchors[0], { e: 'parcial' });
    });
    const copia = JSON.parse(JSON.stringify(exportRel(A, X)));
    _reset();
    pc.clear();
    expect(links(A, X)).toHaveLength(1);
    expect(importRel(X, A, copia)).toBe(true);
    pc.clear();
    expect(etiquetas(links(A, X))).toContainEqual(['4.1 Formación', 'Artículo 30', true]);
    expect(getStatus(A, X, A.anchors[0])).toEqual({ e: 'parcial' });
    expect(importRel(A, X, { otra: 'cosa' })).toBe(false);
  });
});

describe('enlaces que se cruzan', () => {
  beforeEach(() =>
    tras(() => {
      addLink(A, A.anchors[0], X, X.anchors[2]); // 4.1 → Art. 30 (más abajo que Art. 1)
      addLink(A, A.anchors[3], X, X.anchors[1]); // 4.3 → Art. 20
    }),
  );

  it('monotone se queda con el mayor conjunto que avanza en los dos documentos', () => {
    const m = monotone(links(A, X)).map(([a, b]) => [a.label, b.label]);
    expect(m).toEqual([
      ['Artículo 1', 'Artículo 1'],
      ['4.3 Evaluación', 'Artículo 20'],
    ]);
    expect(chain(A, X).map(([a, b]) => [a.label, b.label])).toEqual(m);
  });

  it('pairs da una correspondencia por artículo de origen, en su orden', () => {
    expect(pairs(A, X).map(([a, b]) => [a.label, b.label])).toEqual([
      ['4.1 Formación', 'Artículo 30'],
      ['Artículo 1', 'Artículo 1'],
      ['4.3 Evaluación', 'Artículo 20'],
    ]);
  });

  it('al desplazar, un enlace cruzado recorre solo su artículo y no retrocede por el documento', () => {
    // 4.1 (y 0–200 en A, hasta «Artículo 1») ↔ Artículo 30 (y 200–300 en X).
    expect(mapY(A, X, 0)).toBe(200);
    expect(mapY(A, X, 100)).toBe(250);
    // Artículo 1 (y 200 en A) ↔ Artículo 1 (y 0 en X); el siguiente par va hacia delante.
    expect(mapY(A, X, 200)).toBe(0);
    expect(mapY(A, X, 300)).toBe(100);
  });

  it('la tabla de cambios funde como renumerado lo enlazado a mano, aunque el texto difiera', () => {
    const filas = buildConcordance(A, X).rows.map((r) => [r.type, r.labelA, r.labelX]);
    expect(filas).toContainEqual(['renumeradoMod', '4.1 Formación', 'Artículo 30']);
    expect(filas).toContainEqual(['igual', 'Artículo 1', 'Artículo 1']);
    expect(filas).toContainEqual(['suprimido', '4.2 Registro', '']);
  });
});

describe('buildTrace', () => {
  it('una fila por punto del origen, con sus destinos, y al final lo que no tiene origen', () => {
    tras(() => {
      addLink(A, A.anchors[0], X, X.anchors[3]);
      addLink(A, A.anchors[0], X, X.anchors[2]);
      setStatus(A, X, A.anchors[0], { e: 'parcial', n: 'Falta la evaluación' });
    });
    const m = buildTrace(A, X);
    expect(m.rows.map((r) => [r.label, r.estado, r.targets.map((t) => t.label)])).toEqual([
      ['4.1 Formación', 'parcial', ['Artículo 30', 'Artículo 31']],
      ['4.2 Registro', 'noRecogido', []],
      ['Artículo 1', 'recogido', ['Artículo 1']],
      ['4.3 Evaluación', 'noRecogido', []],
      ['', 'sinOrigen', ['Artículo 20']],
    ]);
    expect(m.rows[0].nota).toBe('Falta la evaluación');
    expect(m.rows[0].targets.map((t) => t.manual)).toEqual([true, true]);
    expect(m.rows[2].targets[0].manual).toBe(false);
    expect(m.counts).toMatchObject({ parcial: 1, noRecogido: 2, recogido: 1, sinOrigen: 1 });
    // El texto de cada lado separa el encabezado del cuerpo.
    expect(m.rows[0].head).toBe(2);
    expect(m.rows[0].words.slice(m.rows[0].head, m.rows[0].head + 2).map((w) => w.w)).toEqual([
      'El',
      'personal',
    ]);
  });
});

describe('búsqueda', () => {
  it('encuentra una palabra sin distinguir mayúsculas, acentos ni signos', () => {
    expect(findIn(A, 'FORMACION')).toHaveLength(3);
    expect(findIn(X, 'evaluara')).toEqual([[15, 15]]);
  });
  it('varias palabras deben ir seguidas', () => {
    expect(findIn(A, 'formación inicial')).toHaveLength(1);
    expect(findIn(A, 'inicial formación')).toEqual([]);
    const [k0, k1] = findIn(A, 'registro de la formación')[0];
    expect(A.toks.slice(k0, k1 + 1).map((t) => t.w)).toEqual(['registro', 'de', 'la', 'formación']);
  });
  it('una consulta vacía no devuelve nada', () => {
    expect(findIn(A, '  ')).toEqual([]);
  });
});

describe('referencias cruzadas', () => {
  it('reconoce menciones a artículos y apartados que existen en el documento', () => {
    const p = panel(
      'refs.md:9',
      ['a:1', 'Artículo 1. Objeto', 'Véase el artículo 3, y también el art. 2 bis de esta norma.'],
      ['a:2 bis', 'Artículo 2 bis. Excepciones', 'Según el apartado 4.2 y el artículo 99.'],
      ['a:3', 'Artículo 3. Requisitos', 'Sin remisiones.'],
      ['n:4.2', '4.2 Registro', 'Fin.'],
    );
    const refs = findRefs(p).map((r) => [
      p.toks
        .slice(r.k0, r.k1 + 1)
        .map((t) => t.w)
        .join(' '),
      r.a.label,
    ]);
    expect(refs).toEqual([
      ['artículo 3,', 'Artículo 3. Requisitos'],
      ['art. 2 bis', 'Artículo 2 bis. Excepciones'],
      ['apartado 4.2', '4.2 Registro'],
    ]);
  });
});

describe('atajo de búsqueda', () => {
  const tecla = (o) => ({ key: 'f', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
  it('es ⌘ + F en Mac y Ctrl + F en el resto', () => {
    expect(isFindKey(tecla({ metaKey: true }), true)).toBe(true);
    expect(isFindKey(tecla({ ctrlKey: true }), true)).toBe(false);
    expect(isFindKey(tecla({ ctrlKey: true }), false)).toBe(true);
    expect(isFindKey(tecla({ metaKey: true }), false)).toBe(false);
    expect(isFindKey(tecla({ ctrlKey: true, key: 'F' }), false)).toBe(true);
  });
  it('no se activa con otras teclas ni con Mayús o Alt', () => {
    expect(isFindKey(tecla({ ctrlKey: true, key: 'g' }), false)).toBe(false);
    expect(isFindKey(tecla({ ctrlKey: true, shiftKey: true }), false)).toBe(false);
    expect(isFindKey(tecla({ metaKey: true, altKey: true }), true)).toBe(false);
    expect(isFindKey(tecla({}), true)).toBe(false);
  });
});
