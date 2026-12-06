import json
import subprocess

import pytest

from staffy_worker.promax.ferramentas import main
from staffy_worker.transcrever import Palavra, salvar
from tests.conftest import gerar_video


@pytest.fixture(scope="module")
def pasta(tmp_path_factory):
    p = tmp_path_factory.mktemp("agente")
    (p / "brutos").mkdir()
    (p / "transcricao").mkdir()
    gerar_video(p / "brutos" / "b1.mov", dur=6.0, ruido=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p / "brutos" / "b1.mov"), "-ac", "1", "-ar", "16000",
                    str(p / "transcricao" / "b1.wav")], check=True)  # fmt: skip
    salvar([Palavra("Olha", 0.5, 0.8, 0.9, "b1"), Palavra("isso.", 0.9, 1.2, 0.9, "b1"), Palavra("Tecido", 3.0, 3.4, 0.9, "b1")],
           p / "transcricao" / "b1.json")  # fmt: skip
    return p


def rodar(capsys, *args):
    codigo = main(list(args))
    return codigo, json.loads(capsys.readouterr().out.strip().splitlines()[-1])


def test_transcricao_lista_frases(pasta, capsys):
    c, r = rodar(capsys, "transcricao", "--pasta", str(pasta), "--fonte", "b1")
    assert (
        c == 0
        and [f["texto"] for f in r["frases"]] == ["Olha isso.", "Tecido"]
        and all(f["s"] < f["e"] for f in r["frases"])
    )


def test_trecho_montar_conferir_e_capa(pasta, capsys):
    c, r = rodar(
        capsys,
        "trecho",
        "--pasta",
        str(pasta),
        "--fonte",
        "b1",
        "--s",
        "0.5",
        "--e",
        "2.5",
        "--zoom",
        "0",
        "--nome",
        "a",
    )
    assert c == 0 and r["arquivo"] == "trechos/a.mp4"
    rodar(
        capsys,
        "trecho",
        "--pasta",
        str(pasta),
        "--fonte",
        "b1",
        "--s",
        "3.0",
        "--e",
        "5.0",
        "--zoom",
        "1",
        "--nome",
        "b",
    )
    c, r = rodar(capsys, "montar", "--pasta", str(pasta), "--trechos", "a,b", "--saida", "entrega/v01.mp4")
    assert c == 0 and (pasta / "entrega" / "v01.mp4").exists()
    c, r = rodar(capsys, "conferir", "--pasta", str(pasta), "--video", "entrega/v01.mp4")
    assert c == 0 and r["sync"] is None and r["amostras"] is None and r["largura"] == 1080 and r["altura"] == 1920
    c, r = rodar(
        capsys, "capa", "--pasta", str(pasta), "--video", "entrega/v01.mp4", "--saida", "entrega/capas/v01.jpg"
    )
    assert c == 0 and (pasta / "entrega" / "capas" / "v01.jpg").exists()


def test_montar_aceita_nome_com_pasta_e_extensao(pasta, capsys):
    """Devocional (05/12): o agente passou "trechos/v/aG1.mp4" e a ferramenta procurou trechos/trechos/v/aG1.mp4.mp4."""
    c, r = rodar(capsys, "trecho", "--pasta", str(pasta), "--fonte", "b1", "--s", "0.5", "--e", "2.0", "--zoom", "0",
                 "--nome", "trechos/x1.mp4")  # fmt: skip
    assert c == 0 and r["arquivo"] == "trechos/x1.mp4"
    c, r = rodar(
        capsys, "montar", "--pasta", str(pasta), "--trechos", "trechos/x1.mp4, x1", "--saida", "entrega/v09.mp4"
    )
    assert c == 0 and (pasta / "entrega" / "v09.mp4").exists()


def test_folha_do_agente_e_leve(pasta, capsys):
    """A folha que o agente abre com Read vai inteira na mensagem: precisa ficar bem abaixo do limite."""
    rodar(
        capsys,
        "trecho",
        "--pasta",
        str(pasta),
        "--fonte",
        "b1",
        "--s",
        "0.5",
        "--e",
        "5.5",
        "--zoom",
        "0",
        "--nome",
        "f1",
    )
    rodar(capsys, "montar", "--pasta", str(pasta), "--trechos", "f1", "--saida", "entrega/v10.mp4")
    c, r = rodar(capsys, "conferir", "--pasta", str(pasta), "--video", "entrega/v10.mp4")
    assert c == 0 and (pasta / r["folha"]).stat().st_size < 200_000
    largura = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=width", "-of", "csv=p=0",
                              str(pasta / r["folha"])], capture_output=True, text=True).stdout.strip()  # fmt: skip
    assert int(largura) <= 6 * 180


def test_quadros_e_energia(pasta, capsys):
    c, r = rodar(capsys, "quadros", "--pasta", str(pasta), "--fonte", "b1", "--t", "1.0,4.0")
    assert c == 0 and r["quadros"] == ["quadros/b1-1.00.jpg", "quadros/b1-4.00.jpg"]
    c, r = rodar(capsys, "energia", "--pasta", str(pasta), "--fonte", "b1", "--s", "1.0", "--e", "2.0")
    assert c == 0 and len(r["db"]) == 20


def test_fora_da_pasta_e_recusado(pasta, capsys):
    c, r = rodar(capsys, "montar", "--pasta", str(pasta), "--trechos", "a", "--saida", "../fora.mp4")
    assert c == 2 and r == {"erro": "fora da pasta"}
    c, r = rodar(capsys, "conferir", "--pasta", str(pasta), "--video", "/etc/passwd")
    assert c == 2 and r == {"erro": "fora da pasta"}
    c, r = rodar(capsys, "quadros", "--pasta", str(pasta), "--fonte", "../b1", "--t", "1")
    assert c == 2


def test_cli_chama_a_ferramenta_sem_config(pasta, capsys, monkeypatch):
    from staffy_worker.cli import main as cli

    for k in ("SUPABASE_URL", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    assert cli(["ferramenta", "transcricao", "--pasta", str(pasta), "--fonte", "b1"]) == 0
    assert "frases" in json.loads(capsys.readouterr().out)


def test_so_escreve_em_entrega_e_trechos(pasta, capsys):
    c, r = rodar(capsys, "montar", "--pasta", str(pasta), "--trechos", "a", "--saida", "brutos/b1.mov")
    assert c == 2 and (pasta / "brutos" / "b1.mov").exists()
    c, r = rodar(capsys, "capa", "--pasta", str(pasta), "--video", "entrega/v01.mp4", "--saida", "transcricao/b1.json")
    assert c == 2 and (pasta / "transcricao" / "b1.json").exists()
