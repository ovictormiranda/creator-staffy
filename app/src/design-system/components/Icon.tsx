import { cn } from "@/lib/cn";
import { ICONS, type IconName } from "./icons";

export type { IconName };

export interface IconProps {
  name: IconName;
  size?: "md" | "sm";
  /** Nome acessível; omita em ícones decorativos. */
  label?: string;
  className?: string;
}

function IconBase({ name, size, label, className }: IconProps) {
  return (
    <svg
      className={cn("cs-icon", size === "sm" && "cs-icon-sm", className)}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <path d={ICONS[name] ?? ICONS.spark} />
    </svg>
  );
}

export const Icon = Object.assign(IconBase, { names: Object.keys(ICONS) as IconName[] });
