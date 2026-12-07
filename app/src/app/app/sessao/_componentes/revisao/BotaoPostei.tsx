"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import { postar } from "@/lib/revisao/cliente";
import { dataDoPost, diaDoPost } from "@/lib/revisao/regras";
import { Postei } from "../../../_componentes/Postei";

interface Props {
  video: { id: string; status: "pendente" | "aprovado" | "reprovado"; postadoEm?: string | null };
  aoMudar(postadoEm: string | null): void;
  aoAviso(texto: string): void;
}

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** 19: no fim da revisão, "Marquei que postei" (só depois de aprovado) com a data; postado → trocar a data ou desmarcar. */
export function BotaoPostei({ video, aoMudar, aoAviso }: Props) {
  const [aberto, setAberto] = useState(false);
  const hoje = diaDoPost(new Date().toISOString());
  const dia = video.postadoEm ? diaDoPost(video.postadoEm) : null;
  const aprovado = video.status === "aprovado";

  async function marcar(novo: string | null) {
    setAberto(false);
    const antes = video.postadoEm ?? null;
    aoMudar(novo ? dataDoPost(novo) : null);
    try {
      const r = await postar([video.id], novo);
      // o servidor não mudou nada (papel, status): volta como estava
      if (r && typeof r === "object" && "mudaram" in r && r.mudaram === 0) throw new Error("nada mudou");
    } catch {
      aoMudar(antes);
      aoAviso("Não consegui marcar. Tente de novo.");
    }
  }

  return (
    <div className="rev-postei">
      <Button size="auto" variant={dia ? "secondary" : "primary"} block disabled={!aprovado && !dia} onClick={() => setAberto(true)}>
        {dia ? `Postado em ${ddmm(dia)}` : "Marquei que postei"}
      </Button>
      {!aprovado && !dia ? <p className="caption">Aprove o vídeo para marcar como postado.</p> : null}
      {aberto ? (
        <Postei
          aberto
          dia={dia}
          hoje={hoje}
          quantos={1}
          aoConfirmar={(d) => void marcar(d)}
          aoDesmarcar={() => void marcar(null)}
          aoFechar={() => setAberto(false)}
        />
      ) : null}
    </div>
  );
}
