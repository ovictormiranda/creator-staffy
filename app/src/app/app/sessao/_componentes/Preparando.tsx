"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/design-system";
import type { EscolhaFormato } from "@/lib/curadoria/formatos";
import { SeletorFormato } from "../../_componentes/SeletorFormato";

interface Props {
  compromissoId: string | null;
  inicio: string | null;
  produtoId: string;
  produtoNome: string;
  /** 24: ciclo novo de um produto que já tem curadoria: as curadorias anteriores para escolher (mais nova primeiro). */
  anteriores?: { id: string; dia: string }[];
  /** 28: para o seletor de formato dos ganchos novos */
  nicho?: string;
  cores?: string[];
}
type Estado = { t: "escolher" } | { t: "abrindo" } | { t: "montando" } | { t: "ja_montando" } | { t: "falhou" } | { t: "erro"; mensagem: string };

const post = (url: string, corpo: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });

/** Abre a preparação de uma gravação; se o produto não tem roteiro, monta (parecido, IA ou banco) e abre. */
export function Preparando({ compromissoId, inicio, produtoId, produtoNome, anteriores = [], nicho = "Outro", cores = [] }: Props) {
  const router = useRouter();
  const escolher = anteriores.length > 0;
  const [estado, setEstado] = useState<Estado>(escolher ? { t: "escolher" } : { t: "abrindo" });
  const [novo, setNovo] = useState(false);
  const [formato, setFormato] = useState<EscolhaFormato>({ formato: "livre", coresModo: "parte" });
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

  async function comIa(cicloNovo = novo) {
    setEstado({ t: "montando" });
    try {
      const padrao = formato.formato === "livre" && (!cores.length || formato.coresModo === "parte");
      const r = await post("/api/ia/roteiro", cicloNovo ? { produtoId, novo: true, ...(padrao ? {} : formato) } : { produtoId });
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

  async function anterior(roteiroId: string) {
    setEstado({ t: "abrindo" });
    try {
      const r = await post("/api/roteiro/montar", { produtoId, de: "anterior", roteiroId });
      if (!r.ok) throw new Error();
      await abrir();
    } catch {
      setEstado({ t: "erro", mensagem: "Não consegui abrir a curadoria agora." });
    }
  }

  useEffect(() => {
    if (escolher || comecou.current) return;
    comecou.current = true;
    void comecar();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, []);

  return (
    <section className="prep-espera">
      {estado.t === "escolher" ? (
        <>
          <h1 className="h3">Como vai ser a curadoria desta gravação?</h1>
          <p className="body">O seu Staffy pode montar ganchos novos para {produtoNome}, sem repetir os que você já gravou, ou você usa uma curadoria anterior.</p>
          <div className="prep-plano-botoes">
            <Button size="auto" variant="primary" onClick={() => (setNovo(true), void comIa(true))}>
              Pedir ganchos novos ao Staffy
            </Button>
          </div>
          {/* 30: o formato vale para os ganchos novos; fica logo abaixo do botão, fechado */}
          <SeletorFormato nicho={nicho} cores={cores} valor={formato} aoMudar={setFormato} />
          <div className="prep-plano-botoes">
            {anteriores.map((a) => (
              <Button key={a.id} size="auto" variant="secondary" onClick={() => void anterior(a.id)}>
                {`Usar a curadoria de ${a.dia.slice(8, 10)}/${a.dia.slice(5, 7)}`}
              </Button>
            ))}
          </div>
        </>
      ) : null}
      <div aria-live="polite">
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
            <Button size="auto" onClick={() => void comIa()}>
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
      </div>
    </section>
  );
}
