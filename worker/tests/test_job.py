import json
import re
import shutil
from pathlib import Path
from types import SimpleNamespace

import pytest

from staffy_worker.erros import ErroDefinitivo
from staffy_worker.ia import IA
from staffy_worker.job import Deps, processar_job
from tests.conftest import gerar_video

FALA = [
    (0.2, "Gancho."), (1.0, "Esse vestido é lindo demais."), (2.9, "Gancho."), (3.7, "Olha que saia linda agora."),
    (5.6, "Módulo."), (6.4, "O tecido é leve e fresco."), (8.3, "Módulo."), (9.1, "A fenda valoriza demais mesmo."),
    (11.0, "Módulo."), (11.8, "Eu uso P e visto 36."), (13.7, "Final."), (14.5, "Corre no carrinho laranja."),
]  # fmt: skip


def palavras(frases, desloc=0.0):
    out = []
    for t, f in frases:
        for n, w in enumerate(f.split()):
            out.append(
                SimpleNamespace(
                    word=" " + w, start=t - desloc + n * 0.3, end=t - desloc + n * 0.3 + 0.25, probability=0.9
                )
            )
    return out


class Whisper:
    """Recebe o áudio como array (como o faster-whisper real); responde na ordem dos brutos (1 bloco cada)."""

    def __init__(self, por_arquivo):
        self.fila = list(por_arquivo.values())

    def transcribe(self, audio, **kw):
        if not self.fila:  # 15: retranscrição das bordas — o falso não ouve nada (corte mantido)
            return [], None
        return [SimpleNamespace(words=self.fila.pop(0))], None


class Cliente:
    def __init__(self, falhar_folha=0):
        self.falhar_folha = falhar_folha
        self.messages = self

    def create(self, **kw):
        p = kw["messages"][0]["content"][-1]["text"]
        if "folha de contato" in p:
            if self.falhar_folha:
                self.falhar_folha -= 1
                txt = "não sei"
            else:
                txt = '{"ok": true}'
        else:
            ns = re.findall(r"Vídeo (\d+):", p)
            op = {"headline": ["Saia linda", "Outra", "Mais"], "legenda": ["Corre no carrinho laranja"] * 3,
                  "hashtags": ["#saiamidi #saiaplissada #saiafluida #lookverao #achadinhos"] * 3}  # fmt: skip
            txt = json.dumps({"videos": {n: op for n in ns}})
        return SimpleNamespace(
            content=[SimpleNamespace(text=txt)], usage=SimpleNamespace(input_tokens=10, output_tokens=10)
        )


class Banco:
    def __init__(self, brutos, config=None, tipo="normal"):
        self._brutos = brutos
        self.config = {"nvid": 4, "corpo": "12", "modo": "mesmo", "cen": 1, "produto_nome": "Saia", **(config or {})}
        self.tipo = tipo
        self.etapas, self.publicados = [], []
        self.falhar_publicar = 0

    def sessao(self, sid):
        return {"id": sid, "tipo": self.tipo, "config": self.config, "produto_id": None}

    def brutos(self, sid):
        return self._brutos

    def etapa(self, job, nome, log):
        self.etapas.append(nome)

    def publicar(self, job, status, videos, resumo):
        if self.falhar_publicar:
            self.falhar_publicar -= 1
            raise RuntimeError("rede")
        if hasattr(self, "ao_publicar"):
            self.retomou_sem_refazer = self.ao_publicar()
        self.publicados.append((status, videos, resumo))
        return len(videos)

    def produto(self, pid):
        return None

    def eventos_texto(self, cid):
        return []


class R2:
    def __init__(self, arquivos):
        self.arquivos = arquivos
        self.subidos = []

    def baixar(self, chave, destino):
        destino.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(self.arquivos[chave], destino)

    def subir(self, origem, chave, tipo):
        assert Path(origem).exists()
        self.subidos.append(chave)


JOB = {"id": "job1", "sessao_id": "11111111-1111-4111-8111-111111111111", "creator_id": "c1"}


def deps(tmp, banco, r2, whisper, falhar_folha=0, ver=lambda t, e: None):
    return Deps(banco=banco, r2=r2, ia=IA(Cliente(falhar_folha), "claude-haiku-5-5", "claude-sonnet-5-5"),
                whisper=lambda: whisper, ver=ver, work_dir=tmp / "w", paralelo=4)  # fmt: skip


