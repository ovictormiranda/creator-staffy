"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import type { AmostraComSituacao } from "@/lib/produtos/amostras";
import { BlocoAmostra } from "../../../_componentes/BlocoAmostra";
import { NovaAmostra } from "../../../_componentes/NovaAmostra";

export interface DadosAmostras {
  produtoId: string;
  /** Dia de hoje em Brasília. */
  hoje: string;
  amostras: AmostraComSituacao[];
}

/** 16/24: as amostras do produto (zero ou várias), cada uma com o seu prazo, e "Registrar amostra". */
export function SecaoAmostra({ dados, podeEditar }: { dados: DadosAmostras; podeEditar: boolean }) {
  const [nova, setNova] = useState(false);
  const n = dados.amostras.length;
  return (
    <section className="produto-secao produto-amostra" aria-label="Amostras">
      <div className="produto-secao-topo">
        <h2 className="h3">Amostras</h2>
      </div>
      {n === 0 ? <p className="body-sm">Nenhuma amostra deste produto.</p> : null}
      {dados.amostras.map((x, i) => (
        <BlocoAmostra key={x.amostra.id} produtoId={dados.produtoId} item={x} hoje={dados.hoje} podeEditar={podeEditar} rotulo={n > 1 ? `Amostra ${i + 1}` : "Amostra"} />
      ))}
      {podeEditar ? (
        nova ? (
          <NovaAmostra produtoId={dados.produtoId} hoje={dados.hoje} aoTerminar={() => setNova(false)} />
        ) : (
          <div className="produto-botoes">
            <Button size="auto" variant="secondary" icon="plus" onClick={() => setNova(true)}>
              Registrar amostra
            </Button>
          </div>
        )
      ) : null}
    </section>
  );
}
