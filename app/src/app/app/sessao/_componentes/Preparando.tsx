"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/design-system";

interface Props {
  compromissoId: string | null;
  inicio: string | null;
  produtoId: string;
  produtoNome: string;
}
type Estado = { t: "abrindo" } | { t: "montando" } | { t: "ja_montando" } | { t: "falhou" } | { t: "erro"; mensagem: string };

const post = (url: string, corpo: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });

/** Abre a preparação de uma gravação; se o produto não tem roteiro, monta (parecido, IA ou banco) e abre. */
export function Preparando({ compromissoId, inicio, produtoId, produtoNome }: Props) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({ t: "abrindo" });
  const comecou = useRef(false);

  async function abrir(): Promise<"sem_roteiro" | "ok"> {
    const r = await post("/api/sessao/criar", { compromissoId: compromissoId ?? undefined, inicioOriginal: inicio ?? undefined, produtoId });
    if (r.status === 200) {
      router.replace(`/app/sessao/${((await r.json()) as { id: string }).id}`);
      return "ok";
    }
    if (r.status === 409) return "sem_roteiro";
    throw new Error("abrir");
  }

  async function comIa() {
    setEstado({ t: "montando" });
    try {
      const r = await post("/api/ia/roteiro", { produtoId });
      // 09: a curadoria da IA já está sendo montada em segundo plano (produto novo); o aviso chega quando ficar pronta
      if (r.status === 409) return setEstado({ t: "ja_montando" });
      if (!r.ok) return setEstado({ t: "falhou" });
      await abrir();
    } catch {
      setEstado({ t: "falhou" });
    }
  }

  async function doBanco() {
    setEstado({ t: "abrindo" });
    try {
      const r = await post("/api/roteiro/montar", { produtoId, de: "banco" });
      if (r.status === 409) return setEstado({ t: "erro", mensagem: "Ainda não há banco de ganchos para este nicho." });
      if (!r.ok) throw new Error();
      await abrir();
    } catch {
      setEstado({ t: "erro", mensagem: "Não consegui abrir a curadoria agora." });
    }
  }

  async function comecar() {
    setEstado({ t: "abrindo" });
    try {
      if ((await abrir()) === "ok") return;
      const parecido = await post("/api/roteiro/montar", { produtoId, de: "parecido" });
      if (parecido.ok) {
        await abrir();
        return;
      }
      await comIa();
    } catch {
      setEstado({ t: "erro", mensagem: "Não consegui abrir a curadoria agora." });
    }
  }

  useEffect(() => {
    if (comecou.current) return;
    comecou.current = true;
    void comecar();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, []);

  return (
    <section className="prep-espera" aria-live="polite">
      {estado.t === "abrindo" ? <p className="body">Abrindo a curadoria de {produtoNome}…</p> : null}
      {estado.t === "montando" ? (
        <>
          <p className="h3">Montando o roteiro de {produtoNome}…</p>
          <p className="body">Aguarde um momento enquanto o seu Staffy monta um roteiro do zero pra você.</p>
          <p className="body">São ganchos, módulos e CTAs novos. Leva até um minuto.</p>
        </>
      ) : null}
      {estado.t === "ja_montando" ? <p className="body">Seu Staffy já está montando a curadoria de {produtoNome}. Você recebe um aviso quando ficar pronta.</p> : null}
      {estado.t === "falhou" ? (
        <>
          <p className="h3">Não consegui criar com a IA agora.</p>
          <p className="body">Você pode montar com o banco de ganchos do nicho e ajustar depois, ou tentar de novo.</p>
          <div className="prep-plano-botoes">
            <Button size="auto" variant="primary" onClick={doBanco}>
              Montar com o banco do nicho
            </Button>
            <Button size="auto" onClick={comIa}>
              Tentar de novo
            </Button>
          </div>
        </>
      ) : null}
      {estado.t === "erro" ? (
        <>
          <p className="body">{estado.mensagem}</p>
          <Button size="auto" onClick={comecar}>
            Tentar de novo
          </Button>
        </>
      ) : null}
    </section>
  );
}
