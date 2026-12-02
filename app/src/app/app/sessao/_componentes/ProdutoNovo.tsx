"use client";

import { useState } from "react";
import { Button, SegmentedControl, TextField } from "@/design-system";
import { NICHOS, parecidos } from "@/lib/preparacao/produtos";

interface Props {
  produtos: { id: string; nome: string }[];
  aoCriar(p: { id: string; nome: string }): void;
  aoCancelar(): void;
}

/** Produto que não está na lista: nome, nicho e (se houver) um parecido para copiar o roteiro. */
export function ProdutoNovo({ produtos, aoCriar, aoCancelar }: Props) {
  const [nome, setNome] = useState("");
  const [nicho, setNicho] = useState<(typeof NICHOS)[number]>("Moda");
  const [parecido, setParecido] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const lista = parecidos(nome, produtos).slice(0, 5);

  async function criar() {
    const limpo = nome.trim().replace(/\s+/g, " ");
    if (limpo.length < 3) return setErro("Digite o nome do produto.");
    setCriando(true);
    setErro("");
    try {
      const r = await fetch("/api/produtos/novo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nome: limpo, nicho, parecidoId: parecido }) });
      if (!r.ok) throw new Error();
      const { id } = (await r.json()) as { id: string };
      aoCriar({ id, nome: limpo });
    } catch {
      setErro("Não consegui criar o produto agora.");
    } finally {
      setCriando(false);
    }
  }

  return (
    <div className="prod-novo" role="group" aria-label="Produto novo">
      <TextField label="Nome do produto" placeholder="Ex.: Vestido midi canelado" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} error={erro || undefined} />
      <SegmentedControl label="Nicho" options={[...NICHOS]} value={nicho} onChange={(v) => setNicho(v as (typeof NICHOS)[number])} />
      {produtos.length ? (
        <div className="prod-novo-parecidos">
          <span className="label">Parecido com algum que você já gravou?</span>
          <button type="button" aria-pressed={parecido === null} onClick={() => setParecido(null)}>
            Nenhum parecido
          </button>
          {lista.map((p) => (
            <button key={p.id} type="button" aria-pressed={parecido === p.id} onClick={() => setParecido(p.id)}>
              {p.nome}
              {p.parecido ? <small> · parecido pelo nome</small> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div className="ficha-linha">
        <Button size="auto" variant="primary" disabled={criando} onClick={criar}>
          Criar produto
        </Button>
        <Button size="auto" variant="ghost" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
