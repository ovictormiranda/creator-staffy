"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState, Modal, SegmentedControl, Toast } from "@/design-system";
import { edicoes, type Edicao, rotuloEdicao } from "@/lib/acervo/regras";
import type { Acervo, VideoA } from "@/lib/acervo/tipos";
import { postar } from "@/lib/revisao/cliente";
import { dataDoPost, diaDoPost } from "@/lib/revisao/regras";
import { salvarNoIphone } from "@/lib/revisao/salvar";
import { chamarOperador } from "./Barrados";
import { Postei } from "../../_componentes/Postei";
import "./editados.css";

const FILTROS = [
  { value: "", label: "Todos" },
  { value: "revisar", label: "Para revisar" },
  { value: "nao_postados", label: "Não postados" },
  { value: "postados", label: "Postados" },
];
const PASSA: Record<string, (v: VideoA) => boolean> = {
  revisar: (v) => v.status === "pendente",
  nao_postados: (v) => v.status === "aprovado" && !v.postadoEm,
  postados: (v) => !!v.postadoEm,
};
const SELO: Record<VideoA["status"], string> = { pendente: "Para revisar", aprovado: "Aprovado", reprovado: "Reprovado", barrado: "Barrado" };
const ddmm = (iso: string) => diaDoPost(iso).split("-").reverse().slice(0, 2).join("/");

interface Props {
  acervo: Acervo;
  podeEditar: boolean;
  hoje: string;
  filtro: string;
  sessao: string | null;
  aoFiltrar: (f: string) => void;
  aoTirarSessao: () => void;
  /** marca/desmarca postado no Acervo (fica por cima dos dados do servidor) */
  aoMarcar: (ids: string[], iso: string | null) => void;
  /** 08b: só o operador descarta (o vídeo vai para a lixeira e some daqui) */
  operador?: boolean;
  aoDescartado?: (id: string) => void;
}

