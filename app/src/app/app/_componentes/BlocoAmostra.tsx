"use client";

import { useState } from "react";
import { Button, DatePicker } from "@/design-system";
import type { AmostraComSituacao } from "@/lib/produtos/amostras";
import { SeloAmostra } from "../produtos/_componentes/SeloAmostra";
import "./amostras.css";
import { useAmostra } from "./useAmostra";

type Aberto = { tipo: "recebi" } | { tipo: "entrega"; entrega: "video" | "live" } | null;
const NOME = { video: "vídeo", live: "live" } as const;
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** 16/24: uma amostra — prazo, "Postei vídeo"/"Fiz live", "Recebi" e o histórico das entregas. */
export function BlocoAmostra({ produtoId, item, hoje, podeEditar, rotulo, sobre, aoEntregar }: { produtoId: string; item: AmostraComSituacao; hoje: string; podeEditar: boolean; rotulo: string; sobre?: React.ReactNode; /** 29: o card some depois da entrega; quem mostra o Desfazer é a lista */ aoEntregar?(entregaId: string, tipo: "video" | "live"): void }) {
  const { amostra: a, situacao: s, entregas } = item;
  const { enviar, enviando, erro, setErro } = useAmostra();
  const [aberto, setAberto] = useState<Aberto>(null);
  const [mudando, setMudando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [data, setData] = useState(hoje);
  const aberta = s.estado === "contando" || s.estado === "vencido";
  const abrir = (x: Aberto) => (setData(x?.tipo === "recebi" && a.recebidoEm ? a.recebidoEm : hoje), setErro(""), setAberto(x));

  async function salvar() {
    if (!aberto) return;
    if (aberto.tipo === "entrega") {
      if (a.recebidoEm && data < a.recebidoEm) return setErro("A data não pode ser antes do recebimento.");
      const r = await enviar({ acao: "entregar", produtoId, amostraId: a.id, tipo: aberto.entrega, feitoEm: data });
      if (r) {
        setAberto(null);
        if (typeof r.entregaId === "string") aoEntregar?.(r.entregaId, aberto.entrega);
      }
      return;
    }
    if (await enviar({ acao: "mudar", amostraId: a.id, controle: "prazo", recebidoEm: data })) (setAberto(null), setMudando(false));
  }

  return (
    <div className="amostra-bloco" role="group" aria-label={rotulo}>
      {sobre}
      <div className="amostra-bloco-topo">
        <SeloAmostra situacao={s} />
      </div>
      {a.controle === "prazo" && a.recebidoEm && s.venceEm ? <p className="caption">{`Recebida em ${ddmm(a.recebidoEm)} · vence em ${ddmm(s.venceEm)} · vídeo ou live até lá`}</p> : null}
      {entregas.length ? (
        <ul className="produto-linhas">
          {entregas.map((e) => (
            <li key={e.id}>
              <span className="produto-linha-txt">
                <b>{`${e.tipo === "live" ? "Live" : "Vídeo"} em ${ddmm(e.feitoEm)}`}</b>
                <span className="caption">{e.origem === "app" ? "marcado como postado no app" : "marcado à mão"}</span>
              </span>
              {podeEditar && e.origem === "manual" ? (
                <Button size="auto" variant="ghost" disabled={enviando} aria-label={`Desfazer ${NOME[e.tipo]} de ${ddmm(e.feitoEm)}`} onClick={() => void enviar({ acao: "desfazer", entregaId: e.id })}>
                  Desfazer
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {podeEditar ? (
        <>
          <div className="produto-botoes">
            {aberta ? (
              <>
                <Button size="auto" variant="primary" onClick={() => abrir({ tipo: "entrega", entrega: "video" })}>
                  Postei vídeo
                </Button>
                <Button size="auto" onClick={() => abrir({ tipo: "entrega", entrega: "live" })}>
                  Fiz live
                </Button>
              </>
            ) : null}
            {s.estado === "aguardando" ? (
              <Button size="auto" variant="primary" onClick={() => abrir({ tipo: "recebi" })}>
                Recebi
              </Button>
            ) : null}
            <Button size="auto" variant="secondary" aria-expanded={mudando} onClick={() => (setMudando((m) => !m), setRemovendo(false))}>
              Mudar
            </Button>
          </div>
          {mudando ? (
            <div className="produto-botoes" role="group" aria-label="Mudar a amostra">
              {a.controle === "prazo" ? (
                <>
                  <Button size="auto" variant="secondary" onClick={() => abrir({ tipo: "recebi" })}>
                    Corrigir data de recebimento
                  </Button>
                  <Button size="auto" variant="secondary" disabled={enviando} onClick={() => void enviar({ acao: "mudar", amostraId: a.id, controle: "aguardando" })}>
                    Ainda não recebi
                  </Button>
                </>
              ) : null}
              {removendo ? (
                <Button size="auto" variant="secondary" className="cs-btn-perigo" disabled={enviando} onClick={() => void enviar({ acao: "remover", amostraId: a.id })}>
                  Confirmar remoção
                </Button>
              ) : (
                <Button size="auto" variant="secondary" onClick={() => setRemovendo(true)}>
                  Remover amostra
                </Button>
              )}
            </div>
          ) : null}
          {aberto ? (
            <div className="produto-amostra-form">
              <DatePicker
                label={aberto.tipo === "entrega" ? "Quando" : "Recebi em"}
                value={data}
                max={hoje}
                min={aberto.tipo === "entrega" && a.recebidoEm ? a.recebidoEm : undefined}
                onChange={(e) => setData(e.target.value)}
                help={aberto.tipo === "recebi" ? "O TikTok dá 14 dias a partir daqui para o vídeo ou a live." : undefined}
              />
              <div className="produto-botoes">
                <Button size="auto" variant="primary" disabled={enviando || !data} onClick={() => void salvar()}>
                  Salvar
                </Button>
                <Button size="auto" variant="ghost" onClick={() => setAberto(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : null}
          {erro ? <p className="produto-erro caption" role="alert">{erro}</p> : null}
        </>
      ) : null}
    </div>
  );
}
