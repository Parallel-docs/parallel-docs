// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
import { $, esc } from './util.js';
import { panes } from './state.js';
import { addPane } from './panes.js';
import { scan, changed } from './anchors.js';
import { loadCm } from './comments.js';
import { setHtml } from './load-html.js';

const P = {
  1: [
    'Objeto',
    'La presente norma establece los requisitos de formación y habilitación del personal de conducción que presta servicio en las líneas de la red de ejemplo.',
    'Se aplica a los maquinistas en formación, a los maquinistas habilitados y al personal instructor que interviene en su capacitación.',
  ],
  2: [
    'Definiciones',
    'A los efectos de esta norma se entiende por habilitación la autorización documentada que permite conducir un tipo de material en una línea determinada.',
    'Se entiende por instructor la persona acreditada para impartir formación teórica o práctica y evaluar sus resultados.',
  ],
  3: [
    'Requisitos de acceso',
    'Para iniciar la formación será necesario disponer de la licencia de conducción en vigor y superar el reconocimiento psicofísico correspondiente.',
    'La empresa conservará la documentación acreditativa durante todo el periodo de habilitación.',
  ],
  4: [
    'Formación inicial',
    'La formación inicial comprenderá un módulo teórico sobre reglamentación de circulación, señalización y sistemas de protección del tren.',
    'El módulo práctico se realizará en cabina, acompañado por un instructor, durante un mínimo de jornadas que fijará el plan de formación.',
  ],
  5: [
    'Conocimiento de línea',
    'El maquinista deberá acreditar el conocimiento de la línea mediante recorridos de reconocimiento en ambos sentidos.',
    'Cuando la línea presente perfiles o puntos singulares, el plan de formación detallará los recorridos adicionales.',
  ],
  6: [
    'Formación continua',
    'El personal habilitado participará en actividades de formación continua con la periodicidad que establezca la empresa.',
    'Estas actividades incluirán, como mínimo, la actualización normativa y el repaso de procedimientos degradados.',
  ],
  7: [
    'Evaluación',
    'La evaluación final constará de una prueba teórica y de una prueba práctica en condiciones reales de servicio.',
    'El resultado se comunicará por escrito al interesado indicando, en su caso, las carencias detectadas.',
  ],
  8: [
    'Registro',
    'La empresa mantendrá un registro actualizado de habilitaciones, fechas de evaluación y actividades de formación continua.',
  ],
  9: [
    'Disposición transitoria',
    'Las habilitaciones concedidas antes de la entrada en vigor de esta norma mantendrán su validez hasta su próxima renovación.',
  ],
  10: [
    'Entrada en vigor',
    'La presente norma entrará en vigor el día siguiente al de su publicación interna.',
  ],
};

const v2 = JSON.parse(JSON.stringify(P));

v2[2].push(
  'Se entiende por simulador de conducción el equipo que reproduce el entorno de cabina con fidelidad suficiente para los fines formativos previstos.',
);

v2[4][2] =
  'El módulo práctico se realizará en cabina, acompañado por un instructor, durante un mínimo de jornadas que fijará el plan de formación, y podrá complementarse con sesiones en simulador.';

v2['4 bis'] = [
  'Prácticas en simulador',
  'Las sesiones en simulador podrán sustituir parcialmente las prácticas en cabina cuando reproduzcan situaciones que no puedan provocarse con seguridad en servicio real.',
  'El instructor registrará los escenarios realizados, las incidencias simuladas y la respuesta del maquinista.',
  'La proporción máxima de sustitución se fijará en el plan de formación y deberá justificarse.',
];

v2[6].push(
  'La empresa podrá utilizar el simulador para entrenar la respuesta ante averías, degradaciones del sistema de protección y situaciones de emergencia.',
  'Cada maquinista dispondrá de un historial individual de las actividades realizadas.',
);

v2[7][1] =
  'La evaluación final constará de una prueba teórica, de una prueba práctica en condiciones reales de servicio y, cuando proceda, de una prueba en simulador.';

v2[8][1] =
  'La empresa mantendrá un registro actualizado y accesible de habilitaciones, fechas de evaluación y actividades de formación continua.';

delete v2[9];

const order = (o) => [1, 2, 3, 4, '4 bis', 5, 6, 7, 8, 9, 10].filter((k) => o[k]);

const build = (o, ed) =>
  `<p class="note">Documento de ejemplo ficticio. Abre los tuyos con «Abrir», arrastrándolos o con «+ Documento».</p><h1>Norma de formación del personal de conducción</h1><p class="sub">${esc(ed)}</p>` +
  order(o)
    .map(
      (k) =>
        `<h3>Artículo ${esc(k)}. ${esc(o[k][0])}</h3>` +
        o[k]
          .slice(1)
          .map((t) => `<p>${esc(t)}</p>`)
          .join(''),
    )
    .join('');

// Carga los dos documentos de ejemplo en los huecos vacíos (o en paneles nuevos si no hay).
export function loadSamples() {
  const free = panes.filter((p) => !p.kind && !p.busy);
  [
    ['norma-2019.docx', P, 'Edición 2019'],
    ['norma-2026.docx', v2, 'Edición 2026'],
  ].forEach(([n, o, ed], i) => {
    const p = free[i] || addPane();
    if (!p) return;
    p.fname = n;
    p.fkey = 'muestra-' + i;
    $('.fn', p.el).textContent = n;
    setHtml(p, build(o, ed), 'Ejemplo');
    $('[data-act=edit]', p.el).hidden = false;
    $('[data-act=save]', p.el).hidden = false;
    loadCm(p);
  });
  panes.forEach((p) => (p.w = p.root.clientWidth));
  requestAnimationFrame(() => {
    panes.forEach(scan);
    changed();
  });
}
