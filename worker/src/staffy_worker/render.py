"""Trechos e vídeos finais (porta do clips.py v3 e do build.py v4): cada trecho encodado uma vez; o vídeo junta
cópias só-vídeo e o áudio de cada trecho na duração EXATA do vídeo dele (sem o atraso de ~25 ms por corte do
AAC); loudnorm em 2 passos a -14 LUFS. Retomável: o que já existe não é refeito."""

import json
import subprocess
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from staffy_worker import midia
from staffy_worker.itens import Item
from staffy_worker.planejar import Video

ZOOM = 1.12
BR = 5800
LOUD = "I=-14:TP=-1.5:LRA=11"


def fr(t: float) -> float:
    return round(t * 30) / 30


def nome_trecho(i: int, z: int) -> str:
    return f"c{i:03d}{'z' if z else ''}.mp4"


def render_trecho(item: Item, zoom: int, origem: Path, destino: Path, audio: Path | None = None) -> Path:
    """`audio` = wav 48 kHz do bruto inteiro já corrigido (aresample na extração toda): o áudio do trecho sai dele,
    cortado por amostra. Cortar o áudio direto do .MOV com -ss deixava o iPhone inserir segundos de silêncio
    no trecho (Clea, conferência de 03/12: 17 s de áudio num trecho de 13,9 s)."""
    if destino.exists():
        return destino
    destino.parent.mkdir(parents=True, exist_ok=True)
    s, e = fr(item.s), fr(item.e)
    d = e - s
    vf = (
        "fps=30:round=down,"
        + (f"crop=trunc(iw/{ZOOM}/2)*2:trunc(ih/{ZOOM}/2)*2:(iw-ow)/2:(ih-oh)*0.4," if zoom else "")
        + "scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1"
    )
    fades = f"afade=t=in:d=0.02,afade=t=out:st={max(0, d - 0.04):.3f}:d=0.04,apad"
    af = f"aresample=48000,{fades}" if audio else f"{midia.CORRIGE_AUDIO},aresample=48000,{fades}"
    entrada_audio = ["-ss", f"{s:.3f}", "-t", f"{d + 0.2:.3f}", "-i", str(audio)] if audio else []
    mapas = ["-map", "0:v:0", "-map", "1:a:0"] if audio else []
    tmp = destino.with_suffix(".tmp.mp4")
    x265 = f"vbv-maxrate={int(BR * 1.15)}:vbv-bufsize={BR * 2}:keyint=30:log-level=error"
    if item.partes:
        _render_partes(item, zoom, origem, audio, tmp, x265)
    else:
        _render_um(s, d, vf, af, entrada_audio, mapas, origem, tmp, x265)
    so_video = destino.parent / "v" / destino.name
    so_video.parent.mkdir(exist_ok=True)
    subprocess.run([midia.FFMPEG, "-v", "error", "-y", "-i", str(tmp), "-an", "-c", "copy", str(so_video)], check=True)
    tmp.replace(destino)
    return destino


