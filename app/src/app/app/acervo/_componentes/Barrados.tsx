"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import type { VideoA } from "@/lib/acervo/tipos";

async function chamar(acao: string, corpo: object): Promise<boolean> {
  const r = await fetch(`/api/operador/${acao}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }).catch(() => null);
  return !!r?.ok;
}

/** 08b, só operador: vídeos que não passaram nas conferências — assistir com o motivo, liberar para ela ou descartar. */
export function Barrados({ videos, aoLiberado, aoDescartado }: { videos: VideoA[]; aoLiberado(id: string): void; aoDescartado(id: string): void }) {
  const [erro, setErro] = useState("");
  if (!videos.length) return null;
  async function agir(acao: "liberar" | "descartar", v: VideoA) {
    setErro("");
    if (await chamar(acao, { videoId: v.id })) (acao === "liberar" ? aoLiberado : aoDescartado)(v.id);
    else setErro("Não consegui agora. Tente de novo.");
  }
  return (
    <div className="acv-barrados">
      <b className="body-sm">Barrados</b>
      <ul className="acv-lista">
        {videos.map((v) => (
          <li key={v.id} className="acv-barrado">
            <video controls preload="none" playsInline src={`/api/media/video/${v.id}`} poster={v.temCapa ? `/api/media/capa/${v.id}` : undefined} />
            <span className="caption">{`Vídeo ${v.n} · ${v.motivo ?? "barrado"}`}</span>
            <div className="acv-acoes">
              <Button size="sm" variant="primary" aria-label={`Liberar o vídeo ${v.n}`} onClick={() => void agir("liberar", v)}>
                Liberar
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Descartar o vídeo ${v.n}`} onClick={() => void agir("descartar", v)}>
                Descartar
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {erro ? (
        <p className="prep-aviso" role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

export { chamar as chamarOperador };
