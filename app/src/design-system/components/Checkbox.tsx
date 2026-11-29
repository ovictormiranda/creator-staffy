import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: React.ReactNode;
  help?: string;
  /** lg = caixa de 32 px, para listas usadas à distância de um braço. */
  size?: "md" | "lg";
}

export function Checkbox({ label, help, className, size, ...rest }: CheckboxProps) {
  return (
    <label
      className={cn("cs-check", size === "lg" && "cs-check-lg", className)}
      data-disabled={rest.disabled ? "true" : undefined}
    >
      <input type="checkbox" {...rest} />
      <span className="cs-check-box" aria-hidden>
        <Icon name="check" />
      </span>
      {label != null ? (
        <span className="cs-check-text">
          {label}
          {help ? <small>{help}</small> : null}
        </span>
      ) : null}
    </label>
  );
}
