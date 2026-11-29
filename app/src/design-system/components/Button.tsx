import { cn } from "@/lib/cn";
import { Arrow } from "./Arrow";
import { Icon, type IconName } from "./Icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = pílula ink (a ação principal); accent = pílula acid (um destaque por tela); secondary = papel com contorno; ghost = só texto. Padrão "secondary". */
  variant?: "primary" | "accent" | "secondary" | "ghost";
  /** auto = 48 px abaixo de 1200 px e 40 px acima (use nas telas do app); lg = 48; md = 40 (só mouse); sm = 32 (cards densos no desktop). Padrão "md". */
  size?: "auto" | "lg" | "md" | "sm";
  /** Ícone à esquerda. */
  icon?: IconName;
  /** Largura total. */
  block?: boolean;
  /** Seta à direita, para ações de "ir para". */
  iconRight?: boolean;
  children: React.ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  block,
  iconRight,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "cs-btn",
        `cs-btn-${variant}`,
        size !== "md" && `cs-btn-${size}`,
        block && "cs-btn-block",
        className,
      )}
    >
      {icon ? <Icon name={icon} size="sm" /> : null}
      {children}
      {iconRight ? <Arrow dir="right" /> : null}
    </button>
  );
}
