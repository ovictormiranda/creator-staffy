"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Checkbox, Modal, SearchField } from "@/design-system";
import { normalizar } from "@/lib/acervo/regras";
import { planejar } from "@/lib/planejamento/cliente";

interface Props {
  produtos: { id: string; nome: string }[];
  jaEstao: Set<string>;
  aoFechar(): void;
}

/** 21/24: pesquisar e adicionar (quem já está na lista entra de novo como outro ciclo) — tocar no nome adiciona um (com confirmação); marcar vários adiciona de uma vez. */
export function SeletorProdutos({ produtos, jaEstao, aoFechar }: Props) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState<{ id: string; nome: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const visiveis = useMemo(() => {
    const q = normalizar(busca);
    return produtos.filter((p) => !q || normalizar(p.nome).includes(q));
  }, [produtos, busca]);

  async function adicionar(ids: string[]) {
    setEnviando(true);
    setErro("");
    const ok = await planejar({ acao: "adicionar", produtoIds: ids });
    setEnviando(false);
    if (!ok) {
      setErro("Não consegui adicionar. Tente de novo.");
      return;
    }
    router.refresh();
    aoFechar();
  }
  const alternar = (id: string) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  if (confirmar) {
    return (
      <Modal
        open
        variant="sheet"
        title="Adicionar ao planejamento"
        description={`Adicionar “${confirmar.nome}” ao planejamento?`}
        onClose={() => setConfirmar(null)}
        actions={[
          <Button key="nao" variant="ghost" onClick={() => setConfirmar(null)}>
            Cancelar
          </Button>,
          <Button key="sim" disabled={enviando} onClick={() => adicionar([confirmar.id])}>
            Adicionar
          </Button>,
        ]}
      >
        {erro ? <p className="body-sm planej-erro" role="alert">{erro}</p> : null}
      </Modal>
    );
  }

  const n = marcados.length;
  return (
    <Modal
      open
      variant="sheet"
      title="Adicionar ao planejamento"
      onClose={aoFechar}
      actions={[
        <Button key="nao" variant="ghost" onClick={aoFechar}>
          Cancelar
        </Button>,
        <Button key="sim" disabled={n === 0 || enviando} onClick={() => adicionar(produtos.filter((p) => marcados.includes(p.id)).map((p) => p.id))}>
          {n === 0 ? "Marque os produtos" : `Adicionar ${n} ao planejamento`}
        </Button>,
      ]}
    >
      <SearchField placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {visiveis.length === 0 ? <p className="body-sm">Nenhum produto com esse nome.</p> : null}
      <ul className="planej-seletor">
        {visiveis.map((p) => {
          const ja = jaEstao.has(p.id);
          return (
            <li key={p.id}>
              <Checkbox aria-label={`Marcar ${p.nome}`} checked={marcados.includes(p.id)} onChange={() => alternar(p.id)} />
              <button type="button" className="planej-seletor-nome" onClick={() => setConfirmar(p)}>
                {p.nome}
                {ja ? <small className="caption">já está no planejamento</small> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {erro ? <p className="body-sm planej-erro" role="alert">{erro}</p> : null}
    </Modal>
  );
}
