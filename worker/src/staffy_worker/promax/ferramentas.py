"""08c — ferramentas do agente PRO MAX: `staffy-worker ferramenta <nome> --pasta <pasta do pedido> …`.
São os portes do worker (mesma lógica dos scripts do protótipo, já corrigida); cada uma lê e escreve só dentro da
pasta do pedido e imprime uma linha de JSON. Caminho fora da pasta → código 2 e {"erro": "fora da pasta"}."""

import argparse
import json
import subprocess
import sys
from pathlib import Path


class ForaDaPasta(Exception):
    pass


def dentro(pasta: Path, rel: str) -> Path:
    """Resolve `rel` dentro de `pasta` (links simbólicos resolvidos); fora → ForaDaPasta."""
    raiz = pasta.resolve()
    alvo = (raiz / rel).resolve()
    if alvo != raiz and raiz not in alvo.parents:
        raise ForaDaPasta(rel)
    return alvo


def saida_em(pasta: Path, rel: str, pastas: tuple[str, ...]) -> Path:
    """Arquivo que a ferramenta escreve: só dentro de `pastas` (nunca brutos/, transcricao/…)."""
    alvo = dentro(pasta, rel)
    if not any(dentro(pasta, p) in alvo.parents for p in pastas):
        raise ForaDaPasta(rel)
    return alvo


def _rel(pasta: Path, p: Path) -> str:
    return str(p.resolve().relative_to(pasta.resolve()))


def _bruto(pasta: Path, fonte: str) -> Path:
    achados = sorted(dentro(pasta, "brutos").glob(f"{fonte}.*")) if "/" not in fonte and ".." not in fonte else []
    if not achados:
        raise ForaDaPasta(fonte)
    return dentro(pasta, _rel(pasta, achados[0]))


def _wav16(pasta: Path, fonte: str) -> Path:
    if "/" in fonte or ".." in fonte:
        raise ForaDaPasta(fonte)
    return dentro(pasta, f"transcricao/{fonte}.wav")


def _dims(video: Path) -> tuple[int, int, float]:
    from staffy_worker import midia

    r = subprocess.run([midia.FFPROBE, "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height:format=duration", "-of", "json", str(video)],
                       capture_output=True, text=True)  # fmt: skip
    d = json.loads(r.stdout)
    s = d["streams"][0]
    return int(s["width"]), int(s["height"]), float(d["format"]["duration"])


def transcricao(a, pasta: Path) -> dict:
    from staffy_worker.revisor import frases
    from staffy_worker.transcrever import carregar

    if "/" in a.fonte or ".." in a.fonte:
        raise ForaDaPasta(a.fonte)
    return {"frases": frases(carregar(dentro(pasta, f"transcricao/{a.fonte}.json")), [])}


def retranscrever_cmd(a, pasta: Path) -> dict:
    import os

    from faster_whisper import WhisperModel

    from staffy_worker.transcrever import retranscrever

    modelo = WhisperModel(
        getattr(a, "modelo_dir", "") or os.environ["WHISPER_LARGE_DIR"], device="cpu", compute_type="int8"
    )
    ws = retranscrever(_wav16(pasta, a.fonte), a.s, a.e, modelo, a.fonte, dentro(pasta, "transcricao"))
    return {
        "palavras": [{"w": w.w.strip(), "s": w.s, "e": w.e} for w in ws],
        "texto": " ".join(w.w.strip() for w in ws),
    }


def quadros(a, pasta: Path) -> dict:
    from staffy_worker import midia

    origem = _bruto(pasta, a.fonte)
    dq = dentro(pasta, "quadros")
    dq.mkdir(exist_ok=True)
    out = []
    for t in [float(x) for x in a.t.split(",") if x.strip()]:
        out.append(_rel(pasta, midia.salvar_quadro(origem, t, dq / f"{a.fonte}-{t:.2f}.jpg")))
    return {"quadros": out}


def energia(a, pasta: Path) -> dict:
    import numpy as np

    from staffy_worker import midia

    x, sr = midia.ler_wav(_wav16(pasta, a.fonte))
    seg = x[int(a.s * sr) : int(a.e * sr)]
    j = int(0.05 * sr)
    db = [
        round(float(20 * np.log10(np.sqrt(np.mean(seg[k : k + j] ** 2)) + 1e-9)), 1)
        for k in range(0, len(seg) - j + 1, j)
    ]
    return {"janela_s": 0.05, "db": db}


