"use client";

import { Fragment, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { Menu, type MenuProps } from "./Menu";
import { SourceTag, type Source } from "./SourceTag";
import { TextArea } from "./TextArea";
import { TextField } from "./TextField";

export interface ScriptVersion {
  text: string;
  headline?: string;
  firstSecond?: string;
  source?: Source;
}

export interface ScriptItemCardProps {
  kind?: "gancho" | "modulo" | "cta";
  /** "Gancho 1", "Módulo 2"… */
  label?: string;
  /** Tipo de gancho ou nome do módulo, ex.: "Âncora de preço". */
  title?: string;
  versions: ScriptVersion[];
  defaultIndex?: number;
  /** Não pode ser removido; mostra "Obrigatório". */
  required?: boolean;
  inUse?: boolean;
  reference?: { label?: string; href?: string };
  onChange?: (versions: ScriptVersion[], index: number) => void;
  /** Devolve uma Promise da nova versão; sem isso, cria uma versão de exemplo em 1,4 s. */
  onGenerate?: (current: ScriptVersion, index: number) => Promise<ScriptVersion> | void;
  onRemove?: (() => void) | null;
  onMoveUp?: (() => void) | null;
  onMoveDown?: (() => void) | null;
  /** Força um estado, para documentação. */
  state?: "editing" | "generating";
  menuUp?: boolean;
  className?: string;
  /** Usados pela ScriptItemList para arrastar. */
  dragProps?: React.HTMLAttributes<HTMLElement> & Record<string, unknown>;
  gripProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}

const TIPO = { gancho: "Gancho", modulo: "Módulo", cta: "CTA" };
type Rascunho = { text: string; headline: string; firstSecond: string };

export function ScriptItemCard(p: ScriptItemCardProps) {
  const [versoes, setVersoes] = useState<ScriptVersion[]>(p.versions || [{ text: "" }]);
  const [indice, setIndice] = useState(p.defaultIndex || 0);
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [gerandoInterno, setGerando] = useState(false);

  const i = Math.min(indice, versoes.length - 1);
  const v = versoes[i] || ({} as ScriptVersion);
  const tipo = p.kind || "gancho";
  const ehGancho = tipo === "gancho";
  const gerando = gerandoInterno || p.state === "generating";
  const rotulo = p.label || TIPO[tipo];

  const ir = (d: number) => setIndice((i + d + versoes.length) % versoes.length);
  const comecarEdicao = () => {
    setRascunho({ text: v.text || "", headline: v.headline || "", firstSecond: v.firstSecond || "" });
    setEditando(true);
  };
  const salvar = () => {
    const nv = versoes.slice();
    nv[i] = { ...v, ...rascunho, source: "editado" };
    setVersoes(nv);
    setEditando(false);
    p.onChange?.(nv, i);
  };
  const gerar = () => {
    if (gerando) return;
    setGerando(true);
    const pronto = (item: ScriptVersion) => {
      const nv = versoes.concat([{ source: "ia", ...item }]);
      setVersoes(nv);
      setIndice(nv.length - 1);
      setGerando(false);
      p.onChange?.(nv, nv.length - 1);
    };
    const r = p.onGenerate ? p.onGenerate(v, i) : null;
    if (r && typeof r.then === "function") r.then(pronto, () => setGerando(false));
    else setTimeout(() => pronto({ text: `Nova versão: ${v.text || ""}`, headline: v.headline, firstSecond: v.firstSecond }), 1400);
  };

  const editandoAgora = editando || p.state === "editing";
  const d = rascunho || { text: v.text || "", headline: v.headline || "", firstSecond: v.firstSecond || "" };
  const mudar = (k: keyof Rascunho) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setRascunho({ ...d, [k]: e.target.value });

  const itensDoMenu: MenuProps["items"] = [
    { label: "Editar", icon: "edit", onClick: comecarEdicao },
    { label: "Gerar nova versão com IA", icon: "spark", onClick: gerar, disabled: gerando },
    { label: "Mover para cima", icon: "arrowUp", onClick: p.onMoveUp ?? undefined, disabled: !p.onMoveUp },
    { label: "Mover para baixo", icon: "arrowDown", onClick: p.onMoveDown ?? undefined, disabled: !p.onMoveDown },
    { label: "Remover", icon: "trash", onClick: p.onRemove ?? undefined, disabled: p.required || !p.onRemove, note: p.required ? "Obrigatório" : undefined },
  ];

  return (
    <article className={cn("cs-script", p.className)} aria-label={rotulo + (p.title ? `: ${p.title}` : "")} {...(p.dragProps || {})}>
      <button type="button" className="cs-script-grip" aria-label="Arrastar para reordenar" {...(p.gripProps || {})}>
        <Icon name="grip" />
      </button>
      <div className="cs-script-main">
        <div className="cs-script-head">
          <div className="cs-script-titles">
            <span className="cs-script-kind">{rotulo}</span>
            {p.title ? <h3 className="cs-script-title">{p.title}</h3> : null}
          </div>
          <div className="cs-script-tags">
            {p.required ? <Chip tone="outline" icon="lock">Obrigatório</Chip> : null}
            <SourceTag source={v.source || "padrao"} inUse={p.inUse} />
          </div>
        </div>
        {gerando ? (
          <div className="cs-script-gen" role="status">
            <Icon name="refresh" className="cs-spin" />
            Gerando nova versão…
          </div>
        ) : null}
        {editandoAgora ? (
          <div className="cs-script-edit">
            <TextArea label="Texto" value={d.text} onChange={mudar("text")} rows={4} />
            {ehGancho ? <TextField label="Headline" value={d.headline} onChange={mudar("headline")} /> : null}
            {ehGancho ? <TextField label="Ação do 1º segundo" value={d.firstSecond} onChange={mudar("firstSecond")} /> : null}
            <div className="cs-script-edit-actions">
              <Button variant="ghost" size="auto" onClick={() => setEditando(false)}>Cancelar</Button>
              <Button variant="primary" size="auto" onClick={salvar}>Salvar versão</Button>
            </div>
          </div>
        ) : (
          <Fragment>
            <p className="cs-script-text">{v.text}</p>
            {ehGancho && (v.headline || v.firstSecond) ? (
              <div className="cs-script-meta">
                {v.headline ? <div><span>Headline</span>{v.headline}</div> : null}
                {v.firstSecond ? <div><span>Ação do 1º segundo</span>{v.firstSecond}</div> : null}
              </div>
            ) : null}
            {p.reference ? (
              <a className="cs-script-ref" href={p.reference.href || "#"} target="_blank" rel="noreferrer">
                <Icon name="link" size="sm" />
                {p.reference.label || "Ver vídeo de referência"}
              </a>
            ) : null}
          </Fragment>
        )}
        <div className="cs-script-foot">
          <div className="cs-script-versions">
            <Button variant="ghost" size="auto" disabled={versoes.length < 2 || editandoAgora} onClick={() => ir(-1)} aria-label="Versão anterior">
              <Icon name="chevronLeft" size="sm" />
              <span className="cs-wide-only">Anterior</span>
            </Button>
            <span className="cs-script-vcount" aria-live="polite">{`versão ${i + 1} de ${versoes.length}`}</span>
            <Button variant="ghost" size="auto" disabled={versoes.length < 2 || editandoAgora} onClick={() => ir(1)} aria-label="Trocar versão">
              <span className="cs-wide-only">Trocar</span>
              <Icon name="chevronRight" size="sm" />
            </Button>
          </div>
          <div className="cs-script-actions">
            <Button variant="secondary" size="auto" icon="edit" disabled={editandoAgora} onClick={comecarEdicao}>Editar</Button>
            <Button variant="secondary" size="auto" icon="spark" disabled={gerando || editandoAgora} onClick={gerar}>
              {gerando ? "Gerando…" : "IA"}
            </Button>
            {p.onRemove || p.required ? (
              <IconButton
                icon="trash"
                label={p.required ? "Obrigatório, não pode remover" : "Remover"}
                size="auto"
                variant="ghost"
                disabled={p.required}
                onClick={p.onRemove ?? undefined}
              />
            ) : null}
          </div>
          <Menu className="cs-script-menu" items={itensDoMenu} up={p.menuUp} label="Mais ações" />
        </div>
      </div>
    </article>
  );
}
