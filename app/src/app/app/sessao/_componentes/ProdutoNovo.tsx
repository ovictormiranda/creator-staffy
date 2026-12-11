"use client";

import { useRef, useState } from "react";
import { Button, DatePicker, SegmentedControl, TextArea, TextField } from "@/design-system";
import { hojeLocal } from "@/lib/agenda/tempo";
import { validarFormato, type EscolhaFormato } from "@/lib/curadoria/formatos";
import { NICHOS, parecidos, temTamanhos } from "@/lib/preparacao/produtos";
import { CampoCores } from "../../_componentes/CampoCores";
import { SeletorFormato } from "../../_componentes/SeletorFormato";
import { reduzirImagem } from "@/lib/produtos/reduzir";

interface Props {
  produtos: { id: string; nome: string }[];
  /** fotosFalharam (11): quantas fotos não subiram (só vem quando > 0). */
  aoCriar(p: { id: string; nome: string; fotosFalharam?: number }): void;
  aoCancelar(): void;
}
type Modo = "parecido" | "ia" | "eu";
type Controle = "prazo" | "aguardando" | "antigo";
const SITUACOES: { valor: Controle; rotulo: string }[] = [
  { valor: "prazo", rotulo: "Recebi" },
  { valor: "aguardando", rotulo: "Ainda não recebi" },
  { valor: "antigo", rotulo: "Produto antigo" },
];
const MAX_FOTOS = 3;
const EXEMPLO =
  "Ex.: calça pantalona de alfaiataria, cintura alta com elástico atrás, tecido que não amassa, cores preta, bege e marrom, veste do 36 ao 46, R$ 89 no TikTok Shop.";
const postar = (url: string, corpo: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });

/**
 * Produto novo (aba Produtos e agenda): nome, nicho e um parecido para copiar a curadoria; sem parecido, a descrição
 * e até 3 fotos vão para a IA (em segundo plano) ou ela mesma faz a curadoria a partir do banco do nicho.
 */
