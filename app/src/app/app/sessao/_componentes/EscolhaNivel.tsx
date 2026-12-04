"use client";

import { minutosEstimados, NIVEIS, textoTempo, type Nivel } from "@/lib/edicao/niveis";
import "./escolha-nivel.css";

const ORDEM: Nivel[] = ["pro", "pro_max"];

/** 08c: Edição PRO ou PRO MAX, com o que cada uma faz e quanto tempo leva para este bruto. */
export function EscolhaNivel({ valor, brutoS, aoMudar, nome = "nivel" }: { valor: Nivel; brutoS: number | null; aoMudar(n: Nivel): void; nome?: string }) {
  return (
    <div className="nivel" role="radiogroup" aria-label="Nível da edição">
      {ORDEM.map((n) => {
        const id = `${nome}-${n}`;
        return (
          <label key={n} htmlFor={id} className="nivel-opcao" data-marcado={valor === n || undefined}>
            <input id={id} type="radio" name={nome} value={n} checked={valor === n} onChange={() => aoMudar(n)} aria-label={NIVEIS[n].nome} aria-describedby={`${id}-sobre`} />
            <span className="nivel-nome">{NIVEIS[n].nome}</span>
            <span className="nivel-tempo" id={`${id}-sobre`}>{textoTempo(minutosEstimados(n, brutoS))}</span>
            <span className="nivel-texto body-sm">{NIVEIS[n].texto}</span>
          </label>
        );
      })}
    </div>
  );
}
