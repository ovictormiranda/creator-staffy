"""08c — o agente do PRO MAX: um Claude (Agent SDK, pela API da Anthropic) que edita trecho a trecho com as
ferramentas do worker, preso à pasta do pedido, com teto de custo, tempo e turnos. Não depende do Mac.

Sem shell: as ferramentas do worker são ferramentas MCP que rodam aqui dentro (o worker fixa a pasta), e as
ferramentas de arquivo do SDK passam por um hook que resolve o caminho e só aceita dentro da pasta."""

import asyncio
import json
import os
import re
import shutil
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace

AQUI = Path(__file__).parent
ARQUIVOS_SDK = ["Read", "Write", "Edit", "Glob", "Grep"]
SO_LEITURA = ("brutos", "transcricao", "referencia", "log.jsonl", "custo.json", "sessao.json")
PARADAS = {"error_max_budget_usd": "custo", "error_max_turns": "turnos"}
SEGREDO = re.compile(r"KEY|SECRET|TOKEN|PASSWORD|SENHA|SUPABASE|^R2_|ANTHROPIC", re.I)

# nome → (descrição, campos {nome: tipo}); chamam as funções de ferramentas.py com a pasta fixa
FERRAMENTAS = {
    "transcricao": ("Frases da transcrição de um bruto, com início e fim (s).", {"fonte": str}),
    "retranscrever": ("Transcreve de novo um trecho que o Whisper perdeu.", {"fonte": str, "s": float, "e": float}),
    "quadros": ("Quadros do bruto nos tempos t ('1.5,40') em quadros/ (olhe com Read).", {"fonte": str, "t": str}),
    "energia": ("dB a cada 50 ms entre s e e (achar a 1ª e a última sílaba).", {"fonte": str, "s": float, "e": float}),
    "trecho": ("Corta trechos/<nome>.mp4 da fala que você escolheu (s, e) — 1080x1920, áudio corrigido, zoom 0 ou 1. "
               "tipo G/M/F: a ferramenta faz o corte fino (1ª sílaba, folga de 2 s antes do gancho, vazios do meio, "
               "fim depois da voz, confere as bordas). exato=1 só se a resposta mostrar o corte errado.",
               {"fonte": str, "s": float, "e": float, "zoom": int, "nome": str, "tipo": str, "exato": int}),
    "montar": ("Junta trechos ('a,b,c') em <saida> (ex.: entrega/regata-01.mp4), -14 LUFS.",
               {"trechos": str, "saida": str}),
    "conferir": ("Confere um vídeo: sync, amostras de áudio, tamanho, duração e folha de contato.", {"video": str}),
    "capa": ("Gera a capa de um vídeo em <saida> (ex.: entrega/capas/regata-01.jpg).", {"video": str, "saida": str}),
}  # fmt: skip


@dataclass(frozen=True)
class ResultadoAgente:
    custo_usd: float
    parou: str | None
    entregues: int


def caminho_permitido(p: str, pasta: Path) -> bool:
    if not p or p.startswith("~"):
        return False
    raiz = pasta.resolve()
    alvo = (Path(p) if Path(p).is_absolute() else raiz / p).resolve()
    return alvo == raiz or raiz in alvo.parents


def _so_leitura(p: str, pasta: Path) -> bool:
    raiz = pasta.resolve()
    rel = (Path(p) if Path(p).is_absolute() else raiz / p).resolve().relative_to(raiz)
    return bool(rel.parts) and rel.parts[0] in SO_LEITURA


def hook_cerca(pasta: Path):
    async def hook(entrada, tool_use_id, contexto):
        nome, args = entrada.get("tool_name") or "", entrada.get("tool_input") or {}
        motivo = None
        if nome.startswith("mcp__staffy__"):
            motivo = None  # a ferramenta confere o caminho sozinha
        elif nome in ("Read", "Write", "Edit"):
            p = str(args.get("file_path", ""))
            if not caminho_permitido(p, pasta):
                motivo = f"fora da pasta: {p}"
            elif nome != "Read" and _so_leitura(p, pasta):
                motivo = f"só leitura: {p}"
        elif nome in ("Glob", "Grep"):
            for v in (str(args.get("path") or ""), str(args.get("pattern") or "") if nome == "Glob" else ""):
                if (
                    v
                    and (v.startswith(("~", "/")) or ".." in v)
                    and not caminho_permitido(v.split("*")[0] or ".", pasta)
                ):
                    motivo = f"fora da pasta: {v}"
                if v.startswith("~") or ".." in v:
                    motivo = f"fora da pasta: {v}"
        else:
            motivo = f"ferramenta não permitida: {nome}"
        if not motivo:
            return {}
        return {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": motivo,
            }
        }

    return hook


async def chamar_ferramenta(pasta: Path, cfg, nome: str, args: dict) -> dict:
    from staffy_worker.promax import ferramentas as f

    fn = {"transcricao": f.transcricao, "retranscrever": f.retranscrever_cmd, "quadros": f.quadros,
          "energia": f.energia,
          "trecho": f.trecho, "montar": f.montar_cmd, "conferir": f.conferir_cmd, "capa": f.capa_cmd}[nome]  # fmt: skip
    a = SimpleNamespace(**args, modelo_dir=str(getattr(cfg, "whisper_large_dir", "")))
    try:
        r = await asyncio.to_thread(fn, a, Path(pasta))
    except f.ForaDaPasta:
        r = {"erro": "fora da pasta"}
    except Exception as e:  # o agente lê o erro e decide
        r = {"erro": f"{type(e).__name__}: {e}"[:400]}
    return {"content": [{"type": "text", "text": json.dumps(r, ensure_ascii=False)}]}


