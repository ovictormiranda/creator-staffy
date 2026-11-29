import { cn } from "@/lib/cn";
import { Arrow } from "./Arrow";
import { Card } from "./Card";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  /** Ex.: "18%" ou "0,6 pts". */
  delta?: string;
  trend?: "up" | "down";
  /** Ex.: "vs mês passado". */
  comparison?: string;
  className?: string;
}

export function StatCard({ label, value, delta, trend = "up", comparison, className }: StatCardProps) {
  return (
    <Card className={cn("cs-stat", className)}>
      <span className="cs-stat-label">{label}</span>
      <span className="cs-stat-value">{value}</span>
      {delta != null ? (
        <span className="cs-stat-foot">
          <span className={cn("cs-stat-delta", `cs-stat-${trend}`)}>
            <Arrow dir={trend} />
            {delta}
          </span>
          {comparison || null}
        </span>
      ) : null}
    </Card>
  );
}
