import asyncio
import json

import pytest
from claude_agent_sdk import ResultMessage

from staffy_worker.promax.agente import caminho_permitido, rodar_agente


class Cfg:
    modelo_agente = "claude-sonnet-5-5"
    teto_promax_usd = 5.0
    teto_promax_min = 120
    teto_promax_turnos = 400
    anthropic_api_key = "k"
    whisper_large_dir = "/m"


def test_sem_shell_e_caminhos_resolvidos(tmp_path):
    from staffy_worker.promax.agente import hook_cerca

    h = hook_cerca(tmp_path)
    nega = lambda nome, args: (  # noqa: E731
        asyncio.run(h({"tool_name": nome, "tool_input": args}, "t", None))
        .get("hookSpecificOutput", {})
        .get("permissionDecision")
        == "deny"
    )  # noqa: E731
    assert nega("Bash", {"command": "ls"})
    assert (
        nega("Read", {"file_path": "~/.ssh/id_rsa"})
        and nega("Glob", {"pattern": "*", "path": "~"})
        and nega("Grep", {"pattern": "x", "path": "~/x"})
    )
    assert nega("Glob", {"pattern": "../*"}) and nega("Read", {"file_path": "/etc/passwd"})
    assert nega("Write", {"file_path": str(tmp_path / "brutos" / "b1.mov"), "content": ""})
    assert nega("Edit", {"file_path": "transcricao/b1.json"}) and nega(
        "Write", {"file_path": "log.jsonl", "content": ""}
    )
    assert not nega("Write", {"file_path": str(tmp_path / "entrega" / "import.json"), "content": "[]"})
    assert not nega("Read", {"file_path": "sessao.json"}) and not nega("mcp__staffy__trecho", {})


def test_link_simbolico_para_fora_e_negado(tmp_path):
    fora = tmp_path.parent / "segredo.txt"
    fora.write_text("x")
    (tmp_path / "atalho").symlink_to(fora)
    assert caminho_permitido("atalho", tmp_path) is False
    assert caminho_permitido(str(tmp_path / "entrega" / "v.mp4"), tmp_path) is True
    assert caminho_permitido("/etc/hosts", tmp_path) is False and caminho_permitido("~/x", tmp_path) is False


def test_ferramentas_mcp_ficam_presas_a_pasta(tmp_path):
    from staffy_worker.promax.agente import chamar_ferramenta

    r = asyncio.run(chamar_ferramenta(tmp_path, Cfg(), "montar", {"trechos": "a", "saida": "../fora.mp4"}))
    assert json.loads(r["content"][0]["text"]) == {"erro": "fora da pasta"}
    r = asyncio.run(chamar_ferramenta(tmp_path, Cfg(), "quadros", {"fonte": "../b1", "t": "1"}))
    assert "fora da pasta" in r["content"][0]["text"]


def test_ambiente_do_agente_sem_segredos(tmp_path, monkeypatch):
    from staffy_worker.promax.agente import _opcoes

    for k in (
        "SUPABASE_SERVICE_ROLE_KEY",
        "R2_SECRET_ACCESS_KEY",
        "ANTHROPIC_API_KEY_WORKER_MAC",
        "SUPABASE_PROD_SECRET",
    ):
        monkeypatch.setenv(k, "segredo")
    o = _opcoes(tmp_path, Cfg())
    for k in (
        "SUPABASE_SERVICE_ROLE_KEY",
        "R2_SECRET_ACCESS_KEY",
        "ANTHROPIC_API_KEY_WORKER_MAC",
        "SUPABASE_PROD_SECRET",
    ):
        assert o.env[k] == ""
    assert o.env["ANTHROPIC_API_KEY"] == "k" and "Bash" not in o.allowed_tools and "staffy" in o.mcp_servers
    # Devocional (05/12): duas folhas de ~500 KB num passo passaram do 1 MB padrão e derrubaram o agente
    assert o.max_buffer_size >= 10 * 1024 * 1024


def test_teto_e_por_edicao_somando_as_rodadas(tmp_path):
    (tmp_path / "custo.json").write_text('{"usd": 4.0}')
    vistos = {}

    async def q(prompt, options):
        vistos["teto"] = options.max_budget_usd
        yield _rm(total_cost_usd=0.7)

    r = rodar_agente(tmp_path, {}, Cfg(), lambda f, t: None, query_fn=q)
    assert vistos["teto"] == pytest.approx(1.0) and r.custo_usd == pytest.approx(0.7)
    assert json.loads((tmp_path / "custo.json").read_text())["usd"] == pytest.approx(4.7)
    (tmp_path / "custo.json").write_text('{"usd": 5.0}')
    r = rodar_agente(tmp_path, {}, Cfg(), lambda f, t: None, query_fn=q)
    assert r.parou == "custo" and r.custo_usd == 0


