"use client";

import { Card, Chip } from "@/design-system";
import { ESTADO_LEGIVEL } from "@/lib/aparelho/capacidades";
import type { TesteListado } from "@/lib/aparelho/lista";
import type { Resultado } from "@/lib/aparelho/tipos";

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const simNao = (v: boolean | null) => (v === null ? "—" : v ? "sim" : "não");

function Detalhe({ r }: { r: Resultado }) {
  const c = r.camera;
  const g = r.gravacao;
  const j = r.janela;
  const a = r.ambiente;
  return (
    <ul className="body-sm aparelho-detalhe">
      <li>Câmera: {c.estado === "ok" ? `${c.largura}×${c.altura} a ${Math.round(c.qps ?? 0)} qps${c.maxLargura ? ` (aceita até ${c.maxLargura}×${c.maxAltura})` : ""}` : ESTADO_LEGIVEL[c.estado]}</li>
      <li>Gravação: {g.estado === "ok" ? `${g.formato} · ${g.largura ?? "?"}×${g.altura ?? "?"} · ${g.mbps} Mb/s · ${g.duracaoS} s` : ESTADO_LEGIVEL[g.estado]}</li>
      <li>Janela: {ESTADO_LEGIVEL[j.estado]} · abriu: {simNao(j.abriu)} · aberta ao voltar: {simNao(j.abertaAoVoltar)}{j.foraS !== null ? ` · fora ${Math.round(j.foraS)} s` : ""} · botões: {j.botoes.join(", ") || "nenhum"}</li>
      <li>Ambiente: {a.standalone ? "app instalado" : "navegador"} · tela {a.telaL}×{a.telaA} · livre {a.livreMB ?? "?"} MB · tela acesa: {simNao(a.wakeLock)}</li>
      <li className="aparelho-ua">{a.ua}</li>
    </ul>
  );
}

/** Mais, só para o operador: o teste mais recente de cada pessoa em cada aparelho, da creator em uso. */
export function TestesDosAparelhos({ testes }: { testes: TesteListado[] }) {
  return (
    <Card>
      <h2 className="h3">Testes dos aparelhos</h2>
      {testes.length === 0 ? (
        <p className="body-sm" style={{ color: "var(--muted)", marginTop: "var(--space-2)" }}>Ninguém testou o aparelho ainda.</p>
      ) : (
        <ul className="testes-aparelhos">
          {testes.map((t) => (
            <li key={`${t.pessoa}|${t.aparelhoId}`}>
              <p className="body-sm"><b>{t.pessoa}</b> · {t.aparelho} · {quando(t.criadoEm)}</p>
              <div className="testes-selos">{t.selos.map((s) => <Chip key={s}>{s}</Chip>)}</div>
              <details>
                <summary className="body-sm">Ver detalhe</summary>
                <Detalhe r={t.resultado} />
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
