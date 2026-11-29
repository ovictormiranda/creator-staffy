import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
  actionVariant?: "primary" | "secondary" | "accent";
  actionIcon?: IconName;
  className?: string;
}

export function EmptyState({ icon, title, text, action, onAction, actionVariant, actionIcon, className }: EmptyStateProps) {
  return (
    <div className={cn("cs-empty", className)}>
      <span className="cs-empty-icon">
        <Icon name={icon || "spark"} />
      </span>
      <h3 className="cs-empty-title">{title}</h3>
      {text ? <p className="cs-empty-text">{text}</p> : null}
      {action ? (
        <Button variant={actionVariant || "primary"} size="auto" onClick={onAction} icon={actionIcon}>
          {action}
        </Button>
      ) : null}
    </div>
  );
}
