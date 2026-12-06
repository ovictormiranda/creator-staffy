"""Conferência dos vídeos de um job: sync, desvio do áudio, 1ª/última palavra de cada trecho e a folha de
contato olhada pelo Claude. Vídeo barrado não sobe; o motivo fica no log."""

from pathlib import Path

import numpy as np

from staffy_worker import conferir as cf
from staffy_worker import decisoes
from staffy_worker.erros import ErroIA
from staffy_worker.render import duracao_video, nome_trecho


def conferir_videos(
    plano, por_i, finais: dict[str, str], audio: dict, pasta, deps, ao_avancar=None, checar_palavras: bool = True
) -> list[dict]:
    """`checar_palavras=False` (avulso sem cortes): pula a 1ª/última palavra; trecho sem texto nunca confere palavra."""
    dc = pasta.dir / "conferir"
    dc.mkdir(exist_ok=True)
    ver_trecho: dict[str, str | None] = {}
    out = []
    for v in plano:
        final = Path(finais[str(v.n)])
        motivo = cf.checar_sync(final)
        trechos = [pasta.dir / "trechos" / nome_trecho(i, z) for i, z in zip(v.seq, v.zoom, strict=True)]
        if not motivo:
            for t in trechos:
                motivo = motivo or cf.checar_sync(t)
        if not motivo:
            for t in trechos:
                motivo = motivo or cf.checar_amostras(t)
        if not motivo:
            durs = [duracao_video(t) for t in trechos]
            inicios = list(np.cumsum([0.0, *durs[:-1]]))
            fontes = [(audio[por_i[i].fonte][0], round(por_i[i].s * 30) / 30) for i in v.seq]
            sr = audio[por_i[v.seq[0]].fonte][1]
            if all(audio[por_i[i].fonte][1] == sr for i in v.seq):
                # 15: trecho em pedaços só bate com a fonte (contínua a partir de s) até o fim do 1º pedaço
                lag = [min(d, round(p[0][1] * 30) / 30 - round(p[0][0] * 30) / 30) if (p := por_i[i].partes) else d
                       for i, d in zip(v.seq, durs, strict=True)]  # fmt: skip
                motivo = cf.checar_lag(final, inicios, fontes, sr, dc, lag)
        if not motivo and checar_palavras:
            for i, t in zip(v.seq, trechos, strict=True):
                if not por_i[i].texto.strip():
                    continue
                if t.name not in ver_trecho:
                    ver_trecho[t.name] = deps.ver(t, por_i[i].texto)
                motivo = motivo or ver_trecho[t.name]
        capa = cf.capa(final, dc / f"{v.n:02d}.jpg")
        if not motivo:
            try:
                ok, problema = decisoes.revisar_folha(deps.ia, cf.folha_de_contato(final, dc / f"{v.n:02d}.folha.jpg"))
                motivo = None if ok else f"revisão da imagem: {problema or 'problema'}"
            except ErroIA:
                motivo = "revisão automática indisponível"
        out.append({"n": v.n, "ok": motivo is None, "motivo": motivo, "capa": str(capa)})
        if ao_avancar:
            ao_avancar(len(out), len(plano))
    return out