def _servidor(pasta: Path, cfg):
    from claude_agent_sdk import create_sdk_mcp_server, tool

    def fazer(nome, desc, campos):
        @tool(nome, desc, campos)
        async def t(args):
            return await chamar_ferramenta(pasta, cfg, nome, args)

        return t

    return create_sdk_mcp_server("staffy", tools=[fazer(n, d, c) for n, (d, c) in FERRAMENTAS.items()])


def _ambiente(cfg) -> dict[str, str]:
    """O CLI do SDK herda o ambiente do worker: cada segredo vai vazio; só a chave da Anthropic do agente fica."""
    env = {k: "" for k in os.environ if SEGREDO.search(k)}
    env["ANTHROPIC_API_KEY"] = cfg.anthropic_api_key
    return env


def _prompt(pasta: Path, contexto: dict) -> str:
    p = (AQUI / "REGRAS_AGENTE.md").read_text()
    p += "\n\n## Esta sessão\n\n```json\n" + json.dumps(contexto, ensure_ascii=False, indent=1) + "\n```\n"
    if (pasta / "status.json").exists() or (pasta / "entrega").exists():
        p += "\nA pasta já tem entrega anterior: continue de onde parou (não refaça o que foi entregue).\n"
    return p


def _opcoes(pasta: Path, cfg, teto_usd: float | None = None):
    from claude_agent_sdk import ClaudeAgentOptions, HookMatcher

    mcp = [f"mcp__staffy__{n}" for n in FERRAMENTAS]
    return ClaudeAgentOptions(
        model=cfg.modelo_agente,
        cwd=str(pasta),
        tools=ARQUIVOS_SDK,
        allowed_tools=ARQUIVOS_SDK + mcp,
        mcp_servers={"staffy": _servidor(pasta, cfg)},
        max_turns=int(cfg.teto_promax_turnos),
        max_budget_usd=float(cfg.teto_promax_usd if teto_usd is None else teto_usd),
        setting_sources=[],
        hooks={"PreToolUse": [HookMatcher(matcher=None, hooks=[hook_cerca(pasta)])]},
        env=_ambiente(cfg),
        # o padrão (1 MB por mensagem) caiu com duas folhas de quadros num passo só (Devocional, 05/12)
        max_buffer_size=16 * 1024 * 1024,
    )


def _ler_json(arq: Path):
    try:
        return json.loads(arq.read_text())
    except (OSError, ValueError):
        return None


def _ler_status(pasta: Path) -> tuple[int, int] | None:
    s = _ler_json(pasta / "status.json")
    try:
        return int(s["feitos"]), int(s["total"])
    except (TypeError, KeyError, ValueError):
        return None


def rodar_agente(
    pasta: Path, contexto: dict, cfg, ao_status: Callable[[int, int], None], query_fn=None
) -> ResultadoAgente:
    """`custo.json` guarda o gasto de todas as rodadas desta edição: o teto vale para a edição, não por rodada."""
    from claude_agent_sdk import ResultMessage

    if query_fn is None:
        from claude_agent_sdk import query as query_fn
    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "sessao.json").write_text(json.dumps(contexto, ensure_ascii=False, indent=1))
    if not (pasta / "referencia").exists():
        shutil.copytree(AQUI / "referencia", pasta / "referencia")
    gasto = float((_ler_json(pasta / "custo.json") or {}).get("usd", 0.0))
    sobra = round(float(cfg.teto_promax_usd) - gasto, 4)
    entregues = lambda: len(list((pasta / "entrega").glob("*.mp4"))) if (pasta / "entrega").exists() else 0  # noqa: E731
    if sobra <= 0.01:
        return ResultadoAgente(0.0, "custo", entregues())
    estado = {"custo": None, "parou": None, "status": None}
    log = (pasta / "log.jsonl").open("a")

    def olhar_status():
        s = _ler_status(pasta)
        if s and s != estado["status"]:
            estado["status"] = s
            ao_status(*s)

    async def correr():
        olhar_status()
        async for m in query_fn(prompt=_prompt(pasta, contexto), options=_opcoes(pasta, cfg, sobra)):
            log.write(json.dumps({"tipo": type(m).__name__, "msg": str(m)[:2000]}, ensure_ascii=False) + "\n")
            log.flush()
            olhar_status()
            if isinstance(m, ResultMessage):
                estado["custo"] = float(m.total_cost_usd or 0.0)
                if m.is_error or m.subtype != "success":
                    estado["parou"] = PARADAS.get(m.subtype, f"erro: {m.subtype}")

    try:
        asyncio.run(asyncio.wait_for(correr(), timeout=float(cfg.teto_promax_min) * 60))
    except TimeoutError:
        estado["parou"] = "tempo"
    except Exception as e:  # o worker decide pelo que já foi entregue
        estado["parou"] = f"erro: {type(e).__name__}: {e}"[:200]
    finally:
        log.close()
    olhar_status()
    # sem o resultado do SDK (tempo esgotado, erro) não dá para saber o gasto: conta o que sobrava do teto
    custo = estado["custo"] if estado["custo"] is not None else sobra
    (pasta / "custo.json").write_text(json.dumps({"usd": round(gasto + custo, 4)}))
    return ResultadoAgente(round(custo, 4), estado["parou"], entregues())
