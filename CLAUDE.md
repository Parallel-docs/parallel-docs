# Parallel Docs

Documento de traspaso. El prototipo se construyó en un chat de Claude como una sola página web, que se conserva intacta en `01_sources/index.html` como referencia. Desde el 2026-11-29 el código vivo es el proyecto de `app/`. Este archivo resume qué hace, hacia dónde va y qué falta.

## Proyecto (`app/`)

Vite + JavaScript sin framework. Todos los comandos se lanzan desde `app/`:

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor local con recarga (http://localhost:5173) |
| `npm test` | Pruebas unitarias (Vitest) de anclas, sincronización, diferencias y texto |
| `npm run test:e2e` | Pruebas en navegador (Playwright, Chromium y WebKit) |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run build` | Genera `dist/` para publicar |

Módulos en `app/src/`: `config` (constantes y nombre), `state` (estado compartido), `util`, `panes` y `pane-utils` (paneles), `sync` (desplazamiento), `anchors` (encabezados y claves), `jump` («Ir a…»), `diff`, `load-pdf`, `load-html` (Word y texto), `files`, `comments`, `links` (enlaces manuales entre artículos, estados y notas), `concordance` (cálculo de las tablas de correspondencias y de trazabilidad) y `concordance-view` (su ventana), `search` (buscar en todos o en un documento), `xref` (referencias cruzadas), `popout` (panel en otra ventana), `recent` (documentos recientes), `export`, `controls`, `pwa` (instalación, sin conexión y «Abrir con»), `samples` (documentos de ejemplo), `main` (arranque).

- **PWA** (`vite-plugin-pwa`): manifiesto y service worker se configuran en `vite.config.js` y solo existen en la versión compilada (`npm run build` + `npm run preview`, puerto 4173), no en `npm run dev`. El icono es `public/icon.svg`; los PNG se regeneran con `node scripts/make-icons.mjs`. `base: './'` permite publicarla en cualquier ruta.
- El nombre de la aplicación, el autor y la dirección del código fuente están solo en `app/.env` (`VITE_APP_NAME`, `VITE_APP_AUTHOR`, `VITE_SOURCE_URL`). Se muestran en «Acerca de» (`about.js`).
- **Licencia: AGPL-3.0-only**, © Roi Branco. Texto en `LICENSE`; cada archivo de `app/src/` lleva su aviso.
- Los módulos que necesitan enterarse de un cambio sin importarse entre sí se apuntan en `hooks` (`state.js`): `changed` (cambió algún documento o enlace) y `paint` (hay que repintar resaltados).
- Un panel puede estar en otra ventana (`popout.js`). Por eso nada debe usar `document`, `window` o `new Range()` a secas para algo de un panel: se usa `winOf(p)` y `p.el.ownerDocument`. Los resaltados se publican con `publish()` (`diff.js`), que reparte por ventana.
- Ningún módulo toca la página al importarse: los manejadores de eventos se registran en funciones `init…` que llama `main.js`. Así las pruebas unitarias corren sin navegador.
- Las pruebas de navegador desactivan `showOpenFilePicker` para usar el campo de archivo clásico; el selector moderno (Chrome y Edge) solo se prueba simulado, en la prueba de recientes.
- `tests/e2e/baseline/` guarda lo que hacía el prototipo original (grabado con `RECORD=1 BASE_URL=…`). No regrabar salvo cambio de comportamiento intencionado. Las posiciones de desplazamiento de `ejemplos.*.json` dependen de la tipografía: se regrabaron el 2026-12-03 al cambiar la fuente (solo cambiaron esos números).
- Los documentos de prueba que no deban publicarse van en `fixtures-privadas/` (excluida de git).
- pdf.js sigue en la versión 3.11.174 a propósito: la 4 cambia la API. Actualizar es una tarea aparte.

## Qué es y para quién

Herramienta para leer y cotejar varios documentos normativos en paralelo. Pensada para quien compara normas artículo por artículo: reglamentos, normativa europea frente a su adaptación nacional, ediciones sucesivas de un mismo texto.

**Orientación del producto:** no es un comparador de dos versiones de un contrato (eso ya lo hacen Draftable, Acrobat o Word en Windows). Es un **lector de concordancias**: hasta cuatro normas relacionadas, que pueden no ser versiones una de otra, alineadas por artículo, con una **tabla de correspondencias** como resultado. Todo se procesa en local; ningún documento sale del equipo.

## Qué hace hoy

- Arranca vacía, con dos huecos; siempre hay al menos dos a la vista. Hasta 4 paneles. «Ver ejemplo» carga dos documentos ficticios.
- Abrir con botón o arrastrando, uno o varios archivos a la vez: se reparten en los huecos vacíos y, si no quedan, en paneles nuevos. En Chrome y Edge, lista de documentos recientes en los huecos vacíos.
- Los paneles se reordenan con ‹ ›; el primero (A) es la referencia.
- «Ventana» saca un panel a otra ventana (segundo monitor); sigue sincronizado y vuelve al cerrarla.
- El separador entre dos paneles se arrastra para dar más ancho a uno (también con ← → si tiene el foco); doble clic reparte por igual. El ancho es un peso por panel (`p.fr`), no píxeles, así que sigue al tamaño de la ventana. No se guarda entre sesiones.
- Zoom propio de cada documento (− % + en cada panel) además del general de la cabecera, que mueve todos el mismo paso y conserva la diferencia. Pulsar el porcentaje de un panel lo devuelve al general. También con el gesto de pellizco del trackpad o Ctrl + rueda sobre el documento (`bindPinch` en `panes.js`): Chrome, Edge y Firefox lo entregan como rueda con Ctrl; Safari, como eventos `gesture…`.
- Formatos: PDF (pdf.js), Word .docx (mammoth, convertido a HTML), .txt y .md. Se pueden mezclar.
- Tres modos de sincronización del desplazamiento:
  - **Por artículos:** empareja anclas entre documentos (subsecuencia común más larga sobre las claves) e interpola la posición entre parejas. Línea de lectura al 25 % de la altura.
  - **Proporcional:** mismo porcentaje del documento.
  - **Desfase fijo:** misma distancia, conservando el desfase.
- Desvincular: botón «Sinc.» por panel, botón global «Vinculado» y tecla ⌥ mientras se desplaza.
- Detección de encabezados: «Artículo N» (también Article, Artigo, Art.), título, capítulo, sección, anexo, disposición, definiciones; estilos de encabezado en Word; tamaño de letra o mayúsculas en PDF. Patrones alternativos: apartados numerados (4.2.1) o expresión regular propia. Índice por panel y «Ir a…» global.
- Diferencias palabra por palabra dentro de cada pareja de artículos, con A como referencia. Se pintan con la API CSS Custom Highlight, sin modificar el DOM.
- **Tabla de correspondencias** (botón en la cabecera): A frente a otro documento, una fila por artículo con tipo (sin cambios, modificado, nuevo, suprimido, renumerado, renumerado y modificado) y el texto de ambos con las palabras distintas marcadas. Filtro «Solo cambios», botón «Ir» por fila y exportación a Excel (`write-excel-file`) y Word. Un suprimido y un nuevo se funden en «renumerado» si su texto sin encabezado coincide en un 75 % de palabras (`UMBRAL_RENUMERADO`); también cubre artículos retitulados o movidos. Compara solo A con un documento cada vez.
- **Enlaces manuales** entre artículos de A y de otro documento: botón «Enlazar artículos» (une los que están en la línea de lectura) o desde la tabla. Un artículo puede enlazarse con varios. Se pueden quitar enlaces automáticos y desactivarlos todos para una pareja. Se guardan en `localStorage` por pareja de archivos (nombre y tamaño) y se exportan e importan como JSON. Afectan a la sincronización, a las diferencias y a las tablas. Un enlace que se cruza con los demás no rompe la comparación por tramos: se usa la cadena más larga sin cruces (`monotone`) y los cruzados se comparan artículo contra artículo.
- **Tabla de trazabilidad** (segunda vista de la ventana de la tabla), para adaptaciones: una fila por artículo de A con los artículos del otro documento que lo recogen, estado (recogido, en parte, más restrictivo, no recogido, no aplica; «sin origen» para lo que solo está en el destino), nota y si el enlace es automático o manual. Exporta a Excel y Word.
- Buscar un texto en todos los documentos a la vez (cuadro de la cabecera; ⌘ + F en Mac, Ctrl + F en el resto) o solo en uno (cuadro «Buscar aquí…» de cada panel), sin distinguir mayúsculas ni acentos. Las búsquedas son independientes: cada panel puede tener un texto distinto. En la segunda ventana el atajo muestra el cuadro general; Esc lo quita.
- Referencias cruzadas: las menciones «artículo N» o «apartado N.N» que existen en el mismo documento se subrayan y al pulsarlas llevan a él.
- Comentarios sobre texto seleccionado, guardados en `localStorage` por nombre y tamaño de archivo.
- Edición de texto solo en Word y texto (`contenteditable`).
- Guardar: .docx nuevo con comentarios de Word (librería `docx`) o PDF original con anotaciones de subrayado (`pdf-lib`), como descarga normal del navegador.

Probado solo con los dos documentos de ejemplo ficticios y con un PDF y un Word sintéticos, en Chromium y WebKit sin interfaz. **No está probado con documentos reales, ni en Safari real, ni en tablets.**

## Limitaciones conocidas

- El .docx guardado es una copia reconstruida: conserva texto, encabezados, negrita, listas, tablas y comentarios; pierde estilos, imágenes, encabezados y pies de página. No hay control de cambios.
- Word se muestra como texto corrido, no con su paginación real.
- No lee .doc antiguo ni PDF escaneados sin capa de texto.
- **Publicación:** el código está en <https://github.com/Parallel-docs/parallel-docs> y la aplicación en <https://parallel-docs.github.io/parallel-docs/> (GitHub Pages). `.github/workflows/publicar.yml` la compila y publica en cada subida a `main`. Para instalarla desde el propio equipo sin internet sigue valiendo `Instalar o actualizar Parallel Docs.command` (compila, sirve en localhost:4173 y abre Edge o Chrome).
- Sin probar a mano: el botón «Instalar», «Abrir con» desde Finder y la instalación en iOS, iPadOS y Android. Las pruebas automáticas cubren el manifiesto y el uso sin conexión en Chromium.
- `Abrir Parallel Docs.command` (raíz) arranca el servidor de desarrollo; sirve para probar cambios, no para instalar.
- «Alinear por» es común a todos los paneles. Para cotejar una norma numerada por apartados (4.2.1) con otra por artículos haría falta elegirlo por panel; hoy los enlaces automáticos entre ambas serán pocos o erróneos y hay que enlazar a mano.
- Los enlaces manuales se asocian al nombre y tamaño del archivo: si el archivo cambia, no se recuperan solos (sirve «Guardar enlaces» / «Cargar enlaces», siempre que los encabezados sigan siendo los mismos).
- Segunda ventana: probada en Chromium y WebKit sin interfaz. Sin probar con dos monitores reales, en la aplicación instalada ni en Safari real; tampoco comentar o guardar desde la segunda ventana.
- Documentos recientes: solo Chrome y Edge, y el navegador puede pedir permiso al reabrir.
- El zoom con pellizco solo está probado con eventos simulados, no con un trackpad real ni en Safari real.
- Sin teclado ⌥ en tablets; la selección táctil para comentar no está resuelta.
- Las pruebas automáticas usan documentos sintéticos; faltan normas reales.

## Lista de trabajo aprobada

Primero, antes de añadir funciones (hecho el 2026-11-29, salvo las pruebas con documentos reales):

1. Convertir el archivo único en un proyecto: módulos separados (carga de documentos, sincronización, anclas, diferencias, comentarios, exportación, interfaz), dependencias instaladas en local, control de versiones y pruebas automáticas con documentos reales.
2. Sustituir las dependencias de `window.claude` por equivalentes estándar.

Después, por orden de utilidad:

3. (Hecho el 2026-12-01, primera versión.) **Tabla de correspondencias / informe de cambios** exportable a Word o Excel: artículo, tipo (nuevo, suprimido, modificado, renumerado) y texto antes y después.
3 bis. (Hecho el 2026-12-01.) Enlaces manuales, tabla de trazabilidad, búsqueda global, referencias cruzadas, reordenar paneles, panel en otra ventana, documentos recientes, arranque vacío.
4. Saltar al cambio siguiente o anterior con el teclado.
5. Filtrar ruido: ignorar puntuación, mayúsculas y renumeraciones; detectar artículos movidos.
6. Guardar la sesión: reabrir el mismo conjunto de documentos con posiciones y comentarios.
7. (Hecho el 2026-12-01.) Arrastrar o elegir varios archivos a la vez y repartirlos en los paneles.
8. Abrir archivos .html guardados (normas publicadas en web).
9. Identidad gráfica (ver abajo).
10. (Hecho y publicado el 2026-12-01.) PWA: instalable y sin conexión, en macOS, Windows, Linux, iPadOS y Android.
11. OCR para PDF escaneados.
11 bis. Adaptaciones (una norma que recoge otra), ayudas automáticas, por este orden: seguir las citas explícitas entre normas; glosario de términos equivalentes; sugerir candidatos por vocabulario; sugerir por significado con un modelo local. La máquina propone y la persona confirma; nada sale del equipo.
12. Documentos en idiomas distintos: la alineación por número ya funciona; con IA, señalar dónde un texto se aparta del otro.
13. IA por pareja de artículos: explicar si el cambio es de fondo o de redacción. El resaltado determinista es el dato fiable; la IA solo interpreta y debe poder verificarse en pantalla.

Pendiente de decidir: abrir páginas web por URL (exige aplicación de escritorio o servidor intermedio) y editar el .docx original conservando formato.

## Identidad gráfica

Paleta prevista, con este reparto de funciones:

| Color | Hex | Uso |
|---|---|---|
| Azul | `#0831b6` | Interfaz, acento principal |
| Marino | `#000d33` | Barra superior, texto |
| Blanco | `#e6e7e8` | Fondos |
| Dorado | `#b4a16b` | Comentarios |
| Verde | `#148E82` | Texto añadido |
| Rojo | `#B2344F` | Texto eliminado |

Tipografía actual (desde el 2026-12-03): Arial del propio equipo en la interfaz y en el texto de los documentos Word y de texto; no se empaqueta ninguna fuente. Se define en dos variables al principio de `style.css` (`--ui` y `--doc`). Antes: Red Hat Display y Text con Georgia para el texto; el autor las descartó porque daban aspecto de página generada por IA. Sigue prevista una condensada de licencia libre para títulos.

## Nombre

**Parallel Docs**. Se define en `app/.env`.

## Licencia y distribución

Código abierto con AGPL-3.0 y uso gratuito. Las licencias de las librerías son compatibles (pdf.js Apache-2.0, mammoth BSD-2, docx, pdf-lib y write-excel-file MIT).
