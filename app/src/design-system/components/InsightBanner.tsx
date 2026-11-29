"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Icon } from "./Icon";

export interface InsightBannerProps {
  /** Número curto num chip acid, ex.: "+32%". */
  badge?: string;
  children: React.ReactNode;
  /** Pergunta sugerida, num botão secondary sm com seta. */
  action?: string;
  onAction?: () => void;
  dismissible?: boolean;
  onDismiss?: () => void;
  className?: string;
}

export function InsightBanner({ badge, children, action, onAction, dismissible, onDismiss, className }: InsightBannerProps) {
  const [visivel, setVisivel] = useState(true);
  if (!visivel) return null;
  return (
    <div className={cn("cs-insight", className)} role="status">
      {badge ? <Chip tone="acid">{badge}</Chip> : null}
      <span className="cs-insight-text">{children}</span>
      {action ? (
        <Button variant="secondary" size="sm" iconRight onClick={onAction}>
          {action}
        </Button>
      ) : null}
      {dismissible !== false ? (
        <button
          type="button"
          className="cs-insight-x"
          aria-label="Dismiss"
          onClick={() => {
            setVisivel(false);
            onDismiss?.();
          }}
        >
          <Icon name="close" size="sm" />
        </button>
      ) : null}
    </div>
  );
}
