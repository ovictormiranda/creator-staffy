"""08c — revisor Claude do PRO: depois de segmentar e antes de planejar, um Claude confere a lista de itens contra
a transcrição e as folhas dos cenários e devolve correções (o que a sessão do protótipo fazia à mão). Toda correção
é validada aqui: o que não confere é ignorado com aviso, o resto vale."""

from collections.abc import Callable
from pathlib import Path
from typing import Literal

from pydantic import BaseModel

from staffy_worker.itens import Item, renumerar
from staffy_worker.transcrever import Palavra

TipoGMF = Literal["G", "M", "F"]
MIN_DUR = 0.5


class Novo(BaseModel):
    fonte: str
    s: float
    e: float
    tipo: TipoGMF
    canto: str
    texto: str = ""


class Trecho(BaseModel):
    fonte: str
    s: float
    e: float
    tipo: TipoGMF
    canto: str


class MudaCanto(BaseModel):
    i: int
    canto: str


class MudaTipo(BaseModel):
    i: int
    tipo: TipoGMF


class Grupo(BaseModel):
    i: int
    grp: str


class Juntar(BaseModel):
    i: int
    anexo: int


class Revisao(BaseModel):
    incluir: list[Novo] = []
    descartar: list[int] = []
    retranscrever: list[Trecho] = []
    cenario: list[MudaCanto] = []
    tipo: list[MudaTipo] = []
    grupos: list[Grupo] = []
    juntar: list[Juntar] = []


def frases(palavras: list[Palavra], itens: list[Item], pausa_s: float = 0.6) -> list[dict]:
    """Frases da transcrição com tempo; `em_item` = item que cobre o meio da frase (None = ficou de fora)."""
    out: list[dict] = []
    atual: list[Palavra] = []

    def fechar():
        if not atual:
            return
        s, e, f = atual[0].s, atual[-1].e, atual[0].fonte
        meio = (s + e) / 2
        dono = next((x.i for x in itens if x.fonte == f and x.s <= meio <= x.e), None)
        out.append(
            {
                "fonte": f,
                "s": round(s, 2),
                "e": round(e, 2),
                "texto": " ".join(w.w.strip() for w in atual),
                "em_item": dono,
            }
        )
        atual.clear()

    for w in palavras:
        if atual and (w.fonte != atual[-1].fonte or w.s - atual[-1].e > pausa_s):
            fechar()
        atual.append(w)
        if w.w.strip().endswith((".", "!", "?", "…")):
            fechar()
    fechar()
    return out


PROMPT = """Você revisa os cortes de uma gravação de uma creator do TikTok Shop antes da montagem dos vídeos.
Ela grava ganchos (G), módulos do corpo (M) e finais/CTA (F), às vezes em mais de um cenário (A, B…).
Abaixo: a lista de itens que o programa cortou e as frases da transcrição com tempo (em_item = null quando a
frase ficou fora de todos os itens). As imagens são quadros de cada cenário.

Corrija só o que estiver claramente errado:
- gancho ou módulo que ficou de fora por pausa longa (gancho visual, "um, dois, três" tirando do pacote) → incluir;
- duas versões da mesma fala → descartar a pior (gaguejada, incompleta) e manter a limpa;
- trecho com voz que o Whisper não transcreveu (buraco entre frases) → retranscrever;
- item no cenário errado → cenario;
- item com o tipo errado (ex.: "pega uma numeração maior" não é o módulo de tamanhos) → tipo;
- tamanhos falados em dois módulos ("visto 42, peguei P" + "veste do P ao G") → juntar (anexo cola logo depois);
- módulo do mesmo assunto que um gancho, ou a mesma fala regravada em outro cenário → mesmo grp;
- gancho e CTA que citam a mesma loja → mesmo grp.
Nunca invente trecho, nunca mude a ordem da fala dentro de um item, use só ids e fontes que existem.
Tempos em segundos dentro do arquivo (fonte).

ITENS:
{itens}

FRASES:
{frases}

Formato: {{"incluir":[{{"fonte","s","e","tipo","canto","texto"}}], "descartar":[i],
"retranscrever":[{{"fonte","s","e","tipo","canto"}}], "cenario":[{{"i","canto"}}], "tipo":[{{"i","tipo"}}],
"grupos":[{{"i","grp"}}], "juntar":[{{"i","anexo"}}]}} (listas vazias se nada)."""


def revisar_itens(ia, itens: list[Item], frases: list[dict], folhas: list[Path]) -> Revisao:
    li = "\n".join(f"{x.i} {x.tipo} {x.canto} {x.fonte} {x.s:.2f}-{x.e:.2f} {x.texto}" for x in itens)
    fr = "\n".join(f"{f['fonte']} {f['s']:.2f}-{f['e']:.2f} em_item={f['em_item']} {f['texto']}" for f in frases)
    return ia.json(
        PROMPT.format(itens=li, frases=fr),
        Revisao,
        imagens=folhas or None,
        max_tokens=min(16000, max(4000, 60 * len(frases))),  # 15: limite não é cobrado; resposta cortada derrubava
    )


