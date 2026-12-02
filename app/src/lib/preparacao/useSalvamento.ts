"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { aplicar, type Acao, type Contexto, type EventoNovo } from "./acoes";
import type { LinhaConflito } from "./rotas";
import { juntar, separar } from "./sessao";
import type { Sessao } from "./tipos";

export type EstadoSalvamento = "salvo" | "salvando" | "erro" | "atualizado" | "parado";
/** keepalive só aceita corpos pequenos (64 KB somando tudo); acima disso vai um fetch comum. */
const LIMITE_KEEPALIVE = 60 * 1024;
const ESPERA_ERRO_MS = 5000;
const MAX_CONFLITOS_SEGUIDOS = 3;

function repetir(base: Sessao, fila: Acao[], ctx: Contexto) {
  let s = base;
  const eventos: EventoNovo[] = [];
  for (const a of fila) {
    const r = aplicar(s, a, ctx);
    s = r.sessao;
    eventos.push(...r.eventos);
  }
  return { sessao: s, eventos };
}

/**
 * Sessão da preparação com salvamento automático. As ações ficam numa fila; ~1 s depois da última, a sessão
 * inteira vai para o servidor com a versão que a tela tem. Se outro aparelho salvou antes, a tela pega a versão
 * nova, reaplica por cima as ações que ainda não foram salvas e salva de novo. Ao esconder ou fechar a aba, salva
 * na hora. Quem não pode editar (mentora) só vê.
 */
export function useSalvamento(inicial: { sessao: Sessao; updatedAt: string }, ctx: Contexto, opcoes: { podeEditar: boolean; atrasoMs?: number; aoEsconder?: () => Acao }) {
  const atraso = opcoes.atrasoMs ?? 1000;
  const [sessao, setSessao] = useState(inicial.sessao);
  const [estado, setEstado] = useState<EstadoSalvamento>("salvo");
  const base = useRef(inicial.sessao);
  const versao = useRef(inicial.updatedAt);
  const fila = useRef<Acao[]>([]);
  const mostrada = useRef(inicial.sessao);
  const emVoo = useRef(0);
  const conflitos = useRef(0);
  const houveConflito = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A tela foi escondida ou está fechando: o que sobrar vai na hora, sem esperar. */
  const escondida = useRef(false);
  const parado = useRef(false);
  const ctxRef = useRef(ctx);
  // o salvamento chama a si mesmo (conflito, nova tentativa) pelo ref, sempre com a versão mais nova
  const enviarRef = useRef<(keepalive?: boolean) => Promise<void>>(async () => {});
  const aoEsconderRef = useRef(opcoes.aoEsconder);
  useEffect(() => {
    ctxRef.current = ctx;
    aoEsconderRef.current = opcoes.aoEsconder;
  }, [ctx, opcoes.aoEsconder]);

  const mostrar = useCallback((s: Sessao) => {
    mostrada.current = s;
    setSessao(s);
  }, []);

  const enviar = useCallback(
    async (keepalive = false): Promise<void> => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (emVoo.current > 0 || fila.current.length === 0 || parado.current) return;
      const n = fila.current.length;
      const agendar = (ms: number) => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void enviarRef.current(), ms);
      };
      emVoo.current = n;
      setEstado("salvando");
      try {
        const { sessao: s, eventos } = repetir(base.current, fila.current.slice(0, n), ctxRef.current);
        const body = JSON.stringify({ id: s.id, base: versao.current, ...separar(s), eventos });
        // keepalive sempre que cabe: se a aba fechar no meio, o salvamento continua
        const r = await fetch("/api/sessao/salvar", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
          keepalive: body.length <= LIMITE_KEEPALIVE,
        });
        if (r.status === 200) {
          const { updated_at } = (await r.json()) as { updated_at: string };
          base.current = s;
          versao.current = updated_at;
          fila.current = fila.current.slice(n);
          emVoo.current = 0;
          conflitos.current = 0;
          setEstado(houveConflito.current ? "atualizado" : "salvo");
          houveConflito.current = false;
          if (fila.current.length) {
            if (escondida.current) return enviarRef.current(true);
            agendar(atraso);
          }
          return;
        }
        if (r.status === 409) {
          const { sessao: linha } = (await r.json()) as { sessao: LinhaConflito };
          const doServidor = juntar({ ...linha, tipo: base.current.tipo ?? "normal", produto_id: base.current.produto_id });
          // o cronômetro é de quem está nesta tela: a pausa aberta de outro aparelho não congela este
          if (base.current.pausas === undefined) delete doServidor.pausas;
          else doServidor.pausas = base.current.pausas;
          base.current = doServidor;
          versao.current = linha.updated_at;
          emVoo.current = 0;
          houveConflito.current = true;
          mostrar(repetir(base.current, fila.current, ctxRef.current).sessao);
          if (++conflitos.current >= MAX_CONFLITOS_SEGUIDOS) {
            conflitos.current = 0;
            setEstado("erro");
            agendar(ESPERA_ERRO_MS);
            return;
          }
          return enviarRef.current(keepalive);
        }
        if (r.status >= 400 && r.status < 500) {
          // recusa do servidor (sem login, sem permissão, grande demais): tentar de novo não resolve
          emVoo.current = 0;
          parado.current = true;
          setEstado("parado");
          return;
        }
        throw new Error(`salvar ${r.status}`);
      } catch {
        emVoo.current = 0;
        setEstado("erro");
        agendar(ESPERA_ERRO_MS);
      }
    },
    [atraso, mostrar],
  );
  useEffect(() => {
    enviarRef.current = enviar;
  }, [enviar]);

  const despachar = useCallback(
    (a: Acao): string | undefined => {
      if (!opcoes.podeEditar) return undefined;
      const r = aplicar(mostrada.current, a, ctxRef.current);
      if (r.sessao === mostrada.current) return r.aviso;
      fila.current = [...fila.current, a];
      mostrar(r.sessao);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void enviar(), atraso);
      return r.aviso;
    },
    [opcoes.podeEditar, atraso, enviar, mostrar],
  );

  useEffect(() => {
    if (!opcoes.podeEditar) return;
    const agora = () => {
      escondida.current = true;
      const saida = aoEsconderRef.current?.();
      if (saida) despachar(saida);
      void enviar(true);
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") agora();
      else escondida.current = false;
    };
    window.addEventListener("pagehide", agora);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      window.removeEventListener("pagehide", agora);
      document.removeEventListener("visibilitychange", aoEsconder);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [opcoes.podeEditar, enviar, despachar]);

  return { sessao, despachar, estado, salvarAgora: () => enviar(true) };
}
