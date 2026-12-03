"""Headline, legenda e 5 hashtags (+ 2 alternativas de cada) no tom dela — regras do protótipo (app.js:505),
com as edições e reprovações recentes dela no pedido."""

import re

from pydantic import BaseModel

from staffy_worker.erros import ErroIA
from staffy_worker.ia import IA

REGRAS = {
    "headline": "UMA headline curta pra aparecer escrita no vídeo (até 8 palavras, pode ter 1 emoji no fim)",
    "legenda": "UMA legenda de post do TikTok (1 a 2 frases curtas, tom de amiga, termina chamando pro carrinho laranja, sem hashtags)",
    "hashtags": "EXATAMENTE 5 hashtags específicas do produto (nada genérico tipo #fyp ou #modafeminina), separadas por espaço",
}
PROIBIDAS = {"#fyp", "#foryou", "#viral", "#modafeminina", "#tiktok", "#paravoce"}
LOTE = 10


class Opcoes(BaseModel):
    headline: list[str]
    legenda: list[str]
    hashtags: list[str]


class Lote(BaseModel):
    videos: dict[str, Opcoes]


def problema(o: Opcoes) -> str | None:
    if not (len(o.headline) == len(o.legenda) == len(o.hashtags) == 3):
        return "cada campo precisa de exatamente 3 opções"
    for h in o.headline:
        if len(h.split()) > 9 or len([w for w in h.split() if re.search(r"\w", w)]) > 8:
            return f"headline com mais de 8 palavras: {h}"
    for leg in o.legenda:
        if "#" in leg:
            return "legenda não pode ter hashtag"
    for hs in o.hashtags:
        tags = hs.split()
        if len(tags) != 5 or not all(t.startswith("#") for t in tags):
            return f"hashtags precisam ser exatamente 5: {hs}"
        if PROIBIDAS & {t.lower() for t in tags}:
            return f"hashtag genérica proibida: {hs}"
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
    )


def escrever_textos(ia: IA, ctx: dict, videos: list[dict]) -> dict[int, dict]:
    """videos = [{n, fala}] → {n: {headline|legenda|hashtags: {hist: [x], i: 0, alts: [y, z]}}}; lote que o Claude
    não acerta fica de fora (o job segura esses vídeos)."""
    out: dict[int, dict] = {}
    for k in range(0, len(videos), LOTE):
        lote = videos[k : k + LOTE]
        lista = "\n".join(f'Vídeo {v["n"]}: "{v["fala"]}"' for v in lote)
        p = (
            _contexto(ctx)
            + f"\n\nVídeos (o que ela fala em cada um):\n{lista}\n\nPara cada vídeo, escreva 3 opções de cada campo:\n"
            + "\n".join(f"- {c}: {r}" for c, r in REGRAS.items())
            + "\nVarie entre os vídeos (não repita a mesma headline).\n"
            + 'Formato: {"videos": {"<n>": {"headline": [3], "legenda": [3], "hashtags": [3]}}}'
        )
        ns = {str(v["n"]) for v in lote}

        def validar(o: Lote, ns=ns) -> str | None:
            if set(o.videos) != ns:
                return f"precisa ter exatamente os vídeos {sorted(ns)}"
            for n, op in o.videos.items():
                if pr := problema(op):
                    return f"vídeo {n}: {pr}"
            return None

        try:
            r = ia.json(p, Lote, max_tokens=400 * len(lote) + 400, validar=validar)
        except ErroIA:
            continue  # esses vídeos ficam sem texto e são segurados (não chega vídeo sem legenda para ela)
        for n, op in r.videos.items():
            out[int(n)] = {c: {"hist": [getattr(op, c)[0]], "i": 0, "alts": getattr(op, c)[1:]} for c in REGRAS}
    return out
