"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/design-system";
import type { Acao } from "@/lib/preparacao/acoes";
import { listarBrutos, mandarParaEdicao, tamanhoLegivel, tirarBruto } from "@/lib/preparacao/brutos";
import { MODOS } from "@/lib/preparacao/regras";
import type { BrutoDaSessao, PedidoAvulso } from "@/lib/preparacao/rotas";
import type { Sessao } from "@/lib/preparacao/tipos";
import { enviarArquivo, MENSAGEM_FALHA } from "@/lib/upload/enviador";

export const DICA_FOTOTECA =
  "Escolha o vídeo pelo app Arquivos. Se ele está na Fototeca, abra o vídeo no app Fotos → Compartilhar → Salvar em Arquivos. Escolher pela Fototeca envia uma cópia com qualidade menor.";

type Local = { chave: string; arquivo: File; estado: "esperando" | "enviando" | "falhou"; pct: number };
const chaveDe = (nome: string, tamanho: number) => `${nome}:${tamanho}`;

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

type WakeLock = { release(): Promise<void> };

/** Envio do bruto do iPhone direto para a nuvem, um arquivo de cada vez, com retomada; depois, mandar para edição. */
export function EnvioBruto({ sessao, podeEditar, despachar, aoMandado, adicionando, aoConcluirAdicao }: Props) {
  const [servidor, setServidorEstado] = useState<BrutoDaSessao[]>([]);
  // o envio roda fora do render: lê a lista mais nova pelo ref
  const servidorRef = useRef<BrutoDaSessao[]>([]);
  const setServidor = useCallback((l: BrutoDaSessao[]) => {
    servidorRef.current = l;
    setServidorEstado(l);
  }, []);
  const [locais, setLocais] = useState<Local[]>([]);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [mandando, setMandando] = useState(false);
  const enviando = useRef(false);
  const avulso = sessao.tipo === "avulso";

  const atualizar = useCallback(async () => {
    try {
      setServidor(await listarBrutos(sessao.id));
    } catch {
      // segue com o que tem
    }
  }, [sessao.id, setServidor]);
  useEffect(() => {
    listarBrutos(sessao.id)
      .then(setServidor)
      .catch(() => {});
  }, [sessao.id, setServidor]);

  const fila = useRef<Local[]>([]);
  async function processar() {
    if (enviando.current) return;
    enviando.current = true;
    let trava: WakeLock | null = null;
    try {
      trava = (await (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<WakeLock> } }).wakeLock?.request("screen")) ?? null;
    } catch {
      trava = null;
    }
    while (fila.current.length) {
      const l = fila.current[0];
      setLocais((xs) => xs.map((x) => (x.chave === l.chave ? { ...x, estado: "enviando" } : x)));
      const atual = servidorRef.current;
      const doServidor = atual.find((b) => chaveDe(b.nome, b.tamanho) === l.chave);
      const ordem = doServidor?.ordem ?? Math.max(0, ...atual.map((b) => b.ordem)) + 1;
      try {
        await enviarArquivo(l.arquivo, {
          sessaoId: sessao.id,
          ordem,
          aoProgredir: (a, t) => setLocais((xs) => xs.map((x) => (x.chave === l.chave ? { ...x, pct: Math.round((a / t) * 100) } : x))),
        });
        setLocais((xs) => xs.filter((x) => x.chave !== l.chave));
        const lista = await listarBrutos(sessao.id).catch(() => null);
        if (lista) setServidor(lista);
      } catch {
        setLocais((xs) => xs.map((x) => (x.chave === l.chave ? { ...x, estado: "falhou" } : x)));
        setMensagem(MENSAGEM_FALHA);
      }
      fila.current.shift();
    }
    await trava?.release().catch(() => {});
    enviando.current = false;
  }

  function escolher(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setMensagem(null);
    const novos = [...arquivos].map((f) => ({ chave: chaveDe(f.name, f.size), arquivo: f, estado: "esperando" as const, pct: 0 }));
    const chaves = new Set(locais.map((x) => x.chave));
    const entram = novos.filter((n) => !chaves.has(n.chave) && !servidor.some((b) => b.status === "enviado" && chaveDe(b.nome, b.tamanho) === n.chave));
    setLocais((xs) => [...xs, ...entram]);
    fila.current.push(...entram);
    void processar();
  }

  function tentarDeNovo(l: Local) {
    setLocais((xs) => xs.map((x) => (x.chave === l.chave ? { ...x, estado: "esperando", pct: 0 } : x)));
    fila.current.push(l);
    void processar();
  }

  async function mandar() {
    setMandando(true);
    const r = await mandarParaEdicao(sessao.id);
    setMandando(false);
    if (r.ok) aoMandado();
    else setMensagem(r.mensagem);
  }

  const emAndamento = locais.some((l) => l.estado !== "falhou") || servidor.some((b) => b.status === "enviando" && !locais.some((l) => l.chave === chaveDe(b.nome, b.tamanho)));
  const prontos = servidor.filter((b) => b.status === "enviado");
  const podeMandar = prontos.length > 0 && !emAndamento && !locais.length && !servidor.some((b) => b.status === "enviando");
  const pedido = sessao.pedido as PedidoAvulso | undefined;
  const linhasServidor = servidor.filter((b) => b.status !== "falhou" && !locais.some((l) => l.chave === chaveDe(b.nome, b.tamanho)));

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
                    <Button size="sm" variant="ghost" onClick={async () => (await tirarBruto(b.id), void atualizar())}>
                      Tirar da lista
                    </Button>
                  ) : null}
                </>
              )}
            </li>
          ))}
          {locais.map((l) => (
            <li key={l.chave}>
              <span className="envio-nome">{l.arquivo.name}</span>
              <span className="caption">{tamanhoLegivel(l.arquivo.size)}</span>
              {l.estado === "falhou" ? (
                <>
                  <span className="envio-estado">Falhou</span>
                  <Button size="sm" variant="secondary" onClick={() => tentarDeNovo(l)}>
                    Tentar de novo
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setLocais((xs) => xs.filter((x) => x.chave !== l.chave))}>
                    Tirar da lista
                  </Button>
                </>
              ) : (
                <span className="envio-estado">
                  {l.estado === "enviando" ? `Enviando ${l.pct}%` : "Na fila"}
                  <progress max={100} value={l.pct} aria-label={`Envio de ${l.arquivo.name}`} />
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {locais.some((l) => l.estado !== "falhou") ? <p className="body-sm envio-aberto">Deixe o app aberto até terminar.</p> : null}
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
