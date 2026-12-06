"""Conferências antes de subir (portas do sync.py, lagchk.py e ver.py) e a regra de saída dos 80%."""

import json
import re
import subprocess
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

from staffy_worker import midia

BURACO_S = 0.04
AV_S = 0.15
LAG_S = 0.015
MINIMO = 0.8
MAX_QUADROS = 24


@dataclass(frozen=True)
class Resultado:
    n: int
    ok: bool
    motivo: str | None = None


def avaliar_sync(streams: list[dict]) -> str | None:
    v = next((x for x in streams if x.get("codec_type") == "video"), None)
    a = next((x for x in streams if x.get("codec_type") == "audio"), None)
    if not v or not a:
        return "sem áudio ou sem vídeo"
    da, dv = float(a["duration"]), float(v["duration"])
    real = int(a.get("nb_frames", 0)) * 1024 / int(a.get("sample_rate", 48000))
    if da - real > BURACO_S:
        return f"buraco no áudio ({da - real:.3f}s)"
    if abs(da - dv) > AV_S:
        return f"áudio x vídeo ({da - dv:+.3f}s)"
    return None


def checar_sync(arquivo: Path) -> str | None:
    r = subprocess.run(
        [
            midia.FFPROBE,
            "-v",
            "error",
            "-show_entries",
            "stream=codec_type,duration,nb_frames,sample_rate",
            "-of",
            "json",
            str(arquivo),
        ],
        capture_output=True,
        text=True,
    )
    try:
        return avaliar_sync(json.loads(r.stdout)["streams"])
    except (json.JSONDecodeError, KeyError):
        return "ilegível"


def checar_amostras(trecho: Path, tolerancia_s: float = 0.05) -> str | None:
    """08c: amostras de áudio de verdade (quadros AAC × 1024 / taxa) × duração do vídeo. Pega o trecho com áudio a mais
    numa linha do tempo menor (pacote sobreposto do iPhone na regata), que o checar_sync não vê."""
    r = subprocess.run(
        [midia.FFPROBE, "-v", "error", "-count_packets", "-show_entries",
         "stream=codec_type,duration,nb_read_packets,sample_rate", "-of", "json", str(trecho)],
        capture_output=True, text=True,
    )  # fmt: skip
    try:
        ss = json.loads(r.stdout)["streams"]
        v = next(x for x in ss if x.get("codec_type") == "video")
        a = next(x for x in ss if x.get("codec_type") == "audio")
        dv = float(v["duration"])
        da = int(a["nb_read_packets"]) * 1024 / int(a.get("sample_rate", 48000))
    except (json.JSONDecodeError, KeyError, StopIteration, ValueError):
        return f"áudio ilegível no trecho {trecho.name}"
    if abs(da - dv) > tolerancia_s + 1024 / 48000:
        return f"áudio fora do vídeo no trecho {trecho.name} ({da:.1f}s × {dv:.1f}s)"
    return None


def _envelope(x: np.ndarray, hop: int) -> np.ndarray:
    n = len(x) // hop
    e = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, axis=1))
    return e - e.mean()


