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
    # ~3 tokens por número + folga para o que o Claude escreve antes do JSON (gravação longa cortava em 800)
    r = ia.json(p, Grupos, imagens=quadros, max_tokens=max(2000, 400 + 8 * len(quadros)),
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


class TrechoCena(BaseModel):
    de: int | None = None
    ate: int | None = None
    depois_de: int | None = None
    antes_de: int | None = None


class Cenas(BaseModel):
    cenas: list[TrechoCena | None]


def alinhar_cenas(ia: IA, beats: list[dict], frases: list[dict]) -> list[tuple[str, float, float, str] | None]:
    """08b, vídeo único gravado num bruto longo: para cada cena, o trecho da tentativa que fica — a ÚLTIMA, ou a que
    vem logo depois de "essa é a boa" (a frase "essa é a boa" não entra). Devolve (fonte, s, e, texto) ou None."""
    cenas = "\n".join(f"{n + 1}. {b.get('cena', '')}: {b.get('o_que', '')}" for n, b in enumerate(beats))
    linhas = "\n".join(f'[{f["i"]}] ({f["fonte"]} {f["s"]:.1f}–{f["e"]:.1f}s) "{f["texto"]}"' for f in frases)
    p = (
        "Você edita um vídeo único de uma creator de TikTok Shop: um roteiro de cenas, gravado num arquivo só, "
        "com várias tentativas de cada cena.\n"
        f"Cenas, na ordem:\n{cenas}\n\nFrases transcritas (índice, arquivo, tempo, texto):\n{linhas}\n\n"
        "Para cada cena, diga qual trecho usar: a ÚLTIMA tentativa dela, ou a que vem logo depois de ela dizer "
        '"essa é a boa" (essa frase não entra). Cena falada: {"de": i, "ate": j} (frases i a j, no mesmo arquivo). '
        'Cena sem fala (só imagem): {"depois_de": i, "antes_de": j} (o intervalo entre duas frases do mesmo arquivo). '
        "Se a cena não aparece na gravação: null. Na dúvida, null.\n"
        'Formato: {"cenas": [<uma entrada por cena, na ordem>]}'
    )
    por_i = {f["i"]: f for f in frases}

    def validar(o: Cenas) -> str | None:
        if len(o.cenas) != len(beats):
            return f"são {len(beats)} cenas, uma entrada para cada"
        for c in o.cenas:
            if c is None:
                continue
            if c.de is not None and c.ate is not None:
                a, b = por_i.get(c.de), por_i.get(c.ate)
                if not a or not b or c.de > c.ate or a["fonte"] != b["fonte"]:
                    return "de/ate precisam ser índices listados, em ordem e do mesmo arquivo"
            elif c.depois_de is not None and c.antes_de is not None:
                a, b = por_i.get(c.depois_de), por_i.get(c.antes_de)
                if not a or not b or c.depois_de >= c.antes_de or a["fonte"] != b["fonte"]:
                    return "depois_de/antes_de precisam ser índices listados, em ordem e do mesmo arquivo"
            else:
                return 'cada cena é {"de","ate"}, {"depois_de","antes_de"} ou null'
        return None

    r = ia.json(p, Cenas, validar=validar, max_tokens=1200)
    out: list[tuple[str, float, float, str] | None] = []
    for c in r.cenas:
        if c is None:
            out.append(None)
        elif c.de is not None and c.ate is not None:
            fs = [por_i[k] for k in range(c.de, c.ate + 1) if k in por_i]
            out.append((fs[0]["fonte"], fs[0]["s"], fs[-1]["e"], " ".join(f["texto"] for f in fs)))
        else:
            a, b = por_i[c.depois_de], por_i[c.antes_de]
            s, e = round(a["e"] + 0.1, 3), round(b["s"] - 0.1, 3)
            out.append((a["fonte"], s, e, "") if e - s >= 0.5 else None)
    return out


class CortesAvulso(BaseModel):
    ficam: list[int]
    nao_atendido: str | None = None


def cortes_avulso(ia: IA, frases: list[dict], obs: str) -> tuple[list[int], str | None]:
    """08b, avulso com "cortar pausas e erros": quais frases ficam (erros, repetições e falsos começos saem), sempre
    na ordem em que ela falou. `nao_atendido`: parte das observações que um corte não resolve (ex.: trocar música)."""
    linhas = "\n".join(f'[{f["i"]}] "{f["texto"]}"' for f in frases)
    p = (
        "Você edita um vídeo avulso de uma creator de TikTok Shop. Corte erros, repetições, falsos começos e frases "
        "pela metade; quando ela repete uma frase, fica a última versão completa. Não reordene nada.\n"
        + (f'Observações dela (seguir à risca): "{obs}"\n' if obs.strip() else "")
        + f"Frases, na ordem:\n{linhas}\n\n"
        'Formato: {"ficam": [<índices das frases que ficam>], "nao_atendido": "<o que das observações um corte não '
        'resolve, ou null>"}'
    )
    validos = {f["i"] for f in frases}

    def validar(o: CortesAvulso) -> str | None:
        if not o.ficam:
            return "pelo menos uma frase fica"
        if any(i not in validos for i in o.ficam):
            return "use só índices listados"
        return None

    r = ia.json(p, CortesAvulso, validar=validar, max_tokens=1200)
    return sorted(set(r.ficam)), (r.nao_atendido or None)
