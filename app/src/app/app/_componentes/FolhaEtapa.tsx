import Link from "next/link";
import { Modal } from "@/design-system";
import { etapaDaSessao, placar, type ResumoSessao } from "@/lib/produtos/etapas";
import { diaCurto } from "@/lib/produtos/lista";
import { FaixaEtapa } from "../produtos/[id]/_componentes/FaixaEtapa";

/** Próximo passo de uma gravação pela etapa (botão principal da folha). */
export function proximoPasso(s: ResumoSessao): { rotulo: string; href: string } {
  const sessao = `/app/sessao/${s.id}`;
  switch (etapaDaSessao(s)) {
    case "curadoria":
      return { rotulo: "Continuar curadoria", href: sessao };
    case "gravacao":
      return { rotulo: s.status === "bruto" ? "Enviar o bruto" : "Gravar", href: sessao };
    case "edicao":
      return { rotulo: "Ver andamento da edição", href: sessao };
    case "revisao":
      return { rotulo: "Revisar", href: sessao };
    case "finalizado":
      return placar([s]).faltam > 0
        ? { rotulo: "Postar", href: `/app/acervo?parte=editados&sessao=${s.id}&filtro=nao_postados` }
        : { rotulo: "Ver vídeos", href: `/app/acervo?parte=editados&sessao=${s.id}` };
  }
}

/** Folha de uma gravação da Curadoria: faixa da etapa, o próximo passo e o produto. */
export function FolhaEtapa({
  sessao,
  titulo,
  podeEditar,
  aoFechar,
  aoExcluir,
}: {
  sessao: ResumoSessao | null;
  titulo: string;
  podeEditar: boolean;
  aoFechar(): void;
  /** 20: mandar a gravação para a lixeira */
  aoExcluir?(): void;
}) {
  const passo = sessao ? proximoPasso(sessao) : null;
  return (
    <Modal open={!!sessao} title={titulo} description={sessao ? diaCurto(sessao.criadaEm) : undefined} onClose={aoFechar}>
      {sessao && passo ? (
        <div className="folha-etapa">
          <FaixaEtapa etapa={etapaDaSessao(sessao)} />
          <Link className="cs-btn cs-btn-primary cs-btn-auto" href={passo.href}>
            {podeEditar ? passo.rotulo : "Ver"}
          </Link>
          {sessao.produtoId ? (
            <Link className="cs-btn cs-btn-secondary cs-btn-auto" href={`/app/produtos/${sessao.produtoId}`}>
              Ver produto
            </Link>
          ) : null}
        </div>
      ) : null}
      {sessao && podeEditar && aoExcluir ? (
        <div className="folha-etapa-excluir">
          <button type="button" className="cs-btn cs-btn-secondary cs-btn-auto cs-btn-perigo" disabled={sessao.andando} onClick={aoExcluir}>
            Excluir gravação
          </button>
          {sessao.andando ? <p className="caption">Espere a edição terminar para excluir.</p> : null}
        </div>
      ) : null}
    </Modal>
  );
}
