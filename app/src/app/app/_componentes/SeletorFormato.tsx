"use client";

import { useState } from "react";
import { Button, RadioGroup } from "@/design-system";
import { FORMATOS, formatosDoProduto, type CoresModo, type EscolhaFormato, type FormatoK } from "@/lib/curadoria/formatos";
import "./formatoCores.css";

const MODOS: { value: CoresModo; label: string }[] = [
  { value: "nao", label: "Não falar" },
  { value: "parte", label: "Em parte dos vídeos" },
  { value: "todos", label: "Em todos" },
];

/** 28: formato da gravação (só os que servem ao produto) e, se a peça tem cores, como usar as cores no roteiro. */
export function SeletorFormato({
  nicho,
  cores,
  valor,
  aoMudar,
  abertoInicial = false,
}: {
  nicho: string;
  cores: string[];
  valor: EscolhaFormato;
  aoMudar(v: EscolhaFormato): void;
  abertoInicial?: boolean;
}) {
  // 30: fechado mostra só o formato atual (a lista inteira tomava a tela no celular)
  const [aberto, setAberto] = useState(abertoInicial);
  const lista = formatosDoProduto(nicho, cores);
  const formato = lista.includes(valor.formato) ? valor.formato : "livre";
  const travado = formato === "cores";
  const comCores = cores.length > 0 && lista.includes("tres_formas"); // só roupa tem cores
  const modo: CoresModo = travado ? "todos" : valor.coresModo;
  const resumo = FORMATOS[formato].nome + (comCores ? ` · cores ${MODOS.find((m) => m.value === modo)!.label.toLowerCase()}` : "");
  return (
    <div className="formato-seletor">
      <div className="formato-resumo">
        <span className="body-sm">
          Formato do vídeo: <b>{resumo}</b>
        </span>
        <Button size="auto" variant="ghost" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          Trocar formato
        </Button>
      </div>
      {aberto ? (
        <>
          <RadioGroup
            label="Formato do vídeo"
            options={lista.map((k) => ({ value: k, label: FORMATOS[k].nome, help: FORMATOS[k].frase }))}
            value={formato}
            onChange={(v) => aoMudar({ formato: v as FormatoK, coresModo: v === "cores" ? "todos" : modo })}
          />
          {comCores ? (
            <RadioGroup
              label="Cores no roteiro"
              options={MODOS.map((m) => ({ ...m, disabled: travado && m.value !== "todos" }))}
              value={modo}
              onChange={(v) => aoMudar({ formato, coresModo: v as CoresModo })}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
