import { cn } from "@/lib/cn";
import { Card } from "./Card";

export interface ScoreboardProps {
  items: Array<{ label: string; value: React.ReactNode; hint?: string }>;
  /** Índice do único item acid; padrão 0. */
  highlight?: number;
  className?: string;
}

export function Scoreboard({ items = [], highlight, className }: ScoreboardProps) {
  const destaque = highlight != null ? highlight : 0;
  return (
    <div className={cn("cs-score", className)}>
      {items.map((item, k) => (
        <Card key={k} tone={k === destaque ? "acid" : "paper"} className={cn("cs-score-item", k === destaque && "is-hl")}>
          <span className="cs-score-label">{item.label}</span>
          <span className="cs-score-value">{item.value}</span>
          {item.hint ? <span className="cs-score-hint">{item.hint}</span> : null}
        </Card>
      ))}
    </div>
  );
}
