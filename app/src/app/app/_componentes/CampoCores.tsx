"use client";

import { useState } from "react";
import { TextField } from "@/design-system";
import { limparCores, MAX_COR, MAX_CORES } from "@/lib/curadoria/formatos";
import "./formatoCores.css";

/** 28: cores da peça (só roupa, opcional). Enter ou vírgula adiciona; cada cor sai pelo botão dela. */
export function CampoCores({ cores, aoMudar }: { cores: string[]; aoMudar(c: string[]): void }) {
  const [texto, setTexto] = useState("");
  const adicionar = (t: string) => {
    const novas = limparCores([...cores, ...t.split(",")]);
    setTexto("");
    if (novas.length !== cores.length) aoMudar(novas);
  };
  return (
    <div className="cores-campo">
      <TextField
        label="Cores (opcional)"
        placeholder="Ex.: preto, off-white"
        help="Aperte Enter depois de cada cor."
        value={texto}
        maxLength={MAX_COR * 3}
        disabled={cores.length >= MAX_CORES}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(",")) adicionar(v);
          else setTexto(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (texto.trim()) adicionar(texto);
          }
        }}
        onBlur={() => texto.trim() && adicionar(texto)}
      />
      {cores.length ? (
        <ul className="cores-lista">
          {cores.map((c) => (
            <li key={c}>
              <span>{c}</span>
              <button type="button" aria-label={`Remover ${c}`} onClick={() => aoMudar(cores.filter((x) => x !== c))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
