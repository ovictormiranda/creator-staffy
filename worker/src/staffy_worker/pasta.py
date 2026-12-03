"""Pasta de trabalho de um job: o que cada etapa já terminou fica em estado.json (para retomar)."""

import json
import os
from pathlib import Path
from typing import Any


class Pasta:
    def __init__(self, raiz: Path, job_id: str):
        self.dir = Path(raiz) / job_id
        self.dir.mkdir(parents=True, exist_ok=True)
        self._arq = self.dir / "estado.json"

    def _estado(self) -> dict[str, Any]:
        return json.loads(self._arq.read_text()) if self._arq.exists() else {}

    def feito(self, etapa: str) -> bool:
        return etapa in self._estado()

    def ler(self, etapa: str) -> Any:
        return self._estado()[etapa]

    def marcar(self, etapa: str, dados: Any) -> None:
        e = self._estado()
        e[etapa] = dados
        tmp = self._arq.with_suffix(".tmp")
        tmp.write_text(json.dumps(e, ensure_ascii=False))
        os.replace(tmp, self._arq)
