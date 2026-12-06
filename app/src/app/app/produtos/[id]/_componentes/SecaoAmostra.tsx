"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, DatePicker } from "@/design-system";
import type { Controle, Entrega, SituacaoAmostra } from "@/lib/produtos/amostras";
import { SeloAmostra } from "../../_componentes/SeloAmostra";

export interface DadosAmostra {
  produtoId: string;
  controle: Controle;
  recebidoEm: string | null;
  situacao: SituacaoAmostra;
  entregas: Entrega[];
  /** Dia de hoje em Brasília. */
  hoje: string;
}
type Aberto = { tipo: "situacao"; controle: Controle } | { tipo: "entrega"; entrega: "video" | "live" } | null;

const SITUACOES: { valor: Controle; rotulo: string }[] = [
  { valor: "prazo", rotulo: "Recebi" },
  { valor: "aguardando", rotulo: "Ainda não recebi" },
  { valor: "antigo", rotulo: "Produto antigo" },
];
const NOME = { video: "vídeo", live: "live" } as const;
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ERROS: Record<string, string> = { data_invalida: "A data não pode ser depois de hoje." };

/** 16: amostra do produto — prazo de 14 dias do TikTok, "Postei vídeo"/"Fiz live" e o histórico. */
export function SecaoAmostra({ dados, podeEditar }: { dados: DadosAmostra; podeEditar: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState<Aberto>(null);
  const [data, setData] = useState(dados.hoje);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [mudando, setMudando] = useState(false);
  const { situacao: s } = dados;

  async function enviar(corpo: unknown) {
    setEnviando(true);
    setErro("");
    try {
      const r = await fetch("/api/produtos/amostra", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
      if (!r.ok) {
        const { erro: e } = (await r.json().catch(() => ({}))) as { erro?: string };
        return setErro(ERROS[e ?? ""] ?? "Não consegui salvar agora.");
      }
      setAberto(null);
      setMudando(false);
      router.refresh();
    } catch {
      setErro("Não consegui salvar agora.");
    } finally {
      setEnviando(false);
    }
  }
  const abrir = (a: Aberto) => (
    setData(a?.tipo === "situacao" && dados.recebidoEm ? dados.recebidoEm : dados.hoje), setErro(""), setAberto(a)
  );
  function salvar() {
    if (!aberto) return;
    if (aberto.tipo === "entrega" && dados.recebidoEm && data < dados.recebidoEm) return setErro("A data não pode ser antes do recebimento.");
    if (aberto.tipo === "entrega") return enviar({ acao: "entregar", produtoId: dados.produtoId, tipo: aberto.entrega, feitoEm: data });
    return enviar({ acao: "definir", produtoId: dados.produtoId, controle: aberto.controle, ...(aberto.controle === "prazo" ? { recebidoEm: data } : {}) });
  }

  return (
    <section className="produto-secao produto-amostra" aria-label="Amostra">
      <div className="produto-secao-topo">
        <h2 className="h3">Amostra</h2>
        <SeloAmostra situacao={s} />
      </div>
      {dados.controle === "prazo" && dados.recebidoEm ? (
        <p className="caption">{`Recebida em ${ddmm(dados.recebidoEm)} · vence em ${ddmm(s.venceEm!)} · vídeo ou live até lá`}</p>
      ) : null}
      {dados.entregas.length ? (
        <ul className="produto-linhas">
          {dados.entregas.map((e) => (
            <li key={e.id}>
              <span className="produto-linha-txt">
                <b>{`${e.tipo === "live" ? "Live" : "Vídeo"} em ${ddmm(e.feitoEm)}`}</b>
                <span className="caption">{e.origem === "app" ? "marcado como postado no app" : "marcado à mão"}</span>
              </span>
              {podeEditar && e.origem === "manual" ? (
                <Button size="auto" variant="ghost" disabled={enviando} aria-label={`Desfazer ${NOME[e.tipo]} de ${ddmm(e.feitoEm)}`} onClick={() => enviar({ acao: "desfazer", entregaId: e.id })}>
                  Desfazer
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {podeEditar ? (
        <>
          {dados.controle === "prazo" ? (
            <div className="produto-botoes">
              <Button size="auto" variant="primary" onClick={() => abrir({ tipo: "entrega", entrega: "video" })}>
                Postei vídeo
              </Button>
              <Button size="auto" onClick={() => abrir({ tipo: "entrega", entrega: "live" })}>
                Fiz live
              </Button>
            </div>
          ) : null}
          <div className="produto-botoes">
            <Button size="auto" variant="secondary" aria-expanded={mudando} onClick={() => setMudando((m) => !m)}>
              Mudar situação
            </Button>
          </div>
          {mudando ? (
          <div className="produto-botoes" role="group" aria-label="Situação da amostra">
            {SITUACOES.filter((x) => x.valor !== dados.controle || x.valor === "prazo").map((x) => (
              <Button
                key={x.valor}
                size="auto"
                variant="secondary"
                aria-pressed={aberto?.tipo === "situacao" && aberto.controle === x.valor}
                onClick={() => (x.valor === "prazo" ? abrir({ tipo: "situacao", controle: "prazo" }) : enviar({ acao: "definir", produtoId: dados.produtoId, controle: x.valor }))}
              >
                {x.valor === "prazo" && dados.controle === "prazo" ? "Corrigir data de recebimento" : x.rotulo}
              </Button>
            ))}
          </div>
          ) : null}
          {aberto ? (
            <div className="produto-amostra-form">
              <DatePicker
                label={aberto.tipo === "entrega" ? "Quando" : "Recebi em"}
                value={data}
                max={dados.hoje}
                min={aberto.tipo === "entrega" && dados.recebidoEm ? dados.recebidoEm : undefined}
                onChange={(e) => setData(e.target.value)}
                help={aberto.tipo === "situacao" ? "O TikTok dá 14 dias a partir daqui para o vídeo ou a live." : undefined}
              />
              <div className="produto-botoes">
                <Button size="auto" variant="primary" disabled={enviando || !data} onClick={salvar}>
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
    </section>
  );
}
