"use client";

import { useId } from "react";
import { FieldShell, type FieldBase } from "./FieldShell";
import { Icon, type IconName } from "./Icon";

export interface TextFieldProps extends FieldBase, Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  icon?: IconName;
}

export function TextField({ label, help, error, icon, className, optional, id: idProp, ...rest }: TextFieldProps) {
  const gerado = useId();
  const id = idProp || gerado;
  return (
    <FieldShell id={id} label={label} help={help} error={error} optional={optional} className={className}>
      <div className="cs-control" data-invalid={error ? "true" : undefined} data-disabled={rest.disabled ? "true" : undefined}>
        {icon ? <Icon name={icon} /> : null}
        <input
          id={id}
          type="text"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || help ? `${id}-help` : undefined}
          {...rest}
        />
      </div>
    </FieldShell>
  );
}
