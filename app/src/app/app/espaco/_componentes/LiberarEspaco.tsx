"use client";

import { useState } from "react";
import { Button, Modal, Toast } from "@/design-system";
import { liberarBrutos, listarEspaco } from "@/lib/espaco/cliente";
import type { BrutoLiberavel } from "@/lib/espaco/rotas";
import { tamanhoLegivel } from "@/lib/preparacao/brutos";
import { diaDoPost } from "@/lib/revisao/regras";
import { salvarNoIphone } from "@/lib/revisao/salvar";
import "./espaco.css";

interface Props {
  inicial: { usadoBytes: number; limiteBytes: number; brutos: BrutoLiberavel[] };
  /** Só a dona apaga; o operador vê a lista. */
  podeApagar: boolean;
}

const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
const ddmm = (iso: string) => diaDoPost(iso).split("-").reverse().slice(0, 2).join("/");

/** Liberar espaço: brutos de gravações já editadas e revisadas; nada sai sem ela marcar e confirmar. */
export function LiberarEspaco({ inicial, podeApagar }: Props) {
  const [brutos, setBrutos] = useState(inicial.brutos);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const total = brutos.filter((b) => marcados.has(b.id)).reduce((s, b) => s + b.tamanho, 0);
  const pct = Math.min(100, Math.round((inicial.usadoBytes / inicial.limiteBytes) * 100));

  const alternar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function salvar(b: BrutoLiberavel) {
    try {
      await salvarNoIphone({ id: b.id, nome: b.nome }, "bruto");
    } catch {
      setAviso("Não consegui baixar o arquivo.");
    }
  }

  async function apagar() {
    const ids = brutos.filter((b) => marcados.has(b.id)).map((b) => b.id);
    setOcupado(true);
    try {
      const bytes = await liberarBrutos(ids);
      setBrutos((bs) => bs.filter((b) => !ids.includes(b.id)));
      setMarcados(new Set());
      setAviso(`Pronto. ${tamanhoLegivel(bytes)} saem de vez em até 30 dias.`);
    } catch (e) {
      if ((e as { status?: number }).status === 409) {
        // algum marcado deixou de poder sair (vídeo voltou a pendente, ou já saiu em outro aparelho): lista nova
        const novo = await listarEspaco().catch(() => null);
        if (novo) setBrutos(novo.brutos);
        setMarcados(new Set());
        setAviso("A lista mudou e nada foi apagado. Confira e marque de novo.");
      } else setAviso("Não consegui apagar agora. Tente de novo.");
    } finally {
      setOcupado(false);
      setConfirmando(false);
    }
  }

  return (
    <main className="app-pagina espaco">
      <h1 className="h2">Liberar espaço</h1>
      <div className="espaco-uso">
        <div className="espaco-barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Espaço usado">
          <span style={{ width: `${pct}%` }} className={pct > 80 ? "espaco-cheio" : undefined} />
        </div>
        <p className="caption">
          {gb(inicial.usadoBytes)} de {gb(inicial.limiteBytes)} usados
        </p>
      </div>
      <p className="body">
        Estes são os vídeos brutos de gravações já editadas e revisadas. Antes de apagar, salve no iPhone o que quiser guardar. Os apagados vão para a
        lixeira, e o espaço volta em até 30 dias.
      </p>

      {brutos.length === 0 ? (
        <p className="body espaco-vazio">Nada para liberar agora</p>
      ) : (
        <ul className="espaco-lista">
          {brutos.map((b) => (
            <li key={b.id} className="espaco-item">
              {podeApagar ? <input type="checkbox" aria-label={`Marcar ${b.nome}`} checked={marcados.has(b.id)} onChange={() => alternar(b.id)} /> : null}
              <div className="espaco-info">
                <b>{b.nome}</b>
                <span className="caption">
                  {b.produto} · {ddmm(b.criadoEm)} · {tamanhoLegivel(b.tamanho)}
                </span>
              </div>
              <button type="button" className="cs-btn cs-btn-secondary" onClick={() => void salvar(b)}>
                Salvar no iPhone
              </button>
            </li>
          ))}
        </ul>
      )}

      {podeApagar && brutos.length ? (
        <Button size="auto" variant="primary" block disabled={!marcados.size} onClick={() => setConfirmando(true)}>
          {marcados.size ? `Apagar os marcados (${marcados.size} · ${tamanhoLegivel(total)})` : "Apagar os marcados"}
        </Button>
      ) : null}

      <Modal
        open={confirmando}
        title={`Apagar ${marcados.size} ${marcados.size === 1 ? "bruto" : "brutos"}?`}
        variant="sheet"
        onClose={() => setConfirmando(false)}
        actions={[
          <Button key="nao" variant="ghost" onClick={() => setConfirmando(false)}>
            Cancelar
          </Button>,
          <Button key="sim" variant="primary" disabled={ocupado} onClick={() => void apagar()}>
            Apagar
          </Button>,
        ]}
      >
        <p className="body">
          Libera {tamanhoLegivel(total)}. Eles vão para a lixeira e saem de vez em 30 dias. Os vídeos editados continuam no app.
        </p>
      </Modal>

      {aviso ? <Toast tone="info" message={aviso} onClose={() => setAviso(null)} /> : null}
    </main>
  );
}
