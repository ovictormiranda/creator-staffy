import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Nome acessível, ex.: "Avisos". */
  label: string;
  /** Contador de novidades; 0 ou ausente esconde; acima de 99 mostra "99+". */
  count?: number;
  /** auto = 48 px abaixo de 1200 px, 40 px acima; lg = 48; md = 40 (padrão). */
  size?: "auto" | "lg" | "md";
  variant?: "default" | "ghost";
}

export function IconButton({ icon, label, count, size, variant, className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label + (count ? `, ${count} novas` : "")}
      title={label}
      {...rest}
      className={cn(
        "cs-iconbtn",
        size && size !== "md" && `cs-iconbtn-${size}`,
        variant === "ghost" && "cs-iconbtn-ghost",
        className,
      )}
    >
      <Icon name={icon} size={size === "lg" || size === "auto" ? undefined : "sm"} />
      {count ? (
        <span className="cs-count" aria-hidden>
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}
