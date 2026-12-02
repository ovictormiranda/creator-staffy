"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, Chip, Modal, SegmentedControl, Switch } from "@/design-system";
import { montarHistorico, type FiltroHistorico, type LinhaHistorico, type SessaoHoje, type VideoHoje } from "@/lib/estudio/hoje";

const STATUS: Record<string, string> = {
  preparando: "Preparando",
  pronto: "Pronto para gravar",
  gravando: "Gravando",
  bruto: "Falta escolher o bruto",
  gravado: "Gravado, esperando os vídeos",
  validando: "Revisando",
  validado: "Revisado",
};
const dataCurta = (dia: string) => dia.split("-").reverse().slice(0, 2).join("/");

export function Historico({ sessoes, videos, nomes }: { sessoes: SessaoHoje[]; videos: VideoHoje[]; nomes: Record<string, string> }) {
  const [filtro, setFiltro] = useState<FiltroHistorico>("todos");
  const [testes, setTestes] = useState(false);
  const [aberta, setAberta] = useState<LinhaHistorico | null>(null);
  const linhas = useMemo(() => montarHistorico(sessoes, videos, new Map(Object.entries(nomes)), filtro, testes), [sessoes, videos, nomes, filtro, testes]);
  const temTestes = sessoes.some((s) => s.teste);
  return (
    <Card>
      <div className="hoje-sec">
        <h2 className="h3">Histórico</h2>
        <SegmentedControl
          label="Filtrar histórico"
          value={filtro}
          onChange={(v) => setFiltro(v as FiltroHistorico)}
          options={[
            { value: "todos", label: "Todos" },
            { value: "gravados", label: "Gravados" },
            { value: "postados", label: "Postados" },
          ]}
        />
      </div>
      {linhas.length === 0 ? (
        <p className="body-sm" style={{ color: "var(--muted)" }}>
          {filtro === "postados" ? "Nenhum vídeo marcado como postado ainda." : "Nenhuma sessão aqui ainda."}
        </p>
      ) : (
        <ul className="hoje-lista">
          {linhas.map((l) => (
            <li key={l.sessaoId}>
              <button type="button" className="hoje-linha" onClick={() => setAberta(l)}>
                <span>
                  <span className="body">{l.titulo}</span> <span className="caption">· {dataCurta(l.dia)}</span>
                  {l.teste ? <span className="caption"> · teste</span> : null}
                </span>
                <Chip tone={l.postados ? "acid" : "neutral"}>
                  {l.postados ? `${l.postados} de ${l.videos} postados` : `${l.videos} vídeos · ${l.aprovados} aprovados`}
                </Chip>
              </button>
            </li>
          ))}
        </ul>
      )}
      {temTestes ? <Switch label="Mostrar sessões de teste" checked={testes} onChange={(e) => setTestes(e.target.checked)} /> : null}
      <Modal open={!!aberta} title={aberta?.titulo ?? ""} description={aberta ? dataCurta(aberta.dia) : undefined} onClose={() => setAberta(null)}>
        {aberta ? (
          <div style={{ display: "grid", gap: "var(--space-2)" }}>
            <p className="body">{STATUS[aberta.status] ?? aberta.status}</p>
            <p className="body-sm" style={{ color: "var(--text-2)" }}>
              {aberta.videos} vídeos · {aberta.aprovados} aprovados · {aberta.postados} postados
            </p>
            <Link className="cs-btn cs-btn-secondary cs-btn-auto" href={`/app/sessao/${aberta.sessaoId}`}>
              Abrir a sessão
            </Link>
          </div>
        ) : null}
      </Modal>
    </Card>
  );
}
