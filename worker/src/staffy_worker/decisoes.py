"""Pontos de decisão do Claude (desenho de 29/11, abordagem A): entrada mínima, JSON validado."""

from pathlib import Path
from typing import Literal

from pydantic import BaseModel

from staffy_worker.ia import IA
from staffy_worker.itens import Item
from staffy_worker.transcrever import Palavra


class Escolha(BaseModel):
    escolhida: str
    motivo: str = ""


def escolher_take(ia: IA, tentativas: list[dict]) -> str:
    """1. Repetição sem "ESSA É A BOA": qual tentativa usar."""
    linhas = "\n".join(f'- id {t["id"]} (tentativa {t["tentativa"]}): "{t["texto"]}"' for t in tentativas)
    p = (
        "Você edita vídeos de uma creator de TikTok Shop. Ela gravou o mesmo trecho mais de uma vez e não marcou a boa.\n"
        f"Tentativas transcritas:\n{linhas}\n\nEscolha a melhor: completa, sem tropeço, sem frase cortada; em empate, a mais recente.\n"
        'Formato: {"escolhida": "<id>", "motivo": "<curto>"}'
    )
    ids = {t["id"] for t in tentativas}
    r = ia.json(p, Escolha, validar=lambda o: None if o.escolhida in ids else "o id precisa ser um dos listados")
    return r.escolhida


class Pausa(BaseModel):
    acao: Literal["inteiro", "antes", "depois"]
    motivo: str = ""


def trecho_com_pausa(ia: IA, item: Item, palavras: list[Palavra], pausa_em: float) -> Item:
    """2. Item com pausa interna longa: fica inteiro, só antes ou só depois da pausa."""
    antes = "".join(w.w for w in palavras if w.e <= pausa_em).strip()
    depois = "".join(w.w for w in palavras if w.s > pausa_em).strip()
    tipo = {"G": "gancho", "M": "módulo", "F": "final (CTA)"}[item.tipo]
    p = (
        f'Um {tipo} de vídeo de TikTok Shop tem uma pausa longa no meio.\nAntes da pausa: "{antes}"\nDepois: "{depois}"\n'
        "Se as duas partes formam uma fala só (ex.: 'Vermelho… rosa… eu peguei as duas'), responda inteiro; se a primeira parte "
        "foi uma tentativa abandonada, responda depois; se o que vem depois é outro assunto, responda antes.\n"
        'Formato: {"acao": "inteiro" | "antes" | "depois", "motivo": "<curto>"}'
    )
    r = ia.json(p, Pausa)
    if r.acao == "antes":
        fim = max((w.e for w in palavras if w.e <= pausa_em), default=item.e)
        return item.com(e=round(fim + 0.1, 3), texto=antes)
    if r.acao == "depois":
        ini = min((w.s for w in palavras if w.s > pausa_em), default=item.s)
        return item.com(s=round(max(item.s, ini - 0.12), 3), texto=depois)
    return item


class Grupos(BaseModel):
    cenarios: list[int]


def agrupar_cenarios(ia: IA, quadros: list[Path], n: int) -> list[str]:
    """3. Quadros (um por item, na ordem) → cenário de cada um (A, B, …)."""
    p = (
        f"As {len(quadros)} imagens são quadros de trechos de uma gravação, na ordem. Ela gravou em {n} cenários "
        "(fundos/lugares diferentes), um de cada vez. Diga o cenário de cada imagem, numerando na ordem em que aparecem (1 = primeiro).\n"
        f'Formato: {{"cenarios": [1, 1, 2, ...]}} com exatamente {len(quadros)} números entre 1 e {n}.'
    )
    r = ia.json(p, Grupos, imagens=quadros,
                validar=lambda o: None if len(o.cenarios) == len(quadros) and all(1 <= c <= n for c in o.cenarios) else "tamanho ou números errados")  # fmt: skip  # noqa: E501
    return ["ABCDEFGHIJ"[c - 1] for c in r.cenarios]


class Folha(BaseModel):
    ok: bool
    problema: str = ""


def revisar_folha(ia: IA, folha: Path) -> tuple[bool, str]:
    """4. Folha de contato do vídeo final: algo que não pode chegar a ela?"""
    p = (
        "Esta é a folha de contato (2 quadros por segundo, em ordem) de um vídeo vertical de TikTok Shop editado automaticamente.\n"
        "Reprove só se houver: quadro preto ou congelado, a creator mexendo no celular/câmera, corte que pula no meio de um movimento "
        "de um jeito estranho, ou trecho que claramente não é dela falando para a câmera.\n"
        'Formato: {"ok": true | false, "problema": "<curto, vazio se ok>"}'
    )
    r = ia.json(p, Folha, imagens=[folha])
    return r.ok, r.problema
