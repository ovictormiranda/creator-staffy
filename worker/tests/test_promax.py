import json
import os
import subprocess

import pytest

from staffy_worker.promax import fluxo as fx
from staffy_worker.promax.agente import ResultadoAgente


def video(destino, w=1080, h=1920, dur=11):
    destino.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=blue:s={w}x{h}:r=30:d={dur}",
                    "-f", "lavfi", "-i", f"sine=f=440:sample_rate=48000:d={dur}", "-c:v", "libx264", "-preset", "ultrafast",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(destino)], check=True)  # fmt: skip
    return destino


@pytest.fixture(scope="module")
def prontos(tmp_path_factory):
    d = tmp_path_factory.mktemp("v")
    return {"bom": video(d / "bom.mp4"), "pequeno": video(d / "pequeno.mp4", 720, 1280)}


class Banco:
    def produto(self, pid):
        return {"nome": "Regata", "nicho": "Moda"}

    def eventos_texto(self, cid):
        return [{"tipo": "reprovar", "motivo": "corte no meio da palavra"}]


class Deps:
    def __init__(self, tmp):
        self.work_dir, self.banco, self.cfg = tmp / "w", Banco(), object()
        self.ia = type("IA", (), {"custo_usd": 0.3})()


def entrega(pasta, prontos, arquivos, quebrado=False, sem_lista=False):
    import shutil

    e = pasta / "entrega"
    (e / "capas").mkdir(parents=True, exist_ok=True)
    posts = []
    for n, (arq, tipo) in enumerate(arquivos, 1):
        shutil.copy(prontos[tipo], e / f"{arq}.mp4")
        posts.append(
            {
                "n": n,
                "arquivo": arq,
                "nome": f"G{n}",
                "duracao_s": 11,
                "fala": "fala",
                "headline": "H",
                "legenda": "L",
                "hashtags": "#a #b #c #d #e",
            }
        )
    if not sem_lista:
        (e / "import.json").write_text("{quebrado" if quebrado else json.dumps(posts))


@pytest.fixture
def comum(monkeypatch):
    monkeypatch.setattr(fx.decisoes, "revisar_folha", lambda ia, f: (True, ""))
    monkeypatch.setattr(
        fx,
        "escrever_textos",
        lambda ia, ctx, vs, erros=None: {v["n"]: {"headline": {"hist": ["x"], "i": 0, "alts": []}} for v in vs},
    )


def rodar(tmp_path, monkeypatch, prontos, arquivos, parou=None, quebrado=False, nvid=3):
    vistos = {}

    def agente(pasta, ctx, cfg, ao_status, query_fn=None):
        vistos["ctx"], vistos["pasta"] = ctx, pasta
        entrega(pasta, prontos, arquivos, quebrado)
        return ResultadoAgente(2.5, parou, len(arquivos))

    monkeypatch.setattr(fx, "rodar_agente", agente)
    job = {"id": "j1", "creator_id": "c1", "sessao_id": "s1"}
    sessao = {"id": "s1", "produto_id": "p", "config": {"nvid": nvid, "modo": "mesmo", "corpo": "34", "cen": 2}}
    prog = type("P", (), {"etapa": lambda self, n: None, "avanco": lambda self, a, b: None})()
    r = fx.fluxo_promax(job, sessao, sessao["config"], [], {}, {}, Deps(tmp_path), prog)
    return r, vistos


def test_tres_bons_publicam_com_os_textos_do_agente(tmp_path, monkeypatch, prontos, comum):
    (status, videos, resumo), v = rodar(tmp_path, monkeypatch, prontos, [("a", "bom"), ("b", "bom"), ("c", "bom")])
    assert status == "pronto" and [x["status"] for x in videos] == ["pendente"] * 3
    assert videos[0]["textos"]["headline"] == {"hist": ["H"], "i": 0, "alts": []}
    assert (
        resumo["custo_ia_usd"] == pytest.approx(2.8)
        and v["ctx"]["modo"] == "mesmo"
        and v["ctx"]["reprovacoes"] == ["corte no meio da palavra"]
    )
    assert v["pasta"] == tmp_path / "w" / "_agente" / "j1"


def test_fora_de_1080x1920_vai_barrado(tmp_path, monkeypatch, prontos, comum):
    (status, videos, resumo), _ = rodar(tmp_path, monkeypatch, prontos, [("a", "bom"), ("b", "pequeno")], nvid=2)
    assert videos[1]["status"] == "barrado" and "1080x1920" in videos[1]["motivo"]


def test_entrega_ilegivel_precisa_de_ajuda(tmp_path, monkeypatch, prontos, comum):
    (status, videos, resumo), _ = rodar(tmp_path, monkeypatch, prontos, [("a", "bom")], quebrado=True)
    assert status == "precisa_ajuda" and "import.json ilegível" in resumo["motivo"]


def test_parou_no_custo_publica_so_os_bons_e_explica(tmp_path, monkeypatch, prontos, comum):
    (status, videos, resumo), _ = rodar(
        tmp_path, monkeypatch, prontos, [("a", "bom"), ("b", "bom")], parou="custo", nvid=30
    )
    assert status == "precisa_ajuda" and len(videos) == 2 and "PRO MAX parou (custo) com 2 de 30" in resumo["motivo"]


