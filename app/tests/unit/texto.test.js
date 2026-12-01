import { describe, it, expect } from 'vitest';
import { txt2html } from '../../src/load-html.js';
import { norm, esc } from '../../src/util.js';

describe('txt2html', () => {
  it('párrafos separados por línea en blanco, con escape de HTML', () => {
    expect(txt2html('Uno <b>\ndos\r\n\r\nTres', false)).toBe('<p>Uno &lt;b&gt;<br>dos</p><p>Tres</p>');
  });
  it('en Markdown las almohadillas son encabezados', () => {
    expect(txt2html('# Título\n\n### Artículo 1\n\nTexto', true)).toBe(
      '<h1>Título</h1><h3>Artículo 1</h3><p>Texto</p>',
    );
    expect(txt2html('# Título', false)).toBe('<p># Título</p>');
  });
});

describe('util', () => {
  it('norm: minúsculas, sin tildes, espacios simples', () => {
    expect(norm('  CAPÍTULO   Único ')).toBe('capitulo unico');
  });
  it('esc', () => {
    expect(esc(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  });
});
