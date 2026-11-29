import { cn } from "@/lib/cn";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Icon, type IconName } from "./Icon";

export interface AchievementCardProps {
  title: string;
  description?: string;
  unlocked?: boolean;
  date?: string;
  progress?: { value: number; max: number };
  icon?: IconName;
  className?: string;
}

export function AchievementCard({ title, description, unlocked, date, progress, icon, className }: AchievementCardProps) {
  const aberta = !!unlocked;
  return (
    <Card className={cn("cs-ach", className)} data-unlocked={aberta ? "true" : "false"}>
      <span className="cs-ach-icon">
        <Icon name={aberta ? icon || "trophy" : "lock"} />
      </span>
      <div className="cs-ach-body">
        <h3 className="cs-ach-title">{title}</h3>
        {description ? <p className="cs-ach-text">{description}</p> : null}
        <div className="cs-ach-foot">
          {aberta ? <Chip tone="success">Desbloqueada</Chip> : <Chip tone="outline" icon="lock">Bloqueada</Chip>}
          {aberta && date ? <span>{`em ${date}`}</span> : null}
          {!aberta && progress ? (
            <span className="cs-ach-bar" role="progressbar" aria-valuenow={progress.value} aria-valuemax={progress.max} aria-label="Progresso da conquista">
              <i style={{ width: `${Math.min(100, (progress.value / progress.max) * 100)}%` }} />
            </span>
          ) : null}
          {!aberta && progress ? <span>{`${progress.value} de ${progress.max}`}</span> : null}
        </div>
      </div>
    </Card>
  );
}
