"use client";

import { Card, DatePicker, SegmentedControl } from "@/design-system";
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
type Destino = { parte: "brutos" | "editados"; filtro: string; recorte: "brutos" | "editados" | "postados" | null };

/** 22: um número do painel que abre a lista dos itens que ele conta. */
function Numero({ rotulo, valor, destino, aoAbrir }: { rotulo: string; valor: React.ReactNode; destino: Destino; aoAbrir: (d: Destino) => void }) {
  return (
    // botão com o visual do StatCard (o StatCard é um div e não pode ficar dentro de um botão)
    <button type="button" className="cs-card cs-stat acv-card-botao" onClick={() => aoAbrir(destino)}>
      <span className="cs-stat-label">{rotulo}</span>
      <span className="cs-stat-value">{valor}</span>
    </button>
  );
}

export function Painel({ acervo, periodo, hoje, aoMudar, aoAbrir }: { acervo: Acervo; periodo: Periodo; hoje: string; aoMudar: (p: Periodo) => void; aoAbrir: (d: Destino) => void }) {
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
        <Numero rotulo="Brutos enviados" valor={p.minutos ? <>{p.brutos}<small className="caption"> · {p.minutos} min</small></> : p.brutos} destino={{ parte: "brutos", filtro: "", recorte: "brutos" }} aoAbrir={aoAbrir} />
        <Numero rotulo="Vídeos editados" valor={p.editados} destino={{ parte: "editados", filtro: "", recorte: "editados" }} aoAbrir={aoAbrir} />
        <Numero rotulo="Postados" valor={p.postados} destino={{ parte: "editados", filtro: "postados", recorte: "postados" }} aoAbrir={aoAbrir} />
        <Numero rotulo="Faltam postar" valor={p.faltaPostar} destino={{ parte: "editados", filtro: "nao_postados", recorte: null }} aoAbrir={aoAbrir} />
        <Numero rotulo="Produtos" valor={p.produtos} destino={{ parte: "editados", filtro: "", recorte: "editados" }} aoAbrir={aoAbrir} />
        <Numero rotulo="Aprovação" valor={p.aprovacao === null ? "—" : <>{Math.round(p.aprovacao * 100)}%<small className="caption acv-base">dos revisados</small></>} destino={{ parte: "editados", filtro: "", recorte: "editados" }} aoAbrir={aoAbrir} />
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
