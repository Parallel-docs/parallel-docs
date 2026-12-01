import { describe, it, expect, afterEach } from 'vitest';
import { keyFor, isHead } from '../../src/anchors.js';
import { state } from '../../src/state.js';

const html = { kind: 'html' };
const linea = (text, extra = {}) => ({ text, ...extra });

afterEach(() => {
  state.preset = 'auto';
  state.custom = null;
});

describe('keyFor: clave de emparejamiento de un encabezado', () => {
  it('reconoce artículos en varias lenguas y grafías', () => {
    expect(keyFor(html, linea('Artículo 4. Formación inicial'))).toBe('a:4');
    expect(keyFor(html, linea('ARTÍCULO 5'))).toBe('a:5');
    expect(keyFor(html, linea('Art. 12.3 Texto'))).toBe('a:12.3');
    expect(keyFor(html, linea('Artigo 7.º Avaliação'))).toBe('a:7');
    expect(keyFor(html, linea('Article 9 Scope'))).toBe('a:9');
  });
  it('distingue «4» de «4 bis»', () => {
    expect(keyFor(html, linea('Artículo 4 bis. Prácticas en simulador'))).toBe('a:4 bis');
    expect(keyFor(html, linea('Artículo 4 BIS'))).toBe('a:4 bis');
  });
  it('capítulos y anexos: palabra clave más numeración, sin el título', () => {
    expect(keyFor(html, linea('CAPÍTULO II. Disposiciones generales'))).toBe('k:capitulo ii');
    expect(keyFor(html, linea('Anexo I: Formularios'))).toBe('k:anexo i');
  });
  it('encabezado sin palabra clave: texto normalizado', () => {
    expect(keyFor(html, linea('Ámbito de aplicación', { tag: 'H2' }))).toBe('h:ambito de aplicacion');
    expect(keyFor(html, linea('Un párrafo cualquiera.', { tag: 'P' }))).toBeNull();
  });
  it('«Solo artículos» ignora capítulos y encabezados', () => {
    state.preset = 'art';
    expect(keyFor(html, linea('CAPÍTULO II. Disposiciones generales'))).toBeNull();
    expect(keyFor(html, linea('Artículo 2. Definiciones'))).toBe('a:2');
  });
  it('apartados numerados', () => {
    state.preset = 'num';
    expect(keyFor(html, linea('4.2.1 Requisitos'))).toBe('n:4.2.1');
    expect(keyFor(html, linea('4.2.1 requisitos en minúscula'))).toBeNull();
    expect(keyFor(html, linea('Artículo 2. Definiciones'))).toBeNull();
  });
  it('expresión propia: usa el primer grupo', () => {
    state.preset = 'custom';
    expect(keyFor(html, linea('Regla 12 Cruces'))).toBeNull(); // sin expresión todavía
    state.custom = /^Regla (\d+)/;
    expect(keyFor(html, linea('Regla 12 Cruces'))).toBe('c:12');
    expect(keyFor(html, linea('Otra cosa'))).toBeNull();
  });
});

describe('isHead: ¿es un encabezado?', () => {
  it('Word y texto: por estilo de encabezado o negrita completa', () => {
    expect(isHead(html, linea('Objeto', { tag: 'H3' }))).toBe(true);
    expect(isHead(html, linea('Objeto', { tag: 'P', bold: true }))).toBe(true);
    expect(isHead(html, linea('Objeto', { tag: 'P' }))).toBe(false);
  });
  it('PDF: por tamaño de letra (18 % sobre la mediana) o mayúsculas', () => {
    const pdf = { kind: 'pdf', med: 10 };
    expect(isHead(pdf, linea('Introducción', { h: 12 }))).toBe(true);
    expect(isHead(pdf, linea('Introducción', { h: 11 }))).toBe(false);
    expect(isHead(pdf, linea('INTRODUCCIÓN GENERAL', { h: 10 }))).toBe(true);
  });
  it('nunca una línea de más de 140 caracteres', () => {
    expect(isHead(html, linea('Artículo 1 ' + 'x'.repeat(140), { tag: 'H1' }))).toBe(false);
  });
});
