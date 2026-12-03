"""Vídeo único (08b): um roteiro de cenas (`config.beats`) vira 1 vídeo. De cada cena fica a última tentativa, ou a
marcada como boa ("ESSA É A BOA" falado, ou a tentativa boa no app). Cena não achada: o vídeo sai montado com as
achadas e fica barrado com o motivo, para o Victor decidir (PROCESSAMENTO.md, 25/11)."""

from pathlib import Path

from staffy_worker import decisoes, midia
from staffy_worker.apertar import apertar
from staffy_worker.erros import ErroDefinitivo
from staffy_worker.fluxo import Fluxo
from staffy_worker.itens import Item
from staffy_worker.planejar import Video
from staffy_worker.takes import MARGEM_FIM, MARGEM_INI
from staffy_worker.transcrever import Palavra

PAUSA_FRASE = 0.7


def frases(palavras: dict[str, list[Palavra]], fontes: list[str]) -> list[dict]:
    """Frases de cada arquivo (na ordem dos arquivos), separadas por pausa ≥ 0,7 s: {i, fonte, s, e, texto}."""
    out: list[dict] = []
    for f in fontes:
        atual: list[Palavra] = []
        for w in sorted(palavras.get(f, []), key=lambda x: x.s):
            if atual and w.s - atual[-1].e >= PAUSA_FRASE:
                out.append(_frase(len(out), f, atual))
                atual = []
            atual.append(w)
        if atual:
            out.append(_frase(len(out), f, atual))
    return out


def _frase(i: int, fonte: str, ws: list[Palavra]) -> dict:
    return {
        "i": i,
        "fonte": fonte,
        "s": round(ws[0].s, 3),
        "e": round(ws[-1].e, 3),
        "texto": " ".join(w.w.strip() for w in ws).strip(),
    }


def _duracao(arq: Path) -> float:
    return midia.sonda(arq).duracao_v


def _apertar(itens: list[Item], pasta) -> list[Item]:
    """Bordas no padrão de corte dela, só nos trechos falados (cena sem fala fica como está)."""
    falados = [x for x in itens if x.texto]
    if not falados:
        return itens
    dt = Path(pasta.dir) / "transcricao"
    energia = {f: midia.energia_db(*midia.ler_wav(dt / f"{f}.wav")) for f in {x.fonte for x in falados}}
    por_i = {x.i: x for x in apertar(falados, energia)}
    return [por_i.get(x.i, x) for x in itens]


def _do_take(bs: list[dict], palavras: dict[str, list[Palavra]], origens: dict) -> tuple[str, float, float, str]:
    bs = sorted(bs, key=lambda b: b["meta"]["take"]["tentativa"])
    boas = [b for b in bs if b["meta"]["take"].get("boa")]
    esc = boas[-1] if boas else bs[-1]
    ws = palavras.get(esc["id"], [])
    if not ws:
        return esc["id"], 0.0, round(_duracao(origens.get(esc["id"])), 3), ""
    texto = " ".join(w.w.strip() for w in ws).strip()
    return esc["id"], round(max(0.0, ws[0].s - MARGEM_INI), 3), round(ws[-1].e + MARGEM_FIM, 3), texto


def fluxo_unico(sessao: dict, brutos: list[dict], palavras: dict, origens: dict, pasta, deps) -> Fluxo:
    cfg = sessao.get("config") or {}
    beats = [b for b in (cfg.get("beats") or []) if isinstance(b, dict)]
    if not beats:
        raise ErroDefinitivo("o vídeo único não tem cenas no roteiro")
    takes: dict[int, list[dict]] = {}
    longos = []
    for b in sorted(brutos, key=lambda x: x.get("ordem") or 0):
        t = (b.get("meta") or {}).get("take")
        if t and t.get("parte") == "cena" and str(t.get("k", "")).isdigit():
            takes.setdefault(int(t["k"]), []).append(b)
        else:
            longos.append(b)
    trechos: list[tuple[str, float, float, str] | None] = [None] * len(beats)
    if longos:
        fs = frases(palavras, [b["id"] for b in longos])
        if fs:
            trechos = decisoes.alinhar_cenas(deps.ia, beats, fs)
    for k, bs in takes.items():  # gravado pelo app vale mais que o bruto longo
        if 0 <= k < len(beats):
            trechos[k] = _do_take(bs, palavras, origens)
    itens = [
        Item(n, "C", "A", t[0], t[1], t[2], t[3], k=str(c))
        for n, (c, t) in enumerate((c, t) for c, t in enumerate(trechos) if t is not None)
    ]
    if not itens:
        raise ErroDefinitivo("não achei nenhuma cena do vídeo único")
    itens = _apertar(itens, pasta)
    faltando = [c for c, t in enumerate(trechos) if t is None]
    barrar = {1: f"não achei a cena {faltando[0] + 1}: '{beats[faltando[0]].get('o_que', '')}'"} if faltando else {}
    plano = [
        Video(1, "unico", [x.i for x in itens], [0] * len(itens), "A" * len(itens), round(sum(x.dur for x in itens), 3))
    ]
    nome = f"Único · {cfg.get('formato_nome') or 'vídeo único'}"
    return Fluxo(itens=itens, plano=plano, forcar_barrado=barrar, nomes={1: nome}, nvid=1)
