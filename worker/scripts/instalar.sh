#!/bin/bash
# Instala o worker no launchd do Mac (roda sozinho, volta se cair; mantém o Mac acordado só enquanto edita).
# Uso: worker/scripts/instalar.sh          (instala e liga)
#      worker/scripts/instalar.sh --seco   (só mostra o plist que seria instalado)
#      worker/scripts/instalar.sh --parar  (desliga e remove)
set -euo pipefail
WORKER="$(cd "$(dirname "$0")/.." && pwd)"
RAIZ="$(cd "$WORKER/.." && pwd)"
SECRETS="$RAIZ/_secrets/credentials.env"
LOGS="$RAIZ/dados/worker"
UV="$(command -v uv || echo "$HOME/.local/bin/uv")"
DESTINO="$HOME/Library/LaunchAgents/com.creatorstaffy.worker.plist"
PLIST="$(sed -e "s|__WORKER__|$WORKER|g" -e "s|__SECRETS__|$SECRETS|g" -e "s|__LOGS__|$LOGS|g" -e "s|__UV__|$UV|g" "$WORKER/launchd/com.creatorstaffy.worker.plist")"
case "${1:-}" in
  --seco) echo "$PLIST"; exit 0 ;;
  --parar) launchctl bootout "gui/$(id -u)/com.creatorstaffy.worker" 2>/dev/null || true; rm -f "$DESTINO"; echo "Worker desligado."; exit 0 ;;
esac
[ -f "$SECRETS" ] || { echo "Falta $SECRETS"; exit 1; }
mkdir -p "$LOGS" "$(dirname "$DESTINO")"
(cd "$WORKER" && "$UV" sync -q && set -a && source "$SECRETS" && set +a && "$UV" run staffy-worker check-config)
echo "$PLIST" > "$DESTINO"
launchctl bootout "gui/$(id -u)/com.creatorstaffy.worker" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$DESTINO"
echo "Worker instalado e ligado. Logs em $LOGS (worker.log e worker.err)."
