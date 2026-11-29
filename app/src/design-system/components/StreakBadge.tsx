import { cn } from "@/lib/cn";
import { Card } from "./Card";
import { Icon } from "./Icon";

export interface StreakBadgeProps {
  days: number;
  /** 14 booleanos, do mais antigo ao de hoje. */
  history: boolean[];
  /** Dia de hoje como data de calendário "AAAA-MM-DD" (ou Date). Obrigatório: o mesmo valor no
   *  servidor e no iPad evita erro de hidratação e dia da semana trocado pelo fuso. */
  today: string | Date;
  label?: string;
  className?: string;
}

const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const UM_DIA = 86400000;

/** Meia-noite UTC do dia de calendário: as contas e os rótulos não dependem do fuso de quem renderiza. */
function diaDeCalendario(hoje: string | Date): number {
  const so = typeof hoje === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(hoje) : null;
  if (so) return Date.UTC(+so[1], +so[2] - 1, +so[3]);
  const d = new Date(hoje);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const rotuloData = (d: Date) => `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;

export function StreakBadge({ days, history = [], today, label, className }: StreakBadgeProps) {
  const fim = diaDeCalendario(today);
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
          const d = new Date(fim - (history.length - 1 - k) * UM_DIA);
          const hoje = k === history.length - 1;
          return (
            <div key={k} className="cs-streak-day" role="listitem" aria-label={rotuloData(d) + (postou ? ": postou" : ": não postou")}>
              <span className="cs-streak-dot" data-on={postou ? "true" : undefined} data-today={hoje ? "true" : undefined}>
                {postou ? <Icon name="check" /> : null}
              </span>
              {DIAS[d.getUTCDay()]}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
