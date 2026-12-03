"""Testes de referência: o pipeline inteiro num bruto real já editado (creatoros, só leitura), sem banco nem R2.
O relatório compara com o que ela aprovou: bordas, vídeos, conferências, loudness e tempo de cada etapa."""

import json
import os
import re
import subprocess
import time
from dataclasses import replace
from difflib import SequenceMatcher
from pathlib import Path

from staffy_worker import midia
from staffy_worker.job import Deps, processar_job

CREATOROS = Path(os.environ.get("CREATOROS_DIR", Path.home() / "Documents/personal data/personal-projects/creatoros"))
REFERENCIAS = {
    "vestido-estampado": ("videos-raw/2026-11-24/8cb982ade01342c68866e80eb07cbe1f.MOV", "videos-edited/2026-11-25/vestido-estampado",
                          {"nvid": 30, "corpo": "12", "modo": "aleatorio", "cen": 3, "produto_nome": "Vestido estampado"}),
    "clea": ("videos-raw/2026-11-26/clea_store.MOV", "videos-edited/2026-11-26/kit-tshirts-clea-store",
             {"nvid": 28, "corpo": "12", "modo": "mesmo", "cen": 3, "produto_nome": "Kit 3 t-shirts Clea Store"}),
    "morcego": ("videos-raw/2026-11-26/morcego_um_ombro_so.MOV", "videos-edited/2026-11-26/blusa-duna-manga-morcego",
                {"nvid": 32, "corpo": "12", "modo": "mesmo", "cen": 3, "produto_nome": "Blusa manga morcego"}),
    "vestido-longo": ("videos-raw/2026-11-30/0eeeece3635842f4831e36d895e10594.MOV", "videos-edited/2026-11-30/vestido-longo-azul",
                      {"nvid": 30, "corpo": "34", "modo": "mesmo", "cen": 2, "produto_nome": "Vestido longo azul"}),
}  # fmt: skip


class BancoRef:
    def __init__(self, bruto: Path, config: dict):
        self.bruto, self.config = bruto, config
        self.tempos: dict[str, float] = {}
        self._ultima = time.time()
        self.publicado: tuple | None = None

    def sessao(self, sid):
        return {"id": sid, "tipo": "normal", "config": self.config, "produto_id": None}

    def brutos(self, sid):
        return [{"id": "bruto", "nome": self.bruto.name, "r2_key": "bruto" + self.bruto.suffix.lower(), "meta": {},
                 "created_at": "2000-01-01T00:00:00Z", "updated_at": "2000-01-01T00:00:00Z"}]  # fmt: skip

    def etapa(self, job, nome, log):
        agora = time.time()
        self.tempos[nome] = round(self.tempos.get(nome, 0) + agora - self._ultima, 1)
        self._ultima = agora

    def publicar(self, job, status, videos, resumo):
        self.publicado = (status, videos, resumo)
        return len(videos)

    def produto(self, pid):
        return None

    def eventos_texto(self, cid):
        return []


class R2Ref:
    def __init__(self, bruto: Path):
        self.bruto = bruto

    def baixar(self, chave, destino: Path):
        destino.parent.mkdir(parents=True, exist_ok=True)
        if not destino.exists():
            destino.symlink_to(self.bruto)

    def subir(self, origem, chave, tipo):
        pass


def _limpa(s: str) -> str:
    return re.sub(r"\W+", " ", s.lower()).strip()


def comparar_bordas(nossos: list[dict], dela: list[dict]) -> dict:
    """Casa cada item dela com o nosso de texto mais parecido; diferença de borda em segundos."""
    pares, difs = 0, []
    for x in dela:
        melhor = max(
            nossos, key=lambda y: SequenceMatcher(None, _limpa(y["texto"]), _limpa(x["texto"])).ratio(), default=None
        )
        if melhor and SequenceMatcher(None, _limpa(melhor["texto"]), _limpa(x["texto"])).ratio() >= 0.85:
            pares += 1
            difs.append(max(abs(melhor["s"] - x["s"]), abs(melhor["e"] - x["e"])))
    return {
        "itens_dela": len(dela),
        "casados": pares,
        "bordas_ate_007s": sum(1 for d in difs if d <= 0.07),
        "pior_s": round(max(difs, default=0), 3),
    }


def _lufs(f: Path) -> float:
    r = subprocess.run(
        [midia.FFMPEG, "-hide_banner", "-i", str(f), "-af", "loudnorm=print_format=json", "-f", "null", "-"],
        capture_output=True,
        text=True,
    ).stderr
    return float(json.loads(r[r.rindex("{") : r.rindex("}") + 1])["input_i"])


def relatorio(slug: str, pasta: Path, banco: BancoRef, dela_dir: Path) -> dict:
    estado = json.loads((pasta / "estado.json").read_text())
    itens = estado["segmentar"]["itens"]
    rel: dict = {
        "slug": slug,
        "tempos_s": banco.tempos,
        "total_min": round(sum(banco.tempos.values()) / 60, 1),
        "itens": len(itens),
    }
    items_dela = dela_dir / "items.json"
    if items_dela.exists():
        rel["bordas"] = comparar_bordas(itens, json.loads(items_dela.read_text()))
    conf = estado.get("conferir", [])
    rel["videos"] = {"plano": len(estado.get("planejar", [])), "pedidos": banco.config["nvid"], "passaram": sum(1 for x in conf if x["ok"]),
                     "barrados": [x for x in conf if not x["ok"]]}  # fmt: skip
    finais = [Path(f) for f in estado.get("montar", {}).values()][:5]
    rel["lufs_amostra"] = [round(_lufs(f), 1) for f in finais]
    if banco.publicado:
        rel["status"] = banco.publicado[0]
    return rel


def rodar_referencia(slug: str, cfg, deps: Deps) -> int:
    if slug not in REFERENCIAS:
        print("referências:", ", ".join(REFERENCIAS))
        return 2
    raw, dela, config = REFERENCIAS[slug]
    bruto = CREATOROS / raw
    banco = BancoRef(bruto, config)
    pasta_ref = cfg.work_dir / "referencia"
    d = replace(deps, banco=banco, r2=R2Ref(bruto), work_dir=pasta_ref)
    job = {"id": slug, "sessao_id": f"referencia-{slug}", "creator_id": "referencia"}
    processar_job(job, d)
    rel = relatorio(slug, pasta_ref / slug, banco, CREATOROS / dela)
    saida = pasta_ref / f"{slug}.json"
    saida.write_text(json.dumps(rel, ensure_ascii=False, indent=1))
    print(json.dumps(rel, ensure_ascii=False, indent=1))
    return 0
