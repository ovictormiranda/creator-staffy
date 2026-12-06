import type { SituacaoAmostra } from "@/lib/produtos/amostras";

/** Prazo da amostra: ponto colorido (vencido, perto, longe) + o texto, que sozinho já diz tudo. */
export function SeloAmostra({ situacao }: { situacao: SituacaoAmostra }) {
  return (
    <span className="selo-amostra" data-tom={situacao.tom} data-estado={situacao.estado}>
      <span className="selo-amostra-ponto" aria-hidden />
      {situacao.rotulo}
    </span>
  );
}
