#!/bin/zsh
# Doble clic para usar Parallel Docs. Arranca el servidor local si hace falta y abre el navegador.
# Para apagarlo: cerrar esta ventana de Terminal (o pulsar Ctrl + C).
cd "$(dirname "$0")/app" || exit 1
if curl -s -o /dev/null http://localhost:5173; then
  echo "Parallel Docs ya estaba en marcha. Abriendo el navegador…"
  open http://localhost:5173
  exit 0
fi
echo "Arrancando Parallel Docs. No cierres esta ventana mientras la uses."
npm run dev -- --port 5173 --strictPort --open
