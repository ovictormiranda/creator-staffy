"""08c — o agente do PRO MAX: um Claude (Agent SDK, pela API da Anthropic) que edita trecho a trecho com as
ferramentas do worker, preso à pasta do pedido, com teto de custo, tempo e turnos. Não depende do Mac."""

import asyncio
import json
import re
import shlex
import shutil
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

AQUI = Path(__file__).parent
FERRAMENTAS_SDK = ["Bash", "Read", "Write", "Edit", "Glob", "Grep"]
COMANDOS = {"staffy-worker", "ffprobe", "ffmpeg", "ls", "cat", "head", "tail", "wc", "jq", "python3"}
PY_PROIBIDO = re.compile(r"\bimport\b(?!\s+(json|math)\b)|\bfrom\b|__|\bopen\s*\(|\beval\b|\bexec\b|\bcompile\b")
PARADAS = {"error_max_budget_usd": "custo", "error_max_turns": "turnos"}


@dataclass(frozen=True)
class ResultadoAgente:
    custo_usd: float
    parou: str | None
    entregues: int


def caminho_permitido(p: str, pasta: Path) -> bool:
    raiz = pasta.resolve()
    alvo = (Path(p) if Path(p).is_absolute() else raiz / p).resolve()
    return alvo == raiz or raiz in alvo.parents


def permitir(comando: str, pasta: Path) -> str | None:
    """None = pode rodar; senão o motivo. Só a lista de comandos, só caminhos dentro da pasta, sem substituição."""
    if any(x in comando for x in ("$", "`", "~", "\n", ";", "&")):
        return "use um comando simples, sem ; & $ ` ~ (cada ferramenta numa chamada)"
    try:
        partes = [shlex.split(p) for p in comando.split("|")]
    except ValueError:
        return "comando ilegível"
    for toks in partes:
        if not toks:
            return "comando vazio"
        if toks[0] not in COMANDOS:
            return f"comando não permitido: {toks[0]}"
        if toks[0] == "staffy-worker" and toks[1:2] != ["ferramenta"]:
            return "só `staffy-worker ferramenta …`"
        if toks[0] == "python3":
            if toks[1:2] != ["-c"] or len(toks) < 3 or PY_PROIBIDO.search(toks[2]):
                return "python3 só com -c para contas e json"
            toks = toks[:2]
        for k, t in enumerate(toks[1:], 1):
            if "://" in t:
                return "sem rede"
            alvo = t
            if t.startswith((">", "<")):
                alvo = t.lstrip("<>") or (toks[k + 1] if k + 1 < len(toks) else "")
            if alvo == "/dev/null" or not alvo or alvo.startswith("-"):
                continue
            tem_cara = "/" in alvo or alvo.startswith("..") or (pasta / alvo).is_symlink() or (pasta / alvo).exists()
            if tem_cara and not caminho_permitido(alvo, pasta):
                return f"fora da pasta: {alvo}"
    return None


def hook_cerca(pasta: Path):
    async def hook(entrada, tool_use_id, contexto):
        nome, args = entrada.get("tool_name"), entrada.get("tool_input") or {}
        motivo = None
        if nome == "Bash":
            motivo = permitir(str(args.get("command", "")), pasta)
        elif nome in ("Read", "Write", "Edit"):
            p = str(args.get("file_path", ""))
            motivo = None if p and caminho_permitido(p, pasta) else f"fora da pasta: {p}"
        elif nome in ("Glob", "Grep"):
            for chave in ("path", "pattern"):
                v = str(args.get(chave) or "")
                if chave == "pattern" and nome == "Grep":
                    continue
                if v and (v.startswith("/") or ".." in v) and not caminho_permitido(v, pasta):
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


def _prompt(pasta: Path, contexto: dict) -> str:
    p = (AQUI / "REGRAS_AGENTE.md").read_text()
    p += "\n\n## Esta sessão\n\n```json\n" + json.dumps(contexto, ensure_ascii=False, indent=1) + "\n```\n"
    if (pasta / "status.json").exists() or (pasta / "entrega").exists():
        p += "\nA pasta já tem entrega anterior: continue de onde parou (não refaça o que foi entregue).\n"
    return p


def _opcoes(pasta: Path, cfg):
    from claude_agent_sdk import ClaudeAgentOptions, HookMatcher

    return ClaudeAgentOptions(
        model=cfg.modelo_agente,
        cwd=str(pasta),
        tools=FERRAMENTAS_SDK,
        allowed_tools=FERRAMENTAS_SDK,
        max_turns=int(cfg.teto_promax_turnos),
        max_budget_usd=float(cfg.teto_promax_usd),
        setting_sources=[],
        hooks={"PreToolUse": [HookMatcher(matcher=None, hooks=[hook_cerca(pasta)])]},
        env={"ANTHROPIC_API_KEY": cfg.anthropic_api_key, "WHISPER_LARGE_DIR": str(cfg.whisper_large_dir)},
    )


def _ler_status(pasta: Path) -> tuple[int, int] | None:
    try:
        s = json.loads((pasta / "status.json").read_text())
        return int(s["feitos"]), int(s["total"])
    except (OSError, ValueError, KeyError, TypeError):
        return None


def rodar_agente(
    pasta: Path, contexto: dict, cfg, ao_status: Callable[[int, int], None], query_fn=None
) -> ResultadoAgente:
    from claude_agent_sdk import ResultMessage

    if query_fn is None:
        from claude_agent_sdk import query as query_fn
    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "sessao.json").write_text(json.dumps(contexto, ensure_ascii=False, indent=1))
    ref = pasta / "referencia"
    if not ref.exists():
        shutil.copytree(AQUI / "referencia", ref)
    estado = {"custo": 0.0, "parou": None, "status": None}
    log = (pasta / "log.jsonl").open("a")

    def olhar_status():
        s = _ler_status(pasta)
        if s and s != estado["status"]:
            estado["status"] = s
            ao_status(*s)

    async def correr():
        olhar_status()
        async for m in query_fn(prompt=_prompt(pasta, contexto), options=_opcoes(pasta, cfg)):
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
    entregues = len(list((pasta / "entrega").glob("*.mp4"))) if (pasta / "entrega").exists() else 0
    return ResultadoAgente(round(estado["custo"], 4), estado["parou"], entregues)
