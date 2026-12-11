"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { assinarJeito, guardarJeito, jeitosDisponiveis, lerJeito } from "@/lib/gravacao/jeito";
import { filaDosTakes } from "@/lib/gravacao/registro";
import { usePonto } from "@/lib/trabalho/usePonto";
import { Toast } from "@/design-system";
import type { Contexto } from "@/lib/preparacao/acoes";
import { validarFinal } from "@/lib/preparacao/regras";
import type { Sessao } from "@/lib/preparacao/tipos";
import type { VideoDaSessao } from "@/lib/revisao/consultas";
import { useSalvamento, type EstadoSalvamento } from "@/lib/preparacao/useSalvamento";
import { Blocos } from "./Blocos";
import { CenasUnico } from "./CenasUnico";
import { ComoGravar } from "./ComoGravar";
import { Cronometro } from "./Cronometro";
import { EnvioBruto } from "./EnvioBruto";
import { Mandado, type DetalhesDaSessao } from "./Mandado";
import { MudarPlano } from "./MudarPlano";
import { PainelPlano } from "./PainelPlano";
import { useConferencia } from "./useConferencia";
import { RoteiroGravacao } from "./RoteiroGravacao";
import { GravarPeloApp } from "./gravar/GravarPeloApp";
import { Revisao } from "./revisao/Revisao";
import { SeletorEdicao } from "./revisao/SeletorEdicao";
import { BlocosSemVideo } from "./EdicaoNova";
import type { JobDaSessao } from "./JobEstado";

export interface ProdutoPrep {
  nome: string;
  fotoUrl: string | null;
  curadoria: boolean;
}
interface Props {
  inicial: { sessao: Sessao; updatedAt: string };
  ctx: Contexto;
  produto: ProdutoPrep;
  podeEditar: boolean;
  /** 07d: vídeos editados da sessão (gravado, validando, validado). */
  videos?: VideoDaSessao[];
  /** 08a: estado da edição automática. */
  job?: JobDaSessao | null;
  /** 07h: edições da sessão e a aberta na revisão. */
  edicoes?: { chave: string; numero: number; rotulo?: string }[];
  /** 13: pedidos sem vídeo que ainda contam (na fila, editando, parados), cada um no seu bloco */
  paradas?: { id: string; numero: number; status: string; nivel: string }[];
  edicaoAtual?: string | null;
  /** 07h: só para o operador. */
  detalhes?: DetalhesDaSessao | null;
  /** 20b: fim da página (ex.: Excluir gravação). */
  rodape?: ReactNode;
}
const pausar = () => ({ t: "pausar" as const, agora: Date.now() });
/** Atualiza entre aparelhos a cada 5 s (marcações do iPad aparecem no iPhone; a mentora acompanha). */
const ATUALIZAR_MS = 5000;

export type BlocoId = "ganchos" | "corpo" | "ctas" | "formatos";

const ESTADO: Record<EstadoSalvamento, string> = {
  salvo: "Salvo",
  salvando: "Salvando…",
  erro: "Sem conexão agora. Vou tentar salvar de novo.",
  atualizado: "Atualizei com o que você fez no outro aparelho.",
  parado: "Não consegui salvar. Recarregue a página para continuar.",
};

/** Preparação: plano pronto, blocos sob demanda e "Começar a gravar". */
const nada = () => () => {};