export function ProdutoNovo({ produtos, aoCriar, aoCancelar }: Props) {
  const [nome, setNome] = useState("");
  const [nicho, setNicho] = useState<(typeof NICHOS)[number]>("Moda");
  const [parecido, setParecido] = useState<string | null>(null);
  const [descricao, setDescricao] = useState("");
  // 28: cores (só roupa) e o formato da primeira curadoria do Staffy
  const [cores, setCores] = useState<string[]>([]);
  const [formato, setFormato] = useState<EscolhaFormato>({ formato: "livre", coresModo: "parte" });
  const roupa = temTamanhos(nicho);
  const [fotos, setFotos] = useState<File[]>([]);
  const [avisoFotos, setAvisoFotos] = useState("");
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const [controle, setControle] = useState<Controle | null>(null);
  const [recebidoEm, setRecebidoEm] = useState(() => hojeLocal());
  const criado = useRef<{ id: string; nome: string } | null>(null);
  // 17 (P6): só os que se parecem pelo nome; sem nenhum, a pergunta nem aparece
  const lista = parecidos(nome, produtos).filter((p) => p.parecido).slice(0, 5);

  function escolherFotos(novas: FileList | null) {
    const todas = [...fotos, ...Array.from(novas ?? [])];
    setAvisoFotos(todas.length > MAX_FOTOS ? "Até 3 fotos." : "");
    setFotos(todas.slice(0, MAX_FOTOS));
  }

  async function criar(modo: Modo) {
    if (criando) return;
    const limpo = nome.trim().replace(/\s+/g, " ");
    if (limpo.length < 3) return setErro("Digite o nome do produto.");
    if (!controle) return;
    if (controle === "prazo" && (!recebidoEm || recebidoEm > hojeLocal())) return setErro("A data de recebimento não pode ser depois de hoje.");
    setCriando(true);
    setErro("");
    try {
      // o produto é criado uma vez só, mesmo que ela tente de novo depois de um passo seguinte falhar
      if (!criado.current) {
        // a escolha pode ter deixado de servir (trocou o nicho, tirou uma cor): o que não serve vira Livre
        const escolha = validarFormato(formato.formato, nicho, roupa ? cores : [], formato.coresModo);
        const corpo = {
          nome: limpo,
          nicho,
          parecidoId: modo === "parecido" ? parecido : null,
          ...(modo !== "parecido" && descricao.trim()
            ? { descricao: descricao.trim() }
            : {}),
          amostra: controle === "prazo" ? { controle, recebidoEm } : { controle },
          ...(roupa && cores.length ? { cores } : {}),
          // Livre com cores em parte é o padrão: só vai quando ela mudou
          ...(modo === "ia" && escolha && (escolha.formato !== "livre" || (roupa && cores.length && escolha.coresModo !== "parte")) ? { formato: escolha } : {}),
        };
        const r = await postar("/api/produtos/novo", corpo);
        if (!r.ok) throw new Error();
        criado.current = {
          id: ((await r.json()) as { id: string }).id,
          nome: limpo,
        };
      }
      const { id } = criado.current;
      let falharam = 0;
      if (modo === "parecido") {
        await postar("/api/roteiro/montar", {
          produtoId: id,
          de: "parecido",
        }).catch(() => undefined);
      } else {
        for (const f of fotos) {
          try {
            const fd = new FormData();
            fd.set("produtoId", id);
            fd.set("foto", await reduzirImagem(f), "foto.jpg");
            const r = await fetch("/api/produtos/fotos", { method: "POST", body: fd });
            if (!r.ok) falharam++;
          } catch {
            // foto que não subiu não impede o produto: a página dele avisa e deixa mandar de novo
            falharam++;
          }
        }
        await postar("/api/produtos/curadoria", {
          produtoId: id,
          de: modo,
        }).catch(() => undefined);
      }
      aoCriar(falharam ? { ...criado.current, fotosFalharam: falharam } : criado.current);
    } catch {
      setErro("Não consegui criar o produto agora.");
    } finally {
      setCriando(false);
    }
  }

  return (
    <div className="prod-novo" role="group" aria-label="Produto novo">
      <TextField
        label="Nome do produto"
        placeholder="Ex.: Vestido midi canelado"
        value={nome}
        maxLength={120}
        onChange={(e) => setNome(e.target.value)}
        error={erro || undefined}
      />
      <SegmentedControl
        label="Nicho"
        className="prod-novo-nichos"
        options={[...NICHOS]}
        value={nicho}
        onChange={(v) => setNicho(v as (typeof NICHOS)[number])}
      />
      {roupa ? <CampoCores cores={cores} aoMudar={setCores} /> : null}
      <div className="prod-novo-amostra" role="group" aria-label="Amostra do produto">
        <span className="label">Amostra do produto</span>
        {SITUACOES.map((x) => (
          <button key={x.valor} type="button" aria-pressed={controle === x.valor} onClick={() => setControle(x.valor)}>
            {x.rotulo}
          </button>
        ))}
        {controle === "prazo" ? (
          <DatePicker
            label="Recebi em"
            value={recebidoEm}
            max={hojeLocal()}
            onChange={(e) => setRecebidoEm(e.target.value)}
            help="O TikTok dá 14 dias a partir daqui para o vídeo ou a live."
          />
        ) : null}
      </div>
      {lista.length ? (
        <div className="prod-novo-parecidos">
          <span className="label">Parecido com algum que você já gravou?</span>
          <button
            type="button"
            aria-pressed={parecido === null}
            onClick={() => setParecido(null)}
          >
            Nenhum parecido
          </button>
          {lista.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={parecido === p.id}
              onClick={() => setParecido(p.id)}
            >
              {p.nome}
              {p.parecido ? <small> · parecido pelo nome</small> : null}
            </button>
          ))}
        </div>
      ) : null}
      {parecido ? null : (
        <>
          <TextArea
            label="Descreva o produto"
            placeholder={EXEMPLO}
            rows={4}
            maxLength={1000}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
          <div className="prod-novo-fotos">
            <label className="label" htmlFor="prod-novo-fotos">
              Fotos (opcional)
            </label>
            <input
              id="prod-novo-fotos"
              type="file"
              accept="image/*"
              multiple
              disabled={fotos.length >= MAX_FOTOS}
              onChange={(e) => (
                escolherFotos(e.target.files),
                (e.target.value = "")
              )}
            />
            {fotos.map((f, i) => (
              <button
                key={`${f.name}-${i}`}
                type="button"
                onClick={() => setFotos(fotos.filter((_, k) => k !== i))}
                aria-label={`Tirar ${f.name}`}
              >
                {f.name} ✕
              </button>
            ))}
            {avisoFotos ? <span className="caption">{avisoFotos}</span> : null}
          </div>
          <SeletorFormato nicho={nicho} cores={roupa ? cores : []} valor={formato} aoMudar={setFormato} />
        </>
      )}
      <div className="ficha-linha prod-novo-botoes">
        {parecido ? (
          <Button
            size="auto"
            variant="primary"
            disabled={criando || !controle}
            onClick={() => criar("parecido")}
          >
            Criar e copiar a curadoria
          </Button>
        ) : (
          <>
            <Button
              size="auto"
              variant="primary"
              disabled={criando || !controle}
              onClick={() => criar("ia")}
            >
              Pedir para o seu Staffy criar
            </Button>
            <Button size="auto" disabled={criando || !controle} onClick={() => criar("eu")}>
              Criar manualmente
            </Button>
          </>
        )}
        <Button size="auto" variant="ghost" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