@pytest.fixture(scope="module")
def bruto(tmp_path_factory):
    d = tmp_path_factory.mktemp("b")
    return gerar_video(d / "b1.mov", dur=16.0, ruido=True)


def bruto_row(id, chave, **meta):
    return {
        "id": id,
        "nome": f"{id}.MOV",
        "r2_key": chave,
        "meta": meta or {},
        "created_at": "2026-12-01T10:00:00Z",
        "updated_at": "2026-12-01T10:00:00Z",
    }


def test_sessao_inteira_publica_e_retomar_nao_duplica(tmp_path, bruto):
    banco = Banco([bruto_row("b1", "c/c1/raw/s/b1.mov")])
    r2 = R2({"c/c1/raw/s/b1.mov": bruto})
    d = deps(tmp_path, banco, r2, Whisper({"b1": palavras(FALA)}))
    banco.falhar_publicar = 1
    with pytest.raises(RuntimeError):
        processar_job(JOB, d)
    trecho = next((tmp_path / "w" / "job1-0" / "trechos").glob("c000.mp4"))
    antes = trecho.stat().st_mtime
    banco.ao_publicar = lambda: trecho.stat().st_mtime == antes  # retomou sem refazer o render
    processar_job(JOB, d)
    assert banco.retomou_sem_refazer
    assert not (tmp_path / "w" / "job1-0").exists()  # pasta do job apagada do Mac depois de publicar
    status, videos, resumo = banco.publicados[0]
    assert status == "pronto" and len(videos) == 4 and resumo["barrados"] == []
    assert len(r2.subidos) == 8 and len(set(r2.subidos)) == 8  # 4 finais + 4 capas, nada duplicado
    v = videos[0]
    assert v["r2_key"] == f"c/c1/final/{JOB['sessao_id']}/{v['id']}.mp4" and v["nome"].startswith("G1 · M")
    assert v["textos"]["headline"] == {"hist": ["Saia linda"], "i": 0, "alts": ["Outra", "Mais"]}
    assert {"baixar", "transcrever", "segmentar", "planejar", "montar", "conferir", "textos", "publicar"} <= set(
        banco.etapas
    )


def test_dois_brutos_e_um_video_barrado(tmp_path, bruto, monkeypatch):
    monkeypatch.setattr("staffy_worker.job.limpar", lambda pasta, *a: None)  # para ler o estado no fim
    d1 = gerar_video(tmp_path / "x1.mov", dur=8.0, ruido=True)
    d2 = gerar_video(tmp_path / "x2.mov", dur=8.0, ruido=True, cor="blue")
    banco = Banco([bruto_row("x1", "k1"), bruto_row("x2", "k2")])
    w = Whisper({"x1": palavras(FALA[:6]), "x2": palavras(FALA[6:], desloc=8.0)})
    dp = deps(tmp_path, banco, R2({"k1": d1, "k2": d2}), w, falhar_folha=2)
    processar_job(JOB, dp)
    status, videos, resumo = banco.publicados[0]
    assert status == "precisa_ajuda" and len(videos) == 4  # 08b: o barrado sobe também, escondido dela
    assert [(v["n"], v["status"], v["motivo"]) for v in videos if v["status"] == "barrado"] == [
        (1, "barrado", "revisão automática indisponível")
    ]
    assert all(v["status"] == "pendente" and v["motivo"] is None for v in videos if v["n"] != 1)
    assert resumo["barrados"] == [{"n": 1, "motivo": "revisão automática indisponível"}]
    itens = json.loads((tmp_path / "w" / "job1-0" / "estado.json").read_text())["segmentar"]["itens"]
    assert {x["fonte"] for x in itens if x["tipo"] == "F"} == {"x2"} and all(x["s"] < 8 for x in itens)


