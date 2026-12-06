"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Checkbox, Select, TextArea, TextField } from "@/design-system";

const OPCOES = [
  ["cortes", "Cortar pausas, erros e repetições", true],
  ["audio", "Melhorar o áudio (volume e ruído)", true],
  ["textos", "Headline, legenda e 5 hashtags", true],
  ["curto", "Também tirar 1–2 cortes curtos sem fala", false],
] as const;
type Chave = (typeof OPCOES)[number][0];

/** Vídeo gravado fora do roteiro: o que fazer com ele, e depois o mesmo envio do bruto. */
export function FormAvulso({ produtos }: { produtos: { id: string; nome: string }[] }) {
  const router = useRouter();
  const [produtoId, setProdutoId] = useState("");
  const [nome, setNome] = useState("");
  const [oQue, setOQue] = useState<Record<Chave, boolean>>(() => Object.fromEntries(OPCOES.map(([k, , v]) => [k, v])) as Record<Chave, boolean>);
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);

  async function criar() {
    const limpo = nome.trim().replace(/\s+/g, " ");
    if (!produtoId && limpo.length < 3) return setErro("Digite o nome do produto.");
    setErro("");
    setCriando(true);
    const corpo = { ...(produtoId ? { produtoId } : { nome: limpo }), pedido: { o_que: oQue, obs: obs.trim() } };
    try {
      const r = await fetch("/api/sessao/avulso", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
      if (!r.ok) throw new Error();
      router.push(`/app/sessao/${((await r.json()) as { id: string }).id}`);
    } catch {
      setErro("Não consegui criar agora. Confira a internet e tente de novo.");
      setCriando(false);
    }
  }

  return (
    <form
      className="ficha avulso"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void criar();
      }}
    >
      <Select
        label="Produto"
        value={produtoId}
        onChange={(e) => setProdutoId(e.target.value)}
        options={[{ value: "", label: "Sem produto / outro" }, ...produtos.map((p) => ({ value: p.id, label: p.nome }))]}
      />
      {produtoId ? null : <TextField label="Nome do produto" placeholder="Ex.: Biquíni listrado" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />}
      <fieldset className="avulso-oque">
        <legend className="label">O que fazer</legend>
        {OPCOES.filter(([k]) => k !== "curto").map(([k, rotulo]) => (
          <Checkbox key={k} label={rotulo} checked={oQue[k]} onChange={(e) => setOQue((x) => ({ ...x, [k]: e.target.checked }))} />
        ))}
      </fieldset>
      <TextArea label="Observações" optional rows={3} maxLength={500} placeholder="Ex.: deixar mais dinâmico, tirar o começo, usar como resposta a comentário" value={obs} onChange={(e) => setObs(e.target.value)} />
      {erro ? (
        <p className="prep-aviso" role="alert">
          {erro}
        </p>
      ) : null}
      <Button variant="accent" size="auto" type="submit" disabled={criando}>
        Criar e escolher o vídeo
      </Button>
    </form>
  );
}
