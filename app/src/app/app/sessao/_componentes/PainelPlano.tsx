"use client";

import { Button } from "@/design-system";
import { CORPO, MODOS, plano, resumoPlano } from "@/lib/preparacao/regras";
import type { Sessao } from "@/lib/preparacao/tipos";
import { lista } from "./formato";

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  aoComecar(): void;
  aoMudar(): void;
}

/** O plano pronto: quantos vídeos, quanto tempo, e o botão de gravar. */
export function PainelPlano({ sessao, podeEditar, aoComecar, aoMudar }: Props) {
  const r = resumoPlano(sessao);
  const c = CORPO[r.corpo];
  const cenarios = r.cenarios ?? (sessao.cen_req ? "escolher" : lista(plano(sessao).map((x) => x.nome)));
  return (
    <section className="prep-plano" aria-label="Plano da gravação">
      <p className="prep-plano-grande">
        <b>{r.videos} vídeos</b> em uns {r.minutos} min de gravação
      </p>
      <ul className="prep-pills">
        <li>
          <i>cenários</i> {cenarios}
        </li>
        {r.cenarios ? (
          <li>
            <i>montagem</i> {(MODOS[r.modo ?? "aleatorio"] ?? MODOS.aleatorio)[0].toLowerCase()}
          </li>
        ) : null}
        <li>
          <i>tamanho</i> {c.n} · {c.dur}
        </li>
        <li>
          <i>ganchos</i> {r.ganchos}
        </li>
      </ul>
      {podeEditar ? (
        <div className="prep-plano-botoes">
          <Button variant="accent" size="auto" onClick={aoComecar}>
            Começar a gravar
          </Button>
          <Button variant="ghost" size="auto" className="prep-plano-mudar" onClick={aoMudar}>
            Mudar o plano
          </Button>
        </div>
      ) : null}
    </section>
  );
}
