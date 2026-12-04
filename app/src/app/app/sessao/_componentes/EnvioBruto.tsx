"use client";

import type { Nivel } from "@/lib/edicao/niveis";
import { EscolhaNivel } from "./EscolhaNivel";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/design-system";
import type { Acao } from "@/lib/preparacao/acoes";
import { listarBrutos, mandarParaEdicao, tamanhoLegivel, tirarBruto } from "@/lib/preparacao/brutos";
import { envios, type Envio } from "@/lib/preparacao/envios";
import { MODOS } from "@/lib/preparacao/regras";
import type { BrutoDaSessao, PedidoAvulso } from "@/lib/preparacao/rotas";
import type { Sessao } from "@/lib/preparacao/tipos";

export const DICA_FOTOTECA =
  "Escolha o vídeo pelo app Arquivos. Se ele está na Fototeca, abra o vídeo no app Fotos → Compartilhar → Salvar em Arquivos. Escolher pela Fototeca envia uma cópia com qualidade menor.";

const chaveDe = (nome: string, tamanho: number) => `${nome}:${tamanho}`;
const NENHUM: Envio[] = [];

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
  /** Depois de mandar: busca a versão nova (etapa gravado). */
  aoMandado(): void;
  /** Só adicionar arquivo a uma sessão já mandada (sem o botão de mandar). */
  adicionando?: boolean;
  aoConcluirAdicao?(): void;
}

