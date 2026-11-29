"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

type Opcao = string | { value: string; label: string };

export interface SegmentedControlProps {
  options: Opcao[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  label?: string;
  className?: string;
}

const valorDe = (o: Opcao) => (typeof o === "string" ? o : o.value || (o as unknown as string));
const rotuloDe = (o: Opcao) => (typeof o === "string" ? o : o.label || (o as unknown as string));

export function SegmentedControl({ options = [], value, defaultValue, onChange, label, className }: SegmentedControlProps) {
  const [interno, setInterno] = useState(defaultValue != null ? defaultValue : options[0] && valorDe(options[0]));
  const atual = value != null ? value : interno;
  return (
    <div className={cn("cs-seg", className)} role="group" aria-label={label}>
      {options.map((o) => {
        const v = valorDe(o);
        return (
          <button
            key={v}
            type="button"
            className="cs-seg-opt"
            aria-pressed={v === atual ? "true" : "false"}
            onClick={() => {
              setInterno(v);
              onChange?.(v);
            }}
          >
            {rotuloDe(o)}
          </button>
        );
      })}
    </div>
  );
}
