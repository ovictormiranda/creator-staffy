"use client";

import { Button, Modal, SegmentedControl } from "@/design-system";
import { ehDeLooks, TRAVA_LOOKS } from "@/lib/curadoria/formatos";
import type { Acao } from "@/lib/preparacao/acoes";
import { CORPO, MODOS, opcoesNvid, resumoPlano } from "@/lib/preparacao/regras";
import type { Corpo, Sessao } from "@/lib/preparacao/tipos";

interface Props {
  aberto: boolean;
  sessao: Sessao;
  mensagem?: string | null;
  despachar(a: Acao): string | undefined;
  aoFechar(): void;
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Cenários, montagem, tamanho e quantidade, com o resultado na hora. */
export function MudarPlano({ aberto, sessao, mensagem, despachar, aoFechar }: Props) {
  const r = resumoPlano(sessao);
  const plano = (a: Omit<Extract<Acao, { t: "plano" }>, "t">) => despachar({ t: "plano", ...a });
  return (
    <Modal open={aberto} title="Mudar o plano" variant="sheet" onClose={aoFechar} actions={[<Button key="ok" onClick={aoFechar}>Usar este plano</Button>]}>
      <div className="prep-mudar">
        {mensagem ? <p className="prep-aviso" role="status">{mensagem}</p> : null}
        <div className="prep-campo">
          <b>Quantos cenários você vai usar?</b>
          <SegmentedControl label="Cenários" options={["1", "2", "3", "4", "5"]} value={r.cenarios ? String(r.cenarios) : ""} onChange={(v) => plano({ cen: Number(v) })} />
        </div>
        {r.cenarios && r.cenarios > 1 ? (
          <div className="prep-campo">
            <b>Como montar os vídeos</b>
            <SegmentedControl
              label="Montagem"
              options={Object.entries(MODOS).map(([value, [label]]) => ({ value, label }))}
              value={r.modo ?? "aleatorio"}
              onChange={(v) => plano({ modo: v })}
            />
            <span className="caption">{maiuscula((MODOS[r.modo ?? "aleatorio"] ?? MODOS.aleatorio)[1])}.</span>
          </div>
        ) : r.cenarios === 1 ? (
          <p className="caption">Com 1 cenário, todos os vídeos saem no mesmo cenário (com zoom alternado nos cortes).</p>
        ) : null}
        <div className="prep-campo">
          <b>Tamanho de cada vídeo</b>
          {ehDeLooks(sessao.formato_roteiro) ? (
            <>
              <span className="body">{`${CORPO["34"].n} · ${CORPO["34"].dur}`}</span>
              <span className="caption">{TRAVA_LOOKS}</span>
            </>
          ) : (
            <SegmentedControl
              label="Tamanho"
              options={(Object.keys(CORPO) as Corpo[]).map((k) => ({ value: k, label: `${CORPO[k].n} · ${CORPO[k].dur}` }))}
              value={r.corpo}
              onChange={(v) => plano({ corpo: v as Corpo })}
            />
          )}
        </div>
        <div className="prep-campo">
          <b>Quantos vídeos no final?</b>
          <SegmentedControl label="Quantidade de vídeos" options={opcoesNvid(sessao).map(String)} value={String(r.videos)} onChange={(v) => plano({ nvid: Number(v) })} />
        </div>
        <p className="prep-resultado">
          Resultado: {r.videos} vídeos, gravando {r.ganchos} ganchos{r.cenarios ? ` em ${r.cenarios} ${r.cenarios === 1 ? "cenário" : "cenários"}` : ""} (~{r.minutos} min). Cada gancho vira 2 vídeos.
        </p>
      </div>
    </Modal>
  );
}