def _trecho_ok(fonte: str, s: float, e: float, canto: str, duracoes: dict[str, float], cantos: set[str]) -> str | None:
    if fonte not in duracoes:
        return f"fonte {fonte} não existe"
    if not (0 <= s < e <= duracoes[fonte] + 0.05):
        return f"tempo {s:.2f}-{e:.2f} fora de {fonte}"
    if e - s < MIN_DUR:
        return f"trecho {s:.2f}-{e:.2f} curto demais"
    if canto not in cantos:
        return f"cenário {canto} não existe"
    return None


def _sobrepoe(fonte: str, s: float, e: float, itens) -> int | None:
    """Item que já cobre mais de 0,2 s deste trecho (incluir por cima duplicaria a fala)."""
    return next((x.i for x in itens if x.fonte == fonte and min(e, x.e) - max(s, x.s) > 0.2), None)


def aplicar_revisao(
    itens: list[Item], rev: Revisao, duracoes: dict[str, float], retranscrever_fn: Callable[[str, float, float], str]
) -> tuple[list[Item], list[str]]:
    avisos: list[str] = []
    por = {x.i: x for x in itens}
    cantos = {x.canto for x in itens} or {"A"}

    def existe(i: int, o_que: str) -> bool:
        if i in por:
            return True
        avisos.append(f"revisor: {o_que} do item {i}, que não existe")
        return False

    for i in rev.descartar:
        if existe(i, "descartar"):
            por.pop(i)
    for m in rev.cenario:
        if existe(m.i, "cenário") and (m.canto in cantos or avisos.append(f"revisor: cenário {m.canto} não existe")):
            por[m.i] = por[m.i].com(canto=m.canto)
    for m in rev.tipo:
        if existe(m.i, "tipo"):
            por[m.i] = por[m.i].com(tipo=m.tipo)
    for g in rev.grupos:
        if existe(g.i, "grupo"):
            por[g.i] = por[g.i].com(grp=g.grp)
    for j in rev.juntar:
        if j.i != j.anexo and existe(j.i, "juntar") and existe(j.anexo, "anexo"):
            d, a = por[j.i], por[j.anexo]
            if d.fonte != a.fonte or d.canto != a.canto:
                avisos.append(f"revisor: juntar {j.i}+{j.anexo} ignorado (outro bruto ou cenário)")
                continue
            if a.s < d.e:
                avisos.append(f"revisor: juntar {j.i}+{j.anexo} ignorado (o anexo vem antes na fala)")
                continue
            grp = por[j.i].grp or por[j.anexo].grp or f"junto-{j.i}"
            por[j.i] = por[j.i].com(anexo=j.anexo, grp=grp)
            por[j.anexo] = por[j.anexo].com(grp=grp)
    novos: list[Item] = []
    for n in rev.incluir:
        if motivo := _trecho_ok(n.fonte, n.s, n.e, n.canto, duracoes, cantos):
            avisos.append(f"revisor: incluir ignorado ({motivo})")
            continue
        if sob := _sobrepoe(n.fonte, n.s, n.e, por.values()):
            avisos.append(f"revisor: incluir ignorado (sobrepõe o item {sob})")
            continue
        novos.append(Item(-1, n.tipo, n.canto, n.fonte, n.s, n.e, n.texto))
    for t in rev.retranscrever:
        if motivo := _trecho_ok(t.fonte, t.s, t.e, t.canto, duracoes, cantos):
            avisos.append(f"revisor: retranscrever ignorado ({motivo})")
            continue
        if sob := _sobrepoe(t.fonte, t.s, t.e, por.values()):
            avisos.append(f"revisor: retranscrever ignorado (sobrepõe o item {sob})")
            continue
        texto = retranscrever_fn(t.fonte, t.s, t.e).strip()
        if not texto:
            avisos.append(f"revisor: {t.fonte} {t.s:.2f}-{t.e:.2f} sem fala na retranscrição")
            continue
        novos.append(Item(-1, t.tipo, t.canto, t.fonte, t.s, t.e, texto))
    fontes = list(duracoes)
    todos = sorted([*por.values(), *novos], key=lambda x: (fontes.index(x.fonte) if x.fonte in fontes else 99, x.s))
    velho_para_novo = {x.i: n for n, x in enumerate(todos) if x.i >= 0}
    saida = [x.com(anexo=velho_para_novo.get(x.anexo)) if x.anexo is not None else x for x in todos]
    return renumerar(saida), avisos


def revisar_lista(
    itens: list[Item],
    palavras: dict[str, list[Palavra]],
    duracoes: dict[str, float],
    folhas: Callable[[], list[Path]],
    ia,
    retranscrever_fn: Callable[[str, float, float], str],
) -> tuple[list[Item], list[str]]:
    """A etapa inteira: frases → Claude → aplicar. Sem resposta do Claude, segue a lista original (não derruba)."""
    from staffy_worker.erros import ErroIA

    fs = frases([w for ws in palavras.values() for w in ws], itens)
    try:
        rev = revisar_itens(ia, itens, fs, folhas())
    except ErroIA as e:
        return itens, [f"revisor indisponível ({e}): lista original"]
    return aplicar_revisao(itens, rev, duracoes, retranscrever_fn)
