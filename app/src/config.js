// Parallel Docs · © 2026 Roi Branco
// SPDX-License-Identifier: AGPL-3.0-only
// Constantes de la aplicación.
// El nombre se define en un único sitio: el archivo .env (VITE_APP_NAME).
export const APP_NAME = import.meta.env.VITE_APP_NAME;
export const AUTHOR = import.meta.env.VITE_APP_AUTHOR;
export const SOURCE_URL = import.meta.env.VITE_SOURCE_URL || '';
export const GUIDE = 0.25; // línea de lectura: fracción de la altura del panel
export const LET = 'ABCD'; // letras de los paneles
export const MAXP = 4; // máximo de paneles
export const MINP = 2; // huecos que se ven siempre, aunque estén vacíos
