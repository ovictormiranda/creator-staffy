"""Progresso da edição para a barra na sessão: etapa, quanto dela já foi e a porcentagem geral (pesos pelo
teste real da Clea, 18 min para 8 min de bruto). Envia no máximo a cada 5 s, e sempre na troca de etapa."""

import time
from collections.abc import Callable

PESOS_PRO = {
    "baixar": 3,
    "transcrever": 25,
    "segmentar": 5,
    "revisar": 2,
    "historia": 1,
    "planejar": 1,
    "revisar_plano": 1,
    "montar": 41,
    "conferir": 15,
    "textos": 4,
    "publicar": 2,
}
# 08c: no PRO MAX o agente faz de segmentar a montar
PESOS_PROMAX = {"baixar": 3, "transcrever": 15, "agente": 70, "conferir": 8, "textos": 2, "publicar": 2}
PESOS = PESOS_PRO
ORDEM = list(PESOS)
INTERVALO_S = 5.0
FATOR_PREVISAO = 2.2  # minutos de edição por minuto de bruto, no Mac do Victor
FATOR_PREVISAO_PROMAX = 8.0


class Progresso:
    def __init__(self, banco, job_id: str, agora: Callable[[], float] = time.monotonic, nivel: str = "pro"):
        self.banco, self.job_id, self.agora = banco, job_id, agora
        self.pesos = PESOS_PROMAX if nivel == "pro_max" else PESOS_PRO
        self.fator = FATOR_PREVISAO_PROMAX if nivel == "pro_max" else FATOR_PREVISAO
        self.etapa_atual = "baixar"
        self.feito = self.total = 0
        self.pct = 0.0
        self.previsto_s: int | None = None
        self._ultimo = -1e9

    def _calcular(self) -> float:
        ordem = list(self.pesos)
        i = ordem.index(self.etapa_atual) if self.etapa_atual in ordem else 0
        base = sum(self.pesos[e] for e in ordem[:i])
        frac = min(1.0, self.feito / self.total) if self.total else 0.0
        return round(base + self.pesos.get(self.etapa_atual, 0) * frac, 1)

    def _enviar(self, forcar: bool = False) -> None:
        self.pct = max(self.pct, self._calcular())  # nunca volta para trás
        if not forcar and self.agora() - self._ultimo < INTERVALO_S:
            return
        self._ultimo = self.agora()
        dados = {"etapa": self.etapa_atual, "feito": self.feito, "total": self.total, "pct": self.pct}
        if self.previsto_s:
            dados["previsto_s"] = self.previsto_s
        try:
            self.banco.progresso(self.job_id, dados)
        except Exception:
            pass  # a barra é só informação: falha aqui não para a edição

    def etapa(self, nome: str) -> None:
        self.etapa_atual, self.feito, self.total = nome, 0, 0
        self._enviar(forcar=True)

    def avanco(self, feito: int, total: int) -> None:
        self.feito, self.total = feito, total
        self._enviar(forcar=feito >= total)

    def previsao(self, duracao_bruto_s: float) -> None:
        self.previsto_s = int(duracao_bruto_s * self.fator + 60)
        self._enviar(forcar=True)
