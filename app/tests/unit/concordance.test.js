import { describe, it, expect, beforeEach } from 'vitest';
import { buildConcordance, similarity, summary } from '../../src/concordance.js';
import { pc } from '../../src/state.js';

let nextId = 100;
// Construye un panel falso a partir de [clave, encabezado, texto]; clave null = texto previo sin encabezado.
function panel(...arts) {
  const p = { id: nextId++, toks: [], lines: [], anchors: [], root: { scrollHeight: 1000 } };
  const linea = (texto) => {
    const tok = p.toks.length;
    for (const w of texto.split(' ')) p.toks.push({ w });
    p.lines.push({ tok, text: texto });
    return tok;
  };
  for (const [key, titulo, texto] of arts) {
    if (key) p.anchors.push({ key, label: titulo, tok: linea(titulo), y: 0 });
    if (texto) linea(texto);
  }
  return p;
}
const resumen = (m) => m.rows.map((r) => [r.type, r.labelA, r.labelX]);

const OBJETO = 'La presente norma establece los requisitos de formación del personal';
const REGISTRO = 'La empresa mantendrá un registro actualizado de habilitaciones y fechas de evaluación';
const TRANSITORIA = 'Las habilitaciones concedidas antes de la entrada en vigor mantendrán su validez';

beforeEach(() => pc.clear());

describe('buildConcordance', () => {
  it('clasifica sin cambios, modificado, nuevo y suprimido, en orden de lectura', () => {
    const A = panel(
      ['a:1', 'Artículo 1. Objeto', OBJETO],
      ['a:2', 'Artículo 2. Registro', REGISTRO],
      ['a:3', 'Artículo 3. Transitoria', TRANSITORIA],
    );
    const X = panel(
      ['a:1', 'Artículo 1. Objeto', OBJETO],
      [
        'a:1 bis',
        'Artículo 1 bis. Simulador',
        'Las sesiones en simulador podrán sustituir parcialmente las prácticas',
      ],
      ['a:2', 'Artículo 2. Registro', REGISTRO.replace('actualizado', 'actualizado y accesible')],
    );
    const m = buildConcordance(A, X);
    expect(resumen(m)).toEqual([
      ['igual', 'Artículo 1. Objeto', 'Artículo 1. Objeto'],
      ['nuevo', '', 'Artículo 1 bis. Simulador'],
      ['modificado', 'Artículo 2. Registro', 'Artículo 2. Registro'],
      ['suprimido', 'Artículo 3. Transitoria', ''],
    ]);
    expect(m.counts).toMatchObject({ igual: 1, nuevo: 1, modificado: 1, suprimido: 1, renumerado: 0 });
    expect(summary(m.counts)).toBe('Sin cambios: 1 · Modificados: 1 · Nuevos: 1 · Suprimidos: 1');
  });

  it('marca las palabras que cambian dentro de la fila modificada', () => {
    const A = panel(['a:2', 'Artículo 2. Registro', REGISTRO]);
    const X = panel([
      'a:2',
      'Artículo 2. Registro',
      REGISTRO.replace('actualizado', 'actualizado y accesible'),
    ]);
    const [fila] = buildConcordance(A, X).rows;
    expect(fila.wordsX.filter((w) => w.chg).map((w) => w.w)).toEqual(['y', 'accesible']);
    expect(fila.wordsA.some((w) => w.chg)).toBe(false);
    expect([fila.changedA, fila.changedX]).toEqual([0, 2]);
  });

  it('detecta un artículo renumerado con el mismo texto', () => {
    const A = panel(['a:1', 'Artículo 1. Objeto', OBJETO], ['a:9', 'Artículo 9. Transitoria', TRANSITORIA]);
    const X = panel(['a:1', 'Artículo 1. Objeto', OBJETO], ['a:10', 'Artículo 10. Transitoria', TRANSITORIA]);
    expect(resumen(buildConcordance(A, X))).toEqual([
      ['igual', 'Artículo 1. Objeto', 'Artículo 1. Objeto'],
      ['renumerado', 'Artículo 9. Transitoria', 'Artículo 10. Transitoria'],
    ]);
  });

  it('renumerado y además modificado', () => {
    const A = panel(['a:9', 'Artículo 9. Transitoria', TRANSITORIA]);
    const X = panel(['a:10', 'Artículo 10. Transitoria', TRANSITORIA.replace('validez', 'vigencia')]);
    expect(resumen(buildConcordance(A, X))).toEqual([
      ['renumeradoMod', 'Artículo 9. Transitoria', 'Artículo 10. Transitoria'],
    ]);
  });

  it('no une artículos de texto distinto ni textos demasiado cortos', () => {
    const A = panel(
      ['a:9', 'Artículo 9. Transitoria', TRANSITORIA],
      ['a:11', 'Artículo 11', 'Sin contenido'],
    );
    const X = panel(['a:10', 'Artículo 10. Registro', REGISTRO], ['a:12', 'Artículo 12', 'Sin contenido']);
    expect(buildConcordance(A, X).counts).toMatchObject({
      suprimido: 2,
      nuevo: 2,
      renumerado: 0,
      renumeradoMod: 0,
    });
  });

  it('el texto previo al primer encabezado tiene su propia fila', () => {
    const A = panel([null, '', 'Edición 2019'], ['a:1', 'Artículo 1. Objeto', OBJETO]);
    const X = panel([null, '', 'Edición 2026'], ['a:1', 'Artículo 1. Objeto', OBJETO]);
    expect(resumen(buildConcordance(A, X))[0]).toEqual([
      'modificado',
      '(antes del primer encabezado)',
      '(antes del primer encabezado)',
    ]);
  });

  it('documentos sin ningún encabezado en común', () => {
    const A = panel(['a:1', 'Artículo 1. Objeto', OBJETO]);
    const X = panel(['a:2', 'Artículo 2. Registro', REGISTRO]);
    expect(resumen(buildConcordance(A, X))).toEqual([
      ['suprimido', 'Artículo 1. Objeto', ''],
      ['nuevo', '', 'Artículo 2. Registro'],
    ]);
  });
});

describe('similarity', () => {
  it('1 para listas iguales, 0 sin palabras comunes, cuenta repeticiones', () => {
    expect(similarity(['a', 'b'], ['a', 'b'])).toBe(1);
    expect(similarity(['a'], ['b'])).toBe(0);
    expect(similarity(['a', 'a'], ['a'])).toBeCloseTo(2 / 3);
    expect(similarity([], ['a'])).toBe(0);
  });
});
