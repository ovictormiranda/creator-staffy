"use client";

import { useState } from "react";
import { Button, Modal } from "@/design-system";

interface Props {
  aberto: boolean;
  /** Dia já marcado (YYYY-MM-DD) quando é para trocar; null quando é para marcar. */
  dia: string | null;
  hoje: string;
  quantos: number;
  aoConfirmar(dia: string): void;
  aoDesmarcar(): void;
  aoFechar(): void;
}

/** "Quando você postou?": hoje por padrão; trocar a data ou desmarcar quando já está postado. */
export function Postei({ aberto, dia, hoje, quantos, aoConfirmar, aoDesmarcar, aoFechar }: Props) {
  const [valor, setValor] = useState(dia ?? hoje);
  const acoes = [
    ...(dia
      ? [
          <Button key="des" variant="ghost" onClick={aoDesmarcar}>
            Desmarcar
          </Button>,
        ]
      : []),
    <Button key="ok" variant="primary" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor > hoje} onClick={() => aoConfirmar(valor)}>
      Marcar como postado
    </Button>,
  ];
  return (
    <Modal open={aberto} title="Quando você postou?" description={quantos > 1 ? `${quantos} vídeos` : undefined} variant="sheet" onClose={aoFechar} actions={acoes}>
      <label className="videos-data">
        Data do post
        <input type="date" value={valor} max={hoje} onChange={(e) => setValor(e.target.value)} />
      </label>
    </Modal>
  );
}
