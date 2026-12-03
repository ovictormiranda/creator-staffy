"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, Chip, Modal } from "@/design-system";
import type { ItemJson } from "@/lib/agenda/json";
import type { CardProduto } from "@/lib/estudio/hoje";
import { linkPreparacao, rotuloDaEtapa } from "@/lib/preparacao/links";
import { FichaCompromisso, type NovoCompromisso } from "./FichaCompromisso";
import { classeTipo, hora, SEMANA_CURTA } from "./rotulos";
import { useAgora } from "./useAgora";

interface Props {
  hoje: string;
  agoraIso: string;
  itensHoje: ItemJson[];
  semana: { dia: string; programadas: number; feitas: number }[];
  revisar: number;
  /** 07d: sessão mais antiga com vídeo pendente, aprovados sem postar e aviso de espaço (> 80%). */
  revisarSessao?: string | null;
  faltaPostar?: number;
  espacoCheio?: boolean;
  /** 08a: sessões mandadas para edição, ainda sem vídeo (levam à barra de progresso). */
  editando?: { id: string; titulo: string }[];
  produtos: CardProduto[];
  capasPorProduto: Record<string, string[]>;
  podeEditar: boolean;
  /** Produto → sessão em preparo. */
  emPreparo?: Record<string, { id: string; status: string }>;
  /** Sessões esperando o bruto (inclui vídeo avulso). */
  pendentes?: { id: string; titulo: string }[];
}

/** Cartão de número; vira link quando há para onde ir. */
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

