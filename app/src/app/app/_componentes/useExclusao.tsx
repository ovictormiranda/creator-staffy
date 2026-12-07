"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Toast } from "@/design-system";
import { lixeira } from "@/lib/lixeira/cliente";
import { ConfirmarExclusao } from "./ConfirmarExclusao";

export interface Alvo {
  tipo: "produto" | "sessao";
  id: string;
  nome: string;
  /** Some da lista na hora (otimista). */
  aoSair?(): void;
  /** Volta para a lista (desfazer ou erro). */
  aoVoltar?(): void;
  /** Depois de excluído no servidor (ex.: sair da página do produto). */
  depois?(): void;
}

const TEXTO = {
  produto: (n: string) => ({ titulo: `Excluir “${n}”?`, texto: "Vai para a lixeira com as gravações e os vídeos dele. Você pode restaurar em Mais › Lixeira por 30 dias." }),
  sessao: () => ({ titulo: "Excluir esta gravação?", texto: "Vai para a lixeira com os vídeos dela. Você pode restaurar em Mais › Lixeira por 30 dias." }),
};

/** 20: confirmação digitando "excluir", aviso "Foi para a lixeira." com Desfazer. */
export function useExclusao() {
  const router = useRouter();
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; desfazer?: Alvo } | null>(null);

  async function confirmar() {
    const a = alvo;
    setAlvo(null);
    if (!a) return;
    a.aoSair?.();
    const r = await lixeira("excluir", a.tipo, a.id);
    if (r === "ok") {
      setAviso({ texto: "Foi para a lixeira.", desfazer: a });
      a.depois?.();
      router.refresh();
      return;
    }
    a.aoVoltar?.();
    setAviso({ texto: r === "andando" ? "Espere a edição terminar." : "Não deu certo. Tente de novo." });
  }

  async function desfazer(a: Alvo) {
    setAviso(null);
    const r = await lixeira("restaurar", a.tipo, a.id);
    if (r === "ok") {
      a.aoVoltar?.();
      router.refresh();
    } else setAviso({ texto: "Não deu para desfazer. Restaure em Mais › Lixeira." });
  }

  const t = alvo ? TEXTO[alvo.tipo](alvo.nome) : { titulo: "", texto: "" };
  const elementos = (
    <>
      <ConfirmarExclusao aberto={!!alvo} titulo={t.titulo} texto={t.texto} aoConfirmar={() => void confirmar()} aoFechar={() => setAlvo(null)} />
      {aviso ? (
        <div className="aviso-fixo">
          <Toast
            tone="info"
            message={aviso.texto}
            action={aviso.desfazer ? "Desfazer" : undefined}
            onAction={aviso.desfazer ? () => void desfazer(aviso.desfazer!) : undefined}
            onClose={() => setAviso(null)}
          />
        </div>
      ) : null}
    </>
  );
  return { pedir: setAlvo, elementos };
}
