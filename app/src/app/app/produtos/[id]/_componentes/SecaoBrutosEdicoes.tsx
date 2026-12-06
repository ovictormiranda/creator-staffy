import Link from "next/link";
import { diaCurto } from "@/lib/produtos/lista";
import type { PaginaProduto } from "@/lib/produtos/pagina";

const duracao = (s: number | null) =>
  s == null
    ? ""
    : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Brutos de todas as sessões do produto e uma linha por edição. */
export function SecaoBrutosEdicoes({
  pagina,
  podeEditar,
}: {
  pagina: Pick<PaginaProduto, "brutos" | "edicoes" | "textosHref">;
  podeEditar: boolean;
}) {
  return (
    <>
      <section className="produto-secao" aria-labelledby="sec-brutos">
        <h2 className="h3" id="sec-brutos">
          Brutos
        </h2>
        {pagina.brutos.length === 0 ? (
          <p className="caption">Nenhum bruto enviado ainda.</p>
        ) : null}
        <ul className="produto-linhas">
          {pagina.brutos.map((b) => (
            <li key={b.id}>
              <span className="produto-linha-txt">
                <b>{b.nome}</b>
                <span className="caption">
                  {[duracao(b.duracaoS), diaCurto(b.criadoEm)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {b.verHref ? (
                <a
                  className="cs-btn cs-btn-ghost cs-btn-auto"
                  href={b.verHref}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`▶ Ver ${b.nome}`}
                >
                  ▶ Ver
                </a>
              ) : null}
              {podeEditar && b.mandarHref ? (
                <Link
                  className="cs-btn cs-btn-primary cs-btn-auto"
                  href={b.mandarHref}
                >
                  Mandar para edição
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <section className="produto-secao" aria-labelledby="sec-edicoes">
        <div className="produto-secao-topo">
          <h2 className="h3" id="sec-edicoes">
            Edições
          </h2>
          <Link
            className="cs-btn cs-btn-secondary cs-btn-auto"
            href={pagina.textosHref}
          >
            Textos
          </Link>
        </div>
        {pagina.edicoes.length === 0 ? (
          <p className="caption">Nenhuma edição ainda.</p>
        ) : null}
        <ul className="produto-linhas">
          {pagina.edicoes.map((e) => (
            <li key={e.chave}>
              <span className="produto-linha-txt">
                <b>{e.titulo}</b>
                <span className="caption">{`${diaCurto(e.enviadaEm)} · ${e.situacao ?? `${e.videos} vídeos · ${e.revisados} revisados`}`}</span>
              </span>
              <Link
                className={`cs-btn cs-btn-auto ${podeEditar && e.botao === "Revisar" ? "cs-btn-primary" : "cs-btn-secondary"}`}
                href={e.href}
              >
                {podeEditar ? e.botao : "Ver"}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
