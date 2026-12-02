"use client";

import { useEffect, useState } from "react";
import { Toast } from "@/design-system";
import type { Contexto } from "@/lib/preparacao/acoes";
import { validarFinal } from "@/lib/preparacao/regras";
import type { Sessao } from "@/lib/preparacao/tipos";
import { useSalvamento, type EstadoSalvamento } from "@/lib/preparacao/useSalvamento";
import { Blocos } from "./Blocos";
import { CenasUnico } from "./CenasUnico";
import { ComoGravar } from "./ComoGravar";
import { Cronometro } from "./Cronometro";
import { EnvioBruto } from "./EnvioBruto";
import { Mandado } from "./Mandado";
import { MudarPlano } from "./MudarPlano";
import { PainelPlano } from "./PainelPlano";
import { RoteiroGravacao } from "./RoteiroGravacao";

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
export function Preparacao({ inicial, ctx, produto, podeEditar }: Props) {
  const { sessao, despachar, estado, salvarAgora, recarregar } = useSalvamento(inicial, ctx, { podeEditar, aoEsconder: pausar, atualizarCadaMs: ATUALIZAR_MS });
  const [mudando, setMudando] = useState(false);
  const [mensagemPlano, setMensagemPlano] = useState<string | null>(null);
  const [aberto, setAberto] = useState<BlocoId | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);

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
    despachar({ t: "finalizar", agora: Date.now() });
  }

  const avisar = (a: string | undefined) => a && setAviso(a);
  const st = sessao.status;
  const comCronometro = st === "preparando" || st === "gravando";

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
            {produto.curadoria ? <span className="caption">★ curadoria</span> : null}
          </div>
        </div>
        {comCronometro ? <Cronometro sessao={sessao} /> : null}
      </header>

      {st === "pronto" ? (
        <ComoGravar
          sessao={sessao}
          podeEditar={podeEditar}
          aoGravar={() => despachar({ t: "gravar", agora: Date.now() })}
          aoAjustar={() => despachar({ t: "ajustar", agora: Date.now() })}
        />
      ) : st === "gravando" ? (
        <RoteiroGravacao sessao={sessao} podeEditar={podeEditar} despachar={despachar} />
      ) : st === "bruto" || adicionando ? (
        <EnvioBruto
          sessao={sessao}
          podeEditar={podeEditar}
          despachar={despachar}
          aoMandado={() => void recarregar()}
          adicionando={adicionando}
          aoConcluirAdicao={() => setAdicionando(false)}
        />
      ) : st !== "preparando" ? (
        <Mandado sessao={sessao} podeEditar={podeEditar} aoAdicionar={() => setAdicionando(true)} />
      ) : sessao.tipo === "unico" ? (
        <CenasUnico sessao={sessao} ctx={ctx} podeEditar={podeEditar} despachar={despachar} />
      ) : (
        <>
          <PainelPlano
            sessao={sessao}
            podeEditar={podeEditar}
            aoComecar={comecar}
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
          {ESTADO[estado]}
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
    </main>
  );
}
