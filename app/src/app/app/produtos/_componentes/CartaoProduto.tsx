import Link from "next/link";
import { Chip } from "@/design-system";
import type { FiltroProduto } from "@/lib/produtos/etapas";
import type { ProdutoDaLista } from "@/lib/produtos/lista";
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
}: {
  p: ProdutoDaLista;
  vista: "lista" | "grade";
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
  return (
    <li>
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
    </li>
  );
}
