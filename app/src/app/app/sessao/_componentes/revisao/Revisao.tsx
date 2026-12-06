"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Toast } from "@/design-system";
import type { Sessao } from "@/lib/preparacao/tipos";
import { concluirRevisao, iniciarRevisao, pausarRevisao, pedirIA, salvarRevisao, salvarTextos } from "@/lib/revisao/cliente";
import type { VideoDaSessao } from "@/lib/revisao/consultas";
import { anterior, CAMPOS, comIA, contagens, copiarLegenda, editar, proximoPendente, trocar, type Campo, type Slot } from "@/lib/revisao/regras";
import { salvarNoIphone } from "@/lib/revisao/salvar";
import { tempoRevisao } from "@/lib/preparacao/acoes";
import { mmss } from "../formato";
import { CampoTexto } from "./CampoTexto";
import { Decisao } from "./Decisao";
import { useFila } from "./useFila";
import "./revisao.css";

interface Props {
  sessao: Sessao;
  videos: VideoDaSessao[];
  podeEditar: boolean;
  /** Recarrega a sessão depois de iniciar ou concluir (a etapa muda no servidor). */
  aoMudarEtapa(): void;
}
/** Conta o tempo em cada vídeo: medir() devolve o tempo desde a última medida e recomeça. */
function criarRelogio() {
  let desde = Date.now();
  let guardado = 0;
  let parado = false;
  return {
    medir() {
      const agora = Date.now();
      const ms = guardado + (parado ? 0 : agora - desde);
      desde = agora;
      guardado = 0;
      return ms;
    },
    /** Tela escondida ou aparelho bloqueado não conta como tempo revisando. */
    pausar() {
      if (parado) return;
      guardado += Date.now() - desde;
      parado = true;
    },
    retomar() {
      if (!parado) return;
      desde = Date.now();
      parado = false;
    },
  };
}

