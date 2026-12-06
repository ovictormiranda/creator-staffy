"use client";

import { useEffect, useRef } from "react";
import type { VideoRev } from "@/lib/revisao/regras";

interface Props {
  videos: { id: string; status: VideoRev["status"] }[];
  idx: number;
  aoEscolher(i: number): void;
}

/** Fileira rolável de vídeos (alvos de 44 px) que mantém o atual no meio. */
export function FileiraVideos({ videos, idx, aoEscolher }: Props) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    // rola só a fileira, sem mexer na rolagem da página
    const el = nav.current;
    const atual = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (el && atual) el.scrollLeft = atual.offsetLeft - el.clientWidth / 2 + atual.offsetWidth / 2;
  }, [idx]);
  return (
    <nav ref={nav} className="rev-bolinhas" aria-label="Vídeos da sessão">
      {videos.map((x, i) => (
        <button
          key={x.id}
          type="button"
          aria-current={i === idx ? "true" : undefined}
          aria-label={`Vídeo ${i + 1}${x.status === "aprovado" ? ", aprovado" : x.status === "reprovado" ? ", reprovado" : ""}`}
          className={`rev-bolinha rev-${x.status}`}
          onClick={() => aoEscolher(i)}
        >
          {i + 1}
        </button>
      ))}
    </nav>
  );
}
