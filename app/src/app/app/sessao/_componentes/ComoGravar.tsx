"use client";

import { Button } from "@/design-system";
import { tempoPreparo } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { mmss } from "./formato";

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  jeitos: (1 | 2 | 3)[];
  aoGravar(jeito: 1 | 3): void;
  aoAjustar(): void;
}

/** Fim da preparação: escolher como gravar (07c2: pelo app, quando o aparelho aguenta; ou vendo o roteiro em outra tela). */
export function ComoGravar({ sessao, podeEditar, jeitos, aoGravar, aoAjustar }: Props) {
  return (
    <section className="prep-concluida">
      <h2 className="h2">Curadoria concluída em {mmss(tempoPreparo(sessao, sessao.prep_fim ?? 0))}</h2>
      <h3 className="h3">Como você vai gravar?</h3>
      {podeEditar ? (
        <>
          {jeitos.includes(1) ? (
            <button type="button" className="grav-opcao" onClick={() => aoGravar(1)}>
              <b>Gravar pelo app</b>
              <span className="body-sm">Câmera frontal aqui no app, com o roteiro por cima. Cada take sobe sozinho.</span>
            </button>
          ) : null}
          <button type="button" className="grav-opcao" onClick={() => aoGravar(3)}>
            <b>Vendo o roteiro em outra tela</b>
            <span className="body-sm">Leia no iPad ou no computador e grave no app Câmera. No fim, você sobe o vídeo por aqui.</span>
          </button>
          <Button size="auto" variant="secondary" onClick={aoAjustar}>
            Voltar e ajustar
          </Button>
        </>
      ) : (
        <p className="body">Ela ainda vai escolher como gravar.</p>
      )}
    </section>
  );
}