const LINHAS: Record<Campo, number> = { headline: 2, legenda: 4, hashtags: 2 };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function Revisao({ sessao, videos: iniciais, podeEditar, aoMudarEtapa }: Props) {
  const [videos, setVideos] = useState(iniciais);
  const [idx, setIdx] = useState(() =>
    Math.max(
      0,
      iniciais.findIndex((v) => v.status === "pendente"),
    ),
  );
  const [aviso, setAviso] = useState<string | null>(null);
  const [gerando, setGerando] = useState<Campo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const fila = useFila(() => setAviso("Uma mudança não foi aceita. Recarregue a página para ver o que ficou salvo."));
  const st = sessao.status;
  const revisando = st === "validando" && podeEditar;
  const [relogio] = useState(criarRelogio);
  // a ✨ IA demora: o resultado entra sobre o campo como estiver na hora em que chega
  const ultimos = useRef(iniciais);
  const bolinhas = useRef<HTMLElement>(null);
  useEffect(() => {
    // fileira rolável: traz o vídeo atual para o meio sem mexer na rolagem da página
    const nav = bolinhas.current;
    const atual = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (nav && atual) nav.scrollLeft = atual.offsetLeft - nav.clientWidth / 2 + atual.offsetWidth / 2;
  }, [idx]);
  useEffect(() => {
    ultimos.current = videos;
  }, [videos]);

  // cronômetro da sessão: pausa no servidor quando ela sai da tela e volta quando ela volta (como no protótipo)
  const sid = sessao.id;
  useEffect(() => {
    if (!revisando) return;
    const pausa = (p: boolean) =>
      void pausarRevisao(sid, p)
        .then(() => !p && aoMudarEtapa())
        .catch(() => {});
    const ver = () => pausa(document.visibilityState === "hidden");
    pausa(false);
    document.addEventListener("visibilitychange", ver);
    const sair = () => pausa(true);
    window.addEventListener("pagehide", sair);
    return () => {
      document.removeEventListener("visibilitychange", ver);
      window.removeEventListener("pagehide", sair);
      pausa(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao entrar e sair da revisão
  }, [revisando, sid]);

  useEffect(() => {
    const ver = () => (document.visibilityState === "hidden" ? relogio.pausar() : relogio.retomar());
    document.addEventListener("visibilitychange", ver);
    return () => document.removeEventListener("visibilitychange", ver);
  }, [relogio]);

  useEffect(() => {
    if (st !== "validando") return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [st]);

  /** Tempo olhando este vídeo desde a última vez que foi contado (só durante a revisão). */
  const tempo = () => {
    const ms = relogio.medir();
    return revisando ? ms : 0;
  };

  const v = videos[idx];
  const mudar = (id: string, f: (v: VideoDaSessao) => VideoDaSessao) => setVideos((vs) => vs.map((x) => (x.id === id ? f(x) : x)));

  function irPara(i: number) {
    if (i === idx || i < 0 || i >= videos.length) return;
    const ms = tempo();
    if (ms >= 1000) {
      const atual = v;
      fila.por(() => salvarRevisao(atual.id, atual.status, ms, atual.status === "reprovado" ? (atual.motivo ?? undefined) : undefined));
    }
    setIdx(i);
  }

  function revisar(status: VideoDaSessao["status"], m?: string) {
    const ms = tempo();
    const atual = v;
    mudar(atual.id, (x) => ({ ...x, status, motivo: m ?? null }));
    fila.por(() => salvarRevisao(atual.id, status, ms, m));
    if (status !== "pendente") {
      const prox = proximoPendente(videos, idx);
      if (prox !== null) {
        setIdx(prox);
        relogio.medir();
      }
    }
  }

  function campo(
    c: Campo,
    slot: Slot,
    evento?: {
      acao: "trocar" | "editar" | "ia";
      antes: string;
      depois: string;
    },
  ) {
    const id = v.id;
    mudar(id, (x) => ({ ...x, textos: { ...x.textos, [c]: slot } }));
    fila.por(() => salvarTextos(id, c, slot, evento));
  }

  const pool = (c: Campo): string[] => {
    const p = (sessao as unknown as { pool?: Partial<Record<Campo, unknown>> }).pool?.[c];
    return Array.isArray(p) ? p.filter((x): x is string => typeof x === "string") : [];
  };

  async function ia(c: Campo) {
    const id = v.id;
    setGerando(c);
    try {
      const texto = await pedirIA(id, c);
      const atual = ultimos.current.find((x) => x.id === id)?.textos[c];
      if (atual) {
        const r = comIA(atual, texto);
        mudar(id, (x) => ({ ...x, textos: { ...x.textos, [c]: r.slot } }));
        fila.por(() => salvarTextos(id, c, r.slot, r.evento));
      }
    } catch (e) {
      setAviso((e as { status?: number }).status === 429 ? "Muitos pedidos à IA agora. Espere um pouco." : "Não consegui gerar agora.");
    } finally {
      setGerando(null);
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

  async function salvar() {
    try {
      const r = await salvarNoIphone({ id: v.id, nome: v.nome ?? `video-${v.n}` }, "video");
      if (r === "tocar_de_novo") setAviso("Vídeo pronto. Toque em Salvar no iPhone de novo.");
      else if (r === "baixado") setAviso("Baixando o vídeo.");
    } catch {
      setAviso("Não consegui salvar o vídeo.");
    }
  }

  async function etapa(f: () => Promise<unknown>) {
    setOcupado(true);
    try {
      await f();
      aoMudarEtapa();
    } catch {
      setAviso("Não deu certo agora. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  const n = contagens(videos);
  const resumo = `${n.aprovados}/${videos.length} aprovados${n.reprovados ? ` · ${plural(n.reprovados, "reprovado", "reprovados")}` : ""}`;

  if (st === "gravado") {
    return (
      <section className="rev">
        <p className="body">{plural(videos.length, "vídeo pronto", "vídeos prontos")}. Ao iniciar, o cronômetro mede seu tempo revisando.</p>
        {podeEditar ? (
          <Button
            size="auto"
            variant="primary"
            disabled={ocupado}
            onClick={() =>
              void etapa(async () => {
                await iniciarRevisao(sessao.id);
                relogio.medir();
              })
            }
          >
            Iniciar revisão
          </Button>
        ) : null}
        {aviso ? <Toast tone="info" message={aviso} onClose={() => setAviso(null)} /> : null}
      </section>
    );
  }

  return (
    <section className="rev">
      <div className="rev-topo">
        <h2 className="h3">Vídeos</h2>
        <span className="caption">{resumo}</span>
        {st === "validando" ? <span className="prep-cronometro">Revisão {mmss(tempoRevisao(sessao, agora))}</span> : null}
      </div>

      <nav ref={bolinhas} className="rev-bolinhas" aria-label="Vídeos da sessão">
        {videos.map((x, i) => (
          <button
            key={x.id}
            type="button"
            aria-current={i === idx ? "true" : undefined}
            aria-label={`Vídeo ${i + 1}${x.status === "aprovado" ? ", aprovado" : x.status === "reprovado" ? ", reprovado" : ""}`}
            className={`rev-bolinha rev-${x.status}`}
            onClick={() => irPara(i)}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      {v ? (
        <article className="rev-video">
          {v.temArquivo ? (
            <video
              className="rev-player"
              src={`/api/media/video/${v.id}`}
              poster={v.temCapa ? `/api/media/capa/${v.id}` : undefined}
              controls
              playsInline
              preload="metadata"
            />
          ) : (
            <div className="rev-player rev-sem">vídeo indisponível</div>
          )}
          <div className="rev-lado">
            <div className="rev-cabeca">
              <b>
                Vídeo {idx + 1} de {videos.length}
              </b>
              {v.nome ? <span className="caption">{v.nome}</span> : null}
              <span className="caption">
                {v.duracaoS ? `${Math.round(v.duracaoS)}s · ` : ""}
                {v.status === "aprovado" ? "aprovado" : v.status === "reprovado" ? "reprovado" : "pendente"}
              </span>
            </div>
            {v.fala ? (
              <details className="rev-fala">
                <summary>O que ela fala</summary>
                <p>{v.fala}</p>
              </details>
            ) : null}

            {CAMPOS.map(([c, rotulo]) => {
              const s = v.textos[c];
              if (!s) return null;
              return (
                <CampoTexto
                  key={`${v.id}-${c}`}
                  rotulo={rotulo}
                  slot={s}
                  linhas={LINHAS[c]}
                  podeEditar={podeEditar}
                  gerando={gerando === c}
                  aoAnterior={() => campo(c, anterior(s))}
                  aoTrocar={() => {
                    const r = trocar(s, pool(c));
                    if (r.semOpcao) setAviso("Sem mais opções prontas. Use Reescrever com o Staffy ou edite.");
                    else campo(c, r.slot, r.evento);
                  }}
                  aoEditar={(t) => {
                    const r = editar(s, t);
                    if (r.evento) campo(c, r.slot, r.evento);
                  }}
                  aoIA={() => void ia(c)}
                  aoCopiar={(t) => void copiar(t)}
                />
              );
            })}

            <fieldset className="rev-campo rev-postar" aria-label="Postar">
              <b>Postar</b>
              <div className="rev-acoes">
              {v.temArquivo ? (
                <button type="button" className="cs-btn cs-btn-secondary" onClick={() => void salvar()}>
                  Salvar no iPhone
                </button>
              ) : null}
              <button type="button" className="cs-btn cs-btn-secondary" onClick={() => void copiar(copiarLegenda(v))}>
                Copiar legenda + hashtags
              </button>
              </div>
            </fieldset>

            {v.status === "reprovado" ? <p className="rev-reprovado">Reprovado: {v.motivo}</p> : null}
          </div>
        </article>
      ) : (
        <p className="body">Os vídeos aparecem aqui quando a edição terminar.</p>
      )}

      <div className="rev-acoes rev-navegar">
        <button type="button" className="cs-btn cs-btn-secondary" disabled={idx === 0} onClick={() => irPara(idx - 1)}>
          Vídeo anterior
        </button>
        <button type="button" className="cs-btn cs-btn-secondary" disabled={idx >= videos.length - 1} onClick={() => irPara(idx + 1)}>
          Próximo vídeo
        </button>
      </div>

      {fila.estado === "erro" ? (
        <p className="rev-erro" role="status">
          não salvo ·{" "}
          <button type="button" className="cs-btn cs-btn-ghost" onClick={() => void fila.tentar()}>
            Tentar de novo
          </button>
        </p>
      ) : fila.estado === "salvando" ? (
        <p className="caption" role="status">
          Salvando…
        </p>
      ) : null}

      {revisando ? (
        <Button
          size="auto"
          variant="primary"
          block
          disabled={ocupado}
          onClick={() =>
            void etapa(async () => {
              const ms = tempo();
              if (ms >= 1000 && v) {
                const atual = v;
                fila.por(() => salvarRevisao(atual.id, atual.status, ms, atual.status === "reprovado" ? (atual.motivo ?? undefined) : undefined));
              }
              await fila.vazia();
              await concluirRevisao(sessao.id);
            })
          }
        >
          Concluir revisão
        </Button>
      ) : null}
      {st === "validado" ? <p className="body">Revisão concluída. Os aprovados estão na aba Vídeos, prontos para postar.</p> : null}

      {aviso ? <Toast tone="info" message={aviso} onClose={() => setAviso(null)} /> : null}

      {v && podeEditar ? <Decisao key={v.id} videoId={v.id} status={v.status} aoRevisar={revisar} aoAviso={setAviso} /> : null}
    </section>
  );
}
