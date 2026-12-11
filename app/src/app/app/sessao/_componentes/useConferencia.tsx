"use client";

import { useRef, useState } from "react";
import { Button, Modal } from "@/design-system";
import { assinatura, desatualizada, lerConferencia } from "@/lib/conferencia/conferencia";
import { pedirConferencia } from "@/lib/conferencia/cliente";
import type { Acao } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { ConferenciaPainel } from "./ConferenciaPainel";

const ERRO: Record<string, string> = {
  limite: "Você usou muitas vezes nesta hora. Tente de novo daqui a pouco.",
  desatualizada: "Suas últimas mudanças ainda estão salvando. Tente de novo em instantes.",
  fora_da_curadoria: "A curadoria já foi concluída. Volte ao plano para conferir de novo.",
};

/** 26: conferir o roteiro (salva antes, chama a IA, guarda na sessão) e a pergunta única antes de gravar. */
export function useConferencia({ sessao, despachar, salvarAgora, podeEditar }: { sessao: Sessao; despachar(a: Acao): unknown; salvarAgora(): Promise<unknown>; podeEditar: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [erro, setErro] = useState("");
  const [pergunta, setPergunta] = useState<null | (() => void)>(null);
  const [perguntadoEm, setPerguntadoEm] = useState<string | null>(null);
  const c = lerConferencia(sessao.conferencia) ?? undefined;
  const emCurso = useRef(false);

  async function conferir() {
    if (emCurso.current) return;
    emCurso.current = true;
    setErro("");
    setPergunta(null);
    setAberto(true);
    setConferindo(true);
    // a IA confere o que está salvo: manda a versão da tela; se o servidor ainda tem outra, salva de novo e tenta uma vez
    await salvarAgora();
    let r = await pedirConferencia(sessao.id, assinatura(sessao));
    if (!r.ok && r.erro === "desatualizada") {
      await salvarAgora();
      r = await pedirConferencia(sessao.id, assinatura(sessao));
    }
    emCurso.current = false;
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
            O Staffy está conferindo o roteiro. Leva até 2 minutos.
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
        description="O Staffy dá uma nota e sugere ajustes. Leva até 2 minutos."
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
  /** Abre a última conferência guardada, sem chamar a IA. */
  function ver() {
    setErro("");
    setAberto(true);
  }

  return { conferir, ver, antesDeGravar, conferindo, elementos };
}