def _render_um(s, d, vf, af, entrada_audio, mapas, origem, tmp, x265) -> None:
    subprocess.run(
        [midia.FFMPEG, "-v", "error", "-y", "-ss", f"{s:.3f}", "-t", f"{d:.3f}", "-i", str(origem), *entrada_audio, *mapas, "-t", f"{d:.3f}", "-vf", vf,
         "-c:v", "libx265", "-preset", "veryfast", "-b:v", f"{BR}k", "-x265-params", x265, "-tag:v", "hvc1",
         "-af", af, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", str(tmp)],
        check=True,
        timeout=1800,
    )  # fmt: skip


def _render_partes(item: Item, zoom: int, origem: Path, audio: Path | None, tmp: Path, x265: str) -> None:
    """15: pedaços emendados num trecho só (vazios do meio fora); cada emenda com fade curto contra estalo."""
    ps = [(fr(a), fr(b)) for a, b in item.partes or ()]
    s0, span = ps[0][0], ps[-1][1] - ps[0][0]
    d = sum(b - a for a, b in ps)
    n = len(ps)
    fc = f"[0:v]setpts=PTS-STARTPTS,fps=30:round=down,split={n}" + "".join(f"[vs{k}]" for k in range(n)) + ";"
    a_in = "[1:a]" if audio else "[0:a]"
    corr = "" if audio else f"{midia.CORRIGE_AUDIO},"
    fc += f"{a_in}{corr}aresample=48000,asetpts=PTS-STARTPTS,asplit={n}" + "".join(f"[as{k}]" for k in range(n)) + ";"
    for k, (a, b) in enumerate(ps):
        ra, rb, du = a - s0, b - s0, b - a
        fc += f"[vs{k}]trim=start={ra:.3f}:end={rb:.3f},setpts=PTS-STARTPTS[v{k}];"
        fc += (f"[as{k}]atrim=start={ra:.3f}:end={rb:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,"
               f"afade=t=out:st={max(0, du - 0.02):.3f}:d=0.02[a{k}];")  # fmt: skip
    fc += "".join(f"[v{k}][a{k}]" for k in range(n)) + f"concat=n={n}:v=1:a=1[vc][ac];"
    crop = f"crop=trunc(iw/{ZOOM}/2)*2:trunc(ih/{ZOOM}/2)*2:(iw-ow)/2:(ih-oh)*0.4," if zoom else ""
    fc += f"[vc]{crop}scale=1080:1920:flags=lanczos,format=yuv420p,setsar=1[vo];"
    fc += "[ac]apad[ao]"
    entrada_audio = ["-ss", f"{s0:.3f}", "-t", f"{span + 0.2:.3f}", "-i", str(audio)] if audio else []
    subprocess.run(
        [midia.FFMPEG, "-v", "error", "-y", "-ss", f"{s0:.3f}", "-t", f"{span + 0.5:.3f}", "-i", str(origem),
         *entrada_audio, "-filter_complex", fc, "-map", "[vo]", "-map", "[ao]", "-t", f"{d:.3f}",
         "-c:v", "libx265", "-preset", "veryfast", "-b:v", f"{BR}k", "-x265-params", x265, "-tag:v", "hvc1",
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", str(tmp)],
        check=True,
        timeout=1800,
    )  # fmt: skip


def duracao_video(f: Path) -> float:
    r = subprocess.run(
        [
            midia.FFPROBE,
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=duration",
            "-of",
            "csv=p=0",
            str(f),
        ],
        capture_output=True,
        text=True,
    )
    return float(r.stdout.strip())


def _loudnorm(src: Path, dst: Path) -> None:
    r = subprocess.run(
        [midia.FFMPEG, "-hide_banner", "-i", str(src), "-af", f"loudnorm={LOUD}:print_format=json", "-f", "null", "-"],
        capture_output=True,
        text=True,
    ).stderr
    j = json.loads(r[r.rindex("{") : r.rindex("}") + 1])
    f = (
        f"loudnorm={LOUD}:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}"
        f":measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true"
    )
    subprocess.run(
        [midia.FFMPEG, "-v", "error", "-y", "-i", str(src), "-c:v", "copy", "-tag:v", "hvc1",
         "-af", f"aformat=channel_layouts=stereo,{f},aresample=48000,aformat=channel_layouts=stereo",
         "-ac", "2", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(dst)],
        check=True,
        timeout=1800,
    )  # fmt: skip


def montar(trechos: list[Path], destino: Path, normalizar: bool = True) -> Path:
    if destino.exists():
        return destino
    tmpd = destino.parent / f".{destino.stem}"
    tmpd.mkdir(exist_ok=True)
    lista = tmpd / "lv.txt"
    lista.write_text("".join(f"file '{(t.parent / 'v' / t.name).resolve()}'\n" for t in trechos))
    cat_v, cat_a, cat = tmpd / "cat_v.mp4", tmpd / "cat_a.wav", tmpd / "cat.mov"
    subprocess.run(
        [midia.FFMPEG, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lista), "-c", "copy", str(cat_v)],
        check=True,
    )
    dv = [duracao_video(t) for t in trechos]
    entradas = sum([["-i", str(t)] for t in trechos], [])
    fc = "".join(f"[{k}:a]apad,atrim=0:{d:.6f},asetpts=PTS-STARTPTS[a{k}];" for k, d in enumerate(dv))
    fc += "".join(f"[a{k}]" for k in range(len(trechos))) + f"concat=n={len(trechos)}:v=0:a=1[a]"
    subprocess.run(
        [
            midia.FFMPEG,
            "-v",
            "error",
            "-y",
            *entradas,
            "-filter_complex",
            fc,
            "-map",
            "[a]",
            "-c:a",
            "pcm_s16le",
            str(cat_a),
        ],
        check=True,
    )
    subprocess.run(
        [midia.FFMPEG, "-v", "error", "-y", "-i", str(cat_v), "-i", str(cat_a), "-map", "0:v", "-map", "1:a",
         "-c:v", "copy", "-c:a", "pcm_s16le", "-shortest", str(cat)],
        check=True,
        timeout=1800,
    )  # fmt: skip
    tmp = destino.with_suffix(".tmp.mp4")
    if normalizar:
        _loudnorm(cat, tmp)
    else:  # 08b: avulso sem "melhorar o áudio" — mantém o nível dela, só no formato de saída
        subprocess.run(
            [midia.FFMPEG, "-v", "error", "-y", "-i", str(cat), "-c:v", "copy", "-tag:v", "hvc1",
             "-af", "aformat=channel_layouts=stereo,aresample=48000", "-ac", "2", "-c:a", "aac", "-b:a", "192k",
             "-movflags", "+faststart", str(tmp)],
            check=True,
            timeout=1800,
        )  # fmt: skip
    tmp.replace(destino)
    for f in tmpd.iterdir():
        f.unlink()
    tmpd.rmdir()
    return destino


def _trecho(args):
    item, z, origem, destino, audio, ff, fp = args
    midia.FFMPEG, midia.FFPROBE = ff, fp
    return render_trecho(item, z, origem, destino, audio)


def _audio48(args):
    origem, destino, ff, fp = args
    midia.FFMPEG, midia.FFPROBE = ff, fp
    return destino if destino.exists() else midia.extrair_wav(origem, destino, sr=48000)


def _video(args):
    trechos, destino, normalizar, ff, fp = args
    midia.FFMPEG, midia.FFPROBE = ff, fp
    return montar(trechos, destino, normalizar)


def render_todos(
    plano: list[Video],
    itens: list[Item],
    origens: dict[str, Path],
    pasta: Path,
    paralelo: int,
    ao_avancar=None,
    normalizar: bool = True,
) -> dict[int, Path]:
    """Trechos usados (uma vez cada) e depois os vídeos, em paralelo. Devolve n → arquivo final."""
    dt, dv = pasta / "trechos", pasta / "videos"
    dt.mkdir(parents=True, exist_ok=True)
    dv.mkdir(parents=True, exist_ok=True)
    por_i = {x.i: x for x in itens}
    precisa = sorted({(i, z) for v in plano for i, z in zip(v.seq, v.zoom, strict=True)})
    ff = (midia.FFMPEG, midia.FFPROBE)
    da = pasta / "audio48"
    da.mkdir(exist_ok=True)
    fontes = sorted({por_i[i].fonte for i, _ in precisa})
    audios = {f: da / f"{f}.wav" for f in fontes}
    tarefas = [
        (por_i[i], z, origens[por_i[i].fonte], dt / nome_trecho(i, z), audios[por_i[i].fonte], *ff) for i, z in precisa
    ]
    vids = [
        ([dt / nome_trecho(i, z) for i, z in zip(v.seq, v.zoom, strict=True)], dv / f"{v.n:02d}.mp4", normalizar, *ff)
        for v in plano
    ]
    total, feito = len(tarefas) + len(vids), 0

    def andou():
        nonlocal feito
        feito += 1
        if ao_avancar:
            ao_avancar(feito, total)

    with ProcessPoolExecutor(max_workers=max(1, paralelo)) as ex:
        list(ex.map(_audio48, [(origens[f], audios[f], *ff) for f in fontes]))
        for fut in as_completed([ex.submit(_trecho, t) for t in tarefas]):
            fut.result()
            andou()
        futs = {ex.submit(_video, v): n for n, v in enumerate(vids)}
        feitos: list[Path | None] = [None] * len(vids)
        for fut in as_completed(futs):
            feitos[futs[fut]] = fut.result()
            andou()
    return {v.n: f for v, f in zip(plano, feitos, strict=True)}
