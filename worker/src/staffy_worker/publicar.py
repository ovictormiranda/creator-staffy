"""Sobe finais e capas no R2 e publica no banco de uma vez. Os ids dos vídeos são criados antes do upload e
guardados na pasta do job: retomar não duplica nada."""

import uuid
from pathlib import Path

from staffy_worker.itens import Item
from staffy_worker.pasta import Pasta
from staffy_worker.planejar import Video


def nome_do_video(v: Video, itens: dict[int, Item], todos: list[Item]) -> str:
    """ "G3 · M1 M2 Tam · CTA2", com a numeração de cada tipo na ordem em que ela gravou."""
    from staffy_worker.planejar import TAM

    num: dict[int, str] = {}
    cont = {"G": 0, "M": 0, "F": 0}
    for x in todos:
        if x.tipo == "M" and TAM.search(x.texto):
            num[x.i] = "Tam"
            continue
        cont[x.tipo] += 1
        num[x.i] = {"G": "G", "M": "M", "F": "CTA"}[x.tipo] + str(cont[x.tipo])
    partes = [num[i] for i in v.seq]
    return f"{partes[0]} · {' '.join(partes[1:-1])} · {partes[-1]}" if len(partes) > 2 else " · ".join(partes)


def ids_dos_videos(pasta: Pasta, ns: list[int]) -> dict[int, str]:
    ids = pasta.ler("ids") if pasta.feito("ids") else {}
    novos = {str(n): str(uuid.uuid4()) for n in ns if str(n) not in ids}
    if novos:
        ids = {**ids, **novos}
        pasta.marcar("ids", ids)
    return {int(n): i for n, i in ids.items()}


def publicar(job: dict, status: str, aprovados: list[dict], resumo: dict, r2, banco, pasta: Pasta) -> int:
    """aprovados = [{n, final: Path, capa: Path, nome, fala, duracao_s, textos, status?, motivo?}]. 08b: barrados também
    sobem (`status="barrado"` + motivo); o banco os esconde da creator até o operador liberar."""
    ids = ids_dos_videos(pasta, [a["n"] for a in aprovados])
    subidos = set(pasta.ler("subidos")) if pasta.feito("subidos") else set()
    c, s = job["creator_id"], job["sessao_id"]
    videos = []
    for a in aprovados:
        vid = ids[a["n"]]
        k_final, k_capa = f"c/{c}/final/{s}/{vid}.mp4", f"c/{c}/capas/{s}/{vid}.jpg"
        if vid not in subidos:
            r2.subir(Path(a["final"]), k_final, "video/mp4")
            r2.subir(Path(a["capa"]), k_capa, "image/jpeg")
            subidos.add(vid)
            pasta.marcar("subidos", sorted(subidos))
        videos.append({"id": vid, "n": a["n"], "nome": a["nome"], "fala": a["fala"], "duracao_s": a["duracao_s"],
                       "r2_key": k_final, "capa_r2_key": k_capa, "textos": a["textos"],
                       "status": a.get("status", "pendente"), "motivo": a.get("motivo")})  # fmt: skip
    return banco.publicar(job["id"], status, videos, resumo)
