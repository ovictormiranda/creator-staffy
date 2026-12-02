"use client";

import { Button } from "@/design-system";
import { tempoPreparo } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { mmss } from "./formato";

/** Fim da preparação (até a gravação com teleprompter existir, no 07c). */
export function Concluida({ sessao, podeEditar, aoAjustar }: { sessao: Sessao; podeEditar: boolean; aoAjustar(): void }) {
  return (
    <section className="prep-concluida">
      <h2 className="h2">Preparação concluída em {mmss(tempoPreparo(sessao, sessao.prep_fim ?? 0))}</h2>
      <p className="body">A gravação com teleprompter chega na próxima versão.</p>
      {podeEditar ? (
        <Button size="auto" variant="secondary" onClick={aoAjustar}>
          Voltar e ajustar
        </Button>
      ) : null}
    </section>
  );
}
