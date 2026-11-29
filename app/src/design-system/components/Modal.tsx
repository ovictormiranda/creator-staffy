"use client";

import { useEffect, useEffectEvent, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./IconButton";

export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  children?: React.ReactNode;
  /** Botões do rodapé, ação principal por último. */
  actions?: React.ReactNode[];
  onClose?: () => void;
  /** auto = sheet abaixo de 720 px, modal acima. */
  variant?: "auto" | "sheet" | "modal";
  /** Posiciona dentro do pai em vez da tela (previews). */
  contained?: boolean;
  /** Padrão true: foca o primeiro campo ao abrir. */
  autoFocus?: boolean;
}

export function Modal({ open, title, description, children, actions, onClose, variant = "auto", contained, autoFocus }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const tituloId = useId();
  const fechar = useEffectEvent(() => onClose?.());

  useEffect(() => {
    if (!open) return;
    const anterior = document.activeElement as HTMLElement | null;
    const primeiro = ref.current?.querySelector<HTMLElement>("textarea, input, select, button:not([data-close])");
    if (primeiro && autoFocus !== false) primeiro.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      anterior?.focus?.({ preventScroll: true });
    };
  }, [open, autoFocus]);

  if (!open) return null;
  return (
    <div
      className={cn("cs-overlay", `cs-overlay-${variant}`, contained && "cs-contained")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div ref={ref} className="cs-dialog" role="dialog" aria-modal="true" aria-labelledby={tituloId}>
        <span className="cs-dialog-handle" aria-hidden />
        <div className="cs-dialog-head">
          <div style={{ flex: 1 }}>
            <h2 id={tituloId} className="cs-dialog-title">
              {title}
            </h2>
            {description ? <p className="cs-dialog-desc">{description}</p> : null}
          </div>
          {onClose ? (
            <IconButton icon="close" label="Fechar" variant="ghost" size="auto" data-close onClick={onClose} />
          ) : null}
        </div>
        <div className="cs-dialog-body">{children}</div>
        {actions ? <div className="cs-dialog-actions">{actions}</div> : null}
      </div>
    </div>
  );
}
