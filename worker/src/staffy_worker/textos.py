"""Headline, legenda e 5 hashtags (+ 2 alternativas de cada) no tom dela — regras do protótipo (app.js:505),
com as edições e reprovações recentes dela no pedido."""

import re

from pydantic import BaseModel, Field

from staffy_worker.erros import ErroIA
from staffy_worker.ia import IA

REGRAS = {
    "headline": "UMA headline curta pra aparecer escrita no vídeo (até 8 palavras, pode ter 1 emoji no fim)",
    "legenda": "UMA legenda de post do TikTok (1 a 2 frases curtas, tom de amiga, termina chamando pro carrinho laranja, sem hashtags)",
    "hashtags": "EXATAMENTE 5 hashtags específicas do produto (nada genérico tipo #fyp ou #modafeminina), separadas por espaço",
}
PROIBIDAS = {"#fyp", "#foryou", "#viral", "#modafeminina", "#tiktok", "#paravoce"}
LOTE = 5


class Opcoes(BaseModel):
    headline: list[str] = Field(min_length=1)
    legenda: list[str] = Field(min_length=1)
    hashtags: list[str] = Field(min_length=1)


class Lote(BaseModel):
    videos: dict[str, Opcoes]


def _palavras(h: str) -> int:
    return len([w for w in h.split() if re.search(r"\w", w)])


def _tags(hs: str) -> str:
    ts: list[str] = []
    for t in hs.replace(",", " ").split():
        t = "#" + t.lstrip("#")
        if len(t) > 1 and t.lower() not in PROIBIDAS and t.lower() not in {x.lower() for x in ts}:
            ts.append(t)
    return " ".join(ts[:5])


def arrumar(o: Opcoes) -> Opcoes:
    """Conserta o que não muda o sentido (hashtags sem #, repetidas, genéricas ou mais de 5) e descarta as opções
    fora das regras; o vídeo só falha se um campo ficar sem nenhuma opção boa."""
    return Opcoes.model_construct(
        headline=[h.strip() for h in o.headline if h.strip() and _palavras(h) <= 8][:3],
        legenda=[x.strip() for x in o.legenda if x.strip() and "#" not in x][:3],
        hashtags=[t for t in (_tags(h) for h in o.hashtags) if len(t.split()) == 5][:3],
    )


def problema(o: Opcoes) -> str | None:
    for c in REGRAS:
        if not getattr(o, c):
            return f"{c}: nenhuma opção dentro das regras"
    return None


def _contexto(ctx: dict) -> str:
    eds = "\n".join(
        f'- {e["campo"]}: sugestão "{e["antes"]}" → ela deixou "{e["depois"]}"' for e in ctx.get("edicoes", [])[:12]
    )
    reps = "\n".join(f"- {m}" for m in ctx.get("reprovacoes", [])[:8])
    return (
        f'Creator de TikTok Shop, nicho {ctx.get("nicho") or "moda"}, produto "{ctx["produto"]}".'
        + (f"\n\nComo ela costuma editar os textos:\n{eds}" if eds else "")
        + (f"\n\nMotivos de vídeos que ela reprovou:\n{reps}" if reps else "")
        + (f'\n\nPedido da creator (seguir à risca): "{ctx["observacoes"]}"' if ctx.get("observacoes") else "")
    )


def escrever_textos(ia: IA, ctx: dict, videos: list[dict], erros: list[str] | None = None) -> dict[int, dict]:
    """videos = [{n, fala}] → {n: {headline|legenda|hashtags: {hist: [x], i: 0, alts: [...]}}}. Em lotes de 5; o que vier
    bom fica, o que não passar nas regras vai num 2º pedido só com esses; o que ainda falhar fica de fora (o job
    segura esses vídeos) e o motivo vai em `erros`."""
    out: dict[int, dict] = {}
    pendentes = list(videos)
    for rodada in range(2):
        falhos: list[dict] = []
        for k in range(0, len(pendentes), LOTE):
            lote = pendentes[k : k + LOTE]
            lista = "\n".join(f'Vídeo {v["n"]}: "{v["fala"]}"' for v in lote)
            p = (
                _contexto(ctx)
                + f"\n\nVídeos (o que ela fala em cada um):\n{lista}\n\nPara cada vídeo, escreva 3 opções de cada campo:\n"
                + "\n".join(f"- {c}: {r}" for c, r in REGRAS.items())
                + "\nVarie entre os vídeos (não repita a mesma headline).\n"
                + 'Formato: {"videos": {"<n>": {"headline": [3], "legenda": [3], "hashtags": [3]}}}'
                + (
                    "\nAtenção: na tentativa anterior estes vídeos saíram fora das regras; confira cada regra."
                    if rodada
                    else ""
                )
            )
            try:
                r = ia.json(p, Lote, max_tokens=900 * len(lote) + 500)
            except ErroIA as e:
                (erros if erros is not None else []).append(str(e))
                falhos += lote
                continue
            for v in lote:
                op = r.videos.get(str(v["n"]))
                op = arrumar(op) if op else None
                pr = problema(op) if op else "vídeo ausente na resposta"
                if pr:
                    (erros if erros is not None else []).append(f"vídeo {v['n']}: {pr}")
                    falhos.append(v)
                    continue
                out[int(v["n"])] = {
                    c: {"hist": [getattr(op, c)[0]], "i": 0, "alts": getattr(op, c)[1:]} for c in REGRAS
                }
        pendentes = falhos
        if not pendentes:
            break
    return out


def contexto_dos_textos(banco, sessao: dict, cfg: dict, creator_id: str) -> dict:
    """Produto, nicho e o que ela ensinou (edições de texto e motivos de reprovação) — para os textos e o agente."""
    produto = banco.produto(sessao.get("produto_id")) or {}
    evs = banco.eventos_texto(creator_id)
    return {
        "produto": produto.get("nome") or cfg.get("produto_nome") or "produto",
        "nicho": produto.get("nicho"),
        "edicoes": [{"campo": (e.get("depois") or {}).get("campo"), "antes": e.get("antes"), "depois": (e.get("depois") or {}).get("texto")}
                    for e in evs if e.get("tipo") == "editar" and isinstance(e.get("depois"), dict)],
        "reprovacoes": [e.get("motivo") for e in evs if e.get("tipo") == "reprovar" and e.get("motivo")],
    }  # fmt: skip
