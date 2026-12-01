import { describe, it, expect } from 'vitest';
import { cmpSeg, WN } from '../../src/diff.js';

const doc = (frase) => ({ toks: frase.split(' ').map((w) => ({ w })) });
function comparar(a, x) {
  const A = typeof a === 'string' ? doc(a) : a,
    X = typeof x === 'string' ? doc(x) : x;
  const ca = new Set(),
    cx = new Set();
  cmpSeg(A, 0, A.toks.length, X, 0, X.toks.length, ca, cx);
  return { enA: [...ca].sort((m, n) => m - n), enX: [...cx].sort((m, n) => m - n) };
}

describe('cmpSeg: diferencias palabra por palabra', () => {
  it('textos iguales: nada marcado', () => {
    expect(comparar('la norma establece', 'la norma establece')).toEqual({ enA: [], enX: [] });
  });
  it('palabra sustituida y palabra añadida al final', () => {
    expect(comparar('la norma establece los requisitos', 'la norma fija los requisitos mínimos')).toEqual({
      enA: [2],
      enX: [2, 5],
    });
  });
  it('inserción en medio', () => {
    expect(
      comparar(
        'un registro actualizado de habilitaciones',
        'un registro actualizado y accesible de habilitaciones',
      ),
    ).toEqual({ enA: [], enX: [3, 4] });
  });
  it('un lado vacío: todo el otro queda marcado', () => {
    expect(comparar({ toks: [] }, 'texto nuevo')).toEqual({ enA: [], enX: [0, 1] });
  });
  it('no cuenta como cambio el tipo de comillas o de raya', () => {
    expect(comparar('la “habilitación” – válida', 'la "habilitación" - válida')).toEqual({
      enA: [],
      enX: [],
    });
  });
  it('palabra partida por guion a fin de línea: se marcan sus dos mitades', () => {
    const A = { toks: [{ w: 'formación', join: 1 }, { w: '' }] };
    expect(comparar(A, 'capacitación')).toEqual({ enA: [0, 1], enX: [0] });
  });
});

describe('WN', () => {
  it('unifica comillas y rayas', () => {
    expect(WN('«a» ‘b’ c—d')).toBe('"a" \'b\' c-d');
  });
});