def test_tempo_sem_resultado_conta_o_que_sobrou_do_teto(tmp_path):
    c = Cfg()
    c.teto_promax_min = 0.001
    r = rodar_agente(tmp_path, {}, c, lambda f, t: None, query_fn=falso([_rm()], demora=1))
    assert r.parou == "tempo" and r.custo_usd == pytest.approx(5.0)


def _rm(**kw):
    base = dict(
        subtype="success",
        duration_ms=1,
        duration_api_ms=1,
        is_error=False,
        num_turns=3,
        session_id="s",
        total_cost_usd=1.2,
    )
    return ResultMessage(**{**base, **kw})


def falso(msgs, pasta=None, escrever_status=None, demora=0):
    async def q(prompt, options):
        if escrever_status and pasta:
            (pasta / "status.json").write_text(json.dumps(escrever_status))
        if demora:
            await asyncio.sleep(demora)
        for m in msgs:
            yield m

    return q


def test_parou_no_custo(tmp_path):
    r = rodar_agente(
        tmp_path,
        {"nvid": 30},
        Cfg(),
        lambda f, t: None,
        query_fn=falso([_rm(subtype="error_max_budget_usd", is_error=True, total_cost_usd=5.01)]),
    )
    assert r.parou == "custo" and r.custo_usd == 5.01


def test_parou_nos_turnos_e_sucesso(tmp_path):
    assert (
        rodar_agente(
            tmp_path, {}, Cfg(), lambda f, t: None, query_fn=falso([_rm(subtype="error_max_turns", is_error=True)])
        ).parou
        == "turnos"
    )
    r = rodar_agente(tmp_path, {}, Cfg(), lambda f, t: None, query_fn=falso([_rm()]))
    assert r.parou is None and r.custo_usd == 1.2


def test_status_vai_para_a_barra_e_entregues_conta_os_mp4(tmp_path):
    (tmp_path / "entrega").mkdir()
    (tmp_path / "entrega" / "v01.mp4").write_bytes(b"v")
    vistos = []
    r = rodar_agente(
        tmp_path,
        {},
        Cfg(),
        lambda f, t: vistos.append((f, t)),
        query_fn=falso([_rm()], tmp_path, {"feitos": 3, "total": 30}),
    )
    assert (3, 30) in vistos and r.entregues == 1
    assert (tmp_path / "log.jsonl").exists()


def test_prompt_tem_as_regras_o_contexto_e_continuar(tmp_path):
    vistos = {}

    async def q(prompt, options):
        vistos["p"], vistos["o"] = prompt, options
        yield _rm()

    (tmp_path / "status.json").write_text('{"feitos": 2, "total": 30}')
    rodar_agente(tmp_path, {"modo": "mesmo", "nvid": 30}, Cfg(), lambda f, t: None, query_fn=q)
    assert (
        "Regras do editor PRO MAX" in vistos["p"]
        and '"modo": "mesmo"' in vistos["p"]
        and "continue" in vistos["p"].lower()
    )
    o = vistos["o"]
    assert o.cwd == str(tmp_path) and o.max_budget_usd == 5.0 and o.max_turns == 400 and o.model == "claude-sonnet-5-5"
    assert (
        {"Read", "Write", "Edit", "Glob", "Grep"} <= set(o.allowed_tools)
        and "Bash" not in o.allowed_tools
        and o.setting_sources == []
    )
    assert o.env["ANTHROPIC_API_KEY"] == "k" and "PreToolUse" in o.hooks
    assert json.loads((tmp_path / "sessao.json").read_text())["modo"] == "mesmo"


def test_trecho_tem_tipo_e_exato():
    from staffy_worker.promax.agente import FERRAMENTAS

    assert {"tipo", "exato"} <= set(FERRAMENTAS["trecho"][1])


def test_regras_sem_regra_antiga_de_pausa():
    from pathlib import Path

    import staffy_worker.promax as pm

    regras = (Path(pm.__file__).parent / "REGRAS_AGENTE.md").read_text()
    assert "não corte na pausa" not in regras and "tipo" in regras and "exato" in regras
