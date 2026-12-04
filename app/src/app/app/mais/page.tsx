import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/design-system";
import { exigirUsuario, minhasCreators } from "@/lib/auth/usuario";
import { creatorAtual } from "@/lib/estudio/servidor";
import { BotaoSair } from "../_componentes/BotaoSair";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { testesDaCreator } from "@/lib/aparelho/consultas";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Avisos } from "./_componentes/Avisos";
import { GastoIa } from "./_componentes/GastoIa";
import { LinkAgenda } from "./_componentes/LinkAgenda";
import { TestesDosAparelhos } from "./_componentes/TestesDosAparelhos";
import { trocarCreator } from "./acoes";

export const metadata: Metadata = { title: "Mais", robots: { index: false, follow: false } };

async function Conteudo() {
  const [usuario, lista, atual] = await Promise.all([exigirUsuario(), minhasCreators(), creatorAtual()]);
  const operador = atual?.papel === "operador";
  // 07h: os pedidos de edição (log, barrados, baixar, marcar) estão no Acervo › Brutos, em "Detalhes técnicos"
  const testes = operador ? await testesDaCreator(atual.id) : null;
  const gasto = operador ? Number((await (await criarClienteServidor()).rpc("custo_ia_do_mes", { p_creator: atual.id })).data ?? 0) : null;
  const limite = Number(process.env.LIMITE_IA_MES_USD) || 55;
  const token = atual ? (await criarClienteAdmin().rpc("token_feed", { p_user: usuario.id, p_creator: atual.id })).data ?? null : null;
  return (
    <main className="app-pagina">
      <h1 className="h1">Mais</h1>
      {lista.length > 1 ? (
        <Card>
          <h2 className="h3">Creator em uso</h2>
          <form action={trocarCreator} style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", marginTop: "var(--space-3)" }}>
            {lista.map((c) => (
              <button key={c.id} name="creator" value={c.id} className={`cs-btn cs-btn-secondary ${c.id === atual?.id ? "app-opcao-atual" : ""}`} aria-pressed={c.id === atual?.id}>
                {c.handle ? `${c.nome} (@${c.handle.replace(/^@/, "")})` : c.nome}
              </button>
            ))}
          </form>
        </Card>
      ) : null}
      {testes ? <TestesDosAparelhos testes={testes} /> : null}
      {gasto !== null ? <GastoIa usd={gasto} limite={limite} /> : null}
      <Card>
        <h2 className="h3">Testar meu aparelho</h2>
        <p className="body-sm" style={{ color: "var(--text-2)", margin: "var(--space-2) 0 var(--space-3)" }}>
          Veja como este celular grava pelo app: câmera, gravação e a janelinha flutuante.
        </p>
        <Link href="/app/mais/aparelho" className="cs-btn cs-btn-secondary">
          Testar meu aparelho
        </Link>
      </Card>
      <Avisos />
      {atual ? <LinkAgenda tokenInicial={token} /> : null}
      <Card>
        <h2 className="h3">Conta</h2>
        <p className="body-sm" style={{ color: "var(--text-2)", margin: "var(--space-2) 0 var(--space-3)" }}>
          Você entrou como {usuario.email}
        </p>
        <BotaoSair />
      </Card>
    </main>
  );
}

export default function MaisPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