/** Envio do bruto do iPhone direto para a nuvem (fila do app, um arquivo de cada vez, com retomada); depois, mandar para edição. */
export function EnvioBruto({ sessao, podeEditar, despachar, aoMandado, adicionando, aoConcluirAdicao }: Props) {
  const [servidor, setServidor] = useState<BrutoDaSessao[]>([]);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [mandando, setMandando] = useState(false);
  const [nivel, setNivel] = useState<Nivel>("pro");
  const locais = useSyncExternalStore(envios.assinar, () => envios.lista(sessao.id), () => NENHUM);
  const versaoFila = useSyncExternalStore(envios.assinar, envios.versao, () => 0);
  const avulso = sessao.tipo === "avulso";
  // 08c: único e avulso seguem o caminho de sempre; a escolha é da sessão normal
  const comEscolha = !sessao.tipo || sessao.tipo === "normal";

  const atualizar = useCallback(() => {
    listarBrutos(sessao.id)
      .then(setServidor)
      .catch(() => {});
  }, [sessao.id]);
  // busca a lista do servidor ao abrir e a cada mudança da fila (terminou, falhou, saiu)
  useEffect(() => {
    listarBrutos(sessao.id)
      .then(setServidor)
      .catch(() => {});
  }, [sessao.id, versaoFila]);

  function escolher(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setMensagem(null);
    const jaEnviados = new Set(servidor.filter((b) => b.status === "enviado").map((b) => chaveDe(b.nome, b.tamanho)));
    envios.adicionar(
      sessao.id,
      [...arquivos].filter((f) => !jaEnviados.has(chaveDe(f.name, f.size))),
    );
  }

  async function mandar() {
    setMandando(true);
    const r = await mandarParaEdicao(sessao.id, comEscolha ? nivel : "pro");
    setMandando(false);
    if (r.ok) aoMandado();
    else setMensagem(r.mensagem);
  }

  const emAndamento = locais.some((l) => l.estado !== "falhou");
  const prontos = servidor.filter((b) => b.status === "enviado");
  const brutoS = prontos.length && prontos.every((b) => typeof b.duracaoS === "number") ? prontos.reduce((t, b) => t + (b.duracaoS ?? 0), 0) : null;
  const podeMandar = prontos.length > 0 && !locais.length && !servidor.some((b) => b.status === "enviando");
  const pedido = sessao.pedido as PedidoAvulso | undefined;
  const localDe = (b: BrutoDaSessao) => locais.some((l) => chaveDe(l.nome, l.tamanho) === chaveDe(b.nome, b.tamanho));
  const linhasServidor = servidor.filter((b) => b.status !== "falhou" && !localDe(b));

  return (
    <section className="envio">
      <h2 className="h2">{adicionando ? "Adicionar outro arquivo" : avulso ? "Envie o vídeo" : "Envie o bruto"}</h2>
      {podeEditar ? (
        <>
          <p className="body-sm envio-dica">{DICA_FOTOTECA}</p>
          <label className="cs-btn cs-btn-primary cs-btn-auto envio-escolher">
            Escolher no app Arquivos
            <input
              type="file"
              accept="video/quicktime,video/mp4,.mov,.mp4"
              multiple
              className="envio-input"
              onChange={(e) => {
                escolher(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </>
      ) : null}
      {linhasServidor.length || locais.length ? (
        <ul className="envio-lista">
          {linhasServidor.map((b) => (
            <li key={b.id}>
              <span className="envio-nome">{b.nome}</span>
              <span className="caption">{tamanhoLegivel(b.tamanho)}</span>
              {b.status === "enviado" ? (
                <span className="envio-estado envio-ok">Enviado</span>
              ) : (
                <>
                  <span className="envio-estado">Pela metade: escolha o mesmo arquivo para continuar.</span>
                  {podeEditar ? (
                    <Button size="sm" variant="ghost" onClick={() => void tirarBruto(b.id).catch(() => {}).finally(atualizar)}>
                      Tirar da lista
                    </Button>
                  ) : null}
                </>
              )}
            </li>
          ))}
          {locais.map((l) => (
            <li key={l.chave}>
              <span className="envio-nome">{l.nome}</span>
              <span className="caption">{tamanhoLegivel(l.tamanho)}</span>
              {l.estado === "falhou" ? (
                <>
                  <span className="envio-estado">{l.erro ?? "Falhou"}</span>
                  {podeEditar ? (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => envios.tentarDeNovo(sessao.id, l.chave)}>
                        Tentar de novo
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void envios.remover(sessao.id, l.chave)}>
                        Tirar da lista
                      </Button>
                    </>
                  ) : null}
                </>
              ) : (
                <span className="envio-estado">
                  {l.estado === "enviando" ? `Enviando ${l.pct}%` : "Na fila"}
                  <progress max={100} value={l.pct} aria-label={`Envio de ${l.nome}`} />
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {emAndamento ? <p className="body-sm envio-aberto">Deixe o app aberto até terminar.</p> : null}
      {mensagem ? (
        <p className="prep-aviso" role="status">
          {mensagem}
        </p>
      ) : null}
      {podeEditar && !adicionando ? (
        <>
          <p className="caption">
            {avulso
              ? `Pedido: ${[pedido?.o_que.cortes && "cortes", pedido?.o_que.audio && "áudio", pedido?.o_que.textos && "textos", pedido?.o_que.curto && "cortes curtos"].filter(Boolean).join(", ") || "sem pedido"}`
              : `Montagem: ${(MODOS[sessao.modo ?? "aleatorio"] ?? MODOS.aleatorio)[0].toLowerCase()}`}
          </p>
          {comEscolha ? <EscolhaNivel valor={nivel} brutoS={brutoS} aoMudar={setNivel} /> : null}
          <Button variant="accent" size="auto" block disabled={!podeMandar || mandando} onClick={mandar}>
            Mandar para edição
          </Button>
          {avulso ? null : (
            <Button variant="ghost" size="auto" onClick={() => despachar({ t: "aindaGravando", agora: Date.now() })}>
              Ops, ainda estou gravando
            </Button>
          )}
        </>
      ) : null}
      {adicionando ? (
        <Button size="auto" variant="secondary" disabled={emAndamento} onClick={aoConcluirAdicao}>
          Pronto
        </Button>
      ) : null}
    </section>
  );
}
