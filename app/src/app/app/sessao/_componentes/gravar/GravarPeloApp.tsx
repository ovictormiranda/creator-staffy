"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { escolherFormato } from "@/lib/aparelho/capacidades";
import * as medir from "@/lib/aparelho/medir";
import type { Camera } from "@/lib/aparelho/tipos";
import { gravarTake, taxaPara, type TakeGravando } from "@/lib/gravacao/camera";
import { guarda as guardaPadrao, type Escritor, type Guarda, type Guardado } from "@/lib/gravacao/guarda";
import { anterior, passo, primeiroNaoFeito, proximo, trocarCenario, trocarParte, type Posicao } from "@/lib/gravacao/navegacao";
import { descartar, filaDosTakes, registrarTake } from "@/lib/gravacao/registro";
import { proximaTentativa, type MarcaTake } from "@/lib/gravacao/tentativas";
import type { Acao } from "@/lib/preparacao/acoes";
import { listarBrutos, marcarBoaNoServidor } from "@/lib/preparacao/brutos";
import { envios as enviosPadrao, type Envio } from "@/lib/preparacao/envios";
import { plano } from "@/lib/preparacao/regras";
import type { BrutoDaSessao } from "@/lib/preparacao/rotas";
import type { Sessao } from "@/lib/preparacao/tipos";
import { BlocoRoteiro } from "./BlocoRoteiro";
import { BarraNavegacao, CenarioTopo, type Ida } from "./Navegacao";
import { FolhaTake, type TentativaNaFolha } from "./FolhaTake";
import { usePrevia } from "./usePrevia";
import "./gravar.css";

type Trava = { release(): Promise<void> };
export interface DepsGravar {
  abrirCamera: typeof medir.abrirCamera;
  pararTudo: typeof medir.pararTudo;
  lerAmbiente: typeof medir.lerAmbiente;
  formato(): string | null;
  gravarTake: typeof gravarTake;
  guarda: Guarda;
  registrarTake: typeof registrarTake;
  filaDosTakes: typeof filaDosTakes;
  descartar: typeof descartar;
  envios: { pausar(): void; retomar(): void; lista(sessaoId: string): Envio[]; assinar(o: () => void): () => void };
  marcarBoaNoServidor: typeof marcarBoaNoServidor;
  listarBrutos: typeof listarBrutos;
  travarTela(): Promise<Trava | null>;
}

const depsPadrao = (): DepsGravar => ({
  abrirCamera: medir.abrirCamera,
  pararTudo: medir.pararTudo,
  lerAmbiente: medir.lerAmbiente,
  formato: () => (typeof MediaRecorder === "undefined" ? null : escolherFormato((t) => MediaRecorder.isTypeSupported?.(t) ?? false)),
  gravarTake,
  guarda: guardaPadrao,
  registrarTake,
  filaDosTakes,
  descartar,
  envios: enviosPadrao,
  marcarBoaNoServidor,
  listarBrutos,
  travarTela: async () => (await (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<Trava> } }).wakeLock?.request("screen")) ?? null,
});

const NOME_PARTE = { gancho: "Gancho", corpo: "Módulo", final: "Final", cena: "Cena" } as const;
const lerModo = (): "parado" | "tele" => {
  try {
    return localStorage.getItem("cs-bloco-modo") === "tele" ? "tele" : "parado";
  } catch {
    return "parado";
  }
};

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
  aoJeitoDeSempre(): void;
  deps?: DepsGravar;
}

