"""Sonda, extração de áudio (com a correção do áudio que escorrega no iPhone) e energia da voz."""

import json
import subprocess
import wave
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from staffy_worker.erros import ErroDefinitivo

FFMPEG = "ffmpeg"
FFPROBE = "ffprobe"
# Sem isso o tempo do wav não bate com o do vídeo nos .MOV do iPhone (Clea: 487,4 s x 492,8 s).
CORRIGE_AUDIO = "aresample=async=1000:first_pts=0"


@dataclass(frozen=True)
class Sonda:
    duracao_v: float
    duracao_a: float | None
    codec_v: str
    criado_em: datetime | None
    largura: int
    altura: int

    @property
    def tem_audio(self) -> bool:
        return self.duracao_a is not None


def sonda(arquivo: Path) -> Sonda:
    r = subprocess.run(
        [FFPROBE, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(arquivo)],
        capture_output=True,
        text=True,
    )
    try:
        j = json.loads(r.stdout)
        v = next(s for s in j["streams"] if s["codec_type"] == "video")
    except (json.JSONDecodeError, StopIteration, KeyError) as e:
        raise ErroDefinitivo(f"arquivo de vídeo ilegível: {arquivo.name}") from e
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    tags = {**j.get("format", {}).get("tags", {}), **v.get("tags", {})}
    criado = tags.get("com.apple.quicktime.creationdate") or tags.get("creation_time")
    try:
        criado_em = datetime.fromisoformat(criado.replace("Z", "+00:00")) if criado else None
    except ValueError:
        criado_em = None
    dur = float(v.get("duration") or j["format"].get("duration") or 0)
    return Sonda(
        duracao_v=dur,
        duracao_a=float(a.get("duration") or dur) if a else None,
        codec_v=v.get("codec_name", ""),
        criado_em=criado_em,
        largura=int(v.get("width", 0)),
        altura=int(v.get("height", 0)),
    )


def extrair_wav(arquivo: Path, destino: Path, sr: int = 16000) -> Path:
    s = sonda(arquivo)
    if not s.tem_audio:
        raise ErroDefinitivo(f"o arquivo {arquivo.name} não tem áudio")
    tmp = destino.with_suffix(".parcial.wav")
    subprocess.run(
        [
            FFMPEG,
            "-v",
            "error",
            "-y",
            "-i",
            str(arquivo),
            "-vn",
            "-af",
            CORRIGE_AUDIO,
            "-ac",
            "1",
            "-ar",
            str(sr),
            str(tmp),
        ],
        check=True,
    )
    with wave.open(str(tmp)) as w:
        dur = w.getnframes() / w.getframerate()
    if abs(dur - s.duracao_v) > 0.1:
        raise RuntimeError(f"áudio extraído ({dur:.2f}s) não bate com o vídeo ({s.duracao_v:.2f}s)")
    tmp.replace(destino)
    return destino


def extrair_wav_simples(arquivo: Path, destino: Path, sr: int = 16000) -> Path:
    """Áudio de um arquivo já gerado por nós (trecho/final), sem conferência de duração."""
    subprocess.run(
        [FFMPEG, "-v", "error", "-y", "-i", str(arquivo), "-vn", "-ac", "1", "-ar", str(sr), str(destino)], check=True
    )
    return destino


def ler_wav(arquivo: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(arquivo)) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return a, w.getframerate()


def energia_db(a: np.ndarray, sr: int) -> np.ndarray:
    """dB por janela de 10 ms (como o tight.py)."""
    hop = int(sr * 0.01)
    n = len(a) // hop
    x = a[: n * hop].reshape(n, hop)
    return 20 * np.log10(np.sqrt(np.mean(x**2, axis=1)) + 1e-6)


def rms_db(a: np.ndarray, sr: int, t0: float, t1: float) -> float:
    """Energia média do trecho (como o seg.py); -99 se vazio."""
    x = a[max(0, int(t0 * sr)) : max(0, int(t1 * sr))]
    return float(20 * np.log10(np.sqrt(np.mean(x**2)) + 1e-6)) if len(x) else -99.0


def possivelmente_recomprimido(s: Sonda, enviado_em: datetime) -> bool:
    """H.264 com data de criação a poucos minutos do envio = cópia exportada pela Fototeca (plano 00)."""
    if s.codec_v != "h264" or not s.criado_em:
        return False
    return abs(enviado_em - s.criado_em) <= timedelta(minutes=10)


def quadro(arquivo: Path, t: float) -> np.ndarray:
    """Um quadro (BGR, 360x640) no tempo t — para separar cenários pela cor do fundo."""
    r = subprocess.run(
        [FFMPEG, "-v", "error", "-ss", f"{max(0.0, t):.2f}", "-i", str(arquivo), "-frames:v", "1", "-vf", "scale=360:640",
         "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
        capture_output=True,
    )  # fmt: skip
    if len(r.stdout) != 360 * 640 * 3:
        return np.zeros((640, 360, 3), np.uint8)
    return np.frombuffer(r.stdout, np.uint8).reshape(640, 360, 3)


def salvar_quadro(arquivo: Path, t: float, destino: Path) -> Path:
    subprocess.run(
        [
            FFMPEG,
            "-v",
            "error",
            "-y",
            "-ss",
            f"{max(0.0, t):.2f}",
            "-i",
            str(arquivo),
            "-frames:v",
            "1",
            "-vf",
            "scale=270:-2",
            str(destino),
        ],
        check=True,
    )
    return destino
