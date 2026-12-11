"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, IconButton, Modal, SearchField, Toast } from "@/design-system";
import { normalizar } from "@/lib/acervo/regras";
import type { AmostraComSituacao } from "@/lib/produtos/amostras";
import "../produtos/_componentes/produtos.css";
import { BlocoAmostra } from "./BlocoAmostra";
import { NovaAmostra } from "./NovaAmostra";
import { useAmostra } from "./useAmostra";
import "./gestos.css";
import "./planejamento.css";

export interface ItemAmostra {
  produtoId: string;
  nome: string;
  foto: string | null;
  item: AmostraComSituacao;
  /** O próximo passo do produto no planejamento (ou "Fazer curadoria", que o coloca lá). */
  passo: { rotulo: string; href: string } | { rotulo: "Em edição" };
}

function Adicionar({ produtos, hoje, aoFechar }: { produtos: { id: string; nome: string }[]; hoje: string; aoFechar(): void }) {
  const [busca, setBusca] = useState("");
  const [produto, setProduto] = useState<{ id: string; nome: string } | null>(null);
  const visiveis = useMemo(() => produtos.filter((p) => !busca || normalizar(p.nome).includes(normalizar(busca))), [produtos, busca]);
  return (
    <Modal open variant="sheet" title={produto ? `Amostra de “${produto.nome}”` : "Adicionar amostra"} onClose={aoFechar}>
      {produto ? (
        <NovaAmostra produtoId={produto.id} hoje={hoje} aoTerminar={aoFechar} />
      ) : (
        <>
          <SearchField placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <ul className="planej-seletor">
            {visiveis.map((p) => (
              <li key={p.id}>
                <button type="button" className="planej-seletor-nome" onClick={() => setProduto(p)}>
                  {p.nome}
                </button>
              </li>
            ))}
          </ul>
          {visiveis.length === 0 ? <p className="body-sm">Nenhum produto com esse nome.</p> : null}
          <Link href="/app/produtos/novo" className="cs-btn cs-btn-secondary cs-btn-auto">
            Produto novo
          </Link>
        </>
      )}
    </Modal>
  );
}

/** 24: "Minhas amostras" — o que ainda espera vídeo ou live, com o prazo, as entregas e a curadoria. */
export function MinhasAmostras({ itens, produtos, hoje, podeEditar }: { itens: ItemAmostra[]; produtos: { id: string; nome: string }[]; hoje: string; podeEditar: boolean }) {
  const [adicionando, setAdicionando] = useState(false);
  // 29: depois de "Postei vídeo"/"Fiz live" o card some (cumprida); o Desfazer fica aqui
  const [aviso, setAviso] = useState<{ texto: string; entregaId?: string } | null>(null);
  async function desfazer(entregaId: string) {
    setAviso(null);
    if (!(await enviar({ acao: "desfazer", entregaId }))) setAviso({ texto: "Não deu para desfazer. Tente de novo.", entregaId });
  }
  const { enviar } = useAmostra();
  return (
    <Card as="section" aria-labelledby="amostras-titulo" className="planej">
      <div className="planej-cabeca">
        <h2 id="amostras-titulo" className="h3">
          Minhas amostras
        </h2>
        {podeEditar ? <IconButton icon="plus" label="Adicionar amostra" size="auto" onClick={() => setAdicionando(true)} /> : null}
      </div>
      {itens.length === 0 ? <p className="body-sm">Nenhuma amostra esperando vídeo ou live.</p> : null}
      <ul className="amostras-lista">
        {itens.map((x) => (
          <li key={x.item.amostra.id}>
            <BlocoAmostra
              produtoId={x.produtoId}
              item={x.item}
              hoje={hoje}
              podeEditar={podeEditar}
              rotulo={`Amostra de ${x.nome}`}
              aoEntregar={(entregaId, tipo) => setAviso({ texto: tipo === "video" ? "Vídeo registrado." : "Live registrada.", entregaId })}
              sobre={
                <div className="produtos-linha amostras-cabeca">
                  <span className="produtos-foto">
                    {x.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2 (redireciona), sem otimização do Next
                      <img src={x.foto} alt="" loading="lazy" />
                    ) : (
                      <span className="produtos-sem-foto" aria-hidden>
                        {x.nome.slice(0, 1)}
                      </span>
                    )}
                  </span>
                  <span className="produtos-txt">
                    <Link href={`/app/produtos/${x.produtoId}`}>
                      <b>{x.nome}</b>
                    </Link>
                  </span>
                  {"href" in x.passo ? (
                    <Link href={x.passo.href} className="cs-btn cs-btn-secondary cs-btn-sm planej-passo">
                      {x.passo.rotulo}
                    </Link>
                  ) : (
                    <span className="planej-selo caption">{x.passo.rotulo}</span>
                  )}
                </div>
              }
            />
          </li>
        ))}
      </ul>
      {adicionando ? <Adicionar produtos={produtos} hoje={hoje} aoFechar={() => setAdicionando(false)} /> : null}
      {aviso ? (
        <div className="aviso-fixo">
          <Toast tone="info" message={aviso.texto} action={aviso.entregaId ? "Desfazer" : undefined} onAction={aviso.entregaId ? () => void desfazer(aviso.entregaId!) : undefined} onClose={() => setAviso(null)} />
        </div>
      ) : null}
    </Card>
  );
}
