"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";
import { IconButton } from "./IconButton";

export interface MenuProps {
  items: Array<{ label: string; icon?: IconName; onClick?: () => void; disabled?: boolean; note?: string }>;
  label?: string;
  up?: boolean;
  /** Começa aberto (documentação). */
  defaultOpen?: boolean;
  className?: string;
}

/** Botão "…" com um menu de ações. Fecha com Esc, ao tocar fora e ao escolher. */
export function Menu({ items, label, up, defaultOpen, className }: MenuProps) {
  const [aberto, setAberto] = useState(!!defaultOpen);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fecharFora = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fecharFora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fecharFora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div className={cn("cs-menu-wrap", className)} ref={ref}>
      <IconButton
        icon="more"
        label={label || "Mais ações"}
        size="auto"
        variant="ghost"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}
      />
      {aberto ? (
        <div className={cn("cs-menu", up && "cs-menu-up")} role="menu">
          {items.map((item, i) => (
            <button
              key={i}
              type="button"
              role="menuitem"
              className="cs-menu-item"
              disabled={item.disabled}
              onClick={() => {
                setAberto(false);
                item.onClick?.();
              }}
            >
              {item.icon ? <Icon name={item.icon} /> : null}
              {item.label}
              {item.note ? <small>{item.note}</small> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
