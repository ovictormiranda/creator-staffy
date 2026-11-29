"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { ScriptItemCard, type ScriptItemCardProps } from "./ScriptItemCard";

export interface ScriptItemListProps {
  /** O id é obrigatório: sem ele, reordenar deixa o texto de um item no lugar do outro. */
  items: Array<ScriptItemCardProps & { id: string }>;
  onReorder?: (items: ScriptItemCardProps[]) => void;
  label?: string;
  className?: string;
}

/** Lista de itens do roteiro: arrastar pela alça, setas do teclado na alça, mover e remover pelo menu. */
export function ScriptItemList({ items: iniciais, onReorder, label, className }: ScriptItemListProps) {
  const [itens, setItens] = useState(iniciais || []);
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);

  const mover = (de: number, para: number) => {
    if (para < 0 || para >= itens.length || de === para) return;
    const n = itens.slice();
    const [item] = n.splice(de, 1);
    n.splice(para, 0, item);
    setItens(n);
    onReorder?.(n);
  };
  const remover = (i: number) => {
    const n = itens.slice();
    n.splice(i, 1);
    setItens(n);
    onReorder?.(n);
  };

  return (
    <ol className={cn("cs-scriptlist", className)} aria-label={label || "Roteiro"}>
      {itens.map((item, i) => (
        <li key={item.id}>
          <ScriptItemCard
            {...item}
            onMoveUp={i > 0 ? () => mover(i, i - 1) : null}
            onMoveDown={i < itens.length - 1 ? () => mover(i, i + 1) : null}
            onRemove={item.required ? null : () => remover(i)}
            menuUp={i === itens.length - 1 && itens.length > 1}
            gripProps={{
              draggable: true,
              onDragStart: (e) => {
                setArrastando(i);
                e.dataTransfer.effectAllowed = "move";
                try {
                  e.dataTransfer.setData("text/plain", String(i));
                } catch {
                  // alguns navegadores recusam setData; o arrasto funciona assim mesmo
                }
              },
              onDragEnd: () => {
                setArrastando(null);
                setSobre(null);
              },
              onKeyDown: (e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  mover(i, i - 1);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  mover(i, i + 1);
                }
              },
            }}
            dragProps={{
              "data-over": sobre === i && arrastando !== null && arrastando !== i ? "true" : undefined,
              "data-dragging": arrastando === i ? "true" : undefined,
              onDragOver: (e) => {
                if (arrastando !== null) {
                  e.preventDefault();
                  setSobre(i);
                }
              },
              onDrop: (e) => {
                e.preventDefault();
                if (arrastando !== null) mover(arrastando, i);
                setArrastando(null);
                setSobre(null);
              },
            }}
          />
        </li>
      ))}
    </ol>
  );
}