def trecho(a, pasta: Path) -> dict:
    from staffy_worker import midia
    from staffy_worker.itens import Item
    from staffy_worker.render import render_trecho

    origem = _bruto(pasta, a.fonte)
    da = dentro(pasta, "audio48")
    da.mkdir(exist_ok=True)
    wav = da / f"{a.fonte}.wav"
    if not wav.exists():
        midia.extrair_wav(origem, wav, sr=48000)
    destino = saida_em(pasta, f"trechos/{_nome_trecho(a.nome)}.mp4", ("trechos",))
    if destino.exists():
        destino.unlink()  # o agente pode refazer o trecho com outra borda
    item = Item(0, "M", "A", a.fonte, a.s, a.e, "")
    render_trecho(item, int(a.zoom), origem, destino, wav)
    return {"arquivo": _rel(pasta, destino)}


def _nome_trecho(n: str) -> str:
    """Aceita "a1", "a1.mp4", "trechos/a1.mp4" ou "trechos/v/a1.mp4": o nome que o agente usar vira o mesmo arquivo."""
    n = n.strip().removesuffix(".mp4")
    return n.removeprefix("trechos/")


def montar_cmd(a, pasta: Path) -> dict:
    from staffy_worker.render import montar

    trechos = [dentro(pasta, f"trechos/{_nome_trecho(n)}.mp4") for n in a.trechos.split(",") if n.strip()]
    saida = saida_em(pasta, a.saida, ("entrega",))
    saida.parent.mkdir(parents=True, exist_ok=True)
    if saida.exists():
        saida.unlink()
    montar(trechos, saida)
    return {"arquivo": _rel(pasta, saida)}


def conferir_cmd(a, pasta: Path) -> dict:
    from staffy_worker import conferir as cf

    v = dentro(pasta, a.video)
    dc = dentro(pasta, "conferir")
    dc.mkdir(exist_ok=True)
    w, h, dur = _dims(v)
    # leve: o agente abre a folha com Read e ela vai inteira na mensagem (limite do SDK e custo de imagem)
    folha = cf.folha_de_contato(v, dc / f"{v.stem}.folha.jpg", quadro_px=180, qualidade=7)
    return {"sync": cf.checar_sync(v), "amostras": cf.checar_amostras(v), "largura": w, "altura": h,
            "duracao_s": round(dur, 2), "folha": _rel(pasta, folha)}  # fmt: skip


def capa_cmd(a, pasta: Path) -> dict:
    from staffy_worker import conferir as cf

    saida = saida_em(pasta, a.saida, ("entrega",))
    saida.parent.mkdir(parents=True, exist_ok=True)
    return {"arquivo": _rel(pasta, cf.capa(dentro(pasta, a.video), saida))}


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(prog="staffy-worker ferramenta")
    sub = p.add_subparsers(dest="ferramenta", required=True)

    def novo(nome, fn, *campos):
        s = sub.add_parser(nome)
        s.add_argument("--pasta", required=True)
        for c, tipo in campos:
            s.add_argument(f"--{c}", required=True, type=tipo)
        s.set_defaults(fn=fn)

    novo("transcricao", transcricao, ("fonte", str))
    novo("retranscrever", retranscrever_cmd, ("fonte", str), ("s", float), ("e", float))
    novo("quadros", quadros, ("fonte", str), ("t", str))
    novo("energia", energia, ("fonte", str), ("s", float), ("e", float))
    novo("trecho", trecho, ("fonte", str), ("s", float), ("e", float), ("zoom", int), ("nome", str))
    novo("montar", montar_cmd, ("trechos", str), ("saida", str))
    novo("conferir", conferir_cmd, ("video", str))
    novo("capa", capa_cmd, ("video", str), ("saida", str))
    a = p.parse_args(argv)
    pasta = Path(a.pasta)
    try:
        r = a.fn(a, pasta)
    except ForaDaPasta:
        print(json.dumps({"erro": "fora da pasta"}))
        return 2
    except Exception as e:  # o agente lê o erro e decide; não derruba nada
        print(json.dumps({"erro": f"{type(e).__name__}: {e}"[:400]}, ensure_ascii=False))
        return 1
    print(json.dumps(r, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
