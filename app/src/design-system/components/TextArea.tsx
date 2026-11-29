"use client";

import { useId, useState } from "react";
import { FieldShell, type FieldBase } from "./FieldShell";

export interface TextAreaProps extends FieldBase, React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Mostra o contador "n/max"; passar do limite vira erro, o texto não é cortado. */
  maxLength?: number;
  rows?: number;
}

export function TextArea({
  label, help, error, className, optional, id: idProp, maxLength, value, defaultValue, onChange, rows, ...rest
}: TextAreaProps) {
  const gerado = useId();
  const id = idProp || gerado;
  const [interno, setInterno] = useState(String(defaultValue || ""));
  const atual = value != null ? String(value) : interno;
  const passou = maxLength && atual.length > maxLength;
  const erro = error || (passou ? `Passou do limite de ${maxLength} caracteres` : undefined);
  return (
    <FieldShell
      id={id}
      label={label}
      help={help}
      error={erro}
      optional={optional}
      className={className}
      counter={maxLength ? <span aria-live="polite">{`${atual.length}/${maxLength}`}</span> : null}
    >
      <div className="cs-control cs-control-area" data-invalid={erro ? "true" : undefined} data-disabled={rest.disabled ? "true" : undefined}>
        <textarea
          id={id}
          rows={rows || 4}
          value={atual}
          aria-invalid={erro ? true : undefined}
          aria-describedby={`${id}-help`}
          onChange={(e) => {
            setInterno(e.target.value);
            onChange?.(e);
          }}
          {...rest}
        />
      </div>
    </FieldShell>
  );
}
