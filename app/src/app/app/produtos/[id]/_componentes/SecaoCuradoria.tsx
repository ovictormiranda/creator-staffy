"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/design-system";
import type { PaginaProduto } from "@/lib/produtos/pagina";
import { postar } from "./acoes";

interface Props {
  produtoId: string;
  curadoria: PaginaProduto["curadoria"];
  abrirHref: string | null;
  podeEditar: boolean;
}

/** Curadoria do produto: resumo e Abrir, a IA montando, ou as saídas quando a IA falhou. */
export function SecaoCuradoria({
  produtoId,
  curadoria: c,
  abrirHref,
  podeEditar,
}: Props) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(false);
  const montando = c.estadoIa === "montando";
  const temRoteiro = c.ganchos + c.modulos + c.ctas > 0;
  useEffect(() => {
    if (!montando) return;
    const t = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(t);
  }, [montando, router]);

  async function pedir(de: "ia" | "eu") {
    setEnviando(true);
    setErro(false);
    try {
      const r = await postar("/api/produtos/curadoria", { produtoId, de });
      if (!r.ok) setErro(true);
      router.refresh();
    } catch {
      setErro(true);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="produto-secao" aria-labelledby="sec-curadoria">
      <div className="produto-secao-topo">
        <h2 className="h3" id="sec-curadoria">
          Curadoria
        </h2>
        {abrirHref && temRoteiro ? (
          <Link className="cs-btn cs-btn-primary cs-btn-auto" href={abrirHref}>
            Abrir
          </Link>
        ) : null}
      </div>
      {temRoteiro ? (
        <p className="body">
          {[
            `${c.ganchos} ganchos`,
            `${c.modulos} módulos`,
            `${c.ctas} CTAs`,
            c.origem,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : montando ? (
        <p className="body" role="status">
          Seu Staffy está montando a curadoria do zero pra você.
        </p>
      ) : (
        <>
          <p className="body">
            {c.estadoIa === "falhou"
              ? "Seu Staffy não conseguiu criar a curadoria sozinho e pede sua ajuda."
              : "Este produto ainda não tem curadoria."}
          </p>
          {c.estadoIa === "falhou" ? (
            <p className="caption">Está ocupada? Ele tenta de novo sozinho. Pode agora? Crie com ele.</p>
          ) : null}
          {podeEditar ? (
            <div className="produto-botoes">
              <Button
                size="auto"
                variant="primary"
                disabled={enviando}
                onClick={() => pedir("ia")}
              >
                {c.estadoIa === "falhou"
                  ? "Pedir para ele tentar de novo"
                  : "Pedir para o seu Staffy criar"}
              </Button>
              <Button
                size="auto"
                disabled={enviando}
                onClick={() => pedir("eu")}
              >
                {c.estadoIa === "falhou" ? "Ajudar agora" : "Criar manualmente"}
              </Button>
            </div>
          ) : null}
          {erro ? (
            <p className="caption produto-erro">
              Não deu certo agora. Tente de novo em instantes.
            </p>
          ) : null}
        </>
      )}
      {c.ideias.length ? (
        <>
          <h3 className="h4">Ideias da IA</h3>
          <ul className="produto-ideias">
            {c.ideias.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
