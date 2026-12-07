import Link from "next/link";
import { Chip } from "@/design-system";
import type { FiltroProduto } from "@/lib/produtos/etapas";
import type { ProdutoDaLista } from "@/lib/produtos/lista";
import { LinhaArrastavel } from "../../_componentes/LinhaArrastavel";
import { SeloAmostra } from "./SeloAmostra";

const TOM: Record<FiltroProduto, "acid" | "ink" | "neutral" | "outline"> = {
  todos: "neutral",
  sem_curadoria: "outline",
  para_gravar: "neutral",
  em_edicao: "neutral",
  para_revisar: "ink",
  finalizados: "acid",
};

/** Um produto na grade (foto grande) ou na lista (miniatura e resumo). */
export function CartaoProduto({
  p,
  vista,
  amostras = false,
  aoExcluir,
}: {
  p: ProdutoDaLista;
  vista: "lista" | "grade";
  /** 20: arrastar para a esquerda para excluir (só quem pode editar) */
  aoExcluir?: () => void;
  /** 16: no filtro Amostras, o selo é o prazo da amostra. */
  amostras?: boolean;
}) {
  const foto = p.fotoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2 (redireciona), sem otimização do Next
    <img src={p.fotoUrl} alt="" loading="lazy" />
  ) : (
    <span className="produtos-sem-foto" aria-hidden>
      {p.nome.slice(0, 1)}
    </span>
  );
  const cartao = (
      <Link
        href={`/app/produtos/${p.id}`}
        className={vista === "grade" ? "produtos-cartao" : "produtos-linha"}
      >
        <span className="produtos-foto">{foto}</span>
        <span className="produtos-txt">
          <b>{p.nome}</b>
          <span className="caption">
            {vista === "grade"
              ? p.nicho
              : [p.nicho, p.resumo].filter(Boolean).join(" · ")}
          </span>
        </span>
        {amostras && p.amostra ? <SeloAmostra situacao={p.amostra} /> : <Chip tone={TOM[p.etapa]}>{p.selo}</Chip>}
      </Link>
  );
  return (
    <li>
      {aoExcluir ? (
        <LinhaArrastavel acao={{ rotulo: "Excluir", icone: "trash", aoAcionar: aoExcluir }}>
          {cartao}
        </LinhaArrastavel>
      ) : (
        cartao
      )}
    </li>
  );
}
