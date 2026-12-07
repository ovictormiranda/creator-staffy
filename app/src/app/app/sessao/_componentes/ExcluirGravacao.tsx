"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/design-system";
import { useExclusao } from "../../_componentes/useExclusao";

/** 20b: excluir a gravação pela página dela (vai para a lixeira por 30 dias); com edição andando não dá. */
export function ExcluirGravacao({ id, nome, andando }: { id: string; nome: string; andando: boolean }) {
  const router = useRouter();
  const exclusao = useExclusao();
  return (
    <div className="sessao-excluir">
      <Button variant="secondary" className="cs-btn-perigo" icon="trash" disabled={andando} aria-describedby={andando ? "sessao-excluir-dica" : undefined} onClick={() => exclusao.pedir({ tipo: "sessao", id, nome, depois: () => router.push("/app") })}>
        Excluir gravação
      </Button>
      {andando ? (
        <p id="sessao-excluir-dica" className="caption">
          Espere a edição terminar para excluir.
        </p>
      ) : null}
      {exclusao.elementos}
    </div>
  );
}
