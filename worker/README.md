# Worker do Creator Staffy

Edição automática no Mac (Python + ffmpeg + faster-whisper + Claude). Ver `../docs/architecture.md` (Worker de edição no Mac) e `../docs/onboarding.md` (instalação).

```bash
uv run staffy-worker check-config
uv run pytest
uv run staffy-worker rodar              # laço da fila (o launchd faz isso)
uv run staffy-worker processar <job>    # um job agora
uv run staffy-worker referencia clea    # bruto real de referência, sem banco nem R2
uv run pytest -m "not referencia"       # rápido; -m referencia usa CREATOROS_DIR
```
