import { cn } from "@/lib/cn";
import { Chip } from "./Chip";
import type { IconName } from "./Icon";
import { Icon } from "./Icon";

export type Source = "ref" | "padrao" | "ia" | "editado" | "comentario";

const ORIGENS: Record<Source, { label: string; icon: IconName | null; title: string }> = {
  ref: { label: "Ref", icon: "play", title: "Veio de um viral de referência" },
  padrao: { label: "Padrão", icon: null, title: "Texto padrão do modelo" },
  ia: { label: "IA", icon: "spark", title: "Gerado pela IA" },
  editado: { label: "Editado", icon: "edit", title: "Editado pela creator" },
  comentario: { label: "Comentário", icon: "message", title: "Veio de um comentário do público" },
};

export interface SourceTagProps {
  source?: Source | string;
  /** Acrescenta o chip acid "Em uso". */
  inUse?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export function SourceTag({ source, inUse, className, children }: SourceTagProps) {
  const chave = (source || "padrao")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  const conhecida = chave in ORIGENS ? (chave as Source) : null;
  const s = ORIGENS[conhecida ?? "padrao"];
  const tag = (
    <span className={cn("cs-src", `cs-src-${conhecida ?? "padrao"}`, className)} title={s.title}>
      {s.icon ? <Icon name={s.icon} size="sm" /> : null}
      {children || s.label}
    </span>
  );
  if (!inUse) return tag;
  return (
    <span className="cs-src-group">
      {tag}
      <Chip tone="acid" dot>
        Em uso
      </Chip>
    </span>
  );
}
