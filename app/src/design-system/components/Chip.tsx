import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

export interface ChipProps {
  /** acid = "em uso / recomendado"; ink = status; neutral = etiqueta simples; outline = qualificador; success / danger = resultado da revisão (com ✓ / ✗). Padrão "neutral". */
  tone?: "acid" | "ink" | "neutral" | "outline" | "success" | "danger";
  /** Ícone à esquerda; success e danger usam check e close por padrão. */
  icon?: IconName;
  /** Ponto de 6 px na cor do texto. */
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Chip({ tone = "neutral", icon, dot, className, children }: ChipProps) {
  const ic = icon ?? (tone === "success" ? "check" : tone === "danger" ? "close" : null);
  return (
    <span className={cn("cs-chip", `cs-chip-${tone}`, className)}>
      {dot ? <span className="cs-chip-dot" aria-hidden /> : null}
      {ic ? <Icon name={ic} size="sm" /> : null}
      {children}
    </span>
  );
}
