"use client";

import { useState } from "react";
import { Button, Modal, Toast, ToastViewport, UploadDropzone, UploadProgress, toast } from "@/design-system";
import { Exemplo, Secao } from "./exemplo";

export function SecaoFeedback() {
  const [aberto, setAberto] = useState(false);
  return (
    <Secao titulo="Feedback e envio">
      <Exemplo nome="Modal">
        <Button variant="secondary" size="auto" onClick={() => setAberto(true)}>Abrir confirmação</Button>
        <Modal
          open={aberto}
          title="Mover para a lixeira?"
          description="O roteiro fica na lixeira por 30 dias."
          onClose={() => setAberto(false)}
          actions={[
            <Button key="c" variant="secondary" size="auto" onClick={() => setAberto(false)}>Cancelar</Button>,
            <Button key="o" variant="primary" size="auto" onClick={() => setAberto(false)}>Mover</Button>,
          ]}
        />
      </Exemplo>
      <Exemplo nome="Toast">
        <Toast tone="success" message="Legenda e hashtags copiadas" onClose={() => {}} />
      </Exemplo>
      <Exemplo nome="ToastViewport">
        <Button variant="secondary" size="auto" onClick={() => toast({ tone: "info", message: "Vídeo reprovado", action: "Desfazer" })}>Mostrar aviso</Button>
        <ToastViewport />
      </Exemplo>
      <Exemplo nome="UploadDropzone">
        <UploadDropzone accept="video/*" />
      </Exemplo>
      <Exemplo nome="UploadProgress">
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <UploadProgress name="bruto-vestido-estampado-cenario-1.MOV" size={2.1e9} loaded={8.4e8} eta={420} />
          <UploadProgress name="bruto-blusa.MOV" size={1.4e9} loaded={1.4e9} status="done" />
          <UploadProgress name="bruto-kit.MOV" size={1.4e9} loaded={3e8} status="error" />
        </div>
      </Exemplo>
    </Secao>
  );
}
