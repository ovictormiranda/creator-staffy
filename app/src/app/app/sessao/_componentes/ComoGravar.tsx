"use client";

import { Button } from "@/design-system";
import { tempoPreparo } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { mmss } from "./formato";

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  aoGravar(): void;
  aoAjustar(): void;
}

/** Fim da preparação: escolher como gravar (no 07c1, só vendo o roteiro em outra tela). */
export function ComoGravar({ sessao, podeEditar, aoGravar, aoAjustar }: Props) {
  return (
    <section className="prep-concluida">
      <h2 className="h2">Preparação concluída em {mmss(tempoPreparo(sessao, sessao.prep_fim ?? 0))}</h2>
      <h3 className="h3">Como você vai gravar?</h3>
      {podeEditar ? (
        <>
          <button type="button" className="grav-opcao" onClick={aoGravar}>
            <b>Vendo o roteiro em outra tela</b>
            <span className="body-sm">Leia no iPad ou no computador e grave no app Câmera. No fim, você sobe o vídeo por aqui.</span>
          </button>
          <Button size="auto" variant="ghost" onClick={aoAjustar}>
            Voltar e ajustar
          </Button>
        </>
      ) : (
        <p className="body">Ela ainda vai escolher como gravar.</p>
      )}
    </section>
  );
}