export function Preparacao({ inicial, ctx, produto, podeEditar, videos = [], job = null, edicoes = [], edicaoAtual = null, detalhes = null, paradas = [], rodape = null }: Props) {
  const { sessao, despachar, estado, salvarAgora, recarregar } = useSalvamento(inicial, ctx, { podeEditar, aoEsconder: pausar, atualizarCadaMs: ATUALIZAR_MS });
  const [mudando, setMudando] = useState(false);
  // 17 (S4): "Salvo" aparece e some em 2 s; os outros estados ficam enquanto valem
  const [salvoSumiu, setSalvoSumiu] = useState(false);
  const [estadoAntes, setEstadoAntes] = useState(estado);
  if (estado !== estadoAntes) {
    setEstadoAntes(estado);
    setSalvoSumiu(false);
  }
  useEffect(() => {
    if (estado !== "salvo") return;
    const t = setTimeout(() => setSalvoSumiu(true), 2000);
    return () => clearTimeout(t);
  }, [estado]);
  const [mensagemPlano, setMensagemPlano] = useState<string | null>(null);
  const [aberto, setAberto] = useState<BlocoId | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  // 07c2: jeitos que este aparelho aguenta e o jeito escolhido aqui (no servidor não há aparelho: jeito 3)
  const jeitosTxt = useSyncExternalStore(nada, () => jeitosDisponiveis().map((j) => j.jeito).join(","), () => "3");
  const jeitos = jeitosTxt.split(",").map(Number) as (1 | 2 | 3)[];
  const jeitoDeste = useSyncExternalStore(assinarJeito, () => lerJeito(inicial.sessao.id), () => null);
  const sid = sessao.id;
  const etapaAtual = sessao.status;
  // 23: horas trabalhadas — curadoria e revisão batem o ponto (a gravação usa o intervalo guardado)
  usePonto(podeEditar ? sid : null, etapaAtual === "preparando" ? "curadoria" : etapaAtual === "validando" ? "revisao" : null);
  // takes do app guardados neste aparelho (app fechou, sem internet): voltam para a fila ao abrir a sessão
  useEffect(() => {
    if (podeEditar && (etapaAtual === "gravando" || etapaAtual === "bruto")) void filaDosTakes(sid).catch(() => {});
  }, [podeEditar, etapaAtual, sid]);

  // cronômetro: pausa quando ela sai da tela (o salvamento leva a pausa junto), continua quando volta
  useEffect(() => {
    if (!podeEditar) return;
    const retomar = () => despachar({ t: "retomar", agora: Date.now() });
    const visivel = () => document.visibilityState === "visible" && retomar();
    retomar();
    document.addEventListener("visibilitychange", visivel);
    window.addEventListener("pageshow", retomar);
    return () => {
      document.removeEventListener("visibilitychange", visivel);
      window.removeEventListener("pageshow", retomar);
      despachar(pausar());
      void salvarAgora();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir e ao sair da tela
  }, [podeEditar]);

  // 26: conferência do roteiro — pergunta uma vez antes de gravar, nunca trava
  const conferencia = useConferencia({ sessao, despachar, salvarAgora, podeEditar });

  function comecar() {
    const v = validarFinal(sessao);
    if (!v.ok) {
      if (v.bloco === "plano") {
        setMensagemPlano(v.mensagem);
        setMudando(true);
      } else {
        setAberto("corpo");
        setAviso(v.mensagem);
      }
      return;
    }
    conferencia.antesDeGravar(() => despachar({ t: "finalizar", agora: Date.now() }));
  }

  const avisar = (a: string | undefined) => a && setAviso(a);
  const st = sessao.status;
  // Edição mais nova sem vídeo pronto (na fila, editando, ou parada sem vídeo). 12: se já há vídeos de uma edição
  // anterior, a revisão continua e essa edição aparece num bloco próprio; sem vídeo nenhum, a tela de "mandado".
  const andando = !!job && (job.status === "na_fila" || job.status === "processando" || ((job.status === "precisa_ajuda" || job.status === "erro") && !job.prontos));
  const temRevisao = st === "validando" || st === "validado" || (st === "gravado" && videos.length > 0);
  // 17 (S2): o relógio só na gravação; na curadoria parecia horário e apressava
  const comCronometro = st === "gravando" && !(podeEditar && jeitoDeste === 1);

  return (
    <main className="app-pagina prep-pagina">
      <header className="prep-topo">
        <div className="prep-produto">
          {produto.fotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2
            <img src={produto.fotoUrl} alt="" />
          ) : null}
          <div>
            <h1 className="h3">{produto.nome}</h1>
            {produto.curadoria ? <span className="caption">★ curadoria profunda</span> : null}
          </div>
        </div>
        {comCronometro ? <Cronometro sessao={sessao} /> : null}
      </header>

      {st === "pronto" ? (
        <ComoGravar
          sessao={sessao}
          podeEditar={podeEditar}
          jeitos={jeitos}
          aoGravar={(j) => {
            guardarJeito(sessao.id, j);
            despachar({ t: "gravar", agora: Date.now() });
          }}
          aoAjustar={() => despachar({ t: "ajustar", agora: Date.now() })}
        />
      ) : st === "gravando" ? (
        podeEditar && jeitoDeste === 1 ? (
          <GravarPeloApp sessao={sessao} podeEditar={podeEditar} despachar={despachar} aoJeitoDeSempre={() => guardarJeito(sessao.id, 3)} />
        ) : (
          <>
            {podeEditar && jeitos.includes(1) ? (
              <button type="button" className="cs-btn cs-btn-secondary" onClick={() => guardarJeito(sessao.id, 1)}>
                Gravar pelo app
              </button>
            ) : null}
            <RoteiroGravacao sessao={sessao} podeEditar={podeEditar} despachar={despachar} />
          </>
        )
      ) : st === "bruto" || adicionando ? (
        <EnvioBruto
          sessao={sessao}
          podeEditar={podeEditar}
          despachar={despachar}
          aoMandado={() => void recarregar()}
          adicionando={adicionando}
          aoConcluirAdicao={() => setAdicionando(false)}
        />
      ) : temRevisao ? (
        <>
          <BlocosSemVideo job={andando ? job : null} paradas={paradas} edicoes={edicoes.length} detalhes={detalhes} />
          <SeletorEdicao edicoes={edicoes} atual={edicaoAtual} />
          <Revisao sessao={sessao} videos={videos} podeEditar={podeEditar} aoMudarEtapa={() => void recarregar()} />
        </>
      ) : st !== "preparando" ? (
        <Mandado sessao={sessao} podeEditar={podeEditar} aoAdicionar={() => setAdicionando(true)} job={job} detalhes={detalhes} />
      ) : sessao.tipo === "unico" ? (
        <CenasUnico sessao={sessao} ctx={ctx} podeEditar={podeEditar} despachar={despachar} />
      ) : (
        <>
          <PainelPlano
            sessao={sessao}
            podeEditar={podeEditar}
            aoComecar={comecar}
            aoConferir={() => void conferencia.conferir()}
            aoVerConferencia={conferencia.ver}
            conferindo={conferencia.conferindo}
            aoMudar={() => {
              setMensagemPlano(null);
              setMudando(true);
            }}
          />
          <Blocos sessao={sessao} ctx={ctx} podeEditar={podeEditar} despachar={despachar} aberto={aberto} aoAbrir={setAberto} aoAviso={setAviso} />
          {ctx.roteiro.contexto.length || (ctx.roteiro.refs ?? []).length ? (
            <details className="prep-contexto">
              <summary>Contexto do produto e vídeos de referência</summary>
              <ul>
                {ctx.roteiro.contexto.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              {(ctx.roteiro.refs ?? []).length ? (
                <ul className="prep-refs">
                  {(ctx.roteiro.refs ?? []).map((r) => (
                    <li key={r.link}>
                      <a href={r.link} target="_blank" rel="noreferrer">
                        {r.autor}
                      </a>
                      {r.ini ? `: ${r.ini}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </details>
          ) : null}
        </>
      )}

      {podeEditar ? (
        <p className={`prep-salvo prep-salvo-${estado}`} role="status">
          {estado === "salvo" && salvoSumiu ? "" : ESTADO[estado]}
        </p>
      ) : null}

      <MudarPlano
        aberto={mudando}
        sessao={sessao}
        mensagem={mensagemPlano}
        despachar={(a) => {
          const r = despachar(a);
          avisar(r);
          return r;
        }}
        aoFechar={() => setMudando(false)}
      />
      {aviso ? (
        <div className="prep-toast">
          <Toast tone="info" message={aviso} onClose={() => setAviso(null)} />
        </div>
      ) : null}
      {rodape}
      {conferencia.elementos}
    </main>
  );
}
