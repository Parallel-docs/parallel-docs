import { describe, it, expect, beforeEach } from 'vitest';
import { lcs, pairs, mapY } from '../../src/sync.js';
import { pc } from '../../src/state.js';

const anclas = (...ks) => ks.map(([key, y]) => ({ key, y }));
const panel = (id, alto, a) => ({ id, anchors: a, root: { scrollHeight: alto } });

beforeEach(() => pc.clear());

describe('lcs: emparejar anclas respetando el orden', () => {
  it('salta lo que solo está en un documento', () => {
    const A = anclas(['a:1'], ['a:2'], ['a:3'], ['a:4']);
    const B = anclas(['a:1'], ['a:3'], ['a:4 bis'], ['a:4']);
    expect(lcs(A, B).map(([a, b]) => [a.key, b.key])).toEqual([
      ['a:1', 'a:1'],
      ['a:3', 'a:3'],
      ['a:4', 'a:4'],
    ]);
  });
  it('un artículo movido no se empareja si rompe el orden', () => {
    const A = anclas(['a:1'], ['a:2'], ['a:3']);
    const B = anclas(['a:3'], ['a:1'], ['a:2']);
    expect(lcs(A, B).map(([a]) => a.key)).toEqual(['a:1', 'a:2']);
  });
  it('listas vacías', () => {
    expect(lcs([], anclas(['a:1']))).toEqual([]);
  });
});

describe('mapY: posición equivalente en el otro documento', () => {
  const s = panel(1, 1000, anclas(['a:1', 100], ['a:2', 500]));
  const t = panel(2, 2000, anclas(['a:1', 300], ['a:2', 900]));
  it('antes de la primera pareja conserva la distancia', () => {
    expect(mapY(s, t, 50)).toBe(250);
  });
  it('entre dos parejas interpola', () => {
    expect(mapY(s, t, 300)).toBe(600);
  });
  it('tras la última pareja interpola hasta el final de ambos', () => {
    expect(mapY(s, t, 750)).toBe(1450);
  });
  it('sin parejas, proporcional', () => {
    expect(mapY(panel(3, 1000, []), panel(4, 3000, []), 200)).toBe(600);
  });
  it('pairs guarda también la dirección inversa', () => {
    pairs(s, t);
    expect(pc.get('2>1').map(([a, b]) => [a.y, b.y])).toEqual([
      [300, 100],
      [900, 500],
    ]);
  });
});