/** Jeito 1 (07c2): câmera frontal no app, roteiro por cima, um arquivo por tentativa, guardado no aparelho e enviado pela fila. */
export function GravarPeloApp({ sessao, podeEditar, despachar, aoJeitoDeSempre, deps: d0 }: Props) {
  const deps = useMemo(() => d0 ?? depsPadrao(), [d0]);
  const cs = useMemo(() => plano(sessao), [sessao]);
  const [pos, setPos] = useState<Posicao>(() => primeiroNaoFeito(cs, (sessao.feitos ?? {}) as Record<string, unknown>));
  const [modo, setModo] = useState(lerModo);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [gravando, setGravando] = useState(false);
  const [locais, setLocais] = useState<Guardado[]>([]);
  const [servidor, setServidor] = useState<BrutoDaSessao[]>([]);
  const [folha, setFolha] = useState<{ k: string; atual: string | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  // trava síncrona: dois toques rápidos não abrem dois gravadores, e nada começa enquanto o take anterior é guardado
  const trancado = useRef(false);
  const stream = useRef<MediaStream | null>(null);
  const take = useRef<{ g: TakeGravando; e: Escritor; marca: MarcaTake; formato: string } | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const vivo = useRef(true);
  const sid = sessao.id;
  const p = passo(cs, pos);
  const previa = usePrevia(deps.guarda, sid, folha?.atual ?? null);

  const pendentes = useSyncExternalStore(
    deps.envios.assinar,
    () => deps.envios.lista(sid).length,
    () => 0,
  );

  const atualizar = useCallback(async () => {
    const [l, s] = await Promise.all([deps.guarda.listar(sid), deps.listarBrutos(sid).catch(() => [] as BrutoDaSessao[])]);
    if (!vivo.current) return;
    setLocais(l);
    setServidor(s);
  }, [deps, sid]);

  useEffect(() => {
    vivo.current = true;
    let trava: Trava | null = null;
    // o iPhone solta a tela acesa quando ela sai do app; pede de novo na volta
    const aoVoltar = () => {
      if (document.visibilityState !== "visible" || !vivo.current) return;
      void deps.travarTela().then((t) => {
        if (!vivo.current) return void t?.release().catch(() => {});
        void trava?.release().catch(() => {});
        trava = t;
      }, () => {});
    };
    document.addEventListener("visibilitychange", aoVoltar);
    void (async () => {
      const amb = await deps.lerAmbiente().catch(() => null);
      const a: string[] = [];
      if (amb?.livreMB !== null && amb?.livreMB !== undefined && amb.livreMB < 2000) a.push("Está com pouco espaço no aparelho. Libere espaço antes de gravar muito.");
      if (amb && !amb.standalone) a.push("Instale na Tela de Início para não perder takes guardados no aparelho.");
      trava = await deps.travarTela().catch(() => null);
      const r = await deps.abrirCamera();
      if (!vivo.current) {
        deps.pararTudo(r.stream);
        await trava?.release().catch(() => {});
        return;
      }
      stream.current = r.stream;
      setAvisos(a);
      setCamera(r.camera);
      await atualizar();
    })();
    return () => {
      vivo.current = false;
      document.removeEventListener("visibilitychange", aoVoltar);
      const t = take.current;
      take.current = null;
      // saiu no meio: o que já foi escrito fica no aparelho como tentativa incompleta
      if (t) void t.g.parar().catch(() => {});
      deps.pararTudo(stream.current);
      stream.current = null;
      deps.envios.retomar();
      void trava?.release().catch(() => {});
    };
  }, [deps, atualizar]);

  useEffect(() => {
    if (video.current && stream.current && camera?.estado === "ok") video.current.srcObject = stream.current;
  }, [camera]);

  const tentativasDoTake = (k: string): TentativaNaFolha[] => {
    const l = locais.filter((g) => g.marca.k === k).map((g) => ({ id: `l:${g.nome}`, tentativa: g.marca.tentativa, boa: g.marca.boa, local: true, incompleta: g.marca.incompleta }));
    const nomes = new Set(locais.map((g) => g.nome));
    const s = servidor.filter((b) => b.take?.k === k && !nomes.has(b.nome)).map((b) => ({ id: `s:${b.id}`, tentativa: b.take!.tentativa, boa: b.take!.boa, local: false }));
    return [...l, ...s].sort((a, b) => a.tentativa - b.tentativa);
  };

  async function comecar() {
    const formato = deps.formato();
    if (!stream.current || !formato || take.current || trancado.current) return;
    trancado.current = true;
    setOcupado(true);
    setFolha(null);
    setErro(null);
    setNota(null);
    deps.envios.pausar();
    try {
      // número da tentativa pelo que está guardado agora (não pela tela, que pode estar atrasada)
      const agora = await deps.guarda.listar(sid);
      const existentes = [...agora.map((g) => g.marca), ...servidor.flatMap((b) => (b.take ? [b.take] : []))];
      const marca: MarcaTake = { jeito: 1, cenario: p.cenario, parte: p.parte, k: p.take.k, n: p.take.n, tentativa: proximaTentativa(existentes, p.take.k), boa: false };
      const e = await deps.guarda.abrir(sid, marca, formato);
      if (!vivo.current || !stream.current) return void e.abortar();
      const g = deps.gravarTake(stream.current, e, { formato, taxa: taxaPara(camera?.largura, camera?.altura) });
      take.current = { g, e, marca, formato };
      setGravando(true);
    } catch {
      deps.envios.retomar();
      setErro("Não consegui gravar. Confira o espaço no aparelho e tente de novo.");
    } finally {
      trancado.current = false;
      setOcupado(false);
    }
  }

  async function terminarTake() {
    const t = take.current;
    if (!t || trancado.current) return;
    trancado.current = true;
    setOcupado(true);
    take.current = null;
    try {
      const r = await t.g.parar();
      const medidas = { duracaoS: r.duracaoS, largura: camera?.largura, altura: camera?.altura, qps: camera?.qps, mbps: r.duracaoS ? Math.round((r.bytes * 8) / r.duracaoS / 1e5) / 10 : undefined };
      const f = await t.e.fechar(medidas);
      setGravando(false);
      const g = (await deps.guarda.listar(sid)).find((x) => x.nome === f.name);
      if (g) {
        const ordem = Math.max(0, ...servidor.map((b) => b.ordem)) + 1;
        await deps.registrarTake(g, f, ordem).catch(() => "offline");
      }
      void deps.filaDosTakes(sid);
      await atualizar();
      setFolha({ k: t.marca.k, atual: `l:${f.name}` });
    } catch {
      setErro("Não consegui guardar este take. Ele pode ter ficado incompleto; confira em Tentativas.");
      await atualizar().catch(() => {});
    } finally {
      setGravando(false);
      deps.envios.retomar();
      trancado.current = false;
      setOcupado(false);
    }
  }

  /** Essa é a boa: fecha a folha na hora e já vai para o próximo take; o que falhar no aparelho aparece como aviso. */
  async function marcarBoa(id: string) {
    if (!folha) return;
    const k = folha.k;
    const nome = p.take.k === k ? p.take.n : k.toUpperCase();
    setFolha(null);
    setErro(null);
    const n = p.take.k === k ? proximo(cs, pos) : null;
    if (n) setPos(n);
    try {
      for (const g of locais.filter((x) => x.marca.k === k)) {
        const boa = `l:${g.nome}` === id;
        if (g.marca.boa !== boa) await deps.guarda.marcar(sid, g.nome, { marca: { ...g.marca, boa } });
      }
      despachar({ t: "feito", k, v: true });
      const alvo = id.startsWith("s:") ? id.slice(2) : servidor.find((b) => `l:${b.nome}` === id)?.id;
      if (alvo) void deps.marcarBoaNoServidor(alvo, true).catch(() => {});
      setNota(`${nome} marcado como a boa ✓`);
    } catch {
      setErro(`Não consegui marcar este take como a boa. Abra Tentativas no ${nome} e tente de novo.`);
    }
    await atualizar().catch(() => {});
  }

  async function tirar(id: string) {
    const g = locais.find((x) => `l:${x.nome}` === id);
    const b = servidor.find((x) => `s:${x.id}` === id);
    setFolha(null);
    setNota(null);
    try {
      if (g) await deps.descartar(g);
      else if (b) await deps.descartar({ brutoId: b.id, status: b.status });
    } catch {
      setErro("Sem internet agora: não deu para descartar. Tente de novo daqui a pouco.");
    }
    await atualizar();
  }

  function ir(a: Ida) {
    if (gravando) return;
    const f = { "cenario-": () => trocarCenario(cs, pos, -1), "cenario+": () => trocarCenario(cs, pos, 1), "parte-": () => trocarParte(cs, pos, -1), "parte+": () => trocarParte(cs, pos, 1), anterior: () => anterior(cs, pos), proximo: () => proximo(cs, pos) }[a];
    const n = f();
    if (n) {
      setPos(n);
      setFolha(null);
      setNota(null);
    }
  }
  function mudarModo(m: "parado" | "tele") {
    setModo(m);
    try {
      localStorage.setItem("cs-bloco-modo", m);
    } catch {
      // só nesta vez
    }
  }

  if (camera && camera.estado !== "ok") {
    return (
      <section className="prep-concluida">
        <p className="body">Ah, não conseguimos acessar a sua câmera! Então, vamos seguir com o roteiro em outra tela.</p>
        {camera.estado === "negado" ? (
          <p className="body-sm">
            Para gravar pelo app da próxima vez, libere a câmera e o microfone: no iPhone, em Ajustes → Apps → Safari → Câmera (e Microfone), escolha Permitir. Depois toque em Gravar pelo app de novo.
          </p>
        ) : null}
        <button type="button" className="cs-btn cs-btn-secondary" onClick={aoJeitoDeSempre}>
          Seguir com o roteiro em outra tela
        </button>
      </section>
    );
  }

  const tentativas = folha ? tentativasDoTake(folha.k) : [];
  return (
    <div className="gravar">
      <video ref={video} className="gravar-video" autoPlay muted playsInline />
      <div className="gravar-topo">
        {gravando ? <span className="gravar-rec">gravando</span> : <span>{camera?.largura && camera.altura ? `${Math.min(camera.largura, camera.altura)}p · ${Math.round(camera.qps ?? 30)}` : "câmera"}</span>}
        {pendentes ? <span>↑ enviando {pendentes}</span> : null}
        <CenarioTopo cenario={p.cenario} gravando={gravando} aoIr={ir} />
      </div>
      <BlocoRoteiro passo={p} modo={modo} gravando={gravando} aoModo={mudarModo} />
      <BarraNavegacao gravando={gravando} aoIr={ir} />
      {erro ? (
        <div className="gravar-aviso" role="alert">
          <p>{erro}</p>
        </div>
      ) : null}
      {nota && !gravando && !erro && !folha ? (
        <div className="gravar-aviso" role="status">
          <p>{nota}</p>
        </div>
      ) : null}
      {avisos.length && !gravando && !erro && !nota ? (
        <div className="gravar-aviso" role="status">
          {avisos.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      ) : null}
      {folha ? (
        <FolhaTake
          titulo={`${NOME_PARTE[p.parte]} ${p.take.n} · tentativa ${tentativas.find((t) => t.id === folha.atual)?.tentativa ?? tentativas.length}`}
          tentativas={tentativas}
          atual={folha.atual}
          previa={previa}
          aoBoa={(id) => void marcarBoa(id)}
          aoGuardar={() => setFolha(null)}
          aoDescartar={(id) => void tirar(id)}
        />
      ) : null}
      <div className="gravar-base">
        <button type="button" onClick={() => despachar({ t: "terminei", agora: Date.now() })} disabled={gravando || ocupado || !podeEditar}>
          Terminei
        </button>
        <button type="button" className="gravar-botao" aria-label={gravando ? "Parar" : "Gravar"} aria-pressed={gravando} disabled={!podeEditar || !camera || ocupado} onClick={() => void (gravando ? terminarTake() : comecar())} />
        <button type="button" onClick={() => setFolha({ k: p.take.k, atual: null })} disabled={gravando || ocupado || tentativasDoTake(p.take.k).length === 0}>
          Tentativas
        </button>
      </div>
    </div>
  );
}
