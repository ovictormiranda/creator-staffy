"""O que muda por tipo de sessão (08b): os itens e o plano, e três chaves — normalizar o áudio, conferir a 1ª/última
palavra e escrever textos. Montar, conferir, textos e publicar são os mesmos para normal, único e avulso."""

from dataclasses import asdict, dataclass, field

from staffy_worker.itens import Item, de_json, para_json
from staffy_worker.planejar import Video
from staffy_worker.planejar import de_json as plano_de_json
from staffy_worker.planejar import para_json as plano_para_json


@dataclass(frozen=True)
class Fluxo:
    itens: list[Item]
    plano: list[Video]
    normalizar: bool = True
    checar_palavras: bool = True
    textos: bool = True
    #: n → motivo que barra o vídeo mesmo passando nas conferências (ex.: cena do único não achada)
    forcar_barrado: dict[int, str] = field(default_factory=dict)
    #: n → nome do vídeo (senão o "G1 · M1 M2 · CTA1" da sessão normal)
    nomes: dict[int, str] = field(default_factory=dict)
    #: soma ao contexto dos textos, ex. {"observacoes": "..."} do avulso
    contexto_textos: dict = field(default_factory=dict)
    avisos: list[str] = field(default_factory=list)
    #: quantos vídeos foram pedidos (regra dos 80%); None = len(plano)
    nvid: int | None = None
    #: n dos vídeos que não contam na regra dos 80% (curtos do avulso)
    opcionais: set[int] = field(default_factory=set)


def fluxo_para_json(f: Fluxo) -> dict:
    d = asdict(f)
    d["itens"], d["plano"] = para_json(f.itens), plano_para_json(f.plano)
    d["forcar_barrado"] = {str(k): v for k, v in f.forcar_barrado.items()}
    d["nomes"] = {str(k): v for k, v in f.nomes.items()}
    d["opcionais"] = sorted(f.opcionais)
    return d


def fluxo_de_json(d: dict) -> Fluxo:
    return Fluxo(
        **{
            **d,
            "itens": de_json(d["itens"]),
            "plano": plano_de_json(d["plano"]),
            "forcar_barrado": {int(k): v for k, v in d.get("forcar_barrado", {}).items()},
            "nomes": {int(k): v for k, v in d.get("nomes", {}).items()},
            "opcionais": set(d.get("opcionais", [])),
        }
    )