def atraso(fonte: np.ndarray, final: np.ndarray, sr: int, s: float, t: float, dur: float = 9e9) -> float:
    """Desvio (s) do trecho que começa em `s` na fonte e em `t` no final. Compara o envelope da voz (janelas de
    5 ms), não a forma de onda: o áudio do iPhone é esticado pelo aresample e a forma de onda deixa de bater.
    Janela de até 2 s a partir de +0,5 s, sem passar do fim do trecho; procura em ±0,25 s."""
    janela = min(2.0, dur - 0.8)
    if janela < 0.5:
        return 0.0
    hop = max(1, sr // 200)
    a = _envelope(fonte[int((s + 0.5) * sr) : int((s + 0.5 + janela) * sr)], hop)
    b = _envelope(final[max(0, int((t + 0.25) * sr)) : int((t + 0.75 + janela) * sr)], hop)
    if len(a) < 50 or len(b) <= len(a) or not a.any():
        return 0.0
    c = np.correlate(b, a, "valid")
    return round(int(np.argmax(c)) * hop / sr - 0.25, 3)


def checar_lag(
    final: Path,
    inicios: list[float],
    fontes: list[tuple[np.ndarray, float]],
    sr: int,
    pasta: Path,
    duracoes: list[float] | None = None,
) -> str | None:
    """inicios = tempo de cada trecho no final; fontes = (áudio da fonte, s do item); duracoes de cada trecho."""
    wav = midia.extrair_wav_simples(final, pasta / f"{final.stem}.lag.wav", sr)
    fin, _ = midia.ler_wav(wav)
    durs = duracoes or [9e9] * len(inicios)
    piores = [abs(atraso(a, fin, sr, s, t, d)) for (a, s), t, d in zip(fontes, inicios, durs, strict=True)]
    wav.unlink(missing_ok=True)
    pior = max(piores, default=0.0)
    return f"áudio adiantado/atrasado ({pior * 1000:.0f} ms)" if pior > LAG_S else None


_w = re.compile(r"\w+")


def _parecido(x: str, y: str) -> bool:
    """Pontas parecidas (8 letras): "uma boa t-shirt" ouvido como "uma boa tchart" não é palavra cortada."""
    return SequenceMatcher(None, x, y).ratio() >= 0.7


_NUMEROS = {"um": "1", "uma": "1", "dois": "2", "duas": "2", "tres": "3", "quatro": "4", "cinco": "5", "seis": "6",
            "sete": "7", "oito": "8", "nove": "9", "dez": "10"}  # fmt: skip


def _palavras(texto: str) -> list[str]:
    """Sem acento e com número em algarismo: o Whisper escreve "3" para "três" e "prêmio" para "premium"."""
    sem = "".join(ch for ch in unicodedata.normalize("NFKD", texto.lower()) if not unicodedata.combining(ch))
    return [_NUMEROS.get(p, p) for p in _w.findall(sem)]


def palavras_conferem(esperado: str, ouvido: str) -> bool:
    a, b = _palavras(esperado), _palavras(ouvido)
    if not a or not b:
        return False
    ja, jb = "".join(a), "".join(b)
    inicio = a[:1] == b[:1] or a[:2] == b[1:3] or _parecido(ja[:8], jb[:8])
    # palavra final curta ("3") só confere exata: senão "por 3" vs "por" passaria pelas 8 letras do fim
    fim = a[-1] in b[-3:] or (len(a[-1]) >= 3 and (_parecido(a[-1], b[-1]) or _parecido(ja[-8:], jb[-8:])))
    return inicio and fim


def checar_palavras(trecho: Path, esperado: str, modelo, pasta: Path) -> str | None:
    wav = midia.extrair_wav_simples(trecho, pasta / f"{trecho.stem}.ver.wav", 16000)
    audio, _ = midia.ler_wav(wav)
    segs, _ = modelo.transcribe(audio, language="pt", beam_size=1, condition_on_previous_text=False)
    ouvido = " ".join(s.text for s in segs)
    wav.unlink(missing_ok=True)
    if palavras_conferem(esperado, ouvido):
        return None
    e, o = esperado.split(), ouvido.split()
    esp, ouv = f"{' '.join(e[:3])} … {' '.join(e[-3:])}", f"{' '.join(o[:3])} … {' '.join(o[-3:])}"
    return f"primeira ou última palavra cortada (esperado “{esp}”, ouvido “{ouv}”)"


def folha_de_contato(final: Path, destino: Path, quadro_px: int = 320, qualidade: int = 4) -> Path:
    """Até 2 quadros por segundo e no máximo 24 (6 por linha, 320 px): cabe no limite de imagem da API e cada
    quadro continua grande o bastante para o Claude ver quadro preto, mão no celular…"""
    dur = max(0.5, midia.sonda(final).duracao_v)
    fps = min(2.0, MAX_QUADROS / dur)
    linhas = max(1, int(np.ceil(min(MAX_QUADROS, dur * fps) / 6)))
    vf = f"fps={fps:.4f},scale={quadro_px}:-2,tile=6x{linhas}"
    cmd = [
        midia.FFMPEG,
        "-v",
        "error",
        "-y",
        "-i",
        str(final),
        "-vf",
        vf,
        "-frames:v",
        "1",
        "-q:v",
        str(qualidade),
        str(destino),
    ]
    subprocess.run(cmd, check=True, timeout=300)
    return destino


def capa(final: Path, destino: Path) -> Path:
    subprocess.run(
        [
            midia.FFMPEG,
            "-v",
            "error",
            "-y",
            "-ss",
            "0.3",
            "-i",
            str(final),
            "-frames:v",
            "1",
            "-vf",
            "scale=540:-2",
            "-q:v",
            "3",
            str(destino),
        ],
        check=True,
    )
    return destino


def decidir_saida(resultados: list[Resultado], nvid: int, opcionais: set[int] | frozenset[int] = frozenset()) -> str:
    """`opcionais` (08b: curtos do avulso) não contam na regra dos 80%: barrado ali não derruba o principal."""
    bons = sum(1 for r in resultados if r.ok and r.n not in opcionais)
    return "pronto" if nvid > 0 and bons >= MINIMO * nvid else "precisa_ajuda"
