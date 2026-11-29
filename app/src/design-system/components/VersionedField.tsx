"use client";

import { Fragment, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { Menu } from "./Menu";
import { SourceTag, type Source } from "./SourceTag";
import { TextArea } from "./TextArea";

export type FieldVersion = string | { text: string; source?: Source };
type Versao = { text: string; source?: Source };

export interface VersionedFieldProps {
  label: string;
  versions: FieldVersion[];
  defaultIndex?: number;
  hashtags?: boolean;
  headline?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  onValue?: (text: string) => void;
  onChange?: (versions: Versao[], index: number) => void;
  /** "Gerar com IA": devolve uma Promise do novo texto (ou {text, source}); sem isso, simula em 1,4 s. A nova versão entra no fim, marcada "ia", e fica selecionada. */
  onGenerate?: (current: string, index: number) => Promise<FieldVersion> | void;
  /** Força estados, para documentação. */
  state?: "generating";
  menuOpen?: boolean;
}

const normalizar = (v: FieldVersion): Versao => (typeof v === "string" ? { text: v } : { ...v, text: v.text ?? "" });

export function VersionedField(p: VersionedFieldProps) {
  const [versoes, setVersoes] = useState<Versao[]>(() => (p.versions || [""]).map(normalizar));
  const [indice, setIndice] = useState(p.defaultIndex || 0);
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const [gerandoInterno, setGerando] = useState(false);

  const i = Math.min(indice, versoes.length - 1);
  const atual = versoes[i] || { text: "" };
  const texto = atual.text || "";
  const gerando = gerandoInterno || p.state === "generating";
  const { onValue } = p;

  useEffect(() => {
    onValue?.(texto);
  }, [texto, onValue]);

  const ir = (d: number) => setIndice((i + d + versoes.length) % versoes.length);
  const comecarEdicao = () => {
    setRascunho(texto);
    setEditando(true);
  };
  const gerar = () => {
    if (gerando) return;
    setGerando(true);
    setEditando(false);
    const pronto = (r: FieldVersion) => {
      const nv = versoes.concat([{ source: "ia", ...normalizar(r) }]);
      setVersoes(nv);
      setIndice(nv.length - 1);
      setGerando(false);
      p.onChange?.(nv, nv.length - 1);
    };
    const r = p.onGenerate ? p.onGenerate(texto, i) : null;
    if (r && typeof r.then === "function") r.then(pronto, () => setGerando(false));
    else
      setTimeout(() => {
        if (p.hashtags) {
          const t = texto.split(/\s+/).filter(Boolean);
          pronto(t.slice(1).concat(t.slice(0, 1)).join(" "));
        } else pronto(`Nova versão: ${texto}`);
      }, 1400);
  };

  const tags = p.hashtags ? texto.split(/\s+/).filter(Boolean) : null;
  const temOrigem = versoes.some((v) => v.source);

  return (
    <section className="cs-vf" aria-label={p.label} aria-busy={gerando ? "true" : undefined}>
      <div className="cs-vf-head">
        <span className="cs-vf-label">{p.label}</span>
        {temOrigem ? <SourceTag source={atual.source || "padrao"} /> : null}
        {p.readOnly ? null : editando ? (
          <IconButton icon="close" label={`Cancelar edição de ${p.label}`} size="auto" variant="ghost" onClick={() => setEditando(false)} />
        ) : (
          <Fragment>
            <div className="cs-vf-actions">
              <IconButton icon="edit" label={`Editar ${p.label}`} size="auto" variant="ghost" disabled={gerando} onClick={comecarEdicao} />
              <Button variant="secondary" size="auto" icon="spark" disabled={gerando} onClick={gerar} aria-label={`Gerar ${p.label} com IA`}>
                {gerando ? "Gerando…" : "IA"}
              </Button>
            </div>
            <Menu
              className="cs-vf-menu"
              label={`Ações de ${p.label}`}
              defaultOpen={p.menuOpen}
              items={[
                { label: "Editar", icon: "edit", onClick: comecarEdicao, disabled: gerando },
                { label: gerando ? "Gerando…" : "Gerar com IA", icon: "spark", onClick: gerar, disabled: gerando },
              ]}
            />
          </Fragment>
        )}
      </div>
      {gerando ? (
        <div className="cs-script-gen" role="status">
          <Icon name="refresh" className="cs-spin" />
          Gerando nova versão…
        </div>
      ) : null}
      {editando ? (
        <div className="cs-script-edit">
          <TextArea aria-label={p.label} value={rascunho} onChange={(e) => setRascunho(e.target.value)} rows={p.hashtags ? 2 : 3} maxLength={p.maxLength} />
          <div className="cs-script-edit-actions">
            <Button
              variant="primary"
              size="auto"
              onClick={() => {
                const n = versoes.slice();
                n[i] = { ...atual, text: rascunho, source: temOrigem ? "editado" : atual.source };
                setVersoes(n);
                setEditando(false);
                p.onChange?.(n, i);
              }}
            >
              Salvar
            </Button>
          </div>
        </div>
      ) : tags ? (
        <div className="cs-vf-tags">
          {tags.map((t, k) => (
            <Chip key={k} tone="neutral">{t}</Chip>
          ))}
        </div>
      ) : (
        <p className={cn("cs-vf-text", p.headline && "cs-vf-text-h")}>{texto}</p>
      )}
      {!p.readOnly && versoes.length > 1 && !editando ? (
        <div className="cs-vf-foot">
          <IconButton icon="chevronLeft" label={`Versão anterior de ${p.label}`} size="auto" variant="ghost" disabled={gerando} onClick={() => ir(-1)} />
          <span className="cs-script-vcount" aria-live="polite">{`versão ${i + 1} de ${versoes.length}`}</span>
          <IconButton icon="chevronRight" label={`Trocar versão de ${p.label}`} size="auto" variant="ghost" disabled={gerando} onClick={() => ir(1)} />
        </div>
      ) : null}
    </section>
  );
}
