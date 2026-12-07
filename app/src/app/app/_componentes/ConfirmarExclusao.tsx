"use client";

import { useState } from "react";
import { Button, Modal } from "@/design-system";
import "./gestos.css";

interface Props {
  aberto: boolean;
  titulo: string;
  texto: string;
  aoConfirmar(): void;
  aoFechar(): void;
}

/** 20: exclusão só com "excluir" digitado (sem diferenciar maiúsculas nem espaços nas pontas). */
export function ConfirmarExclusao({ aberto, titulo, texto, aoConfirmar, aoFechar }: Props) {
  const [valor, setValor] = useState("");
  const certo = valor.trim().toLowerCase() === "excluir";
  const fechar = () => {
    setValor("");
    aoFechar();
  };
  return (
    <Modal
      open={aberto}
      title={titulo}
      description={texto}
      variant="sheet"
      onClose={fechar}
      actions={[
        <Button key="nao" variant="ghost" onClick={fechar}>
          Cancelar
        </Button>,
        <Button
          key="sim"
          variant="secondary"
          className="cs-btn-perigo"
          disabled={!certo}
          onClick={() => {
            setValor("");
            aoConfirmar();
          }}
        >
          Excluir
        </Button>,
      ]}
    >
      <label className="confirmar-campo">
        Digite excluir para confirmar
        <input type="text" autoComplete="off" autoCapitalize="none" value={valor} onChange={(e) => setValor(e.target.value)} />
      </label>
    </Modal>
  );
}
