"use client";

import { Icon } from "@/design-system";
import type { VideoRev } from "@/lib/revisao/regras";

interface Props {
  videos: { id: string; status: VideoRev["status"]; postadoEm?: string | null }[];
  idx: number;
  aoEscolher(i: number): void;
}

const postado = (x: Props["videos"][number]) => x.status === "aprovado" && !!x.postadoEm;
const estado = (x: Props["videos"][number]) =>
  postado(x) ? ", postado" : x.status === "aprovado" ? ", aprovado, falta postar" : x.status === "reprovado" ? ", reprovado" : "";

/** 19: todas as bolinhas à vista (quebram linha), alvos de 44 px; lilás = falta postar, verde com ✓ = postado. */
export function FileiraVideos({ videos, idx, aoEscolher }: Props) {
  return (
    <nav className="rev-bolinhas rev-bolinhas-grade" aria-label="Vídeos da sessão">
      {videos.map((x, i) => (
        <button
          key={x.id}
          type="button"
          aria-current={i === idx ? "true" : undefined}
          aria-label={`Vídeo ${i + 1}${estado(x)}`}
          className={`rev-bolinha ${postado(x) ? "rev-postado" : `rev-${x.status}`}`}
          onClick={() => aoEscolher(i)}
        >
          {i + 1}
          {postado(x) ? <Icon name="check" size="sm" className="rev-bolinha-ok" /> : null}
        </button>
      ))}
    </nav>
  );
}
