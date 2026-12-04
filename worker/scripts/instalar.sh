#!/bin/bash
# Instala o worker no launchd do Mac (roda sozinho, volta se cair; mantém o Mac acordado só enquanto edita).
#
# O macOS não deixa um serviço em segundo plano ler nada dentro de Documentos. Por isso este script (rodado no
# Terminal, que tem acesso) copia para ~/Library/Application Support/CreatorStaffy: o código do worker, os modelos
# do Whisper e uma cópia do _secrets/credentials.env (só o seu usuário lê). O _secrets continua sendo a fonte:
# mudou alguma chave, rode este script de novo. Decisão do Victor em 03/12.
#
# Uso: worker/scripts/instalar.sh          (instala/atualiza e liga)
#      worker/scripts/instalar.sh --seco   (só mostra o plist que seria instalado)
#      worker/scripts/instalar.sh --parar  (desliga e remove o serviço; a cópia fica, apague à mão se quiser)
set -euo pipefail
WORKER="$(cd "$(dirname "$0")/.." && pwd)"
RAIZ="$(cd "$WORKER/.." && pwd)"
SECRETS="$RAIZ/_secrets/credentials.env"
BASE="$HOME/Library/Application Support/CreatorStaffy"
APP="$BASE/worker"
COPIA="$BASE/credentials.env"
LOGS="$BASE/logs"
UV="$(command -v uv || echo "$HOME/.local/bin/uv")"
DESTINO="$HOME/Library/LaunchAgents/com.creatorstaffy.worker.plist"
ROTULO="gui/$(id -u)/com.creatorstaffy.worker"
PLIST="$(sed -e "s|__APP__|${APP}|g" -e "s|__SECRETS__|${COPIA}|g" -e "s|__LOGS__|${LOGS}|g" -e "s|__UV__|${UV}|g" "$WORKER/launchd/com.creatorstaffy.worker.plist")"
case "${1:-}" in
  --seco) echo "$PLIST"; exit 0 ;;
  --parar) launchctl bootout "$ROTULO" 2>/dev/null || true; rm -f "$DESTINO"; echo "Worker desligado."; exit 0 ;;
esac
[ -f "$SECRETS" ] || { echo "Falta $SECRETS"; exit 1; }
mkdir -p "$BASE/modelos" "$BASE/trabalho" "$LOGS" "$(dirname "$DESTINO")"
chmod 700 "$BASE"

echo "Copiando o worker para ${APP}…"
rsync -a --delete --exclude .venv --exclude __pycache__ --exclude .pytest_cache --exclude .ruff_cache "$WORKER/" "$APP/"

# modelos: lidos do credentials.env (pastas do creatoros), copiados uma vez (rsync só copia o que mudou)
set -a; source "$SECRETS"; set +a
for M in LARGE SMALL; do
  V="WHISPER_${M}_DIR"; ORIGEM="${!V:-}"
  [ -d "$ORIGEM" ] || { echo "$V não aponta para uma pasta: $ORIGEM"; exit 1; }
  echo "Copiando o modelo do Whisper ($M)…"
  rsync -a "$ORIGEM/" "$BASE/modelos/whisper-$(echo "$M" | tr '[:upper:]' '[:lower:]')/"
done

# cópia do credentials.env com os caminhos fora de Documentos no fim (a última linha de cada nome vale)
umask 077
{ cat "$SECRETS"; echo
  echo "# --- acrescentado pelo instalar.sh (caminhos fora de Documentos) ---"
  echo "WHISPER_LARGE_DIR=\"$BASE/modelos/whisper-large\""
  echo "WHISPER_SMALL_DIR=\"$BASE/modelos/whisper-small\""
  echo "WORK_DIR=\"$BASE/trabalho\""
} > "$COPIA"
chmod 600 "$COPIA"

(cd "$APP" && "$UV" sync -q --frozen --reinstall-package staffy-worker && set -a && source "$COPIA" && set +a && "$UV" run --frozen staffy-worker check-config)
echo "$PLIST" > "$DESTINO"
# desliga a versão anterior e espera o launchd soltar o serviço (sem isso: "Bootstrap failed: 5: Input/output error")
launchctl bootout "$ROTULO" 2>/dev/null || true
for _ in 1 2 3 4 5 6 7 8 9 10; do launchctl print "$ROTULO" >/dev/null 2>&1 || break; sleep 1; done
launchctl bootstrap "gui/$(id -u)" "$DESTINO" || { sleep 3; launchctl bootstrap "gui/$(id -u)" "$DESTINO"; }
echo "Worker instalado e ligado. Logs em $LOGS (worker.log e worker.err)."
