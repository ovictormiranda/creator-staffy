"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

export interface TabBarProps {
  items: Array<{ value: string; label: string; icon: IconName }>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Esconde a partir de 720 px (a NavSidebar assume). */
  responsive?: boolean;
  label?: string;
  className?: string;
}

export function TabBar({ items = [], value, defaultValue, onChange, responsive, label, className }: TabBarProps) {
  const [interno, setInterno] = useState(defaultValue || items[0]?.value);
  const atual = value != null ? value : interno;
  return (
    <nav className={cn("cs-tabbar", responsive && "cs-tabbar-auto", className)} aria-label={label || "Principal"}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          className="cs-tab"
          aria-current={item.value === atual ? "page" : undefined}
          onClick={() => {
            setInterno(item.value);
            onChange?.(item.value);
          }}
        >
          <Icon name={item.icon} />
          {item.label}
        </button>
      ))}
    </nav>
  );
}
