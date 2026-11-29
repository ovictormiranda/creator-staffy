import { cn } from "@/lib/cn";

export interface GoalRingProps {
  value: number;
  max: number;
  label?: string;
  hint?: string;
  size?: number;
  stroke?: number;
  surface?: "paper" | "panel";
  unit?: string;
  className?: string;
}

export function GoalRing({ value, max, label, hint, size, stroke, surface, unit, className }: GoalRingProps) {
  const lado = size || 160;
  const traco = stroke || 14;
  const raio = (lado - traco) / 2;
  const circ = 2 * Math.PI * raio;
  const f = Math.max(0, Math.min(1, (value || 0) / (max || 1)));
  return (
    <div className={cn("cs-ring", surface === "panel" && "cs-ring-panel", className)} role="img" aria-label={`${value || 0} de ${max} ${unit || ""}`}>
      <div className="cs-ring-svg" style={{ width: `${lado}px`, height: `${lado}px` }}>
        <svg width={lado} height={lado} viewBox={`0 0 ${lado} ${lado}`} aria-hidden>
          <circle className="cs-ring-track" cx={lado / 2} cy={lado / 2} r={raio} fill="none" strokeWidth={traco} />
          <circle className="cs-ring-bar" cx={lado / 2} cy={lado / 2} r={raio} fill="none" strokeWidth={traco} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - f)} />
        </svg>
        <div className="cs-ring-center">
          <span className="cs-ring-value">{value}</span>
          <span className="cs-ring-of">{`de ${max}`}</span>
        </div>
      </div>
      {label ? (
        <div className="cs-ring-label">
          <b>{label}</b>
          {hint ? <span>{hint}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
