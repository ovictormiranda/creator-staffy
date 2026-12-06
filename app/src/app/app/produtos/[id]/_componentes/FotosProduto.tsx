"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { reduzirImagem } from "@/lib/produtos/reduzir";

const MAX_FOTOS = 3;

/** 11: aviso das fotos que não subiram no cadastro e "Adicionar foto" (até 3). */
export function FotosProduto({ produtoId, fotos, podeEditar, falharam }: { produtoId: string; fotos: number; podeEditar: boolean; falharam: number }) {
  const router = useRouter();
  const caminho = usePathname();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(false);

  async function enviar(f: File | undefined) {
    if (!f) return;
    setEnviando(true);
    setErro(false);
    try {
      const fd = new FormData();
      fd.set("produtoId", produtoId);
      fd.set("foto", await reduzirImagem(f), "foto.jpg");
      const r = await fetch("/api/produtos/fotos", { method: "POST", body: fd });
      if (!r.ok) throw new Error();
      // tira o ?fotos_falharam do endereço: o aviso some depois que ela manda de novo (e não volta ao recarregar)
      if (falharam > 0) router.replace(caminho);
      router.refresh();
    } catch {
      setErro(true);
    } finally {
      setEnviando(false);
    }
  }

  const aviso = falharam > 0 && fotos < MAX_FOTOS ? (falharam === 1 ? "1 foto não subiu. Você pode mandar de novo aqui." : `${falharam} fotos não subiram. Você pode mandar de novo aqui.`) : null;
  if (!aviso && !(podeEditar && fotos < MAX_FOTOS)) return null;
  return (
    <div className="produto-fotos">
      {aviso ? (
        <p className="body produto-erro" role="status">
          {aviso}
        </p>
      ) : null}
      {podeEditar && fotos < MAX_FOTOS ? (
        <label className="cs-btn cs-btn-secondary cs-btn-auto">
          {enviando ? "Enviando…" : "Adicionar foto"}
          <input type="file" accept="image/*" aria-label="Adicionar foto" disabled={enviando} hidden onChange={(e) => (void enviar(e.target.files?.[0]), (e.target.value = ""))} />
        </label>
      ) : null}
      {erro ? <p className="caption produto-erro">A foto não subiu. Tente de novo.</p> : null}
    </div>
  );
}
