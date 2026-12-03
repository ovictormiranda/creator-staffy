"""Avulso (08b): o vídeo que ela manda solto, editado seguindo o pedido à risca — cortes (sem reordenar a fala),
áudio, textos e cortes curtos sem fala — com as observações dela como regra (PROCESSAMENTO.md, 25/11)."""

from staffy_worker import decisoes
from staffy_worker.curtos import achar_curtos
from staffy_worker.fluxo import Fluxo
from staffy_worker.itens import Item
from staffy_worker.planejar import Video
from staffy_worker.unico import _apertar, _duracao, frases

N_CURTOS = 2


def fluxo_avulso(sessao: dict, brutos: list[dict], palavras: dict, audio: dict, origens: dict, pasta, deps) -> Fluxo:
    cfg = sessao.get("config") or {}
    pedido = cfg.get("pedido") or {}
    o = pedido.get("o_que") or {}
    obs = str(pedido.get("obs") or "").strip()
    cortes, curto = bool(o.get("cortes")), bool(o.get("curto"))
    ordem = [b["id"] for b in sorted(brutos, key=lambda b: b.get("ordem") or 0)]
    avisos: list[str] = []

    if cortes:
        fs = frases(palavras, ordem)
        ficam, nao = decisoes.cortes_avulso(deps.ia, fs, obs) if fs else ([], None)
        if nao:
            avisos.append(f"observação não atendida: {nao}")
        por_i = {f["i"]: f for f in fs}
        itens = [
            Item(n, "C", "A", por_i[i]["fonte"], por_i[i]["s"], por_i[i]["e"], por_i[i]["texto"])
            for n, i in enumerate(ficam)
        ]
        itens = _apertar(itens, pasta) if itens else itens
    else:
        itens = []
        if obs:  # sem cortes o worker não mexe no vídeo: a observação fica para o Victor ver (e vai para os textos)
            avisos.append(f"observação não atendida (sem cortes): {obs}")
    if not itens:  # sem cortes (ou nada falado): cada arquivo inteiro, na ordem em que ela enviou
        fala = {b: " ".join(w.w.strip() for w in palavras.get(b, [])).strip() for b in ordem}
        itens = [Item(n, "C", "A", b, 0.0, round(_duracao(origens.get(b)), 3), fala[b]) for n, b in enumerate(ordem)]
    plano = [
        Video(
            1, "avulso", [x.i for x in itens], [0] * len(itens), "A" * len(itens), round(sum(x.dur for x in itens), 3)
        )
    ]
    nomes = {1: "Avulso"}

    if curto:
        achados: list[tuple[str, float, float]] = []
        for b in ordem:
            if len(achados) >= N_CURTOS:
                break
            for s, e in achar_curtos(
                origens.get(b), palavras.get(b, []), N_CURTOS - len(achados), semente=sessao.get("id", "")
            ):
                achados.append((b, s, e))
        if not achados:
            avisos.append("não achei curto bom")
        for k, (b, s, e) in enumerate(achados, start=1):
            it = Item(len(itens), "C", "A", b, s, e, "")
            itens.append(it)
            plano.append(Video(1 + k, "curto", [it.i], [0], "A", round(e - s, 3)))
            nomes[1 + k] = f"Curto {k}"

    return Fluxo(
        itens=itens,
        plano=plano,
        normalizar=bool(o.get("audio")),
        checar_palavras=cortes,
        textos=bool(o.get("textos")),
        nomes=nomes,
        contexto_textos={"observacoes": obs} if obs else {},
        avisos=avisos,
        nvid=1,  # o principal decide; curto barrado fica barrado sem derrubar a edição
        opcionais={v.n for v in plano if v.n != 1},
    )
