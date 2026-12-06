"use client";

import { Card, DatePicker, SegmentedControl, StatCard } from "@/design-system";
import { intervalo, mover, painel, type Periodo } from "@/lib/acervo/regras";
import type { Acervo } from "@/lib/acervo/tipos";
import { Barras, BarrasDeitadas } from "./Graficos";

const TIPOS = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
  { value: "de", label: "Escolher datas" },
];
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function tituloDoPeriodo(p: Periodo): string {
  const { de, ate } = intervalo(p);
  if (p.tipo === "mes") {
    const t = new Date(`${de}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
    return t.charAt(0).toUpperCase() + t.slice(1); // "Dezembro de 2026" (o CSS capitalize deixava "De")
  }
  return de === ate ? ddmm(de) : `${ddmm(de)} a ${ddmm(ate)}`;
}

/** Painel do Acervo: números e gráficos do período escolhido (dia, semana, mês ou de–até). */
export function Painel({ acervo, periodo, hoje, aoMudar }: { acervo: Acervo; periodo: Periodo; hoje: string; aoMudar: (p: Periodo) => void }) {
  const p = painel(acervo, periodo);
  const { de, ate } = intervalo(periodo);
  function trocarTipo(t: string) {
    if (t === "de") aoMudar({ tipo: "de", de, ate });
    else aoMudar({ tipo: t as "dia" | "semana" | "mes", ref: periodo.tipo === "de" ? hoje : periodo.ref });
  }
  return (
    <section aria-label="Painel" className="acv-painel">
      <SegmentedControl label="Período" options={TIPOS} value={periodo.tipo} onChange={trocarTipo} />
      <div className="acv-periodo">
        <button type="button" className="cs-btn cs-btn-ghost" aria-label="Período anterior" onClick={() => aoMudar(mover(periodo, -1))}>
          ◀
        </button>
        <b className="acv-periodo-titulo">{tituloDoPeriodo(periodo)}</b>
        <button type="button" className="cs-btn cs-btn-ghost" aria-label="Próximo período" onClick={() => aoMudar(mover(periodo, 1))}>
          ▶
        </button>
      </div>
      {periodo.tipo === "de" ? (
        <div className="acv-de-ate">
          <DatePicker label="De" value={de} max={ate} onChange={(e) => e.currentTarget.value && aoMudar({ tipo: "de", de: e.currentTarget.value, ate })} />
          <DatePicker label="Até" value={ate} min={de} onChange={(e) => e.currentTarget.value && aoMudar({ tipo: "de", de, ate: e.currentTarget.value })} />
        </div>
      ) : null}

      <div className="acv-numeros-grade">
        <StatCard label="Brutos enviados" value={p.minutos ? <>{p.brutos}<small className="caption"> · {p.minutos} min</small></> : p.brutos} />
        <StatCard label="Vídeos editados" value={p.editados} />
        <StatCard label="Postados" value={p.postados} />
        <StatCard label="Faltam postar" value={p.faltaPostar} />
        <StatCard label="Produtos" value={p.produtos} />
        <StatCard label="Aprovação" value={p.aprovacao === null ? "—" : <>{Math.round(p.aprovacao * 100)}%<small className="caption acv-base">dos revisados</small></>} />
      </div>

      <Card>
        <h2 className="h3">Postagens por dia</h2>
        <Barras titulo="Postagens por dia" dados={p.porDia.map((d) => ({ rotulo: ddmm(d.dia), valor: d.n }))} />
      </Card>
      <Card>
        <h2 className="h3">Vídeos editados por produto</h2>
        <BarrasDeitadas titulo="Vídeos editados por produto" dados={p.porProduto.map((d) => ({ rotulo: d.produto, valor: d.n }))} />
      </Card>
      <Card>
        <h2 className="h3">Do bruto ao postado</h2>
        <BarrasDeitadas
          titulo="Do bruto ao postado"
          dados={[
            { rotulo: "Gravações com bruto", valor: p.funil.brutos },
            { rotulo: "Vídeos editados", valor: p.funil.editados },
            { rotulo: "Aprovados", valor: p.funil.aprovados },
            { rotulo: "Postados", valor: p.funil.postados },
          ]}
        />
      </Card>
    </section>
  );
}
