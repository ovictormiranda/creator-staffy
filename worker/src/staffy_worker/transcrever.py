"""Transcrição local (faster-whisper) em blocos de ~2 min, retomável; palavras com o tempo do próprio arquivo."""

import json
import subprocess
from dataclasses import asdict, dataclass
from pathlib import Path

from staffy_worker import midia

PROMPT = "Gancho. Módulo. Final. De novo. Essa é a boa. Cenário um. Cenário dois. Carrinho laranja."


@dataclass(frozen=True)
class Palavra:
    w: str
    s: float
    e: float
    p: float
    fonte: str


def transcrever(
    wav: Path, modelo, fonte: str, pasta: Path, bloco_s: float = 120.0, prompt: str = PROMPT, ao_bloco=None
) -> list[Palavra]:
    """Blocos salvos em pasta/<fonte>.bNNN.json: rodar de novo só faz os que faltam."""
    a, sr = midia.ler_wav(wav)
    dur = len(a) / sr
    out: list[Palavra] = []
    k, ini = 0, 0.0
    while ini < dur:
        arq = pasta / f"{fonte}.b{k:03d}.json"
        if not arq.exists():
            pedaco = pasta / f"{fonte}.b{k:03d}.wav"
            subprocess.run(
                [
                    midia.FFMPEG,
                    "-v",
                    "error",
                    "-y",
                    "-ss",
                    f"{ini:.3f}",
                    "-t",
                    f"{bloco_s:.3f}",
                    "-i",
                    str(wav),
                    str(pedaco),
                ],
                check=True,
            )
            audio, _ = midia.ler_wav(pedaco)  # array 16 kHz: não depende do decodificador do faster-whisper
            segs, _ = modelo.transcribe(
                audio,
                language="pt",
                word_timestamps=True,
                vad_filter=False,
                beam_size=1,
                condition_on_previous_text=False,
                initial_prompt=prompt,
            )
            ws = [
                {"w": w.word, "s": round(w.start + ini, 3), "e": round(w.end + ini, 3), "p": round(w.probability, 2)}
                for sg in segs
                for w in (sg.words or [])
            ]
            tmp = arq.with_suffix(".tmp")
            tmp.write_text(json.dumps(ws, ensure_ascii=False))
            tmp.replace(arq)
            pedaco.unlink(missing_ok=True)
        out += [Palavra(fonte=fonte, **x) for x in json.loads(arq.read_text())]
        k += 1
        if ao_bloco:
            ao_bloco()
        ini += bloco_s
    return out


def retranscrever(wav: Path, s: float, e: float, modelo, fonte: str, pasta: Path) -> list[Palavra]:
    """08c: trecho que o Whisper perdeu na passada inteira, transcrito isolado (como o tr.py do protótipo)."""
    a, sr = midia.ler_wav(wav)
    pedaco = a[int(s * sr) : int(e * sr)]
    segs, _ = modelo.transcribe(pedaco, language="pt", word_timestamps=True, vad_filter=False, beam_size=5,
                                condition_on_previous_text=False, initial_prompt=PROMPT)  # fmt: skip
    return [Palavra(w=w.word, s=round(w.start + s, 3), e=round(w.end + s, 3), p=round(w.probability, 2), fonte=fonte)
            for sg in segs for w in (sg.words or [])]  # fmt: skip


def linha_do_tempo(por_fonte: dict[str, list[Palavra]]) -> list[Palavra]:
    """Uma lista só, na ordem dos brutos; cada palavra guarda o arquivo e o tempo dentro dele."""
    return [p for ps in por_fonte.values() for p in ps]


def salvar(palavras: list[Palavra], arq: Path) -> None:
    arq.write_text(json.dumps([asdict(p) for p in palavras], ensure_ascii=False))


def carregar(arq: Path) -> list[Palavra]:
    return [Palavra(**x) for x in json.loads(arq.read_text())]
