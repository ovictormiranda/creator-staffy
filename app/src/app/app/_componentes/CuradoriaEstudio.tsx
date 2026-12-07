"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, Chip, Switch } from "@/design-system";
import { contarEtapas, etapaDaSessao, ETAPAS, FILTROS_CURADORIA, filtrarSessoes, resumoDaEtapa, ROTULO_ETAPA, type FiltroCuradoria, type ResumoSessao } from "@/lib/produtos/etapas";
import { diaCurto } from "@/lib/produtos/lista";
import { FolhaEtapa } from "./FolhaEtapa";
import { LinhaArrastavel } from "./LinhaArrastavel";
import { useExclusao } from "./useExclusao";

const POR_VEZ = 20;
/** 20: com a edição andando a gravação não pode ir para a lixeira. */
const editando = (s: ResumoSessao) => s.andando;
const titulo = (s: ResumoSessao, nomes: Record<string, string>) => (s.produtoId && nomes[s.produtoId]) || (s.tipo === "avulso" ? "Vídeo avulso" : "Sessão");

/** 09: o antigo Histórico — cada gravação na sua etapa, numa caixa que carrega aos poucos. */
export function CuradoriaEstudio({ resumos, nomes, podeEditar }: { resumos: ResumoSessao[]; nomes: Record<string, string>; podeEditar: boolean }) {
  const [filtro, setFiltro] = useState<FiltroCuradoria>("andando");
  const [testes, setTestes] = useState(false);
  const [limite, setLimite] = useState(POR_VEZ);
  const [aberta, setAberta] = useState<ResumoSessao | null>(null);
  const fim = useRef<HTMLLIElement | null>(null);
  // 20: excluídas aqui (somem na hora; voltam no Desfazer ou se der erro)
  const [fora, setFora] = useState<Set<string>>(new Set());
  const exclusao = useExclusao();
  const tirar = (id: string, sim: boolean) => setFora((f) => { const n = new Set(f); if (sim) n.add(id); else n.delete(id); return n; });
  const excluir = (s: ResumoSessao) =>
    exclusao.pedir({ tipo: "sessao", id: s.id, nome: titulo(s, nomes), aoSair: () => tirar(s.id, true), aoVoltar: () => tirar(s.id, false) });
  const contagem = useMemo(() => contarEtapas(resumos, testes), [resumos, testes]);
  const lista = useMemo(() => filtrarSessoes(resumos, filtro, testes).filter((s) => !fora.has(s.id)), [resumos, filtro, testes, fora]);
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
        <h2 className="h3">Suas gravações</h2>
      </div>
      <div className="produtos-filtros curadoria-filtros" role="group" aria-label="Filtrar curadoria">
        {FILTROS_CURADORIA.map((f) => (
          <button key={f.id} type="button" className="produtos-filtro" aria-pressed={filtro === f.id} onClick={() => escolher(f.id)}>
            {(ETAPAS as readonly string[]).includes(f.id) ? `${f.rotulo} · ${contagem[f.id as keyof typeof contagem]}` : f.rotulo}
          </button>
        ))}
      </div>
      {lista.length === 0 ? (
        <p className="body-sm curadoria-vazio">Nenhuma gravação aqui.</p>
      ) : (
        <ul className="curadoria-caixa">
          {visiveis.map((s) => {
            const etapa = etapaDaSessao(s);
            const linha = (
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
            );
            return (
              <li key={s.id}>
                {podeEditar ? (
                  <LinhaArrastavel acao={{ rotulo: "Excluir", icone: "trash", aoAcionar: () => excluir(s) }} desabilitada={editando(s) ? "Espere a edição terminar" : null}>
                    {linha}
                  </LinhaArrastavel>
                ) : (
                  linha
                )}
              </li>
            );
          })}
          {temMais ? <li ref={fim} className="curadoria-fim" aria-hidden /> : null}
        </ul>
      )}
      {resumos.some((s) => s.teste) ? <Switch label="Mostrar sessões de teste" checked={testes} onChange={(e) => (setTestes(e.target.checked), setLimite(POR_VEZ))} /> : null}
      <FolhaEtapa
        sessao={aberta}
        titulo={aberta ? titulo(aberta, nomes) : ""}
        podeEditar={podeEditar}
        aoFechar={() => setAberta(null)}
        aoExcluir={aberta ? () => (setAberta(null), excluir(aberta)) : undefined}
      />
      {exclusao.elementos}
    </Card>
  );
}

