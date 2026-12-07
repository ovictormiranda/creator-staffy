"use client";

import { useState } from "react";
import { Button, DatePicker } from "@/design-system";
import { useAmostra } from "./useAmostra";

/** 24: registra uma amostra nova de um produto: pedi (aguardando) ou já recebi (com a data). */
export function NovaAmostra({ produtoId, hoje, aoTerminar }: { produtoId: string; hoje: string; aoTerminar(): void }) {
  const { enviar, enviando, erro } = useAmostra();
  const [recebi, setRecebi] = useState(false);
  const [data, setData] = useState(hoje);
  return (
    <div className="produto-amostra-form" role="group" aria-label="Amostra nova">
      <div className="produto-botoes">
        <Button size="auto" variant="secondary" disabled={enviando} onClick={async () => (await enviar({ acao: "nova", produtoId, controle: "aguardando" })) && aoTerminar()}>
          Pedi, ainda não chegou
        </Button>
        <Button size="auto" variant="secondary" aria-pressed={recebi} onClick={() => setRecebi(true)}>
          Já recebi
        </Button>
        <Button size="auto" variant="ghost" onClick={aoTerminar}>
          Cancelar
        </Button>
      </div>
      {recebi ? (
        <>
          <DatePicker label="Recebi em" value={data} max={hoje} onChange={(e) => setData(e.target.value)} help="O TikTok dá 14 dias a partir daqui para o vídeo ou a live." />
          <div className="produto-botoes">
            <Button size="auto" variant="primary" disabled={enviando || !data} onClick={async () => (await enviar({ acao: "nova", produtoId, controle: "prazo", recebidoEm: data })) && aoTerminar()}>
              Salvar
            </Button>
          </div>
        </>
      ) : null}
      {erro ? <p className="produto-erro caption" role="alert">{erro}</p> : null}
    </div>
  );
}
