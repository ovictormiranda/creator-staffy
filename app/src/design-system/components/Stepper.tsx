"use client";

import { useId, useState } from "react";
import { FieldShell, type FieldBase } from "./FieldShell";
import { Icon } from "./Icon";

export interface StepperProps extends FieldBase {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  onChange?: (v: number) => void;
}

export function Stepper({ label, help, error, optional, className, disabled, value, defaultValue, min = 0, max = 999, step, onChange }: StepperProps) {
  const id = useId();
  const passo = step || 1;
  const [interno, setInterno] = useState(defaultValue != null ? defaultValue : min);
  const atual = value != null ? value : interno;
  const definir = (v: number) => {
    const limitado = Math.max(min, Math.min(max, v));
    setInterno(limitado);
    onChange?.(limitado);
  };
  return (
    <FieldShell id={id} label={label} help={help} error={error} optional={optional} className={className}>
      <div className="cs-stepper" data-disabled={disabled ? "true" : undefined}>
        <button type="button" className="cs-stepper-btn" aria-label="Diminuir" disabled={disabled || atual <= min} onClick={() => definir(atual - passo)}>
          <Icon name="minus" />
        </button>
        <input
          id={id}
          className="cs-stepper-value"
          type="text"
          inputMode="numeric"
          value={atual}
          disabled={disabled}
          aria-valuemin={min}
          aria-valuemax={max}
          onChange={(e) => {
            const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
            definir(Number.isNaN(n) ? min : n);
          }}
        />
        <button type="button" className="cs-stepper-btn" aria-label="Aumentar" disabled={disabled || atual >= max} onClick={() => definir(atual + passo)}>
          <Icon name="plus" />
        </button>
      </div>
    </FieldShell>
  );
}
