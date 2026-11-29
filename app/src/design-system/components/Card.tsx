import { createElement } from "react";
import { cn } from "@/lib/cn";

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  /** paper (padrão) sobre ground; ink para o único painel escuro de destaque; acid para um número de destaque. */
  tone?: "paper" | "ink" | "acid";
  /** radius-xl e padding space-6. */
  hero?: boolean;
  as?: string;
  children: React.ReactNode;
}

function CardBase({ tone = "paper", hero, as, className, children, ...rest }: CardProps) {
  return createElement(
    as ?? "div",
    {
      ...rest,
      className: cn("cs-card", tone !== "paper" && `cs-card-${tone}`, hero && "cs-card-hero", className),
    },
    children,
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h3 className="cs-card-title">{children}</h3>;
}

function Text({ children }: { children: React.ReactNode }) {
  return <p className="cs-card-text">{children}</p>;
}

export const Card = Object.assign(CardBase, { Title, Text });
