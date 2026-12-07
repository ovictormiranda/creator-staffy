"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, EmptyState, SegmentedControl } from "@/design-system";
import { barradosDoJob, edicoes, estadoDaGravacao, paraEla, ROTULO_ESTADO, type EstadoGravacao } from "@/lib/acervo/regras";
import type { Acervo, BrutoA, SessaoA } from "@/lib/acervo/tipos";
import { progressoDoJob } from "@/lib/jobs/estado";
import { tamanhoLegivel } from "@/lib/preparacao/brutos";
import { diaDoPost } from "@/lib/revisao/regras";
import { DetalhesTecnicos } from "./DetalhesTecnicos";
import { EditarDeNovo } from "./EditarDeNovo";

const FILTROS = [
  { value: "", label: "Todos" },
  { value: "enviar", label: "A enviar" },
  { value: "edicao", label: "Edição" },
  { value: "ajuda", label: "Ajuda" },
  { value: "editado", label: "Editados" },
];
const PASSA: Record<string, (e: EstadoGravacao) => boolean> = {
  enviar: (e) => e === "falta_enviar" || e === "pronto_para_editar",
  edicao: (e) => e === "em_edicao",
  ajuda: (e) => e === "precisa_ajuda",
  editado: (e) => e === "editado",
};
const ddmm = (iso: string) => diaDoPost(iso).split("-").reverse().slice(0, 2).join("/");

function arquivos(bs: BrutoA[]): string[] {
  const takes = bs.filter((b) => b.take).length;
  return [...bs.filter((b) => !b.take).map((b) => `${b.nome} · ${tamanhoLegivel(b.tamanho)}${b.apagado ? " · apagado" : ""}`), ...(takes ? [`${takes} ${takes === 1 ? "take" : "takes"}`] : [])];
}

interface Props {
  acervo: Acervo;
  papel: "dona" | "mentora" | "operador";
  filtro: string;
  sinalEm: string | null;
  agoraIso: string;
  aoFiltrar: (f: string) => void;
  aoVerResultado: (sessaoId: string) => void;
  /** 08b: muda um vídeo aqui na tela depois da ação do operador (liberado, descartado) */
  aoAjustar?: (videoId: string, ajuste: { status?: "pendente"; motivo?: null; fora?: true }) => void;
}

