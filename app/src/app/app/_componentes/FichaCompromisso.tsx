"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, DatePicker, Modal, SegmentedControl, Select, Switch, TextArea, TextField } from "@/design-system";
import { chamarAgenda } from "@/lib/agenda/cliente";
import type { ItemJson } from "@/lib/agenda/json";
import { escreverRegra, lerRegra, type DiaRegra, type Regra } from "@/lib/agenda/recorrencia";
import { TIPOS, visibilidadePadrao, type TipoCompromisso } from "@/lib/agenda/rotas";
import { diaDaSemana, paraUtc, partesLocais, somarDias } from "@/lib/agenda/tempo";
import { CampoProduto, LinkPreparacao } from "./CampoProduto";
import { ROTULO_TIPO, SEMANA_CURTA } from "./rotulos";

type Repetir = "nao" | "dia" | "semana" | "mes" | "personalizar";
type Escopo = "so_esta" | "esta_e_proximas" | "todas";
const DIAS: DiaRegra[] = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const AVISOS = [
  { value: "0", label: "Na hora" },
  { value: "5", label: "5 min antes" },
  { value: "15", label: "15 min antes" },
  { value: "30", label: "30 min antes" },
  { value: "60", label: "1 hora antes" },
  { value: "1440", label: "1 dia antes" },
];

export interface NovoCompromisso {
  tipo?: TipoCompromisso;
  dia: string;
  hora?: string;
  produtoId?: string;
}
interface Props {
  aberto: boolean;
  item?: ItemJson | null;
  novo?: NovoCompromisso | null;
  produtos: { id: string; nome: string }[];
  agora: Date;
  aoFechar(): void;
  /** Mentora: só vê a preparação que já existe. */
  podeEditar?: boolean;
}
interface Form {
  tipo: TipoCompromisso;
  titulo: string;
  produtoId: string;
  dia: string;
  horaIni: string;
  horaFim: string;
  diaInteiro: boolean;
  repetir: Repetir;
  dias: DiaRegra[];
  freq: Regra["freq"];
  intervalo: number;
  equipe: boolean;
  aviso: boolean;
  minutos: string;
  observacao: string;
}

