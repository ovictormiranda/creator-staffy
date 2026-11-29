"use client";

import { useState } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { TextArea } from "./TextArea";

const MOTIVOS = ["Corte errado", "Áudio", "Gancho fraco", "Repetiu assunto", "Outro"];

export type Motivo = { label: string; text: string; note: string };

interface RejectSheetProps {
  open: boolean;
  contained?: boolean;
  onClose: () => void;
  onConfirm: (motivo: Motivo, reasons: string[], note: string) => void;
}

/** Folha "Por que reprovar?" do VideoReviewPlayer. Interna: não é exportada pelo índice. */
export function RejectSheet({ open, contained, onClose, onConfirm }: RejectSheetProps) {
  const [escolhas, setEscolhas] = useState<string[]>([]);
  const [nota, setNota] = useState("");
  const precisaTexto = escolhas.includes("Outro");
  const podeReprovar = escolhas.length > 0 && (!precisaTexto || nota.trim().length > 2);

  const confirmar = () => {
    const texto = escolhas
      .filter((x) => x !== "Outro")
      .concat(precisaTexto ? [nota.trim()] : [])
      .join(", ");
    const motivo = {
      label: escolhas[0] === "Outro" ? nota.trim() : escolhas[0],
      text: texto,
      note: precisaTexto ? "" : nota.trim(),
    };
    const razoes = escolhas;
    const notaOriginal = nota;
    setEscolhas([]);
    setNota("");
    onConfirm(motivo, razoes, notaOriginal);
  };

  return (
    <Modal
      open={open}
      contained={contained}
      title="Por que reprovar?"
      description="Escolha pelo menos um motivo. Isso ajuda a gerar versões melhores."
      onClose={onClose}
      actions={[
        <Button key="c" variant="secondary" size="auto" onClick={onClose}>Cancelar</Button>,
        <Button key="o" variant="primary" size="auto" disabled={!podeReprovar} onClick={confirmar}>Confirmar reprovação</Button>,
      ]}
    >
      <div className="cs-reasons" role="group" aria-label="Motivos">
        {MOTIVOS.map((r) => {
          const marcado = escolhas.includes(r);
          return (
            <button
              key={r}
              type="button"
              className="cs-reason"
              aria-pressed={marcado ? "true" : "false"}
              onClick={() => setEscolhas(marcado ? escolhas.filter((x) => x !== r) : escolhas.concat([r]))}
            >
              {marcado ? <Icon name="check" /> : null}
              {r}
            </button>
          );
        })}
      </div>
      <TextArea
        label={precisaTexto ? "Descreva o motivo" : "Detalhes"}
        optional={!precisaTexto}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        rows={3}
        maxLength={280}
        placeholder="Ex.: o corte entra antes da frase terminar"
        help={precisaTexto ? "Obrigatório quando o motivo é “Outro”" : undefined}
      />
    </Modal>
  );
}
