"use client";

import { Button } from "@/design-system";
import { desatualizada, type Conferencia } from "@/lib/conferencia/conferencia";
import { FORMATOS, formatoDoRoteiro } from "@/lib/curadoria/formatos";
import { horaTexto, notaTexto } from "@/lib/conferencia/cliente";
import { CORPO, MODOS, plano, resumoPlano } from "@/lib/preparacao/regras";
import type { Sessao } from "@/lib/preparacao/tipos";
import { lista } from "./formato";

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  aoComecar(): void;
  aoMudar(): void;
  /** 26: pedir a conferência do roteiro */
  aoConferir?(): void;
  /** 26: abrir a última conferência sem chamar a IA */
  aoVerConferencia?(): void;
  conferindo?: boolean;
}

/** O plano pronto: quantos vídeos, quanto tempo, e o botão de gravar. */
export function PainelPlano({ sessao, podeEditar, aoComecar, aoMudar, aoConferir, aoVerConferencia, conferindo = false }: Props) {
  const conf = sessao.conferencia as Conferencia | undefined;
  const formato = formatoDoRoteiro(sessao);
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
        {formato !== "livre" ? (
          <li>
            <i>formato</i> {FORMATOS[formato].nome}
          </li>
        ) : null}
        <li>
          <i>tamanho</i> {c.n} · {c.dur}
        </li>
        <li>
          <i>ganchos</i> {r.ganchos}
        </li>
      </ul>
      {conf ? (
        <p className="prep-plano-nota body-sm">
          {`Nota ${notaTexto(conf.nota)} · conferido às ${horaTexto(conf.em)}`}
          {desatualizada(conf, sessao) ? " · desatualizada (você mudou o roteiro depois)" : ""}
          {aoVerConferencia ? (
            <Button variant="ghost" size="auto" className="prep-plano-ver" onClick={aoVerConferencia}>
              Ver a conferência
            </Button>
          ) : null}
        </p>
      ) : null}
      {podeEditar ? (
        <div className="prep-plano-botoes">
          <Button variant="accent" size="auto" onClick={aoComecar}>
            Começar a gravar
          </Button>
          {aoConferir ? (
            <Button variant="secondary" size="auto" disabled={conferindo} onClick={aoConferir}>
              Conferir roteiro
            </Button>
          ) : null}
          <Button variant="ghost" size="auto" className="prep-plano-mudar" onClick={aoMudar}>
            Mudar o plano
          </Button>
        </div>
      ) : null}
    </section>
  );
}
