import { cn } from "@/lib/cn";

export interface ActionBarProps {
  className?: string;
  children: React.ReactNode;
}

/** Barra fixa de ações no celular: a decisão principal fica por último. */
export function ActionBar({ className, children }: ActionBarProps) {
  return <div className={cn("cs-actionbar", className)}>{children}</div>;
}
