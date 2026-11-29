"use client";

import { useId } from "react";
import { FieldShell, type FieldBase } from "./FieldShell";
import { Icon } from "./Icon";

type Opcao = string | { value: string; label: string };

export interface SelectProps extends FieldBase, React.SelectHTMLAttributes<HTMLSelectElement> {
  options: Opcao[];
  placeholder?: string;
}

export function Select({ label, help, error, className, optional, id: idProp, options, placeholder, ...rest }: SelectProps) {
  const gerado = useId();
  const id = idProp || gerado;
  return (
    <FieldShell id={id} label={label} help={help} error={error} optional={optional} className={className}>
      <div className="cs-control" data-invalid={error ? "true" : undefined} data-disabled={rest.disabled ? "true" : undefined}>
        <select id={id} aria-invalid={error ? true : undefined} {...rest}>
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {(options || []).map((o) => {
            const v = typeof o === "string" ? o : o.value;
            return (
              <option key={v} value={v}>
                {typeof o === "string" ? o : o.label || v}
              </option>
            );
          })}
        </select>
        <Icon name="chevronDown" />
      </div>
    </FieldShell>
  );
}
