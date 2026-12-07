"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, EmptyState, Toast } from "@/design-system";
import { DIAS_NA_LIXEIRA } from "@/lib/lixeira/limpeza";
import { lixeira } from "@/lib/lixeira/cliente";

export interface ItemLixeira {
  tipo: "produto" | "sessao";
  id: string;
  nome: string;
  excluidoEm: string;
}

const DIA = 24 * 60 * 60 * 1000;
const dias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

function legenda(i: ItemLixeira, agora: number): string {
  const passados = Math.max(0, Math.floor((agora - new Date(i.excluidoEm).getTime()) / DIA));
  const quando = passados === 0 ? (i.tipo === "produto" ? "excluído hoje" : "excluída hoje") : `${i.tipo === "produto" ? "excluído" : "excluída"} há ${dias(passados)}`;
  return `${i.tipo === "produto" ? "Produto" : "Gravação"} · ${quando} · some em ${dias(Math.max(1, DIAS_NA_LIXEIRA - passados))}`;
}

/** 20: Mais › Lixeira — o que saiu nos últimos 30 dias; Restaurar devolve como estava. */
export function Lixeira({ itens, agoraIso, podeEditar }: { itens: ItemLixeira[]; agoraIso: string; podeEditar: boolean }) {
  const router = useRouter();
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [aviso, setAviso] = useState<string | null>(null);
  const agora = new Date(agoraIso).getTime();
  const visiveis = itens.filter((i) => !fora.has(i.id));

  async function restaurar(i: ItemLixeira) {
    setFora((f) => new Set(f).add(i.id));
    const r = await lixeira("restaurar", i.tipo, i.id);
    if (r === "ok") return void router.refresh();
    setFora((f) => {
      const n = new Set(f);
      n.delete(i.id);
      return n;
    });
    setAviso(r === "produto_na_lixeira" ? "Restaure o produto primeiro." : r === "nada" ? "Esse item não pode mais voltar." : "Não deu certo. Tente de novo.");
  }

  return (
    <Card>
      {visiveis.length === 0 ? (
        <EmptyState title="Nada na lixeira." />
      ) : (
        <ul className="lixeira-lista">
          {visiveis.map((i) => (
            <li key={`${i.tipo}:${i.id}`} className="lixeira-item">
              <span className="lixeira-txt">
                <b>{i.nome}</b>
                <span className="caption">{legenda(i, agora)}</span>
              </span>
              {podeEditar ? (
                <Button size="auto" variant="secondary" aria-label={`Restaurar ${i.nome}`} onClick={() => void restaurar(i)}>
                  Restaurar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {aviso ? <Toast tone="info" message={aviso} onClose={() => setAviso(null)} /> : null}
    </Card>
  );
}
