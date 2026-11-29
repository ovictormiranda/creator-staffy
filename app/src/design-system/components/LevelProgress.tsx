import { cn } from "@/lib/cn";
import { Card } from "./Card";
import { StepBadge } from "./StepBadge";

export interface LevelProgressProps {
  level: number;
  title: string;
  current: number;
  target: number;
  unit?: string;
  remainingLabel?: string;
  className?: string;
}

export function LevelProgress({ level, title, current, target, unit, remainingLabel, className }: LevelProgressProps) {
  const f = Math.max(0, Math.min(1, (current || 0) / (target || 1)));
  return (
    <Card className={cn("cs-level", className)}>
      <div className="cs-level-head">
        <StepBadge n={level} size="lg" label={`Nível ${level}`} />
        <div className="cs-level-titles">
          <span>{`Nível ${level}`}</span>
          <b>{title}</b>
        </div>
        <span className="cs-level-count">{`${current}/${target}`}</span>
      </div>
      <div className="cs-level-track" role="progressbar" aria-valuenow={current} aria-valuemin={0} aria-valuemax={target} aria-label={`Progresso até o nível ${level + 1}`}>
        <span className="cs-level-fill" style={{ width: `${f * 100}%` }} />
      </div>
      <span className="cs-level-left">
        {remainingLabel || `Faltam ${Math.max(0, target - current)} ${unit || "vídeos aprovados"} para o nível ${level + 1}`}
      </span>
    </Card>
  );
}