def test_sem_textos_do_agente_o_worker_escreve(tmp_path, monkeypatch, prontos, comum):
    def agente(pasta, ctx, cfg, ao_status, query_fn=None):
        entrega(pasta, prontos, [("a", "bom")])
        posts = json.loads((pasta / "entrega" / "import.json").read_text())
        for p in posts:
            p.pop("headline"), p.pop("legenda"), p.pop("hashtags")
        (pasta / "entrega" / "import.json").write_text(json.dumps(posts))
        return ResultadoAgente(1.0, None, 1)

    monkeypatch.setattr(fx, "rodar_agente", agente)
    prog = type("P", (), {"etapa": lambda self, n: None, "avanco": lambda self, a, b: None})()
    status, videos, _ = fx.fluxo_promax(
        {"id": "j2", "creator_id": "c1", "sessao_id": "s1"},
        {"produto_id": "p"},
        {"nvid": 1},
        [],
        {},
        {},
        Deps(tmp_path),
        prog,
    )
    assert videos[0]["textos"]["headline"] == {"hist": ["x"], "i": 0, "alts": []}


def test_pasta_do_agente_sobrevive_a_rodada_nova(tmp_path):
    from staffy_worker.job import pasta_do_job

    a = fx.pasta_do_agente(tmp_path, "j1")
    (a / "entrega").mkdir(parents=True)
    pasta_do_job(tmp_path, {"id": "j1", "rodada": 2})
    assert (a / "entrega").exists()


def test_parou_antes_de_entregar_explica_o_teto(tmp_path, monkeypatch, prontos, comum):
    def agente(pasta, ctx, cfg, ao_status, query_fn=None):
        return ResultadoAgente(5.0, "custo", 0)

    monkeypatch.setattr(fx, "rodar_agente", agente)
    prog = type("P", (), {"etapa": lambda self, n: None, "avanco": lambda self, a, b: None})()
    status, videos, resumo = fx.fluxo_promax(
        {"id": "j3", "creator_id": "c1", "sessao_id": "s1"}, {}, {"nvid": 30}, [], {}, {}, Deps(tmp_path), prog
    )
    assert status == "precisa_ajuda" and videos == [] and resumo["motivo"] == "PRO MAX parou (custo) com 0 de 30 vídeos"


def test_import_quebrado_nao_perde_os_mp4_entregues(tmp_path, monkeypatch, prontos, comum):
    (status, videos, resumo), _ = rodar(tmp_path, monkeypatch, prontos, [("a", "bom"), ("b", "bom")], quebrado=True)
    assert status == "precisa_ajuda" and len(videos) == 2 and all(v["status"] == "barrado" for v in videos)
    assert all("import.json ilegível" in v["motivo"] for v in videos)


def test_video_ilegivel_barra_so_ele(tmp_path, monkeypatch, prontos, comum):
    def agente(pasta, ctx, cfg, ao_status, query_fn=None):
        entrega(pasta, prontos, [("a", "bom"), ("b", "bom")])
        (pasta / "entrega" / "b.mp4").write_text("não sou vídeo")
        return ResultadoAgente(1.0, None, 2)

    monkeypatch.setattr(fx, "rodar_agente", agente)
    prog = type("P", (), {"etapa": lambda self, n: None, "avanco": lambda self, a, b: None})()
    status, videos, _ = fx.fluxo_promax(
        {"id": "j4", "creator_id": "c1", "sessao_id": "s1"}, {}, {"nvid": 2}, [], {}, {}, Deps(tmp_path), prog
    )
    assert [v["status"] for v in videos] == ["pendente", "barrado"] and videos[1]["motivo"] == "vídeo ilegível"


def test_arquivo_com_extensao_no_import(tmp_path, monkeypatch, prontos, comum):
    def agente(pasta, ctx, cfg, ao_status, query_fn=None):
        entrega(pasta, prontos, [("a", "bom")])
        posts = json.loads((pasta / "entrega" / "import.json").read_text())
        posts[0]["arquivo"] = "a.mp4"
        (pasta / "entrega" / "import.json").write_text(json.dumps(posts))
        return ResultadoAgente(1.0, None, 1)

    monkeypatch.setattr(fx, "rodar_agente", agente)
    prog = type("P", (), {"etapa": lambda self, n: None, "avanco": lambda self, a, b: None})()
    status, videos, _ = fx.fluxo_promax(
        {"id": "j5", "creator_id": "c1", "sessao_id": "s1"}, {}, {"nvid": 1}, [], {}, {}, Deps(tmp_path), prog
    )
    assert status == "pronto" and len(videos) == 1


def test_brutos_ligados_ficam_so_leitura(tmp_path):
    o = tmp_path / "job" / "brutos" / "b1.mov"
    o.parent.mkdir(parents=True)
    o.write_bytes(b"v")
    fx._montar_pasta(tmp_path / "ag", [{"id": "b1"}], {"b1": []}, {"b1": o})
    assert not os.access(tmp_path / "ag" / "brutos" / "b1.mov", os.W_OK)


def test_caiu_sem_lista_de_entrega_publica_os_mp4_para_conferir(tmp_path, monkeypatch, prontos, comum):
    """Devocional (05/12): o agente caiu com 22 vídeos prontos e sem o import.json — não pode perder os vídeos."""

    def agente(pasta, ctx, cfg, ao_status, query_fn=None):
        entrega(pasta, prontos, [("v01", "bom"), ("v02", "bom")], sem_lista=True)
        return ResultadoAgente(5.0, "erro: CLIJSONDecodeError", 2)

    monkeypatch.setattr(fx, "rodar_agente", agente)
    prog = type("P", (), {"etapa": lambda self, n: None, "avanco": lambda self, a, b: None})()
    status, videos, resumo = fx.fluxo_promax(
        {"id": "j9", "creator_id": "c1", "sessao_id": "s1"}, {}, {"nvid": 30}, [], {}, {}, Deps(tmp_path), prog
    )
    assert status == "precisa_ajuda" and [v["status"] for v in videos] == ["pendente", "pendente"]
    assert videos[0]["textos"]["headline"] == {"hist": ["x"], "i": 0, "alts": []}
    assert "com 2 de 30 vídeos" in resumo["motivo"]
