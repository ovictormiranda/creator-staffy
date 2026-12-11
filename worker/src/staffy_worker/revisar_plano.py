"""27 — revisor do plano: uma chamada de IA lê os vídeos já planejados e propõe no máximo uma troca de módulo por
vídeo para a história fechar. O código só aceita troca segura; o resto vira aviso no log. Nunca muda a quantidade."""

from collections import Counter
from dataclasses import replace

from pydantic import BaseModel

from staffy_worker.historia import Marca
from staffy_worker.itens import TAM, Item
from staffy_worker.planejar import Video, _pares_iguais, ordenar_corpo, video_de

FRASE_MAX = 160


class Troca(BaseModel):
    n: int
    sai: int
    entra: int
    porque: str = ""


class AvisoHistoria(BaseModel):
    n: int
    frase: str


class RevisaoPlano(BaseModel):
    trocas: list[Troca] = []
    avisos: list[AvisoHistoria] = []


def _corpo(x: Item) -> bool:
    return x.tipo == "M" and not TAM.search(x.texto)


def _parte(x: Item, marcas: dict[int, Marca]) -> str:
    m = marcas.get(x.i)
    s = f"{x.tipo}{x.i}" + (f" {m.papel}" if m and m.papel else "") + f' "{x.texto.strip()[:80]}"'
    if x.tipo == "G" and m and m.promete:
        s += f" (promete: {m.promete})"
    return s


def pedir_revisao(ia, plano: list[Video], itens: list[Item], marcas: dict[int, Marca]) -> RevisaoPlano:
    por_i = {x.i: x for x in itens}
    uso = Counter(i for v in plano for i in v.seq)
    anexos = {x.anexo for x in itens if x.anexo is not None}
    videos = "\n".join(f"{v.n}: " + " | ".join(_parte(por_i[i], marcas) for i in v.seq) for v in plano)
    modulos = "\n".join(
        f"M{x.i} [cenário {x.canto}, usado {uso[x.i]}x]" + (f" {marcas[x.i].papel}" if x.i in marcas and marcas[x.i].papel else "")
        + f' "{x.texto.strip()[:80]}"'
        for x in itens if _corpo(x) and x.anexo is None and x.i not in anexos
    )  # fmt: skip
    prompt = f"""Você revisa a montagem de vídeos curtos de TikTok Shop. Cada vídeo: gancho (G) + módulos (M) + CTA (F).
Queremos história: o corpo entrega o que o gancho promete, sem repetir assunto.

VÍDEOS PLANEJADOS:
{videos}

MÓDULOS DISPONÍVEIS:
{modulos}

Proponha no máximo UMA troca por vídeo, só de módulo por módulo do mesmo cenário, e só quando melhora a história.
Não concentre tudo no mesmo módulo. Se um vídeo não fecha a história nem com troca, dê um aviso curto (até 20 palavras).
JSON compacto: {{"trocas":[{{"n":1,"sai":3,"entra":5,"porque":"..."}}],"avisos":[{{"n":2,"frase":"..."}}]}}"""
    return ia.json(prompt, RevisaoPlano, max_tokens=4000)


def _recusa(t: Troca, v: Video | None, por_i: dict[int, Item], uso: Counter, limite: int, anexos: set[int]) -> str | None:
    if v is None:
        return "vídeo não existe"
    sai, entra = por_i.get(t.sai), por_i.get(t.entra)
    if sai is None or entra is None:
        return "item não existe"
    if t.sai not in v.seq:
        return "o que sai não está no vídeo"
    if t.entra in v.seq:
        return "o que entra já está no vídeo"
    if not (_corpo(sai) and _corpo(entra)):
        return "só troca módulo do corpo"
    if sai.canto != entra.canto:
        return "cenário diferente"
    if sai.anexo is not None or entra.anexo is not None or t.sai in anexos or t.entra in anexos:
        return "módulo com anexo"
    if entra.grp and any(por_i[i].grp == entra.grp for i in v.seq if i != t.sai):
        return "mesmo assunto já no vídeo"
    if uso[t.entra] + 1 > limite:
        return "concentraria o uso num módulo"
    return None


def aplicar_revisao_plano(
    plano: list[Video], itens: list[Item], marcas: dict[int, Marca], rev: RevisaoPlano
) -> tuple[list[Video], list[str]]:
    por_i = {x.i: x for x in itens}
    anexos = {x.anexo for x in itens if x.anexo is not None}
    uso = Counter(i for v in plano for i in v.seq if _corpo(por_i[i]))
    limite = max(uso.values(), default=0) + 1
    por_n = {v.n: v for v in plano}
    trocados: set[int] = set()
    avisos: list[str] = []
    for t in rev.trocas:
        v = por_n.get(t.n)
        motivo = "segunda troca no mesmo vídeo" if t.n in trocados else _recusa(t, v, por_i, uso, limite, anexos)
        if motivo:
            avisos.append(f"história: troca recusada no vídeo {t.n} ({motivo})")
            continue
        seq = [por_i[t.entra if i == t.sai else i] for i in v.seq]
        k = next((j for j, x in enumerate(seq[1:], 1) if not _corpo(x) and x.i not in anexos), len(seq))
        ordenada = [seq[0], *ordenar_corpo(seq[1:k], marcas, seq[0], v.modo), *seq[k:]]
        # no aleatório, a ordem da história não pode juntar cenário com o tamanho/CTA que já está no fim
        if v.modo != "aleatorio" or _pares_iguais(ordenada) <= _pares_iguais(seq):
            seq = ordenada
        por_n[t.n] = video_de(v.n, v.modo, seq, marcas)
        uso[t.sai] -= 1
        uso[t.entra] += 1
        trocados.add(t.n)
    for a in rev.avisos:
        v = por_n.get(a.n)
        if v is not None and v.historia_ok and a.frase.strip():
            por_n[a.n] = replace(v, historia_ok=False, falta=a.frase.strip()[:FRASE_MAX])
    return [por_n[v.n] for v in plano], avisos
