import { cn } from "@/lib/cn";

export interface StepBadgeProps {
  n: number | string;
  /** neutral = próximo / genérico; acid = ativo ou feito. Padrão "neutral". */
  tone?: "neutral" | "acid";
  size?: "md" | "lg";
  label?: string;
  className?: string;
}

export function StepBadge({ n, tone = "neutral", size, label, className }: StepBadgeProps) {
  return (
    <span
      className={cn("cs-step", `cs-step-${tone}`, size === "lg" && "cs-step-lg", className)}
      aria-label={label ?? `Step ${n}`}
    >
      {n}
    </span>
  );
}
