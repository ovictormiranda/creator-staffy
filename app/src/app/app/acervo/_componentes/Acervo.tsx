"use client";

import { useState } from "react";
import { Button, SearchField, SegmentedControl } from "@/design-system";
import { doPeriodo, filtrar, type Periodo } from "@/lib/acervo/regras";
import type { Acervo as AcervoDados } from "@/lib/acervo/tipos";
import { Brutos } from "./Brutos";
import { Editados } from "./Editados";
import { Painel, tituloDoPeriodo } from "./Painel";
import "./acervo.css";

export type Parte = "painel" | "brutos" | "editados";
export interface Inicial {
  parte: Parte;
  busca: string;
  /** filtro da parte (Brutos: enviar|edicao|ajuda|editado; Editados: revisar|nao_postados|postados) */
  filtro: string;
  /** só uma gravação (Ver resultado) */
  sessao: string | null;
  periodo: Periodo;
  /** 22: aberto por um número do painel — a lista mostra só o que o número conta, no período */
  recorte?: "brutos" | "editados" | "postados" | null;
}
const PARTES = [
  { value: "painel", label: "Painel" },
  { value: "brutos", label: "Brutos" },
  { value: "editados", label: "Editados" },
];

/** O estado da tela vai para a URL (voltar e recarregar mostram o mesmo), sem ir ao servidor. */
function paraUrl(e: Inicial): string {
  const q = new URLSearchParams();
  if (e.parte !== "painel") q.set("parte", e.parte);
  if (e.busca) q.set("busca", e.busca);
  if (e.filtro) q.set("filtro", e.filtro);
  if (e.sessao) q.set("sessao", e.sessao);
  if (e.recorte) q.set("recorte", e.recorte);
  if (e.parte === "painel" || e.recorte) {
    q.set("p", e.periodo.tipo);
    if (e.periodo.tipo === "de") {
      q.set("d", e.periodo.de);
      q.set("ate", e.periodo.ate);
    } else q.set("d", e.periodo.ref);
  }
  const s = q.toString();
  return s ? `?${s}` : "?";
}

interface Props {
  acervo: AcervoDados;
  papel: "dona" | "mentora" | "operador";
  /** hoje em Brasília (YYYY-MM-DD), vindo do servidor */
  hoje: string;
  /** último sinal do worker (worker_vivo), para "na fila" saber se o Mac está ligado */
  sinalEm: string | null;
  agoraIso: string;
  inicial: Inicial;
}

/** Aba Acervo: tudo o que ela gravou (Brutos), o que virou (Editados) e os números (Painel), com busca por produto. */
export function Acervo({ acervo, papel, hoje, sinalEm, agoraIso, inicial }: Props) {
  const [e, setE] = useState(inicial);
  // "Postei" feito nesta tela, por cima do que veio do servidor (vale para Painel e Editados, com ou sem busca)
  const [marcas, setMarcas] = useState<Record<string, string | null>>({});
  // 08b: liberado/descartado pelo operador aqui na tela, por cima dos dados do servidor
  const [ajustes, setAjustes] = useState<Record<string, { status?: "pendente"; motivo?: null; fora?: true }>>({});
  const ajustar = (id: string, a: { status?: "pendente"; motivo?: null; fora?: true }) => setAjustes((x) => ({ ...x, [id]: { ...x[id], ...a } }));
  function mudar(p: Partial<Inicial>) {
    const novo = { ...e, ...p };
    setE(novo);
    window.history.replaceState(null, "", paraUrl(novo));
  }
  const vivo =
    Object.keys(marcas).length || Object.keys(ajustes).length
      ? {
          ...acervo,
          videos: acervo.videos
            .filter((v) => !ajustes[v.id]?.fora)
            .map((v) => {
              const a = ajustes[v.id] ?? {};
              const novo = { ...v, ...(a.status ? { status: a.status, motivo: null } : {}) };
              return v.id in marcas ? { ...novo, postadoEm: marcas[v.id] } : novo;
            }),
        }
      : acervo;
  const filtrado = filtrar(vivo, e.busca);
  const visivel = e.recorte && e.parte !== "painel" ? doPeriodo(filtrado, e.periodo, e.recorte) : filtrado;

  return (
    <main className="app-pagina acervo">
      <h1 className="h2">Acervo</h1>
      <SearchField placeholder="Buscar produto" aria-label="Buscar produto" value={e.busca} onChange={(ev) => mudar({ busca: ev.currentTarget.value })} />
      <div className="acv-fileira" data-rolavel>
        <SegmentedControl label="Parte do acervo" options={PARTES} value={e.parte} onChange={(v) => mudar({ parte: v as Parte, filtro: "", sessao: null, recorte: null })} />
      </div>
      {e.parte === "painel" ? (
        <Painel acervo={visivel} periodo={e.periodo} hoje={hoje} aoMudar={(periodo) => mudar({ periodo })} aoAbrir={(d) => mudar({ ...d, sessao: null })} />
      ) : null}
      {e.parte !== "painel" && e.recorte ? (
        <div className="acv-recorte" role="status">
          <span className="caption">{tituloDoPeriodo(e.periodo)}</span>
          <Button size="sm" variant="secondary" onClick={() => mudar({ recorte: null })}>
            Ver tudo
          </Button>
        </div>
      ) : null}
      {e.parte === "painel" ? null : e.parte === "brutos" ? (
        <Brutos
          acervo={visivel}
          papel={papel}
          filtro={e.filtro}
          sinalEm={sinalEm}
          agoraIso={agoraIso}
          aoFiltrar={(filtro) => mudar({ filtro })}
          aoVerResultado={(sessao) => mudar({ parte: "editados", filtro: "", sessao })}
          aoAjustar={ajustar}
        />
      ) : (
        <Editados
          acervo={visivel}
          podeEditar={papel !== "mentora"}
          hoje={hoje}
          filtro={e.filtro}
          sessao={e.sessao}
          aoFiltrar={(filtro) => mudar({ filtro })}
          aoTirarSessao={() => mudar({ sessao: null })}
          aoMarcar={(ids, iso) => setMarcas((m) => ({ ...m, ...Object.fromEntries(ids.map((id) => [id, iso])) }))}
          operador={papel === "operador"}
          aoDescartado={(id) => ajustar(id, { fora: true })}
        />
      )}
    </main>
  );
}
