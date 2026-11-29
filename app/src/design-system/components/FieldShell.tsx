import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

/** Props comuns aos campos de formulário. */
export interface FieldBase {
  label?: string;
  help?: string;
  error?: string;
  optional?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
}

interface FieldShellProps extends FieldBase {
  id: string;
  counter?: React.ReactNode;
  children: React.ReactNode;
}

/** Moldura interna (rótulo, controle, ajuda/erro). Não é exportada pelo índice. */
export function FieldShell({ id, label, optional, help, error, counter, className, children }: FieldShellProps) {
  return (
    <div className={cn("cs-field", className)}>
      {label ? (
        <label className="cs-field-label" htmlFor={id}>
          {label}
          {optional ? <em> (opcional)</em> : null}
        </label>
      ) : null}
      {children}
      {error || help || counter ? (
        <div className="cs-field-help" id={`${id}-help`}>
          {error ? (
            <span className="cs-field-error">
              <Icon name="alert" size="sm" />
              {error}
            </span>
          ) : (
            <span>{help || ""}</span>
          )}
          {counter || null}
        </div>
      ) : null}
    </div>
  );
}