/** Editados: cada edição (job) de cada gravação, com revisão, salvar no iPhone e "Postei" com a data. */
export function Editados({ acervo, podeEditar, hoje, filtro, sessao, aoFiltrar, aoTirarSessao, aoMarcar, operador = false, aoDescartado }: Props) {
  const videos = acervo.videos;
  const [postando, setPostando] = useState<{ ids: string[]; dia: string | null } | null>(null);
  const [detalhe, setDetalhe] = useState<{ v: VideoA; produto: string } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [descartando, setDescartando] = useState<VideoA | null>(null);
  async function descartar(v: VideoA) {
    setDescartando(null);
    if (await chamarOperador("descartar", { videoId: v.id })) aoDescartado?.(v.id);
    else setAviso("Não consegui descartar. Tente de novo.");
  }
  const passa = PASSA[filtro] ?? (() => true);

  async function confirmar(ids: string[], dia: string | null) {
    setPostando(null);
    const antes = videos.filter((v) => ids.includes(v.id));
    aoMarcar(ids, dia ? dataDoPost(dia) : null);
    try {
      await postar(ids, dia);
    } catch {
      // desfaz só estes vídeos, cada um para o que era
      for (const v of antes) aoMarcar([v.id], v.postadoEm);
      setAviso("Não consegui salvar. Tente de novo.");
    }
  }
  async function salvar(v: VideoA) {
    try {
      const r = await salvarNoIphone({ id: v.id, nome: v.nome ?? `video-${v.n}` }, "video");
      if (r === "tocar_de_novo") setAviso("Vídeo pronto. Toque em Baixar de novo.");
    } catch {
      setAviso("Não consegui baixar o vídeo.");
    }
  }
  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Copiado.");
    } catch {
      setAviso("Não consegui copiar.");
    }
  }

  const sessoes = acervo.sessoes.filter((s) => !s.teste && !s.naLixeira && (!sessao || s.id === sessao));
  const grupos: { produto: string; produtoId?: string | null; e: Edicao; todos: VideoA[] }[] = sessoes
    .flatMap((s) => edicoes(s.id, acervo.jobs, videos).map((e) => ({ produto: s.produto, produtoId: s.produtoId, e: { ...e, videos: e.videos.filter(passa) }, todos: e.videos })))
    .filter((g) => g.e.videos.length)
    .sort((a, b) => b.e.data.localeCompare(a.e.data));
  const soDe = sessao ? acervo.sessoes.find((s) => s.id === sessao)?.produto : null;

  return (
    <section aria-label="Editados" className="acv-parte videos">
      <div className="acv-fileira" data-rolavel>
        <SegmentedControl label="Mostrar" options={FILTROS} value={PASSA[filtro] ? filtro : ""} onChange={aoFiltrar} />
      </div>
      {soDe ? (
        <p className="videos-so body-sm">
          Só {soDe}
          <button type="button" className="cs-btn cs-btn-ghost" onClick={aoTirarSessao}>
            Ver todas
          </button>
        </p>
      ) : null}
      {grupos.length === 0 ? (
        <EmptyState icon="video" title="Nenhum vídeo aqui" text="Os vídeos editados aparecem aqui, separados por edição." />
      ) : (
        grupos.map(({ produto, produtoId, e, todos }) => {
          const faltam = e.videos.filter((v) => v.status === "aprovado" && !v.postadoEm).map((v) => v.id);
          const aprovados = todos.filter((v) => v.status === "aprovado").length;
          const postados = todos.filter((v) => v.postadoEm).length;
          return (
            <section key={`${e.sessaoId}:${e.chave}`} className="videos-grupo" aria-label={`${produto}, ${rotuloEdicao(e)}`}>
              <header className="videos-grupo-topo">
                <h2 className="h3">{produtoId ? <Link href={`/app/produtos/${produtoId}`} className="acv-produto-link">{produto}</Link> : produto}</h2>
                <span className="caption">
                  {rotuloEdicao(e)} · {ddmm(e.data)}
                </span>
              </header>
              <div className="videos-grupo-sub">
                <span className="body-sm">{`${todos.length} vídeos · ${aprovados} aprovados · ${postados} postados`}</span>
                <Link className="cs-btn cs-btn-secondary" href={`/app/sessao/${e.sessaoId}?edicao=${e.chave}`}>
                  Revisar esta edição
                </Link>
                {podeEditar && faltam.length > 1 ? (
                  <button type="button" className="cs-btn cs-btn-ghost" onClick={() => setPostando({ ids: faltam, dia: null })}>
                    Marcar todos como postados
                  </button>
                ) : null}
              </div>
              <div className="videos-lista">
                {e.videos.map((v) => (
                  <article key={v.id} className="videos-card">
                    <button type="button" className="videos-abrir" aria-label={v.headline || `Vídeo ${v.n}`} onClick={() => setDetalhe({ v, produto })}>
                      {v.temCapa ? (
                        // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2
                        <img src={`/api/media/capa/${v.id}`} alt="" loading="lazy" />
                      ) : (
                        <span className="videos-sem-capa">{v.n}</span>
                      )}
                    </button>
                    <div className="videos-info">
                      <span className="caption">n.º {v.n}</span>
                      <p className="videos-headline">{v.headline}</p>
                      {v.status !== "aprovado" ? <span className={`videos-selo videos-selo-${v.status}`}>{SELO[v.status]}</span> : null}
                      <div className="videos-acoes">
                        {v.temArquivo ? (
                          <button type="button" className="cs-btn cs-btn-secondary" onClick={() => void salvar(v)}>
                            Baixar
                          </button>
                        ) : null}
                        {v.postadoEm ? (
                          podeEditar ? (
                            <button type="button" className="cs-btn cs-btn-ghost videos-postado" onClick={() => setPostando({ ids: [v.id], dia: diaDoPost(v.postadoEm!) })}>
                              Postado {ddmm(v.postadoEm)} ✎
                            </button>
                          ) : (
                            <span className="caption">Postado {ddmm(v.postadoEm)}</span>
                          )
                        ) : podeEditar && v.status === "aprovado" ? (
                          <button type="button" className="cs-btn cs-btn-primary" onClick={() => setPostando({ ids: [v.id], dia: null })}>
                            Postei
                          </button>
                        ) : null}
                        {operador ? (
                          <button type="button" className="cs-btn cs-btn-ghost" aria-label={`Descartar o vídeo ${v.n}`} onClick={() => setDescartando(v)}>
                            Descartar
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          );
        })
      )}

      {postando ? (
        <Postei
          aberto
          dia={postando.dia}
          hoje={hoje}
          quantos={postando.ids.length}
          aoConfirmar={(dia) => void confirmar(postando.ids, dia)}
          aoDesmarcar={() => void confirmar(postando.ids, null)}
          aoFechar={() => setPostando(null)}
        />
      ) : null}

      <Modal open={!!detalhe} title={detalhe ? `Vídeo ${detalhe.v.n} · ${detalhe.produto}` : ""} variant="sheet" onClose={() => setDetalhe(null)}>
        {detalhe ? (
          <div className="videos-detalhe">
            {[
              ["Headline", detalhe.v.headline],
              ["Legenda", detalhe.v.legenda],
              ["Hashtags", detalhe.v.hashtags],
            ].map(([rotulo, texto]) => (
              <div key={rotulo}>
                <b>{rotulo}</b>
                <p>{texto}</p>
                <button type="button" className="cs-btn cs-btn-secondary" onClick={() => void copiar(texto)}>
                  Copiar
                </button>
              </div>
            ))}
            <button type="button" className="cs-btn cs-btn-primary" onClick={() => void copiar(`${detalhe.v.legenda}\n\n${detalhe.v.hashtags}`)}>
              Copiar legenda + hashtags
            </button>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={!!descartando}
        title="Descartar este vídeo?"
        description="Ele vai para a lixeira e some da revisão dela."
        onClose={() => setDescartando(null)}
        actions={[
          <button key="nao" type="button" className="cs-btn cs-btn-secondary" onClick={() => setDescartando(null)}>
            Cancelar
          </button>,
          <button key="sim" type="button" className="cs-btn cs-btn-primary" onClick={() => descartando && void descartar(descartando)}>
            Descartar
          </button>,
        ]}
      />

      {aviso ? <Toast tone="info" message={aviso} onClose={() => setAviso(null)} /> : null}
    </section>
  );
}
