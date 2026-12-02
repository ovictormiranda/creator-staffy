"use client";

import { Button, Chip } from "@/design-system";
import type { Acao, Contexto } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";

const TIPO = { gancho: "Vira gancho", unico: "Vídeo único", ambos: "Gancho ou vídeo único" } as const;

interface Props {
  sessao: Sessao;
  ctx: Contexto;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
  aoAviso(m: string): void;
}

/** Outros jeitos de fazer vídeo do produto: viram gancho extra ou um vídeo único à parte. */
export function FormatosExtras({ sessao, ctx, podeEditar, despachar, aoAviso }: Props) {
  async function programar(formato: string) {
    try {
      const r = await fetch("/api/sessao/criar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ produtoId: sessao.produto_id, tipo: "unico", formato }),
      });
      aoAviso(r.ok ? "Vídeo único programado." : "Não consegui programar o vídeo único agora.");
    } catch {
      aoAviso("Não consegui programar o vídeo único agora.");
    }
  }
  return (
    <ul className="prep-formatos">
      {(ctx.roteiro.formatos ?? []).map((f) => {
        const F = ctx.curadoria.formatos[f.k];
        if (!F) return null;
        const usado = (sessao.gextra ?? []).some((x) => x.formato === f.k);
        return (
          <li key={f.k} className="prep-formato">
            <div className="prep-item-tags">
              <b>{F.nome}</b>
              <Chip tone="outline">{TIPO[F.tipo]}</Chip>
            </div>
            <p className="body-sm">{F.desc}</p>
            {f.ex ? (
              <a className="caption" href={f.ex.link} target="_blank" rel="noreferrer">
                ver exemplo ({f.ex.autor})
              </a>
            ) : null}
            <details>
              <summary className="caption">Como gravar</summary>
              <p className="body-sm">{F.como}</p>
              {F.tipo !== "unico" && f.gancho ? <p className="body-sm">Como gancho: “{f.gancho.texto}”</p> : null}
            </details>
            {podeEditar ? (
              <div className="prep-item-acoes">
                {F.tipo !== "unico" && f.gancho ? (
                  <Button size="sm" variant={usado ? "primary" : "secondary"} aria-pressed={usado} onClick={() => despachar({ t: "ganchoExtra", formato: f.k })}>
                    {usado ? "✓ Gancho extra" : "Usar como gancho extra"}
                  </Button>
                ) : null}
                {F.tipo !== "gancho" && f.roteiro?.length ? (
                  <Button size="sm" variant="secondary" onClick={() => programar(f.k)}>
                    Programar vídeo único
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