export function HojeCliente({ hoje, agoraIso, itensHoje, semana, revisar, revisarSessao = null, faltaPostar = 0, espacoCheio = false, editando = [], produtos, capasPorProduto, podeEditar, emPreparo = {}, pendentes = [] }: Props) {
  const agora = useAgora(agoraIso);
  const [ficha, setFicha] = useState<Ficha>(null);
  const [produto, setProduto] = useState<CardProduto | null>(null);
  const [trocando, setTrocando] = useState(false);
  const opcoes = produtos.map((p) => ({ id: p.id, nome: p.nome }));
  const totalProg = semana.reduce((s, d) => s + d.programadas, 0);
  const totalFeitas = semana.reduce((s, d) => s + d.feitas, 0);

  async function trocarFoto(videoId: string) {
    if (!produto) return;
    await fetch("/api/produtos/foto", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ produtoId: produto.id, videoId }) });
    setTrocando(false);
    setProduto(null);
    window.location.reload();
  }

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
          <Button size="auto" icon="calendar" onClick={() => setFicha({ novo: { tipo: "gravacao", dia: hoje } })}>
            Programar
          </Button>
          <Button size="auto" variant="accent" icon="plus" onClick={() => setFicha({ novo: { tipo: "treino", dia: hoje } })}>
            Compromisso
          </Button>
          <Link className="cs-btn cs-btn-secondary cs-btn-auto" href="/app/avulso">
            Enviar vídeo avulso
          </Link>
        </div>
      ) : null}

      {pendentes.length ? (
        <section className="hoje-pendentes" aria-label="Envios pendentes">
          <h2 className="h3">Falta enviar</h2>
          <ul>
            {pendentes.map((p) => (
              <li key={p.id}>
                <span className="body">{p.titulo}</span>
                <Link className="cs-btn cs-btn-primary cs-btn-sm" href={`/app/sessao/${p.id}`} aria-label={`Enviar o vídeo de ${p.titulo}`}>
                  Enviar
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {editando.length ? (
        <section className="hoje-pendentes" aria-label="Em edição">
          <h2 className="h3">Em edição</h2>
          <ul>
            {editando.map((p) => (
              <li key={p.id}>
                <span className="body">{p.titulo}</span>
                <Link className="cs-btn cs-btn-secondary cs-btn-sm" href={`/app/sessao/${p.id}`} aria-label={`Ver o andamento de ${p.titulo}`}>
                  Ver andamento
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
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
            <h2 className="h3">Esta semana</h2>
            <div className="hoje-semana">
              {semana.map((d, i) => (
                <Link key={d.dia} href={`/app/agenda?visao=dia&dia=${d.dia}`} className="hoje-semana-dia" aria-current={d.dia === hoje ? "date" : undefined}>
                  {SEMANA_CURTA[(i + 1) % 7]}
                  <b>{Number(d.dia.slice(8))}</b>
                  <span className="caption">{d.programadas ? `${d.feitas}/${d.programadas}` : "·"}</span>
                </Link>
              ))}
            </div>
            <p className="caption">
              {totalFeitas} de {totalProg} gravações feitas
            </p>
          </Card>
          <Cartao href={revisar && revisarSessao ? `/app/sessao/${revisarSessao}` : null} titulo="Para revisar" numero={revisar} legenda={revisar === 1 ? "vídeo esperando você" : "vídeos esperando você"} />
          <Cartao href={faltaPostar ? "/app/acervo?parte=editados&filtro=nao_postados" : null} titulo="Falta postar" numero={faltaPostar} legenda={faltaPostar === 1 ? "vídeo aprovado" : "vídeos aprovados"} />
        </div>
      </div>

      <section aria-label="Meus produtos">
        <div className="hoje-sec">
          <h2 className="h3">Meus produtos</h2>
          <span className="caption">{produtos.length} produtos</span>
        </div>
        {produtos.length === 0 ? (
          <p className="body-sm" style={{ color: "var(--muted)" }}>
            Os produtos que você tem aparecem aqui.
          </p>
        ) : (
          <div className="hoje-carrossel">
            {produtos.map((p) => (
              <button key={p.id} type="button" className="hoje-produto" onClick={() => setProduto(p)}>
                {p.fotoVideoId ? (
                  // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2 (redireciona), sem otimização do Next
                  <img src={`/api/media/capa/${p.fotoVideoId}`} alt="" loading="lazy" />
                ) : (
                  <span className="hoje-produto-vazio">sem vídeo ainda</span>
                )}
                <span className="hoje-produto-txt">
                  <b>{p.nome}</b>
                  <span className="caption">
                    {p.videos} vídeos · {p.aprovados} aprovados{p.postados ? ` · ${p.postados} postados` : ""}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <Modal open={!!produto} title={produto?.nome ?? ""} onClose={() => (setProduto(null), setTrocando(false))}>
        {produto && !trocando ? (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <Chip>{produto.sessoes} sessões</Chip>
              <Chip>{produto.videos} vídeos</Chip>
              <Chip>{produto.aprovados} aprovados</Chip>
              <Chip tone={produto.postados ? "acid" : "neutral"}>{produto.postados} postados</Chip>
            </div>
            {emPreparo[produto.id] ? (
              <Link className="cs-btn cs-btn-primary cs-btn-auto ficha-preparar" href={`/app/sessao/${emPreparo[produto.id].id}`}>
                {rotuloDaEtapa(emPreparo[produto.id].status, podeEditar).rotulo}
              </Link>
            ) : null}
            {podeEditar ? (
              <>
                <Button size="auto" variant={emPreparo[produto.id] ? "secondary" : "primary"} onClick={() => (setFicha({ novo: { tipo: "gravacao", dia: hoje, produtoId: produto.id } }), setProduto(null))}>
                  Programar gravação
                </Button>
                {(capasPorProduto[produto.id] ?? []).length > 1 ? (
                  <Button size="auto" onClick={() => setTrocando(true)}>
                    Trocar foto
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        ) : produto ? (
          <div className="hoje-capas">
            {(capasPorProduto[produto.id] ?? []).map((v) => (
              <button key={v} type="button" onClick={() => trocarFoto(v)} aria-label="Usar esta capa" aria-pressed={v === produto.fotoVideoId}>
                {/* eslint-disable-next-line @next/next/no-img-element -- link temporário do R2 */}
                <img src={`/api/media/capa/${v}`} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        ) : null}
      </Modal>

      {ficha ? <FichaCompromisso key={ficha.item?.chave ?? "novo"} aberto item={ficha.item} novo={ficha.novo} produtos={opcoes} agora={agora} aoFechar={() => setFicha(null)} podeEditar={podeEditar} /> : null}
    </>
  );
}
