# Parallel Docs

Lector de concordancias: coteja hasta cuatro normas en paralelo, artículo por artículo, y obtiene una tabla de correspondencias.

No es un comparador de dos versiones de un contrato. Está pensado para leer normas relacionadas que pueden no ser versiones una de otra: un reglamento y su modificación, una norma europea y su adaptación nacional, ediciones sucesivas de un mismo texto.

**Todo se procesa en el navegador. Ningún documento sale del equipo.**

## Usarla

Abre <https://parallel-docs.github.io/parallel-docs/> en el navegador. No hay que instalar nada ni crear una cuenta. En Chrome y Edge se puede instalar como aplicación desde el botón «Instalar».

## Qué hace

- Abre PDF, Word (.docx), texto y Markdown, hasta cuatro a la vez.
- Detecta artículos, capítulos, secciones, anexos y disposiciones, y mantiene los documentos alineados al desplazarse.
- Resalta las diferencias palabra por palabra.
- Genera una tabla de correspondencias (sin cambios, modificado, nuevo, suprimido, renumerado) exportable a Excel y Word.
- Para adaptaciones de una norma a otra: enlaces manuales entre artículos (uno a varios) y tabla de trazabilidad con estado y notas.
- Busca en todos los documentos a la vez y sigue las remisiones del tipo «artículo 12».
- Saca un documento a otra ventana para trabajar con dos monitores.
- Permite comentar texto; en PDF los comentarios se guardan como anotaciones estándar.
- Se instala como aplicación y funciona sin conexión.

## Estado

Prototipo en desarrollo. Probado con documentos de ejemplo; todavía no de forma sistemática con normativa real. Puede equivocarse al detectar artículos o al emparejarlos: **el resultado debe revisarse antes de darlo por bueno**.

## Desarrollo

Hace falta [Node.js](https://nodejs.org). Desde la carpeta `app/`:

```bash
npm install
npm run dev        # servidor local en http://localhost:5173
npm test           # pruebas unitarias
npm run test:e2e   # pruebas en navegador (Chromium y WebKit)
npm run build      # versión para publicar, en dist/
```

La estructura del código y las decisiones de diseño están en [CLAUDE.md](CLAUDE.md). El prototipo original, de una sola página, se conserva en `01_sources/`.

## Autoría y licencia

© 2026 Roi Branco.

Software libre bajo la [GNU Affero General Public License, versión 3](LICENSE) (AGPL-3.0). Puedes usarlo, copiarlo, modificarlo y distribuirlo. Si distribuyes una versión modificada o la ofreces como servicio en una web, debes conservar los avisos de autoría, indicar qué has cambiado y publicar el código de tu versión con la misma licencia.

El nombre «Parallel Docs» identifica a este proyecto. Si publicas una versión modificada, usa otro nombre para que no se confunda con el original.

Usa las librerías pdf.js (Apache-2.0), mammoth (BSD-2-Clause), docx, pdf-lib, write-excel-file y Workbox (MIT), y las fuentes Red Hat (OFL-1.1).

Desarrollado con ayuda de Claude, de Anthropic.
