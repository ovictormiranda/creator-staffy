"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Select } from "@/design-system";
import type { ItemJson } from "@/lib/agenda/json";
import { linkPreparacao } from "@/lib/preparacao/links";
import { ProdutoNovo } from "../sessao/_componentes/ProdutoNovo";

/** Produto da gravação: escolher da lista ou criar um novo ali mesmo. */
export function CampoProduto({ produtos, valor, aoMudar, aoCriar }: { produtos: { id: string; nome: string }[]; valor: string; aoMudar(id: string): void; aoCriar(p: { id: string; nome: string }): void }) {
  const [criando, setCriando] = useState(false);
  if (criando) {
    return (
      <ProdutoNovo
        produtos={produtos}
        aoCancelar={() => setCriando(false)}
        aoCriar={(p) => {
          aoCriar(p);
          aoMudar(p.id);
          setCriando(false);
        }}
      />
    );
  }
  return (
    <div className="ficha-produto">
      <Select label="Produto" placeholder="Escolha o produto" value={valor} onChange={(e) => aoMudar(e.target.value)} options={produtos.map((p) => ({ value: p.id, label: p.nome }))} />
      <Button size="sm" variant="ghost" type="button" icon="plus" onClick={() => setCriando(true)}>
        Produto novo
      </Button>
    </div>
  );
}

/** "Iniciar curadoria" ou "Continuar curadoria" na ficha de uma gravação. */
export function LinkPreparacao({ item, podeEditar }: { item: ItemJson; podeEditar: boolean }) {
  const l = linkPreparacao(item, podeEditar);
  return l ? (
    <Link className="cs-btn cs-btn-primary cs-btn-auto ficha-preparar" href={l.href}>
      {l.rotulo}
    </Link>
  ) : null;
}
