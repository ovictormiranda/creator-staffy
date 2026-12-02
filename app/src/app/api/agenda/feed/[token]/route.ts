import { connection } from "next/server";
import { tratarFeed } from "@/lib/agenda/feed";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/** Feed .ics por token (sem login: o token é o segredo). Lê com a chave secret e aplica a visibilidade em tratarFeed. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  await connection();
  const { token } = await params;
  const admin = criarClienteAdmin();
  return tratarFeed(
    token,
    {
      async dono(t) {
        const { data } = await admin.rpc("dono_do_feed", { p_token: t });
        const d = (data ?? [])[0];
        return d ? { userId: d.user_id, creatorId: d.creator_id } : null;
      },
      async nomeCreator(id) {
        const { data } = await admin.from("creators").select("nome").eq("id", id).single();
        return data?.nome ?? "Agenda";
      },
      async series(creatorId) {
        const { data, error } = await admin
          .from("compromissos")
          .select("id, titulo, inicio, fim, dia_inteiro, rrule, observacao, visibilidade, criado_por")
          .eq("creator_id", creatorId)
          .is("deleted_at", null);
        if (error) throw new Error("feed indisponível");
        return (data ?? []).map((x) => ({
          id: x.id,
          titulo: x.titulo,
          inicio: new Date(x.inicio),
          fim: new Date(x.fim),
          diaInteiro: x.dia_inteiro,
          rrule: x.rrule,
          observacao: x.observacao,
          visibilidade: x.visibilidade as "equipe" | "so_eu",
          criadoPor: x.criado_por,
        }));
      },
      async excecoes(ids) {
        const { data } = await admin.from("compromisso_ocorrencias").select("compromisso_id, inicio_original, novo_inicio, novo_fim, status").in("compromisso_id", ids);
        return (data ?? []).map((x) => ({
          serieId: x.compromisso_id,
          inicioOriginal: new Date(x.inicio_original),
          novoInicio: x.novo_inicio ? new Date(x.novo_inicio) : undefined,
          novoFim: x.novo_fim ? new Date(x.novo_fim) : undefined,
          status: (x.status as "aconteceu" | "adiado" | "cancelado" | null) ?? undefined,
        }));
      },
    },
    new Date(),
  );
}
