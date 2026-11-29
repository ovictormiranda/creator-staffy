"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./Icon";

type Opcao = string | { value: string; label: string; help?: string; disabled?: boolean };

export interface RadioGroupProps {
  label?: string;
  options: Opcao[];
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  error?: string;
  disabled?: boolean;
  name?: string;
  className?: string;
}

export function RadioGroup({ label, options, value, defaultValue, onChange, error, disabled, name, className }: RadioGroupProps) {
  const gerado = useId();
  const [interno, setInterno] = useState(defaultValue);
  const atual = value != null ? value : interno;
  return (
    <fieldset className={cn("cs-radiogroup cs-field", className)} disabled={disabled}>
      {label ? <legend className="cs-field-label">{label}</legend> : null}
      {(options || []).map((o) => {
        const opcao = typeof o === "string" ? { value: o, label: o } : o;
        const v = opcao.value;
        return (
          <label
            key={v}
            className="cs-check cs-check-radio"
            data-disabled={disabled || opcao.disabled ? "true" : undefined}
          >
            <input
              type="radio"
              name={name || gerado}
              value={v}
              checked={atual === v}
              disabled={opcao.disabled}
              onChange={() => {
                setInterno(v);
                onChange?.(v);
              }}
            />
            <span className="cs-check-box" aria-hidden />
            <span className="cs-check-text">
              {opcao.label || v}
              {opcao.help ? <small>{opcao.help}</small> : null}
            </span>
          </label>
        );
      })}
      {error ? (
        <div className="cs-field-help">
          <span className="cs-field-error">
            <Icon name="alert" size="sm" />
            {error}
          </span>
        </div>
      ) : null}
    </fieldset>
  );
}
