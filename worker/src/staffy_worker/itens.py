"""Item da montagem: um gancho (G), módulo (M) ou final/CTA (F), cortado de um bruto (fonte)."""

import re
from dataclasses import asdict, dataclass, replace
from typing import Literal

#: G gancho, M módulo, F final/CTA; C cena do único ou trecho do avulso (sem numeração G/M/F) — 08b
Tipo = Literal["G", "M", "F", "C"]
#: módulo de tamanho (vai sempre no fim do corpo)
TAM = re.compile(r"tamanho|veste d[oa]|visto (o )?\d|numera|uso (o )?\d|p ao g", re.I)


@dataclass(frozen=True)
class Item:
    i: int
    tipo: Tipo
    canto: str
    fonte: str
    s: float
    e: float
    texto: str
    k: str | None = None
    origem: Literal["fala", "take"] = "fala"
    #: 08c: assunto — itens do mesmo grupo nunca entram juntos no mesmo vídeo (revisor ou agente marcam)
    grp: str | None = None
    #: 08c: item que cola logo depois deste no vídeo (tamanhos falados em dois módulos); nunca entra sozinho
    anexo: int | None = None
    #: 15: pedaços (s, e) emendados num trecho só (vazios do meio cortados); None = um corte só, de s a e
    partes: tuple[tuple[float, float], ...] | None = None

    @property
    def dur(self) -> float:
        """Duração no vídeo: com pedaços, a soma deles (os vazios cortados não contam)."""
        if self.partes:
            return round(sum(b - a for a, b in self.partes), 3)
        return round(self.e - self.s, 3)

    def com(self, **kw) -> "Item":
        return replace(self, **kw)


def para_json(itens: list[Item]) -> list[dict]:
    return [asdict(x) for x in itens]


def de_json(xs: list[dict]) -> list[Item]:
    out = []
    for x in xs:
        p = x.get("partes")
        out.append(Item(**{**x, "partes": tuple(tuple(t) for t in p) if p else None}))
    return out


def renumerar(itens: list[Item]) -> list[Item]:
    return [x.com(i=n) for n, x in enumerate(itens)]