def test_so_takes_do_app(tmp_path, bruto):
    tk = lambda k, parte, n: {"jeito": 1, "cenario": 1, "parte": parte, "k": k, "n": k, "tentativa": 1, "boa": True}  # noqa: E731
    arqs = {f"t{n}": gerar_video(tmp_path / f"t{n}.mov", dur=2.5, ruido=True) for n in range(4)}
    brutos = [bruto_row("t0", "t0", take=tk("g1", "gancho", 0)), bruto_row("t1", "t1", take=tk("m1", "corpo", 1)),
              bruto_row("t2", "t2", take=tk("m2", "corpo", 2)), bruto_row("t3", "t3", take=tk("c1", "final", 3))]  # fmt: skip
    textos = [
        "Esse vestido é lindo demais.",
        "O tecido é leve e fresco.",
        "A fenda valoriza demais.",
        "Corre no carrinho laranja.",
    ]
    w = Whisper({f"t{n}": palavras([(0.4, t)]) for n, t in enumerate(textos)})
    banco = Banco(brutos, {"nvid": 2})
    processar_job(JOB, deps(tmp_path, banco, R2(arqs), w))
    status, videos, r = banco.publicados[0]
    assert status == "pronto" and len(videos) == 2


def test_tipo_desconhecido_e_sem_bruto_sao_definitivos(tmp_path):
    with pytest.raises(ErroDefinitivo, match="tipo"):
        processar_job(JOB, deps(tmp_path, Banco([bruto_row("b1", "k")], tipo="xyz"), R2({}), None))
    with pytest.raises(ErroDefinitivo, match="bruto"):
        processar_job(JOB, deps(tmp_path, Banco([]), R2({}), None))


def test_estado_que_cita_arquivo_sumido_recomeca(tmp_path):
    from staffy_worker.job import pasta_confere
    from staffy_worker.pasta import Pasta

    p = Pasta(tmp_path, "j")
    b = tmp_path / "b.mov"
    b.write_text("x")
    p.marcar("baixar", {"arquivos": {"b": str(b)}, "avisos": []})
    assert pasta_confere(p)
    p.marcar("transcrever", True)
    assert not pasta_confere(p)  # wav e json da transcrição não existem
    (p.dir / "transcricao").mkdir()
    (p.dir / "transcricao" / "b.wav").write_text("x")
    (p.dir / "transcricao" / "b.json").write_text("[]")
    assert pasta_confere(p)


def test_rodada_nova_comeca_do_zero(tmp_path):
    from staffy_worker.job import pasta_do_job

    velha = pasta_do_job(tmp_path, {"id": "j9", "rodada": 0})
    velha.marcar("baixar", {"arquivos": {}, "avisos": []})
    nova = pasta_do_job(tmp_path, {"id": "j9", "rodada": 1})
    assert nova.dir.name == "j9-1" and not nova.feito("baixar")
    assert not (tmp_path / "j9-0").exists()
    assert pasta_do_job(tmp_path, {"id": "j9"}).dir.name == "j9-0"


def test_avulso_sem_cortes_ponta_a_ponta(tmp_path, bruto):
    pedido = {"o_que": {"cortes": False, "audio": True, "textos": True, "curto": False}, "obs": ""}
    banco = Banco([bruto_row("b1", "k1")], {"pedido": pedido, "produto_nome": "Blusa"}, tipo="avulso")
    processar_job(JOB, deps(tmp_path, banco, R2({"k1": bruto}), Whisper({"b1": palavras(FALA)})))
    status, videos, _ = banco.publicados[0]
    assert status == "pronto" and len(videos) == 1
    assert videos[0]["nome"] == "Avulso" and videos[0]["status"] == "pendente" and videos[0]["textos"]


def test_nivel_do_job():
    from staffy_worker.job import nivel_do_job

    assert nivel_do_job({}) == "pro" and nivel_do_job({"nivel": "x"}) == "pro"
    assert nivel_do_job({"nivel": "pro_max"}) == "pro_max"