/** Brutos: cada gravação com seus arquivos (enviados ou takes do app), o estado e o que dá para fazer. */
export function Brutos({ acervo, papel, filtro, sinalEm, agoraIso, aoFiltrar, aoVerResultado, aoAjustar }: Props) {
  const router = useRouter();
  const [reeditando, setReeditando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const pode = papel !== "mentora";

  const linhas = acervo.sessoes
    .filter((s) => !s.teste && !s.naLixeira)
    .map((s) => ({ s, estado: estadoDaGravacao(s, acervo.brutos, acervo.jobs, acervo.videos) }))
    .filter((x): x is { s: SessaoA; estado: EstadoGravacao } => !!x.estado && (!PASSA[filtro] || PASSA[filtro](x.estado)))
    .sort((a, b) => b.s.criadaEm.localeCompare(a.s.criadaEm));

  async function mandar(id: string) {
    setErro("");
    const r = await fetch("/api/sessao/mandar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (r?.ok) router.refresh();
    else setErro("Não consegui mandar agora. Confira se o envio terminou e tente de novo.");
  }

  return (
    <section aria-label="Brutos" className="acv-parte">
      <SegmentedControl label="Mostrar" options={FILTROS} value={PASSA[filtro] ? filtro : ""} onChange={aoFiltrar} />
      {erro ? (
        <p className="prep-aviso" role="alert">
          {erro}
        </p>
      ) : null}
      {linhas.length === 0 ? (
        <EmptyState icon="video" title="Nenhuma gravação aqui" text="As gravações aparecem aqui quando chegam na etapa de enviar o bruto." />
      ) : (
        <ul className="acv-lista">
          {linhas.map(({ s, estado }) => {
            const bs = acervo.brutos.filter((b) => b.sessaoId === s.id);
            const js = acervo.jobs.filter((j) => j.sessaoId === s.id).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
            const ultimo = js.at(-1) ?? null;
            const eds = edicoes(s.id, acervo.jobs, acervo.videos);
            const ed = eds.at(-1);
            const prog = ultimo ? progressoDoJob({ ...ultimo, prontos: acervo.videos.filter((v) => v.jobId === ultimo.id).length }, sinalEm ? new Date(sinalEm) : null, new Date(agoraIso)) : null;
            let detalhe: string = ROTULO_ESTADO[estado];
            const max = ultimo?.nivel === "pro_max" ? " · PRO MAX" : "";
            if (estado === "em_edicao") detalhe = prog?.pct != null ? `Em edição${max} · ${prog.pct}%` : `Em edição${max} · ${prog?.titulo ?? "na fila"}`;
            return (
              <li key={s.id} aria-label={s.produto} className="acv-item">
                <div className="acv-item-topo">
                  {s.produtoId ? (
                    <Link href={`/app/produtos/${s.produtoId}`} className="acv-produto-link">
                      <b>{s.produto}</b>
                    </Link>
                  ) : (
                    <b>{s.produto}</b>
                  )}
                  <span className="caption">gravado {ddmm(s.criadaEm)}</span>
                </div>
                <ul className="acv-arquivos">
                  {arquivos(bs).map((a) => (
                    <li key={a} className="caption">
                      {a}
                    </li>
                  ))}
                </ul>
                <span className={`acv-estado acv-estado-${estado}`}>{detalhe}</span>
                {estado === "editado" && ed ? <span className="body-sm">{`${ed.videos.length} vídeos · Edição ${ed.numero}`}</span> : null}
                {estado === "precisa_ajuda" ? <span className="body-sm">{prog?.linhas[0]}</span> : null}
                <div className="acv-acoes">
                  {estado === "falta_enviar" && pode ? (
                    <Link className="cs-btn cs-btn-primary" href={`/app/sessao/${s.id}`}>
                      Enviar
                    </Link>
                  ) : null}
                  {estado === "pronto_para_editar" && pode ? (
                    <Button variant="primary" onClick={() => void mandar(s.id)}>
                      Mandar para edição
                    </Button>
                  ) : null}
                  {estado === "em_edicao" || estado === "precisa_ajuda" ? (
                    <Link className="cs-btn cs-btn-secondary" href={`/app/sessao/${s.id}`}>
                      Ver andamento
                    </Link>
                  ) : null}
                  {eds.length ? (
                    <a
                      className="cs-btn cs-btn-secondary"
                      href={`/app/acervo?parte=editados&sessao=${s.id}`}
                      onClick={(ev) => {
                        ev.preventDefault();
                        aoVerResultado(s.id);
                      }}
                    >
                      Ver resultado
                    </a>
                  ) : null}
                  {/* sem bruto no app (migrado do protótipo ou apagado para liberar espaço) não há o que editar de novo */}
                  {estado === "editado" && pode && bs.some((b) => b.status === "enviado" && !b.apagado) ? (
                    <Button variant="ghost" onClick={() => setReeditando(s.id)}>
                      Editar de novo
                    </Button>
                  ) : null}
                </div>
                {papel === "operador" ? (
                  <DetalhesTecnicos
                    job={ultimo}
                    brutos={bs}
                    detalhe={s.detalhe}
                    aoMarcar={() => router.refresh()}
                    barrados={ultimo ? barradosDoJob(ultimo.id, acervo.videos) : []}
                    podeTentar={!!ultimo && (ultimo.status === "erro" || ultimo.status === "precisa_ajuda") && !acervo.videos.some((v) => v.jobId === ultimo.id && paraEla(v))}
                    aoLiberado={(id) => aoAjustar?.(id, { status: "pendente", motivo: null })}
                    aoDescartado={(id) => aoAjustar?.(id, { fora: true })}
                    aoTentado={() => router.refresh()}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {reeditando ? (
        <EditarDeNovo
          sessaoId={reeditando}
          nivelAnterior={acervo.jobs.filter((j) => j.sessaoId === reeditando).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm)).at(-1)?.nivel ?? "pro"}
          brutoS={somaDuracao(acervo.brutos.filter((b) => b.sessaoId === reeditando))}
          comEscolha={(acervo.sessoes.find((x) => x.id === reeditando)?.tipo ?? "normal") === "normal"}
          aoFechar={() => setReeditando(null)}
          aoPedir={() => {
            const id = reeditando;
            setReeditando(null);
            router.push(`/app/sessao/${id}`);
          }}
        />
      ) : null}
    </section>
  );
}

/** 08c: duração somada dos brutos enviados, para o tempo estimado de editar de novo; null se algum não sabe. */
function somaDuracao(bs: { duracaoS: number | null; status: string }[]): number | null {
  const ok = bs.filter((b) => b.status === "enviado");
  return ok.length && ok.every((b) => typeof b.duracaoS === "number") ? ok.reduce((t, b) => t + (b.duracaoS ?? 0), 0) : null;
}
