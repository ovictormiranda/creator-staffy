"""27 — história do vídeo: uma chamada de IA marca o papel, o assunto e (nos ganchos) a promessa de cada item, com as
marcas da conferência do roteiro como dica. O código valida tudo; o que não confere é ignorado."""

from pydantic import BaseModel, field_validator

from staffy_worker.itens import TAM, Item

PAPEIS: tuple[str, ...] = ("abre", "mostra", "detalhe", "prova", "preco", "fecha")
ORDEM_CORPO = {"mostra": 0, "detalhe": 1, "prova": 2, "preco": 3}


class Marca(BaseModel):
    i: int
    papel: str | None = None
    assunto: str = ""
    promete: str = ""
    pede: list[int] = []

    # a IA às vezes manda null ou "M3": um campo ruim não pode derrubar todas as marcas
    @field_validator("papel", mode="before")
    @classmethod
    def _papel(cls, v):
        return v if isinstance(v, str) else None

    @field_validator("assunto", "promete", mode="before")
    @classmethod
    def _texto(cls, v):
        return v if isinstance(v, str) else ""

    @field_validator("pede", mode="before")
    @classmethod
    def _pede(cls, v):
        return [x for x in v if isinstance(x, int) and not isinstance(x, bool)] if isinstance(v, list) else []


class Marcas(BaseModel):
    itens: list[Marca] = []


def _atual(slot) -> dict | None:
    if not isinstance(slot, dict) or not isinstance(slot.get("hist"), list) or not slot["hist"]:
        return None
    i = slot.get("i")
    h = slot["hist"][i] if isinstance(i, int) and 0 <= i < len(slot["hist"]) else slot["hist"][-1]
    return h if isinstance(h, dict) else None


def _dica(kind: str, x: dict | None) -> dict | None:
    if not x or not isinstance(x.get("texto"), str):
        return None
    return {"kind": kind, "texto": x["texto"], "papel": x.get("papel"), "exige": x.get("exige")}


def dicas_do_roteiro(roteiro: dict | None) -> list[dict]:
    """Textos atuais do roteiro (ganchos, módulos escolhidos, CTAs) com papel/exige da conferência (26)."""
    if not isinstance(roteiro, dict):
        return []
    try:
        out = [_dica("G", _atual(g)) for g in roteiro.get("ganchos") or []]
        mods = roteiro.get("modulos") or []
        out += [_dica("M", mods[k]) for k in roteiro.get("mod_sel") or [] if isinstance(k, int) and 0 <= k < len(mods)]
        out += [_dica("F", _atual(c)) for c in roteiro.get("ctas") or []]
    except (TypeError, AttributeError):
        return []
    return [x for x in out if x]


def _prompt(itens: list[Item], dicas: list[dict]) -> str:
    falas = "\n".join(f"{x.tipo}{x.i}: {x.texto.strip()[:300]} ({x.dur:.0f} s)" for x in itens)
    roteiro = "\n".join(
        f"- {d['kind']}: {d['texto'][:200]}" + (f" [papel: {d['papel']}]" if d.get("papel") else "")
        + (f" [exige: {d['exige']}]" if d.get("exige") else "")
        for d in dicas
    )  # fmt: skip
    return f"""Você ajuda a editar vídeos curtos de TikTok Shop. Cada vídeo junta 1 gancho (G) + alguns módulos (M) + 1 CTA (F).
Para o vídeo ter história, marque cada item gravado abaixo (o número depois da letra é o i do item).

ITENS GRAVADOS (o que ela falou):
{falas}

ROTEIRO QUE ELA PREPAROU (dica; pode não bater palavra por palavra):
{roteiro or "- (sem roteiro)"}

Para cada item: "papel" (abre | mostra | detalhe | prova | preco | fecha) e "assunto" (até 4 palavras).
Só nos ganchos: "promete" (até 6 palavras: o que o gancho promete mostrar; "" se não promete nada específico) e
"pede" (lista de i dos módulos que cumprem essa promessa; [] se nenhum gravado cumpre).
JSON compacto: {{"itens":[{{"i":0,"papel":"abre","assunto":"...","promete":"...","pede":[3]}}]}}"""


def marcar_itens(ia, itens: list[Item], dicas: list[dict]) -> dict[int, Marca]:
    r = ia.json(_prompt(itens, dicas), Marcas, max_tokens=6000)
    por_i = {x.i: x for x in itens}
    anexos = {x.anexo for x in itens if x.anexo is not None}  # anexo só entra colado no dono
    modulos = {x.i for x in itens if x.tipo == "M" and not TAM.search(x.texto) and x.i not in anexos}
    out: dict[int, Marca] = {}
    for m in r.itens:
        x = por_i.get(m.i)
        if x is None or m.i in out:
            continue
        gancho = x.tipo == "G"
        out[m.i] = Marca(
            i=m.i,
            papel=m.papel if m.papel in PAPEIS else None,
            assunto=m.assunto.strip()[:60],
            promete=m.promete.strip()[:60] if gancho else "",
            pede=[i for i in dict.fromkeys(m.pede) if i in modulos] if gancho else [],
        )
    return out


def historia_do_video(seq: list[int], marcas: dict[int, Marca]) -> tuple[bool, str | None]:
    g = marcas.get(seq[0]) if seq else None
    if not g or not g.promete:
        return True, None
    if any(i in seq for i in g.pede):
        return True, None
    return False, f"o gancho promete {g.promete} e nenhum módulo do vídeo mostra isso"


def marcas_para_json(m: dict[int, Marca]) -> list[dict]:
    return [x.model_dump() for x in m.values()]


def marcas_de_json(xs: list[dict]) -> dict[int, Marca]:
    return {(m := Marca.model_validate(x)).i: m for x in xs}


def etapa_historia(ia, itens: list[Item], roteiro: dict | None) -> dict:
    """Etapa "historia" do job (cacheada): nunca lança; sem marcas o planejador faz o plano de sempre."""
    try:
        return {"marcas": marcas_para_json(marcar_itens(ia, itens, dicas_do_roteiro(roteiro))), "aviso": None}
    except Exception as e:  # noqa: BLE001 — IA fora, resposta inválida etc.: a edição segue sem história
        return {"marcas": [], "aviso": f"história: marcas indisponíveis ({type(e).__name__})"}


def textos_com_historia(textos: dict, v) -> dict:
    """O aviso da história vai junto dos textos do vídeo (`textos.historia`); o app mostra na revisão."""
    if getattr(v, "historia_ok", True) or not getattr(v, "falta", None):
        return textos
    return {**textos, "historia": v.falta}
