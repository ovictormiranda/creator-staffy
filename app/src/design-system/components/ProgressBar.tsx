import { cn } from "@/lib/cn";

export interface ProgressBarProps {
  label: string;
  value: number;
  /** Padrão 100. */
  max?: number;
  /** Texto à direita; padrão é o percentual arredondado. */
  display?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function ProgressBar({ label, value, max, display, icon, className }: ProgressBarProps) {
  const teto = max || 100;
  const pct = Math.max(0, Math.min(100, (value / teto) * 100));
  return (
    <div
      className={cn("cs-bar", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={teto}
      aria-valuenow={value}
      aria-label={label}
    >
      <span className="cs-bar-label">
        {icon || null}
        {label}
      </span>
      <span className="cs-bar-track">
        <span className="cs-bar-fill" style={{ width: `${pct}%`, display: "block" }} />
      </span>
      <span className="cs-bar-value">{display != null ? display : `${Math.round(pct)}%`}</span>
    </div>
  );
}
