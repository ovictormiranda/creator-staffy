"use client";

import { useState } from "react";
import { Button, Modal, TextArea } from "@/design-system";
import type { Nivel } from "@/lib/edicao/niveis";
import { EscolhaNivel } from "@/app/app/sessao/_componentes/EscolhaNivel";

const ROTULO = "Conte-nos o motivo, para que possamos melhorar a sua experiência";
const ERROS: Record<string, string> = {
  bruto_apagado: "O arquivo bruto desta gravação já foi apagado para liberar espaço.",
  edicao_andando: "Já tem uma edição andando nesta gravação.",
  sem_edicao: "Esta gravação ainda não tem vídeos editados.",
};

/** "Editar de novo": confirma, pede o motivo (obrigatório) e cria a nova edição; a anterior continua no Acervo. */
export function EditarDeNovo({ sessaoId, aoFechar, aoPedir, nivelAnterior = "pro", brutoS = null, comEscolha = true }: { sessaoId: string; aoFechar: () => void; aoPedir: () => void; nivelAnterior?: Nivel; brutoS?: number | null; comEscolha?: boolean }) {
  const [passo, setPasso] = useState<"confirmar" | "motivo">("confirmar");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  // 08c: único e avulso editam sempre como PRO
  const [nivel, setNivel] = useState<Nivel>(comEscolha ? nivelAnterior : "pro");
  const ok = motivo.trim().length >= 3 && motivo.trim().length <= 500;

  async function enviar() {
    setEnviando(true);
    setErro("");
    const r = await fetch("/api/sessao/reeditar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: sessaoId, motivo: motivo.trim(), nivel }) }).catch(() => null);
    setEnviando(false);
    if (r?.ok) return aoPedir();
    const corpo = (await r?.json().catch(() => null)) as { erro?: string } | null;
    setErro(ERROS[corpo?.erro ?? ""] ?? "Não consegui pedir agora. Tente de novo.");
  }

  if (passo === "confirmar") {
    return (
      <Modal
        open
        title="Editar de novo"
        description="Esse vídeo já foi editado. Tem certeza que deseja multiplicar de novo?"
        onClose={aoFechar}
        actions={[
          <Button key="nao" variant="secondary" onClick={aoFechar}>
            Não
          </Button>,
          <Button key="sim" variant="primary" onClick={() => setPasso("motivo")}>
            Sim
          </Button>,
        ]}
      />
    );
  }
  return (
    <Modal
      open
      title="Editar de novo"
      onClose={aoFechar}
      actions={[
        <Button key="cancelar" variant="secondary" onClick={aoFechar}>
          Cancelar
        </Button>,
        <Button key="enviar" variant="primary" disabled={!ok || enviando} onClick={() => void enviar()}>
          Enviar
        </Button>,
      ]}
    >
      {comEscolha ? <EscolhaNivel valor={nivel} brutoS={brutoS} aoMudar={setNivel} nome="nivel-reeditar" /> : null}
      <TextArea label={ROTULO} value={motivo} maxLength={500} rows={4} onChange={(e) => setMotivo(e.currentTarget.value)} />
      {erro ? (
        <p className="prep-aviso" role="alert">
          {erro}
        </p>
      ) : null}
    </Modal>
  );
}
