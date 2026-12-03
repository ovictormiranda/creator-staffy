"use client";

import { useState } from "react";
import { EmptyState, Modal, SegmentedControl, Toast } from "@/design-system";
import { postar } from "@/lib/revisao/cliente";
import type { GrupoVideos, VideoParaPostar } from "@/lib/revisao/consultas";
import { dataDoPost, diaDoPost } from "@/lib/revisao/regras";
import { salvarNoIphone } from "@/lib/revisao/salvar";
import { Postei } from "./Postei";
import "./videos.css";

type Filtro = "nao" | "sim" | "todos";
const FILTROS = [
  { value: "nao", label: "Não postados" },
  { value: "sim", label: "Postados" },
  { value: "todos", label: "Todos" },
];
const ddmm = (dia: string) => dia.split("-").reverse().slice(0, 2).join("/");
const passa = (f: Filtro, v: VideoParaPostar) => f === "todos" || (f === "sim") === !!v.postadoEm;

interface Props {
  grupos: GrupoVideos[];
  podeEditar: boolean;
  /** Hoje em Brasília (YYYY-MM-DD), vindo do servidor. */
  hoje: string;
}

/** Aba Vídeos: o que falta postar, salvar no iPhone e marcar "Postei" com a data. */
export function Videos({ grupos: iniciais, podeEditar, hoje }: Props) {
  const [grupos, setGrupos] = useState(iniciais);
  const [filtro, setFiltro] = useState<Filtro>("nao");
  const [postando, setPostando] = useState<{ ids: string[]; dia: string | null } | null>(null);
  const [detalhe, setDetalhe] = useState<{ v: VideoParaPostar; produto: string } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const marcar = (ids: string[], iso: string | null) =>
    setGrupos((gs) => gs.map((g) => ({ ...g, videos: g.videos.map((v) => (ids.includes(v.id) ? { ...v, postadoEm: iso } : v)) })));

  async function confirmar(ids: string[], dia: string | null) {
    setPostando(null);
    // desfaz só estes vídeos se falhar (outra marcação feita no meio continua)
    const antes = new Map(grupos.flatMap((g) => g.videos).filter((v) => ids.includes(v.id)).map((v) => [v.id, v.postadoEm]));
    marcar(ids, dia ? dataDoPost(dia) : null);
    try {
      await postar(ids, dia);
    } catch {
      setGrupos((gs) => gs.map((g) => ({ ...g, videos: g.videos.map((v) => (antes.has(v.id) ? { ...v, postadoEm: antes.get(v.id)! } : v)) })));
      setAviso("Não consegui salvar. Tente de novo.");
    }
  }

  async function salvar(v: VideoParaPostar) {
    try {
      const r = await salvarNoIphone({ id: v.id, nome: v.nome ?? `video-${v.n}` }, "video");
      if (r === "tocar_de_novo") setAviso("Vídeo pronto. Toque em Salvar de novo.");
    } catch {
      setAviso("Não consegui salvar o vídeo.");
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

  const visiveis = grupos.map((g) => ({ ...g, videos: g.videos.filter((v) => passa(filtro, v)) })).filter((g) => g.videos.length);

  return (
    <main className="app-pagina videos">
      <h1 className="h2">Vídeos</h1>
      <SegmentedControl label="Mostrar" options={FILTROS} value={filtro} onChange={(f) => setFiltro(f as Filtro)} />

      {visiveis.length === 0 ? (
        <EmptyState icon="video" title={filtro === "sim" ? "Nenhum vídeo postado ainda" : "Nenhum vídeo para postar"} text="Os vídeos aprovados na revisão aparecem aqui." />
      ) : (
        visiveis.map((g) => {
          const faltam = g.videos.filter((v) => !v.postadoEm).map((v) => v.id);
          return (
            <section key={g.sessaoId} className="videos-grupo" aria-label={`${g.produto}, ${ddmm(diaDoPost(g.data))}`}>
              <header className="videos-grupo-topo">
                <h2 className="h3">{g.produto}</h2>
                <span className="caption">gravado {ddmm(diaDoPost(g.data))}</span>
                {podeEditar && faltam.length > 1 ? (
                  <button type="button" className="cs-btn cs-btn-ghost" onClick={() => setPostando({ ids: faltam, dia: null })}>
                    Marcar todos como postados
                  </button>
                ) : null}
              </header>
              <div className="videos-lista">
                {g.videos.map((v) => (
                  <article key={v.id} className="videos-card">
                    <button type="button" className="videos-abrir" aria-label={v.headline || `Vídeo ${v.n}`} onClick={() => setDetalhe({ v, produto: g.produto })}>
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
                      <div className="videos-acoes">
                        {v.temArquivo ? (
                          <button type="button" className="cs-btn cs-btn-secondary" onClick={() => void salvar(v)}>
                            Salvar
                          </button>
                        ) : null}
                        {podeEditar ? (
                          v.postadoEm ? (
                            <button type="button" className="cs-btn cs-btn-ghost videos-postado" onClick={() => setPostando({ ids: [v.id], dia: diaDoPost(v.postadoEm!) })}>
                              Postado {ddmm(diaDoPost(v.postadoEm))} ✎
                            </button>
                          ) : (
                            <button type="button" className="cs-btn cs-btn-primary" onClick={() => setPostando({ ids: [v.id], dia: null })}>
                              Postei
                            </button>
                          )
                        ) : v.postadoEm ? (
                          <span className="caption">Postado {ddmm(diaDoPost(v.postadoEm))}</span>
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

      {aviso ? <Toast tone="info" message={aviso} onClose={() => setAviso(null)} /> : null}
    </main>
  );
}
