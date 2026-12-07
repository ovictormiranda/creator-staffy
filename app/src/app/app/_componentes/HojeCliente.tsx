"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@/design-system";
import type { ItemJson } from "@/lib/agenda/json";
import type { CardProduto } from "@/lib/estudio/hoje";
import { linkPreparacao } from "@/lib/preparacao/links";
import { duracao } from "@/lib/trabalho/blocos";
import { HorasDoDia } from "../agenda/_componentes/Trabalho";
import { FichaCompromisso, type NovoCompromisso } from "./FichaCompromisso";
import { classeTipo, hora, SEMANA_CURTA } from "./rotulos";
import { useAgora } from "./useAgora";

interface Props {
  hoje: string;
  agoraIso: string;
  itensHoje: ItemJson[];
  semana: { dia: string; programadas: number; feitas: number }[];
  /** 07h: os 4 contadores fixos do Estúdio (levam ao Acervo filtrado). */
  contadores: { faltaEnviar: number; emEdicao: number; paraRevisar: number; faltaPostar: number };
  /** 07d: aviso de espaço (> 80%). */
  espacoCheio?: boolean;
  /** Para escolher o produto de um compromisso novo. */
  produtos: Pick<CardProduto, "id" | "nome">[];
  podeEditar: boolean;
  /** 23: ms trabalhados por dia da semana. */
  horasSemana?: Record<string, number>;
}

/** Cartão de número; vira link quando há para onde ir (07h: os contadores sempre levam ao Acervo). */
function Cartao({ href, titulo, numero, legenda }: { href: string | null; titulo: string; numero: number; legenda: string }) {
  const corpo = (
    <Card>
      <h2 className="h3">{titulo}</h2>
      <p className="display" style={{ margin: "var(--space-2) 0 0" }}>
        {numero}
      </p>
      <p className="caption">{legenda}</p>
    </Card>
  );
  return href ? (
    <Link href={href} className="hoje-cartao-link">
      {corpo}
    </Link>
  ) : (
    corpo
  );
}

type Ficha = { item?: ItemJson; novo?: NovoCompromisso } | null;

export function HojeCliente({ hoje, agoraIso, itensHoje, semana, contadores, espacoCheio = false, produtos, podeEditar, horasSemana = {} }: Props) {
  const agora = useAgora(agoraIso);
  const [ficha, setFicha] = useState<Ficha>(null);
  const opcoes = produtos.map((p) => ({ id: p.id, nome: p.nome }));
  const totalProg = semana.reduce((s, d) => s + d.programadas, 0);
  const totalFeitas = semana.reduce((s, d) => s + d.feitas, 0);
  const totalHoras = Object.values(horasSemana).reduce((a, b) => a + b, 0);

  return (
    <>
      {espacoCheio ? (
        <div className="hoje-espaco" role="status">
          <p className="body">Seu espaço está quase cheio. Libere os vídeos brutos que já foram editados.</p>
          <Link className="cs-btn cs-btn-primary cs-btn-auto" href="/app/espaco">
            Liberar espaço
          </Link>
        </div>
      ) : null}
      {podeEditar ? (
        <div className="hoje-botoes">
          <Button size="auto" variant="accent" icon="plus" onClick={() => setFicha({ novo: { tipo: "treino", dia: hoje } })}>
            Compromisso
          </Button>
          <Link className="cs-btn cs-btn-secondary cs-btn-auto" href="/app/avulso">
            Enviar vídeo avulso
          </Link>
        </div>
      ) : null}

      <section className="hoje-contadores" aria-label="Seu acervo">
        <Cartao href="/app/acervo?parte=brutos&filtro=enviar" titulo="Falta enviar" numero={contadores.faltaEnviar} legenda={contadores.faltaEnviar === 1 ? "gravação esperando o bruto" : "gravações esperando o bruto"} />
        <Cartao href="/app/acervo?parte=brutos&filtro=edicao" titulo="Em edição" numero={contadores.emEdicao} legenda={contadores.emEdicao === 1 ? "gravação sendo editada" : "gravações sendo editadas"} />
        <Cartao href="/app/acervo?parte=editados&filtro=revisar" titulo="Para revisar" numero={contadores.paraRevisar} legenda={contadores.paraRevisar === 1 ? "vídeo esperando você" : "vídeos esperando você"} />
        <Cartao href="/app/acervo?parte=editados&filtro=nao_postados" titulo="Falta postar" numero={contadores.faltaPostar} legenda={contadores.faltaPostar === 1 ? "vídeo aprovado" : "vídeos aprovados"} />
      </section>
      <div className="hoje-grade">
        <Card tone="ink" className="hoje-dia">
          <h2 className="h3">Seu dia</h2>
          {itensHoje.length === 0 ? (
            <p className="body-sm" style={{ opacity: 0.8 }}>
              Nada marcado para hoje. Que tal programar a sua rotina?
            </p>
          ) : (
            <ul className="hoje-dia-lista">
              {itensHoje.map((i) => {
                const agoraNele = !!i.inicio && !!i.fim && new Date(i.inicio) <= agora && agora < new Date(i.fim) && !i.status;
                return (
                  <li key={i.chave}>
                    <button
                      type="button"
                      className={`hoje-ev ${agoraNele ? "hoje-ev-agora" : ""} ${i.status === "cancelado" || (i.status === "adiado" && !i.movida) ? "ag-riscado" : ""}`}
                      onClick={() => (i.origem === "compromisso" ? setFicha({ item: i }) : undefined)}
                      disabled={i.origem !== "compromisso"}
                    >
                      <span className="hoje-ev-hora">{i.inicio && !i.diaInteiro ? hora(i.inicio) : "dia"}</span>
                      <span>
                        {i.titulo}
                        <small className={classeTipo(i.tipo)}>{i.origem === "legado" ? "do protótipo" : i.visibilidade === "so_eu" ? "só você" : ""}</small>
                      </span>
                      <span className="hoje-ev-st">{agoraNele ? "agora" : i.status ?? (i.avisoMin !== null ? "aviso" : "")}</span>
                    </button>
                    {(() => {
                      const l = linkPreparacao(i, podeEditar);
                      return l ? (
                        <Link className="hoje-ev-preparar" href={l.href}>
                          {l.curto}
                        </Link>
                      ) : null;
                    })()}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <div className="hoje-lado">
          <Card>
            <div className="hoje-sec">
              <h2 className="h3">Esta semana</h2>
              <span className="caption">gravadas / planejadas</span>
            </div>
            <div className="hoje-semana">
              {semana.map((d, i) => (
                <Link key={d.dia} href={`/app/agenda?visao=dia&dia=${d.dia}`} className="hoje-semana-dia" aria-current={d.dia === hoje ? "date" : undefined}>
                  {SEMANA_CURTA[(i + 1) % 7]}
                  <b>{Number(d.dia.slice(8))}</b>
                  <span className="caption">{d.programadas ? `${d.feitas}/${d.programadas}` : "\u00a0"}</span>
                  <HorasDoDia dia={d.dia} ms={horasSemana[d.dia] ?? 0} />
                </Link>
              ))}
            </div>
            <p className="caption">
              {totalFeitas} de {totalProg} gravações feitas
              {totalHoras > 0 ? ` · ${duracao(totalHoras)} trabalhados` : ""}
            </p>
          </Card>
        </div>
      </div>

      {ficha ? <FichaCompromisso key={ficha.item?.chave ?? "novo"} aberto item={ficha.item} novo={ficha.novo} produtos={opcoes} agora={agora} aoFechar={() => setFicha(null)} podeEditar={podeEditar} /> : null}
    </>
  );
}
