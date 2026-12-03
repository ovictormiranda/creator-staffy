"""Claude pela API: pede JSON, valida com pydantic, tenta de novo uma vez e soma o custo."""

import base64
import json
import re
from pathlib import Path

from pydantic import BaseModel, ValidationError

from staffy_worker.erros import ErroIA

# US$ por milhão de tokens (entrada, saída). Ajustável sem mexer no resto.
PRECOS = {"haiku": (1.0, 5.0), "sonnet": (3.0, 15.0), "opus": (15.0, 75.0)}
_bloco = re.compile(r"\{.*\}", re.S)


def _preco(modelo: str) -> tuple[float, float]:
    return next((v for k, v in PRECOS.items() if k in modelo), PRECOS["sonnet"])


class IA:
    def __init__(self, cliente, modelo: str, modelo_imagem: str):
        self.cliente, self.modelo, self.modelo_imagem = cliente, modelo, modelo_imagem
        self.custo_usd = 0.0

    def json(self, prompt: str, esquema: type[BaseModel], imagens: list[Path] | None = None, max_tokens: int = 800,
             validar=None) -> BaseModel:  # fmt: skip
        """`validar(obj) -> str | None` é uma regra extra; o texto devolvido vai junto no novo pedido."""
        modelo = self.modelo_imagem if imagens else self.modelo
        conteudo = [
            {
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": "image/jpeg",
                    "data": base64.b64encode(p.read_bytes()).decode(),
                },
            }
            for p in imagens or []
        ]
        pedido = prompt + "\n\nResponda só com JSON, sem texto em volta."
        erro = problema = ""
        for _ in range(2):
            try:
                r = self.cliente.messages.create(
                    model=modelo,
                    max_tokens=max_tokens,
                    messages=[{"role": "user", "content": [*conteudo, {"type": "text", "text": pedido + erro}]}],
                )
            except Exception as e:  # pedido recusado (imagem grande demais, etc.): segura o item, não derruba o job
                st = getattr(e, "status_code", None)
                if isinstance(st, int) and 400 <= st < 500 and st not in (408, 429):
                    raise ErroIA(f"pedido recusado pela API ({st})") from e
                raise
            ent, sai = _preco(modelo)
            self.custo_usd += (r.usage.input_tokens * ent + r.usage.output_tokens * sai) / 1e6
            texto = "".join(getattr(b, "text", "") for b in r.content)
            try:
                m = _bloco.search(texto)
                obj = esquema.model_validate(json.loads(m.group(0) if m else texto))
                problema = validar(obj) if validar else None
                if not problema:
                    return obj
                erro = f"\n\nA resposta anterior não serviu: {problema}. Corrija."
            except (json.JSONDecodeError, ValidationError) as e:
                problema = f"{type(e).__name__}" + (
                    " (resposta cortada: max_tokens)" if getattr(r, "stop_reason", "") == "max_tokens" else ""
                )
                erro = f"\n\nA resposta anterior não era o JSON pedido ({type(e).__name__}). Siga o formato."
        raise ErroIA(f"resposta fora do formato {esquema.__name__}: {problema}")
