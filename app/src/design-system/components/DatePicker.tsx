"use client";

import { useId } from "react";
import { FieldShell, type FieldBase } from "./FieldShell";
import { Icon } from "./Icon";

export interface DatePickerProps extends FieldBase, React.InputHTMLAttributes<HTMLInputElement> {
  /** aaaa-mm-dd */
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
}

export function DatePicker({ label, help, error, className, optional, id: idProp, ...rest }: DatePickerProps) {
  const gerado = useId();
  const id = idProp || gerado;
  return (
    <FieldShell id={id} label={label} help={help} error={error} optional={optional} className={className}>
      <div className="cs-control" data-invalid={error ? "true" : undefined} data-disabled={rest.disabled ? "true" : undefined}>
        <input id={id} type="date" aria-invalid={error ? true : undefined} {...rest} />
        <Icon name="calendar" />
      </div>
    </FieldShell>
  );
}