const somarHora = (h: string, min: number) => {
  const [a, b] = h.split(":").map(Number);
  const t = Math.min(a * 60 + b + min, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

const minutosDe = (h: string) => {
  const [a, b] = h.split(":").map(Number);
  return a * 60 + b;
};
const HORA = /^\d{2}:\d{2}$/;

function inicial(item?: ItemJson | null, novo?: NovoCompromisso | null): Form {
  if (item && item.inicio && item.fim) {
    const ini = partesLocais(new Date(item.inicio));
    const r = item.rrule ? lerRegra(item.rrule) : null;
    const repetir: Repetir = !r ? "nao" : r.intervalo !== 1 ? "personalizar" : r.freq === "DAILY" ? "dia" : r.freq === "WEEKLY" ? "semana" : "mes";
    return {
      tipo: item.tipo,
      titulo: item.titulo,
      produtoId: item.produtoId ?? "",
      dia: ini.dia,
      horaIni: ini.hora,
      horaFim: partesLocais(new Date(item.fim)).hora,
      diaInteiro: item.diaInteiro,
      repetir,
      dias: r?.dias ?? [DIAS[diaDaSemana(ini.dia)]],
      freq: r?.freq ?? "WEEKLY",
      intervalo: r?.intervalo ?? 1,
      equipe: item.visibilidade === "equipe",
      aviso: item.avisoMin !== null,
      minutos: String(item.avisoMin ?? 15),
      observacao: item.observacao ?? "",
    };
  }
  const tipo = novo?.tipo ?? "gravacao";
  const dia = novo?.dia ?? partesLocais(new Date()).dia;
  const h = novo?.hora ?? "09:00";
  return {
    tipo,
    titulo: tipo === "gravacao" ? "" : ROTULO_TIPO[tipo],
    produtoId: novo?.produtoId ?? "",
    dia,
    horaIni: h,
    horaFim: somarHora(h, 60),
    diaInteiro: false,
    repetir: "nao",
    dias: [DIAS[diaDaSemana(dia)]],
    freq: "WEEKLY",
    intervalo: 1,
    equipe: visibilidadePadrao(tipo) === "equipe",
    aviso: false,
    minutos: "15",
    observacao: "",
  };
}

function regra(f: Form): string | null {
  if (f.repetir === "nao") return null;
  if (f.repetir === "dia") return escreverRegra({ freq: "DAILY", intervalo: 1 });
  if (f.repetir === "mes") return escreverRegra({ freq: "MONTHLY", intervalo: 1 });
  if (f.repetir === "semana") return escreverRegra({ freq: "WEEKLY", intervalo: 1, dias: f.dias.length ? f.dias : [DIAS[diaDaSemana(f.dia)]] });
  return escreverRegra({ freq: f.freq, intervalo: Math.max(1, Math.min(99, f.intervalo || 1)), ...(f.freq === "WEEKLY" ? { dias: f.dias.length ? f.dias : [DIAS[diaDaSemana(f.dia)]] } : {}) });
}

/** Ficha única para gravação, live e rotina: criar, editar, apagar e marcar o que aconteceu. */
export function FichaCompromisso({ aberto, item, novo, produtos: produtosIniciais, agora, aoFechar, podeEditar = true }: Props) {
  const [produtos, setProdutos] = useState(produtosIniciais);
  const router = useRouter();
  const [f, setF] = useState<Form>(() => inicial(item, novo));
  const [pergunta, setPergunta] = useState<"editar" | "apagar" | null>(null);
  const [adiando, setAdiando] = useState(false);
  const [novaData, setNovaData] = useState({ dia: f.dia, hora: f.horaIni });
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const mudar = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const editando = !!item && item.origem === "compromisso";
  const recorrente = editando && !!item?.recorrente;
  const passou = editando && !!item?.fim && new Date(item.fim) <= agora;

  function dados(escopo: Escopo) {
    const dia = escopo === "todas" && recorrente && item?.serieInicio ? partesLocais(new Date(item.serieInicio)).dia : f.dia;
    const inicio = f.diaInteiro ? paraUtc(dia, "00:00") : paraUtc(dia, f.horaIni);
    const fim = f.diaInteiro ? paraUtc(somarDias(dia, 1), "00:00") : paraUtc(dia, f.horaFim);
    return {
      tipo: f.tipo,
      titulo: f.titulo.trim() || (f.tipo === "gravacao" ? `Gravar ${produtos.find((p) => p.id === f.produtoId)?.nome ?? ""}`.trim() : ROTULO_TIPO[f.tipo]),
      produtoId: f.tipo === "gravacao" ? f.produtoId || null : null,
      diaInteiro: f.diaInteiro,
      inicio: inicio.toISOString(),
      fim: fim.toISOString(),
      rrule: escopo === "so_esta" ? (item?.rrule ?? null) : regra(f),
      visibilidade: f.equipe ? "equipe" : "so_eu",
      avisoMin: f.aviso ? Number(f.minutos) : null,
      observacao: f.observacao.trim() || null,
    };
  }

  async function enviar(acao: Parameters<typeof chamarAgenda>[0], corpo: unknown) {
    setSalvando(true);
    setErro("");
    const r = await chamarAgenda(acao, corpo);
    setSalvando(false);
    if (!r.ok) {
      setErro(r.mensagem);
      return;
    }
    router.refresh();
    aoFechar();
  }

  const fimAntes = !f.diaInteiro && HORA.test(f.horaIni) && HORA.test(f.horaFim) && minutosDe(f.horaFim) <= minutosDe(f.horaIni);
  const avisoPassou = f.aviso && HORA.test(f.horaIni) && paraUtc(f.dia, f.diaInteiro ? "00:00" : f.horaIni).getTime() - Number(f.minutos) * 60_000 < agora.getTime();
  const mudarInicio = (v: string) =>
    setF((x) => {
      if (!HORA.test(v)) return { ...x, horaIni: v };
      const duracao = HORA.test(x.horaFim) && HORA.test(x.horaIni) ? Math.max(15, minutosDe(x.horaFim) - minutosDe(x.horaIni)) : 60;
      return { ...x, horaIni: v, horaFim: somarHora(v, duracao) };
    });

  const salvar = (escopo?: Escopo) => {
    if (fimAntes) return setErro("O fim precisa ser depois do início.");
    if (!editando) return enviar("criar", dados("todas"));
    if (recorrente && !escopo) return setPergunta("editar");
    setPergunta(null);
    return enviar("editar", { id: item!.serieId, escopo: escopo ?? "todas", inicioOriginal: item!.inicioOriginal, dados: dados(escopo ?? "todas") });
  };
  const apagar = (escopo?: Escopo) => {
    if (recorrente && !escopo) return setPergunta("apagar");
    setPergunta(null);
    return enviar("apagar", { id: item!.serieId, escopo: escopo ?? "todas", inicioOriginal: item!.inicioOriginal });
  };
  // A nova data de uma ocorrência adiada guarda o próprio status com a chave da nova data (a original fica "adiado").
  const marcar = (status: "aconteceu" | "cancelado" | null) => enviar("marcar", { id: item!.serieId, inicioOriginal: item!.movida ? item!.inicio : item!.inicioOriginal, status });
  const adiar = () => {
    const dur = new Date(item!.fim!).getTime() - new Date(item!.inicio!).getTime();
    const ini = paraUtc(novaData.dia, novaData.hora);
    return enviar("adiar", { id: item!.serieId, inicioOriginal: item!.inicioOriginal, novoInicio: ini.toISOString(), novoFim: new Date(ini.getTime() + dur).toISOString() });
  };

  return (
    <Modal open={aberto} variant="sheet" title={editando ? item!.titulo : "Novo compromisso"} onClose={aoFechar} autoFocus={false}>
      {pergunta ? (
        <div className="ficha" role="group" aria-label="Alcance da mudança">
          <p className="body">{pergunta === "editar" ? "Mudar qual parte da repetição?" : "Apagar qual parte da repetição?"}</p>
          <Button size="auto" onClick={() => (pergunta === "editar" ? salvar("so_esta") : apagar("so_esta"))}>
            Só este
          </Button>
          <Button size="auto" onClick={() => (pergunta === "editar" ? salvar("esta_e_proximas") : apagar("esta_e_proximas"))}>
            Este e os próximos
          </Button>
          <Button size="auto" variant="primary" onClick={() => (pergunta === "editar" ? salvar("todas") : apagar("todas"))}>
            Todos
          </Button>
          <Button size="auto" variant="ghost" onClick={() => setPergunta(null)}>
            Voltar
          </Button>
        </div>
      ) : (
        <form
          className="ficha"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          {item ? <LinkPreparacao item={item} podeEditar={podeEditar} /> : null}
          {passou ? (
            <div className="ficha-status">
              <span className="label">Como foi?</span>
              {item!.status === "adiado" && !item!.movida ? (
                <p className="body-sm">Adiado para outra data.</p>
              ) : item!.status && item!.status !== "adiado" ? (
                <p className="body-sm">
                  Marcado como {item!.status}.{" "}
                  <Button size="sm" variant="ghost" type="button" onClick={() => marcar(null)}>
                    Desfazer
                  </Button>
                </p>
              ) : adiando ? (
                <div className="ficha-linha">
                  <DatePicker label="Novo dia" value={novaData.dia} onChange={(e) => setNovaData((x) => ({ ...x, dia: e.target.value }))} />
                  <TextField label="Hora" type="time" value={novaData.hora} onChange={(e) => setNovaData((x) => ({ ...x, hora: e.target.value }))} />
                  <Button size="auto" variant="primary" type="button" onClick={adiar} disabled={salvando}>
                    Confirmar
                  </Button>
                </div>
              ) : (
                <div className="ficha-tres">
                  <Button size="auto" type="button" onClick={() => marcar("aconteceu")}>
                    Aconteceu
                  </Button>
                  <Button size="auto" type="button" onClick={() => setAdiando(true)}>
                    Adiei
                  </Button>
                  <Button size="auto" type="button" onClick={() => marcar("cancelado")}>
                    Cancelei
                  </Button>
                </div>
              )}
            </div>
          ) : null}
          <SegmentedControl
            label="Tipo"
            value={f.tipo}
            onChange={(v) => {
              const t = v as TipoCompromisso;
              setF((x) => ({ ...x, tipo: t, equipe: editando ? x.equipe : visibilidadePadrao(t) === "equipe", titulo: editando || x.titulo !== ROTULO_TIPO[x.tipo] ? x.titulo : t === "gravacao" ? "" : ROTULO_TIPO[t] }));
            }}
            options={TIPOS.map((t) => ({ value: t, label: ROTULO_TIPO[t] }))}
          />
          {f.tipo === "gravacao" ? (
            <CampoProduto produtos={produtos} valor={f.produtoId} aoMudar={(id) => mudar("produtoId", id)} aoCriar={(p) => setProdutos((x) => [...x, p])} />
          ) : null}
          <TextField label="Título" optional={f.tipo === "gravacao"} value={f.titulo} maxLength={120} onChange={(e) => mudar("titulo", e.target.value)} />
          <div className="ficha-linha">
            <DatePicker label="Dia" value={f.dia} onChange={(e) => mudar("dia", e.target.value)} />
            {f.diaInteiro ? null : (
              <>
                <TextField label="Começa" type="time" value={f.horaIni} onChange={(e) => mudarInicio(e.target.value)} />
                <TextField
                  label="Termina"
                  type="time"
                  min={HORA.test(f.horaIni) ? somarHora(f.horaIni, 1) : undefined}
                  value={f.horaFim}
                  error={fimAntes ? "Depois do início" : undefined}
                  onChange={(e) => mudar("horaFim", e.target.value)}
                />
              </>
            )}
          </div>
          <Switch label="Dia inteiro" checked={f.diaInteiro} onChange={(e) => mudar("diaInteiro", e.target.checked)} />
          <Select
            label="Repetir"
            value={f.repetir}
            onChange={(e) => mudar("repetir", e.target.value as Repetir)}
            options={[
              { value: "nao", label: "Não repete" },
              { value: "dia", label: "Todo dia" },
              { value: "semana", label: "Toda semana" },
              { value: "mes", label: "Todo mês" },
              { value: "personalizar", label: "Personalizar" },
            ]}
          />
          {f.repetir === "personalizar" ? (
            <div className="ficha-linha">
              <TextField label="A cada" type="number" min={1} max={99} value={String(f.intervalo)} onChange={(e) => mudar("intervalo", Number(e.target.value))} />
              <Select label="Período" value={f.freq} onChange={(e) => mudar("freq", e.target.value as Regra["freq"])} options={[{ value: "DAILY", label: "dias" }, { value: "WEEKLY", label: "semanas" }, { value: "MONTHLY", label: "meses" }]} />
            </div>
          ) : null}
          {f.repetir === "semana" || (f.repetir === "personalizar" && f.freq === "WEEKLY") ? (
            <div className="ficha-dias" role="group" aria-label="Dias da semana">
              {DIAS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  className="ficha-dia"
                  aria-pressed={f.dias.includes(d)}
                  onClick={() => mudar("dias", f.dias.includes(d) ? f.dias.filter((x) => x !== d) : [...f.dias, d])}
                >
                  {SEMANA_CURTA[i]}
                </button>
              ))}
            </div>
          ) : null}
          <Switch label="Mostrar para a equipe" help="Desligado, só você vê." checked={f.equipe} onChange={(e) => mudar("equipe", e.target.checked)} />
          <Switch label="Me avisar" help="No celular, com o app na tela de início." checked={f.aviso} onChange={(e) => mudar("aviso", e.target.checked)} />
          {f.aviso ? <Select label="Quanto tempo antes" value={f.minutos} onChange={(e) => mudar("minutos", e.target.value)} options={AVISOS} /> : null}
          {avisoPassou ? <p className="caption" style={{ margin: 0 }}>Esse horário já passou: o aviso não vai chegar.</p> : null}
          <TextArea label="Observação" optional rows={2} maxLength={500} value={f.observacao} onChange={(e) => mudar("observacao", e.target.value)} />
          {erro ? (
            <p className="body-sm" role="alert" style={{ color: "var(--danger)" }}>
              {erro}
            </p>
          ) : null}
          <div className="ficha-acoes">
            {editando ? (
              <Button size="auto" variant="ghost" type="button" onClick={() => apagar()} disabled={salvando}>
                Apagar
              </Button>
            ) : (
              <span />
            )}
            <Button size="auto" variant="primary" type="submit" disabled={salvando}>
              Salvar
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
