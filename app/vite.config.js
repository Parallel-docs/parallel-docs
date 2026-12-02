import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const TIPOS_DE_ARCHIVO = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt'],
  'text/markdown': ['.md'],
};

export default defineConfig(({ mode }) => {
  const nombre = loadEnv(mode, process.cwd(), 'VITE_').VITE_APP_NAME;
  return {
    // Rutas relativas: la aplicación funciona igual en la raíz de un dominio que en una subcarpeta.
    base: './',
    plugins: [
      VitePWA({
        registerType: 'autoUpdate', // al publicar una versión nueva, se aplica en la siguiente apertura
        injectRegister: false, // el registro se hace en src/pwa.js
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: nombre,
          short_name: nombre,
          description:
            'Lector de concordancias: coteja hasta cuatro normas en paralelo, artículo por artículo.',
          lang: 'es',
          display: 'standalone',
          start_url: '.',
          scope: '.',
          theme_color: '#0b1f4b',
          background_color: '#e6eaf2',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          // «Abrir con»: solo lo respetan Chrome y Edge de escritorio.
          file_handlers: [{ action: '.', accept: TIPOS_DE_ARCHIVO }],
        },
        workbox: {
          // La versión nueva sustituye a la anterior en cuanto se descarga, sin esperar a que se
          // cierren todas las ventanas. Hay que decirlo aquí porque el registro es manual
          // (injectRegister: false) y en ese caso el complemento no lo activa por su cuenta.
          skipWaiting: true,
          clientsClaim: true,
          // Todo lo necesario para trabajar sin conexión, incluidas las librerías que se cargan al exportar.
          globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
      }),
    ],
    // Las pruebas unitarias (Vitest) y las de navegador (Playwright) viven en carpetas distintas.
    test: { include: ['tests/unit/**/*.test.js'] },
  };
});
