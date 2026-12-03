"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, Card, Chip } from "@/design-system";
import { idDoAparelho, resumo } from "@/lib/aparelho/capacidades";
import * as medirReal from "@/lib/aparelho/medir";
import type { JanelaPreparada } from "@/lib/aparelho/medir";
import type { Camera, Gravacao, Janela, Resultado } from "@/lib/aparelho/tipos";
import { desenharExemplo } from "./desenho";
import { PassoJanela } from "./PassoJanela";

export type Medir = Pick<typeof medirReal, "abrirCamera" | "gravarAmostra" | "pararTudo" | "suportaJanela" | "prepararJanela" | "lerAmbiente">;

const TIPO = (f?: string) => (f ? f.split(/[/;]/)[1].toUpperCase() : "");
const MB = (b?: number) => (b ? `${(b / 1e6).toFixed(1).replace(".", ",")} MB` : "");

function textoCamera(c: Camera): string {
  if (c.estado === "negado") return "Você não liberou a câmera. Libere a câmera e o microfone para este site nos Ajustes do aparelho e teste de novo.";
  if (c.estado !== "ok") return c.estado === "erro" ? `A câmera deu erro${c.erro ? `: ${c.erro}` : ""}.` : "Não encontrei câmera neste aparelho.";
  const max = c.maxLargura && c.maxAltura ? ` (aceita até ${c.maxLargura}×${c.maxAltura}${c.maxQps ? ` a ${Math.round(c.maxQps)} qps` : ""})` : "";
  const mic = c.microfone ? ` · microfone ${c.microfone === "negado" ? "não liberado" : "não encontrado"}` : "";
  return `${c.largura}×${c.altura} a ${c.qps ? Math.round(c.qps) : "?"} qps${max}${mic}`;
}
function textoGravacao(g: Gravacao): string {
  if (g.estado !== "ok") return g.estado === "erro" ? `A gravação deu erro${g.erro ? `: ${g.erro}` : ""}.` : "Este aparelho não grava pelo app.";
  const p = g.largura && g.altura ? ` · ${Math.min(g.largura, g.altura)}p` : "";
  return `${TIPO(g.formato)}${p} · ${g.mbps} Mb/s · ${MB(g.bytes)}`;
}
const nada = () => () => {};
const novoId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
const armazem = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Mais → Testar meu aparelho: câmera frontal, amostra de 10 s e janelinha flutuante; envia o resultado. */
export function TesteAparelho({ medir = medirReal }: { medir?: Medir }) {
  const [camera, setCamera] = useState<Camera | null>(null);
  const [gravacao, setGravacao] = useState<Gravacao | null>(null);
  const [janela, setJanela] = useState<Janela | null>(null);
  const [rodando, setRodando] = useState<"camera" | "gravando" | "janela" | "enviando" | null>(null);
  const [falta, setFalta] = useState(0);
  const [amostra, setAmostra] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<Resultado | null>(null);
  const [erroEnvio, setErroEnvio] = useState(false);
  // no servidor não há document: o passo 3 só decide no aparelho
  const suporta = useSyncExternalStore(nada, () => medir.suportaJanela(), () => null);
  const stream = useRef<MediaStream | null>(null);
  const aberta = useRef<JanelaPreparada | null>(null);
  const preparada = useRef<JanelaPreparada | null>(null);
  const palco = useRef<HTMLDivElement | null>(null);
  const montado = useRef(true);
  const [preparadaOk, setPreparadaOk] = useState(false);
  const saiuEm = useRef<number | null>(null);
  const previa = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    function aoMudar() {
      if (!aberta.current) return;
      if (document.visibilityState === "hidden") saiuEm.current = Date.now();
      else if (saiuEm.current) {
        const foraS = Math.round((Date.now() - saiuEm.current) / 100) / 10;
        const j = aberta.current;
        setJanela((x) => (x ? { ...x, foraS, abertaAoVoltar: j.aberta(), botoes: j.botoes() } : x));
        saiuEm.current = null;
      }
    }
    montado.current = true;
    document.addEventListener("visibilitychange", aoMudar);
    return () => {
      montado.current = false;
      document.removeEventListener("visibilitychange", aoMudar);
      medir.pararTudo(stream.current);
      stream.current = null;
      aberta.current = null;
    };
  }, [medir]);
  // janelinha preparada antes do toque (vídeo já tocando, à vista como prévia): o iPhone só abre no gesto
  useEffect(() => {
    if (suporta !== true) return;
    let vivo = true;
    medir
      .prepararJanela(desenharExemplo)
      .then((h) => {
        if (!vivo) return h.fechar();
        preparada.current = h;
        h.video.className = "aparelho-palco-video";
        palco.current?.appendChild(h.video);
        setPreparadaOk(true);
      })
      .catch(() => {
        if (vivo) setJanela({ estado: "erro", abriu: false, abertaAoVoltar: null, foraS: null, botoes: [], resposta: null, numero: null, erro: "não preparou" });
      });
    return () => {
      vivo = false;
      preparada.current?.fechar();
      preparada.current = null;
    };
  }, [medir, suporta]);
  useEffect(() => () => { if (amostra) URL.revokeObjectURL(amostra); }, [amostra]);
  useEffect(() => {
    if (previa.current && stream.current && camera?.estado === "ok" && !gravacao) previa.current.srcObject = stream.current;
  }, [camera, gravacao]);

  async function testarCamera() {
    setRodando("camera");
    medir.pararTudo(stream.current);
    const r = await medir.abrirCamera();
    if (!montado.current) return medir.pararTudo(r.stream);
    stream.current = r.stream;
    setCamera(r.camera);
    if (r.camera.estado !== "ok") setGravacao({ estado: "nao_suportado" });
    setRodando(null);
  }
  async function gravar() {
    if (!stream.current) return;
    setRodando("gravando");
    setFalta(10);
    const conta = setInterval(() => setFalta((n) => Math.max(0, n - 1)), 1000);
    const gravando = stream.current;
    const r = await medir.gravarAmostra(gravando);
    clearInterval(conta);
    medir.pararTudo(gravando);
    if (!montado.current) return;
    stream.current = null;
    setGravacao(r.gravacao);
    if (r.blob) setAmostra(URL.createObjectURL(r.blob));
    setRodando(null);
  }
  /** Sem await antes de entrar(): o pedido da janelinha precisa sair no mesmo toque. */
  function abrirJanela() {
    const h = preparada.current;
    if (!h) return;
    setRodando("janela");
    h.entrar().then(
      () => {
        aberta.current = h;
        setJanela({ estado: "ok", abriu: true, abertaAoVoltar: null, foraS: null, botoes: [], resposta: null, numero: null });
        setRodando(null);
      },
      (e: unknown) => {
        // não abriu agora (gesto, permissão): fica como não testado e dá para tentar de novo
        setJanela({ estado: "erro", abriu: false, abertaAoVoltar: null, foraS: null, botoes: [], resposta: null, numero: null, erro: String((e as Error)?.message ?? e).slice(0, 200) });
        setRodando(null);
      },
    );
  }
  const semJanela: Janela = { estado: "nao_suportado", abriu: false, abertaAoVoltar: null, foraS: null, botoes: [], resposta: "nem_apareceu", numero: null };
  const janelaFinal = suporta === false ? semJanela : janela;
  const pronto = !!camera && !!gravacao && !!janelaFinal && (janelaFinal.estado !== "ok" || !!janelaFinal.resposta) && rodando === null;

  async function enviar() {
    if (!camera || !gravacao || !janelaFinal) return;
    setRodando("enviando");
    setErroEnvio(false);
    const j = aberta.current;
    try {
      const resultado: Resultado = {
        versao: 1,
        camera,
        gravacao,
        janela: j ? { ...janelaFinal, botoes: j.botoes() } : janelaFinal,
        ambiente: await medir.lerAmbiente(),
      };
      const r = await fetch("/api/aparelho/salvar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aparelhoId: idDoAparelho(armazem(), novoId), resultado }),
      });
      if (!r.ok) throw new Error(String(r.status));
      preparada.current?.fechar();
      preparada.current = null;
      aberta.current = null;
      setEnviado(resultado);
    } catch {
      setErroEnvio(true);
    }
    setRodando(null);
  }

  if (enviado) {
    return (
      <Card>
        <h2 className="h3">Resultado enviado</h2>
        <div className="aparelho-selos">{resumo(enviado).map((s) => <Chip key={s}>{s}</Chip>)}</div>
      </Card>
    );
  }
  return (
    <div className="aparelho">
      <Card>
        <h2 className="h3">1. Câmera frontal</h2>
        {camera ? <p className="body-sm aparelho-res">{textoCamera(camera)}</p> : null}
        {camera?.estado === "ok" && !gravacao ? <video ref={previa} className="aparelho-previa" autoPlay muted playsInline /> : null}
        {!camera || camera.estado !== "ok" ? (
          <Button variant="secondary" size="auto" onClick={testarCamera} disabled={rodando !== null}>
            {rodando === "camera" ? "Abrindo…" : camera ? "Testar de novo" : "Testar a câmera"}
          </Button>
        ) : null}
      </Card>
      <Card>
        <h2 className="h3">2. Gravação</h2>
        {camera && camera.estado !== "ok" ? <p className="body-sm aparelho-res">Não deu para testar sem a câmera.</p> : null}
        {gravacao && camera?.estado === "ok" ? <p className="body-sm aparelho-res">{textoGravacao(gravacao)}</p> : null}
        {amostra ? <video className="aparelho-amostra" src={amostra} controls playsInline /> : null}
        {camera?.estado === "ok" && !gravacao ? (
          <Button variant="secondary" size="auto" onClick={gravar} disabled={rodando !== null}>
            {rodando === "gravando" ? `Gravando… ${falta}` : "Gravar 10 s"}
          </Button>
        ) : null}
        {!camera ? <p className="body-sm aparelho-res">Primeiro a câmera.</p> : null}
      </Card>
      <Card>
        <h2 className="h3">3. Janela flutuante</h2>
        {suporta ? <div ref={palco} className="aparelho-palco" aria-hidden /> : null}
        <PassoJanela
          suporta={suporta !== false}
          janela={janela}
          abrindo={rodando === "janela" || !preparadaOk}
          aoAbrir={abrirJanela}
          aoResponder={(m) => setJanela((x) => (x ? { ...x, ...m } : x))}
        />
      </Card>
      {erroEnvio ? <p className="body-sm aparelho-erro" role="alert">Não consegui enviar. Confira a internet e tente de novo.</p> : null}
      <Button variant="accent" size="auto" block onClick={enviar} disabled={!pronto}>
        {rodando === "enviando" ? "Enviando…" : "Enviar resultado"}
      </Button>
    </div>
  );
}
