import { cn } from "@/lib/cn";
import { Card } from "./Card";
import { Icon } from "./Icon";

export interface StreakBadgeProps {
  days: number;
  /** 14 booleanos, do mais antigo ao de hoje. */
  history: boolean[];
  /** Data de referência; sem ela, usa agora (passe sempre nas telas renderizadas no servidor). */
  today?: string | Date;
  label?: string;
  className?: string;
}

const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];

export function StreakBadge({ days, history = [], today, label, className }: StreakBadgeProps) {
  const fim = today ? new Date(today) : new Date();
  return (
    <Card className={cn("cs-streak", className)}>
      <div className="cs-streak-head">
        <span className="cs-streak-icon">
          <Icon name="flame" />
        </span>
        <div>
          <div className="cs-streak-days">{days + (days === 1 ? " dia" : " dias")}</div>
          <div className="cs-streak-sub">{label || "seguidos postando"}</div>
        </div>
      </div>
      <div className="cs-streak-cal" role="list" aria-label={`Últimos ${history.length} dias`}>
        {history.map((postou, k) => {
          const d = new Date(fim.getTime() - (history.length - 1 - k) * 86400000);
          const hoje = k === history.length - 1;
          return (
            <div key={k} className="cs-streak-day" role="listitem" aria-label={d.toLocaleDateString("pt-BR") + (postou ? ": postou" : ": não postou")}>
              <span className="cs-streak-dot" data-on={postou ? "true" : undefined} data-today={hoje ? "true" : undefined}>
                {postou ? <Icon name="check" /> : null}
              </span>
              {DIAS[d.getDay()]}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
