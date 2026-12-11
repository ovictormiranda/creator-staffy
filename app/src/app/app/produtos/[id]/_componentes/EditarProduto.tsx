"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Modal, Select, TextField } from "@/design-system";
import { NICHOS, temTamanhos } from "@/lib/preparacao/produtos";
import { CampoCores } from "../../../_componentes/CampoCores";
import { postar } from "./acoes";

/** Folha para trocar o nome e o nicho do produto. */
export function EditarProduto({
  produto,
  aberto,
  aoFechar,
}: {
  produto: { id: string; nome: string; nicho: string; cores?: string[] };
  aberto: boolean;
  aoFechar: () => void;
}) {
  const router = useRouter();
  const [nome, setNome] = useState(produto.nome);
  const [nicho, setNicho] = useState(produto.nicho || "Moda");
  const [cores, setCores] = useState<string[]>(produto.cores ?? []);
  const [salvando, setSalvando] = useState(false);
  const roupa = temTamanhos(nicho);
  // 28: cores só vão quando mudaram (fora de roupa, trocar o nicho limpa)
  const coresAntes = (produto.cores ?? []).join("|");
  const coresAgora = roupa ? cores : [];
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    setSalvando(true);
    setErro(null);
    try {
      const r = await postar("/api/produtos/editar", {
        produtoId: produto.id,
        nome,
        nicho,
        ...(coresAgora.join("|") !== coresAntes ? { cores: coresAgora } : {}),
      });
      if (!r.ok)
        return setErro(
          r.status === 400
            ? "Use um nome com pelo menos 3 letras."
            : "Não deu para salvar agora.",
        );
      router.refresh();
      aoFechar();
    } catch {
      setErro("Não deu para salvar agora.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={aberto}
      title="Editar produto"
      onClose={aoFechar}
      actions={[
        <Button key="c" size="auto" onClick={aoFechar}>
          Cancelar
        </Button>,
        <Button
          key="s"
          size="auto"
          variant="primary"
          disabled={salvando}
          onClick={salvar}
        >
          Salvar
        </Button>,
      ]}
    >
      <TextField
        label="Nome"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        error={erro ?? undefined}
      />
      <Select
        label="Nicho"
        value={nicho}
        onChange={(e) => setNicho(e.target.value)}
        options={[...NICHOS]}
      />
      {roupa ? <CampoCores cores={cores} aoMudar={setCores} /> : null}
    </Modal>
  );
}
