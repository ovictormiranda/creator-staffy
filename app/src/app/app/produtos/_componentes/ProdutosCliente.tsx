"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { SearchField } from "@/design-system";
import { FILTROS_PRODUTO, type FiltroProduto } from "@/lib/produtos/etapas";
import { ordemAmostras } from "@/lib/produtos/amostras";
import { contarAmostras, contarFiltros, type ProdutoDaLista } from "@/lib/produtos/lista";
import { useExclusao } from "../../_componentes/useExclusao";
import { CartaoProduto } from "./CartaoProduto";
import "./produtos.css";

type Vista = "lista" | "grade";
const CHAVE = "cs-produtos-vista";
const semAcento = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

let memoria: Vista = "lista";
const ouvintes = new Set<() => void>();
function lerVista(): Vista {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === "lista" || v === "grade") return v;
  } catch {
    // sem armazenamento (modo privado): vale a escolha desta visita
  }
  return memoria;
}
function guardarVista(v: Vista) {
  memoria = v;
  try {
    localStorage.setItem(CHAVE, v);
  } catch {
    // idem
  }
  ouvintes.forEach((f) => f());
}
const ouvir = (f: () => void) => (
  ouvintes.add(f),
  () => void ouvintes.delete(f)
);

/** Aba Produtos: lista ou grade, busca por nome e filtros pela etapa do produto. */
export function ProdutosCliente({
  produtos,
  podeEditar,
}: {
  produtos: ProdutoDaLista[];
  podeEditar: boolean;
}) {
  const vista = useSyncExternalStore(ouvir, lerVista, () => "lista" as Vista);
  // 20: excluídos nesta tela (some na hora; volta no Desfazer ou se der erro)
  const [fora, setFora] = useState<Set<string>>(new Set());
  const exclusao = useExclusao();
  const tirar = (id: string, sim: boolean) => setFora((f) => { const n = new Set(f); if (sim) n.add(id); else n.delete(id); return n; });
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroProduto | "amostras">("todos");
  const contagem = useMemo(() => contarFiltros(produtos), [produtos]);
  const nAmostras = useMemo(() => contarAmostras(produtos), [produtos]);
  const q = semAcento(busca.trim());
  const filtrados = produtos.filter(
    (p) =>
      !fora.has(p.id) &&
      (filtro === "todos" || filtro === "amostras" || p.etapa === filtro) &&
      (!q || semAcento(p.nome).includes(q)),
  );
  // 16: em Amostras, do que vence antes para o que vence depois; antigos no fim
  const visiveis =
    filtro === "amostras"
      ? ordemAmostras(filtrados.map((p) => ({ situacao: p.amostra!, nome: p.nome }))).map((i) => filtrados[i])
      : filtrados;
  const outra: Vista = vista === "lista" ? "grade" : "lista";

  return (
    <>
      <header className="produtos-topo">
        <h1 className="h1">Produtos</h1>
        <button
          type="button"
          className="cs-btn cs-btn-ghost cs-btn-auto"
          aria-label={outra === "grade" ? "Ver em grade" : "Ver em lista"}
          onClick={() => guardarVista(outra)}
        >
          {outra === "grade" ? "▦" : "☰"}
        </button>
      </header>
      <div className="produtos-busca">
        <SearchField
          placeholder="Buscar produto…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        {podeEditar ? (
          <Link
            className="cs-btn cs-btn-accent cs-btn-auto"
            href="/app/produtos/novo"
          >
            + Novo
          </Link>
        ) : null}
      </div>
      <div className="produtos-filtros" role="group" aria-label="Etapa">
        {FILTROS_PRODUTO.map((f) => (
          <button
            key={f.id}
            type="button"
            className="produtos-filtro"
            aria-pressed={filtro === f.id}
            onClick={() => setFiltro(f.id)}
          >
            {`${f.rotulo} · ${contagem[f.id]}`}
          </button>
        ))}
        <button
          type="button"
          className="produtos-filtro"
          aria-pressed={filtro === "amostras"}
          onClick={() => setFiltro("amostras")}
        >
          {`Amostras · ${nAmostras}`}
        </button>
      </div>
      {produtos.length === 0 ? (
        <p className="body produtos-vazio">
          Nenhum produto ainda. Toque em + Novo para cadastrar o primeiro.
        </p>
      ) : visiveis.length === 0 ? (
        <p className="body produtos-vazio">Nenhum produto com esse filtro.</p>
      ) : null}
      <ul
        data-testid="produtos-itens"
        className={vista === "grade" ? "produtos-grade" : "produtos-lista"}
      >
        {visiveis.map((p) => (
          <CartaoProduto
            key={p.id}
            p={p}
            vista={vista}
            amostras={filtro === "amostras"}
            aoExcluir={podeEditar ? () => exclusao.pedir({ tipo: "produto", id: p.id, nome: p.nome, aoSair: () => tirar(p.id, true), aoVoltar: () => tirar(p.id, false) }) : undefined}
          />
        ))}
      </ul>
      {exclusao.elementos}
    </>
  );
}