def test_pro_passa_pelo_revisor_e_soma_o_custo(tmp_path, bruto):
    banco = Banco([bruto_row("b1", "c/c1/raw/s/b1.mov")])
    r2 = R2({"c/c1/raw/s/b1.mov": bruto})
    d = deps(tmp_path, banco, r2, Whisper({"b1": palavras(FALA)}))
    pedidos = []

    class Revisor:
        custo_usd = 0.5

        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            pedidos.append(p)
            return esquema(descartar=[])

    d.ia_revisor = Revisor()
    processar_job({**JOB, "nivel": "pro"}, d)
    status, videos, resumo = banco.publicados[0]
    # 27: o mesmo Claude do revisor também marca a história (sem marcas, não há revisão do plano)
    assert len(pedidos) == 2 and pedidos[0].startswith("Você revisa os cortes") and "promete" in pedidos[1]
    assert {"revisar", "historia"} <= set(banco.etapas) and "revisar_plano" not in banco.etapas and status == "pronto"
    assert resumo["custo_ia_usd"] >= 0.5


def test_pro_max_vai_para_o_agente_e_nao_segmenta(tmp_path, bruto, monkeypatch):
    from staffy_worker.promax import fluxo as fx

    banco = Banco([bruto_row("b1", "c/c1/raw/s/b1.mov")])
    d = deps(tmp_path, banco, R2({"c/c1/raw/s/b1.mov": bruto}), Whisper({"b1": palavras(FALA)}))
    chamado = {}

    def falso(job, sessao, cfg, brutos, pal, origens, deps_, prog):
        chamado["brutos"] = [b["id"] for b in brutos]
        return (
            "precisa_ajuda",
            [],
            {
                "videos": 0,
                "pedidos": 4,
                "barrados": [],
                "custo_ia_usd": 1.0,
                "motivo": "PRO MAX parou (custo) com 0 de 4 vídeos",
            },
        )

    monkeypatch.setattr(fx, "fluxo_promax", falso)
    processar_job({**JOB, "nivel": "pro_max"}, d)
    status, videos, resumo = banco.publicados[0]
    assert chamado["brutos"] == ["b1"] and status == "precisa_ajuda" and "segmentar" not in banco.etapas
    assert "PRO MAX parou" in resumo["motivo"]


def test_pro_max_so_vale_para_sessao_normal():
    from staffy_worker.job import nivel_efetivo

    assert nivel_efetivo({"nivel": "pro_max"}, "normal") == "pro_max"
    assert (
        nivel_efetivo({"nivel": "pro_max"}, "unico") == "pro" and nivel_efetivo({"nivel": "pro_max"}, "avulso") == "pro"
    )


def test_gancho_do_pro_sai_com_a_folga(tmp_path, bruto):
    """15: o gancho começa antes da 1ª palavra (efeito antes da fala), nunca antes do fim de "Gancho."."""
    banco = Banco([bruto_row("b1", "c/c1/raw/s/b1.mov")])
    d = deps(tmp_path, banco, R2({"c/c1/raw/s/b1.mov": bruto}), Whisper({"b1": palavras(FALA)}))
    banco.falhar_publicar = 1  # a pasta do job fica para olhar o estado
    with pytest.raises(RuntimeError):
        processar_job(JOB, d)
    est = json.loads(next((tmp_path / "w").glob("job1-*/estado.json")).read_text())
    g = [x for x in est["segmentar"]["itens"] if x["tipo"] == "G"]
    assert g[0]["s"] == pytest.approx(0.5, abs=0.011)  # "Gancho." termina em 0.45
    assert g[1]["s"] == pytest.approx(3.2, abs=0.011)  # "Gancho." termina em 3.15; fala em 3.7


def test_fala_com_pausa_vira_pedacos_e_passa_na_conferencia(tmp_path, bruto):
    """15: módulo com pausa longa no meio sai em pedaços; a conferência de sync não barra o vídeo por isso."""
    fala = [*FALA[:5], (6.4, "O tecido"), (7.7, "é leve."), *FALA[6:]]
    banco = Banco([bruto_row("b1", "c/c1/raw/s/b1.mov")])
    d = deps(tmp_path, banco, R2({"c/c1/raw/s/b1.mov": bruto}), Whisper({"b1": palavras(fala)}))
    banco.falhar_publicar = 1
    with pytest.raises(RuntimeError):
        processar_job(JOB, d)
    est = json.loads(next((tmp_path / "w").glob("job1-*/estado.json")).read_text())
    assert any(x["partes"] for x in est["segmentar"]["itens"])
    processar_job(JOB, d)
    status, videos, resumo = banco.publicados[0]
    assert status == "pronto" and resumo["barrados"] == [], resumo["barrados"]
