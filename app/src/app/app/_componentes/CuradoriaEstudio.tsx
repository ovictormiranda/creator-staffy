"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, Chip, Switch } from "@/design-system";
import { contarEtapas, etapaDaSessao, ETAPAS, FILTROS_CURADORIA, filtrarSessoes, resumoDaEtapa, ROTULO_ETAPA, type FiltroCuradoria, type ResumoSessao } from "@/lib/produtos/etapas";
import { diaCurto } from "@/lib/produtos/lista";
import { FolhaEtapa } from "./FolhaEtapa";

const POR_VEZ = 20;
const titulo = (s: ResumoSessao, nomes: Record<string, string>) => (s.produtoId && nomes[s.produtoId]) || (s.tipo === "avulso" ? "Vídeo avulso" : "Sessão");

/** 09: o antigo Histórico — cada gravação na sua etapa, numa caixa que carrega aos poucos. */
export function CuradoriaEstudio({ resumos, nomes, podeEditar }: { resumos: ResumoSessao[]; nomes: Record<string, string>; podeEditar: boolean }) {
  const [filtro, setFiltro] = useState<FiltroCuradoria>("andando");
  const [testes, setTestes] = useState(false);
  const [limite, setLimite] = useState(POR_VEZ);
  const [aberta, setAberta] = useState<ResumoSessao | null>(null);
  const fim = useRef<HTMLLIElement | null>(null);
  const contagem = useMemo(() => contarEtapas(resumos, testes), [resumos, testes]);
  const lista = useMemo(() => filtrarSessoes(resumos, filtro, testes), [resumos, filtro, testes]);
  const visiveis = lista.slice(0, limite);
  const temMais = lista.length > limite;

  useEffect(() => {
    const alvo = fim.current;
    if (!alvo || !temMais || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) setLimite((n) => n + POR_VEZ);
    });
    io.observe(alvo);
    return () => io.disconnect();
  }, [temMais, limite]);

  const escolher = (f: FiltroCuradoria) => (setFiltro(f), setLimite(POR_VEZ));

  return (
    <Card>
      <div className="hoje-sec">
        <h2 className="h3">Curadoria</h2>
      </div>
      <ul className="curadoria-faixa" aria-label="Por etapa">
        {ETAPAS.filter((e) => e !== "finalizado").map((e) => (
          <li key={e}>{`${ROTULO_ETAPA[e]} · ${contagem[e]}`}</li>
        ))}
      </ul>
      <div className="produtos-filtros curadoria-filtros" role="group" aria-label="Filtrar curadoria">
        {FILTROS_CURADORIA.map((f) => (
          <button key={f.id} type="button" className="produtos-filtro" aria-pressed={filtro === f.id} onClick={() => escolher(f.id)}>
            {f.rotulo}
          </button>
        ))}
      </div>
      {lista.length === 0 ? (
        <p className="body-sm curadoria-vazio">Nenhuma gravação aqui.</p>
      ) : (
        <ul className="curadoria-caixa">
          {visiveis.map((s) => {
            const etapa = etapaDaSessao(s);
            return (
              <li key={s.id}>
                <button type="button" className="curadoria-linha" onClick={() => setAberta(s)}>
                  <span className="curadoria-linha-txt">
                    <span className="body">{titulo(s, nomes)}</span>
                    <span className="caption">
                      {diaCurto(s.criadaEm)}
                      {s.teste ? " · teste" : ""}
                    </span>
                    <span className="caption">{resumoDaEtapa(s)}</span>
                  </span>
                  <Chip tone={etapa === "revisao" ? "ink" : etapa === "finalizado" ? "acid" : "neutral"}>{ROTULO_ETAPA[etapa]}</Chip>
                </button>
              </li>
            );
          })}
          {temMais ? <li ref={fim} className="curadoria-fim" aria-hidden /> : null}
        </ul>
      )}
      {resumos.some((s) => s.teste) ? <Switch label="Mostrar sessões de teste" checked={testes} onChange={(e) => (setTestes(e.target.checked), setLimite(POR_VEZ))} /> : null}
      <FolhaEtapa sessao={aberta} titulo={aberta ? titulo(aberta, nomes) : ""} podeEditar={podeEditar} aoFechar={() => setAberta(null)} />
    </Card>
  );
}

