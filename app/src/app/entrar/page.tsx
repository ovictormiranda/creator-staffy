import type { Metadata } from "next";
import { Suspense } from "react";
import { caminhoDeVolta } from "@/lib/auth/volta";
import { publicEnv } from "@/lib/env.public";
import { FormularioEntrar } from "./_componentes/FormularioEntrar";

export const metadata: Metadata = { title: "Entrar", robots: { index: false, follow: false } };

async function Formulario({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { volta } = await searchParams;
  return (
    <FormularioEntrar
      volta={caminhoDeVolta(typeof volta === "string" ? volta : null)}
      siteKey={publicEnv().NEXT_PUBLIC_TURNSTILE_SITE_KEY}
    />
  );
}

export default function EntrarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <main style={{ display: "grid", gap: "var(--space-5)", padding: "var(--space-8) var(--space-4)", maxWidth: 440, margin: "0 auto" }}>
      <header style={{ display: "grid", gap: "var(--space-2)" }}>
        <span className="eyebrow">Creator Staffy</span>
        <h1 className="h1">Entrar</h1>
        <p className="body" style={{ color: "var(--text-2)" }}>
          Digite o seu e-mail. Enviamos um código de 6 dígitos para você entrar.
        </p>
      </header>
      <Suspense>
        <Formulario searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
