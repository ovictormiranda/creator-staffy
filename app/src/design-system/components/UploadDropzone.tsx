"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { fmtBytes } from "./format";
import { Icon } from "./Icon";

export interface UploadDropzoneProps {
  onFiles?: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** Em bytes; padrão 3 GB. */
  maxSize?: number;
  help?: string;
  error?: string;
  disabled?: boolean;
  buttonLabel?: string;
  titleMouse?: string;
  titleTouch?: string;
  className?: string;
}

export function UploadDropzone(p: UploadDropzoneProps) {
  const id = useId();
  const [sobre, setSobre] = useState(false);
  const [erroInterno, setErroInterno] = useState<string | null>(null);
  const limite = p.maxSize || 3 * 1024 * 1024 * 1024;

  const receber = (lista: FileList | File[] | null | undefined) => {
    const arquivos = Array.from(lista || []);
    const ruins = arquivos.filter(
      (f) => f.size > limite || (p.accept === "video/*" && !!f.type && !f.type.startsWith("video/")),
    );
    if (ruins.length) {
      setErroInterno(ruins[0].size > limite ? `“${ruins[0].name}” passa de ${fmtBytes(limite)}.` : `“${ruins[0].name}” não é um vídeo.`);
    } else setErroInterno(null);
    const bons = arquivos.filter((f) => !ruins.includes(f));
    if (bons.length) p.onFiles?.(bons);
  };

  const erro = p.error || erroInterno;
  return (
    <div
      className={cn("cs-drop", p.className)}
      data-over={sobre ? "true" : undefined}
      data-invalid={erro ? "true" : undefined}
      data-disabled={p.disabled ? "true" : undefined}
      onDragOver={(e) => {
        if (p.disabled) return;
        e.preventDefault();
        setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        if (!p.disabled) receber(e.dataTransfer.files);
      }}
    >
      <span className="cs-drop-icon">
        <Icon name="upload" />
      </span>
      <p className="cs-drop-title">
        <span className="cs-drop-hint-mouse">{p.titleMouse || "Arraste os vídeos para cá"}</span>
        <span className="cs-drop-hint-touch">{p.titleTouch || "Envie seus vídeos"}</span>
      </p>
      <p className="cs-drop-help">{p.help || `MP4 ou MOV, até ${fmtBytes(limite)} por arquivo`}</p>
      <input
        id={id}
        type="file"
        accept={p.accept || "video/*"}
        multiple={p.multiple !== false}
        disabled={p.disabled}
        onChange={(e) => {
          receber(e.target.files);
          e.target.value = "";
        }}
      />
      <label htmlFor={id} className="cs-btn cs-btn-primary cs-btn-auto" style={{ cursor: p.disabled ? "not-allowed" : "pointer" }}>
        <Icon name="upload" size="sm" />
        {p.buttonLabel || "Selecionar vídeos"}
      </label>
      {erro ? (
        <span className="cs-field-error" role="alert" style={{ fontSize: "13px" }}>
          <Icon name="alert" size="sm" />
          {erro}
        </span>
      ) : null}
    </div>
  );
}
