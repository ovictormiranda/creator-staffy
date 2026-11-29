import { cn } from "@/lib/cn";

export interface SwitchProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: React.ReactNode;
  help?: string;
}

export function Switch({ label, help, className, ...rest }: SwitchProps) {
  return (
    <label className={cn("cs-switch", className)} data-disabled={rest.disabled ? "true" : undefined}>
      <span className="cs-check-text">
        {label}
        {help ? <small>{help}</small> : null}
      </span>
      <input type="checkbox" role="switch" {...rest} />
      <span className="cs-switch-track" aria-hidden />
    </label>
  );
}
