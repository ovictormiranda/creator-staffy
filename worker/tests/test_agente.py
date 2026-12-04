import asyncio
import json
import os

import pytest
from claude_agent_sdk import ResultMessage

from staffy_worker.promax.agente import caminho_permitido, permitir, rodar_agente


class Cfg:
    modelo_agente = "claude-sonnet-5-5"
    teto_promax_usd = 5.0
    teto_promax_min = 120
    teto_promax_turnos = 400
    anthropic_api_key = "k"
    whisper_large_dir = "/m"


@pytest.mark.parametrize(
    "cmd",
    [
        "staffy-worker ferramenta trecho --pasta . --fonte b1 --s 1 --e 2 --zoom 0 --nome a",
        "ffprobe -v error entrega/v01.mp4",
        "ls entrega | wc -l",
        "cat sessao.json | jq .modo",
        "python3 -c 'print(8*7.6)'",
        "ls",
    ],
)
def test_permitidos(tmp_path, cmd):
    assert permitir(cmd, tmp_path) is None


@pytest.mark.parametrize(
    "cmd",
    [
        "cat /etc/passwd",
        "ls ../",
        "curl https://x",
        "ffmpeg -i https://x/a.mp4 out.mp4",
        "staffy-worker processar j1",
        "python3 -c 'import os; os.system(\"x\")'",
        "ls; rm -rf .",
        "echo $(cat ~/.ssh/id_rsa)",
        "cat sessao.json > /tmp/x",
        "env",
    ],
)
def test_negados(tmp_path, cmd):
    assert permitir(cmd, tmp_path)


def test_link_simbolico_para_fora_e_negado(tmp_path):
    fora = tmp_path.parent / "segredo.txt"
    fora.write_text("x")
    (tmp_path / "atalho").symlink_to(fora)
    assert permitir("cat atalho", tmp_path)
    assert caminho_permitido(str(tmp_path / "atalho"), tmp_path) is False
    assert caminho_permitido(str(tmp_path / "entrega" / "v.mp4"), tmp_path) is True
    assert caminho_permitido("/etc/hosts", tmp_path) is False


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


def test_tempo(tmp_path):
    c = Cfg()
    c.teto_promax_min = 0.001  # 0,06 s
    r = rodar_agente(tmp_path, {}, c, lambda f, t: None, query_fn=falso([_rm()], demora=1))
    assert r.parou == "tempo"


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
    assert set(o.allowed_tools) == {"Bash", "Read", "Write", "Edit", "Glob", "Grep"} and o.setting_sources == []
    assert o.env["ANTHROPIC_API_KEY"] == "k" and "PreToolUse" in o.hooks
    assert json.loads((tmp_path / "sessao.json").read_text())["modo"] == "mesmo"


def test_hook_nega_com_motivo(tmp_path):
    from staffy_worker.promax.agente import hook_cerca

    h = hook_cerca(tmp_path)
    r = asyncio.run(h({"tool_name": "Bash", "tool_input": {"command": "cat /etc/passwd"}}, "t", None))
    assert r["hookSpecificOutput"]["permissionDecision"] == "deny"
    r = asyncio.run(h({"tool_name": "Read", "tool_input": {"file_path": "/etc/passwd"}}, "t", None))
    assert r["hookSpecificOutput"]["permissionDecision"] == "deny"
    r = asyncio.run(h({"tool_name": "Read", "tool_input": {"file_path": str(tmp_path / "sessao.json")}}, "t", None))
    assert r == {}
    r = asyncio.run(h({"tool_name": "WebFetch", "tool_input": {"url": "https://x"}}, "t", None))
    assert r["hookSpecificOutput"]["permissionDecision"] == "deny"
    assert os.path.exists(tmp_path)
