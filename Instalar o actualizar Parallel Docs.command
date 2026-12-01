#!/bin/zsh
# Compila la versión instalable y la abre en Edge o Chrome para instalarla (botón «Instalar») o actualizarla.
# Una vez instalada, la aplicación funciona sin este servidor y sin conexión.
# Para terminar: cerrar esta ventana de Terminal (o pulsar Ctrl + C).
cd "$(dirname "$0")/app" || exit 1
echo "Compilando Parallel Docs…"
npm run build || { echo "La compilación ha fallado."; exit 1; }
URL=http://localhost:4173
(sleep 2; open -a "Microsoft Edge" $URL 2>/dev/null || open -a "Google Chrome" $URL 2>/dev/null || open $URL) &
echo "Abriendo $URL. Pulsa «Instalar» en la cabecera. No cierres esta ventana hasta terminar."
npm run preview -- --port 4173 --strictPort
