"use client";

import { useState } from "react";
import { Button, Modal } from "@/design-system";
import { assinatura, desatualizada, type Conferencia } from "@/lib/conferencia/conferencia";
import { pedirConferencia } from "@/lib/conferencia/cliente";
import type { Acao } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { ConferenciaPainel } from "./ConferenciaPainel";

const ERRO: Record<string, string> = {
  limite: "Você usou muitas vezes nesta hora. Tente de novo daqui a pouco.",
};

/** 26: conferir o roteiro (salva antes, chama a IA, guarda na sessão) e a pergunta única antes de gravar. */
export function useConferencia({ sessao, despachar, salvarAgora, podeEditar }: { sessao: Sessao; despachar(a: Acao): unknown; salvarAgora(): Promise<unknown>; podeEditar: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [erro, setErro] = useState("");
  const [pergunta, setPergunta] = useState<null | (() => void)>(null);
  const [perguntadoEm, setPerguntadoEm] = useState<string | null>(null);
  const c = sessao.conferencia as Conferencia | undefined;

  async function conferir() {
    setErro("");
    setPergunta(null);
    setAberto(true);
    setConferindo(true);
    await salvarAgora();
    const r = await pedirConferencia(sessao.id);
    setConferindo(false);
    if (r.ok) despachar({ t: "conferencia", dados: r.conferencia });
    else setErro(ERRO[r.erro] ?? "Não consegui conferir agora. Tente de novo.");
  }

  /** Grava direto se a conferência está em dia; senão pergunta uma vez por versão do roteiro. */
  function antesDeGravar(gravar: () => void) {
    const sig = assinatura(sessao);
    if (!podeEditar || !desatualizada(c, sessao) || perguntadoEm === sig) return gravar();
    setPerguntadoEm(sig);
    setPergunta(() => gravar);
  }

  const elementos = (
    <>
      <Modal
        open={aberto}
        variant="sheet"
        title="Conferência do roteiro"
        onClose={() => setAberto(false)}
        actions={[
          <Button key="fechar" variant="ghost" onClick={() => setAberto(false)}>
            Fechar
          </Button>,
        ]}
      >
        {conferindo ? (
          <p className="body" role="status">
            O Staffy está conferindo o roteiro. Leva até um minuto.
          </p>
        ) : erro ? (
          <p className="body" role="alert">
            {erro}
          </p>
        ) : c ? (
          <ConferenciaPainel c={c} podeEditar={podeEditar} aoDecidir={(id, aceitar) => despachar({ t: "sugestao", id, aceitar })} />
        ) : null}
      </Modal>
      <Modal
        open={!!pergunta}
        variant="sheet"
        title="Quer conferir o roteiro antes de gravar?"
        description="O Staffy dá uma nota e sugere ajustes. Leva até um minuto."
        onClose={() => setPergunta(null)}
        actions={[
          <Button key="gravar" variant="secondary" onClick={() => (pergunta?.(), setPergunta(null))}>
            Gravar assim mesmo
          </Button>,
          <Button key="conferir" variant="primary" onClick={() => void conferir()}>
            Conferir
          </Button>,
        ]}
      />
    </>
  );
  return { conferir, antesDeGravar, conferindo, elementos };
}
