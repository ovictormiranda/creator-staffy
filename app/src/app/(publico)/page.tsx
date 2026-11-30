import Link from "next/link";
import { Card, StepBadge } from "@/design-system";

const PASSOS = [
  { titulo: "Roteiro com dados", texto: "Ganchos tirados de vídeos que venderam, no seu tom." },
  { titulo: "Gravação guiada", texto: "Teleprompter por cenário, no iPad, enquanto o iPhone grava." },
  { titulo: "Multiplicação", texto: "Um bruto vira de 30 a 60 vídeos prontos para revisar." },
  { titulo: "Revisão e post", texto: "Você aprova, ajusta os textos e posta no TikTok." },
];

const PRINCIPIOS = [
  { titulo: "Dados, não achismo", texto: "Cada sugestão vem de vídeos que já venderam e do seu histórico." },
  { titulo: "Você tem a palavra final", texto: "Tudo chega como sugestão. Suas edições ensinam o seu estilo." },
  { titulo: "Qualidade de imagem e áudio", texto: "Cortes no tempo da sua fala e áudio no padrão do TikTok." },
];

export default function PaginaInicial() {
  return (
    <main style={{ display: "grid", gap: "var(--space-8)", paddingTop: "var(--space-6)" }}>
      <section style={{ display: "grid", gap: "var(--space-4)", maxWidth: 760 }}>
        <span className="eyebrow">Para creators de TikTok Shop</span>
        <h1 className="display">
          <b>Grave uma vez,</b> poste dezenas.
        </h1>
        <p className="body" style={{ fontSize: 18, lineHeight: "28px", color: "var(--text-2)" }}>
          O Creator Staffy monta o roteiro com dados, guia sua gravação e transforma um bruto em dezenas de vídeos prontos
          para revisar.
        </p>
      </section>

      <Card tone="ink" hero>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--space-5)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          {PASSOS.map((p, i) => (
            <li key={p.titulo} style={{ display: "grid", gap: "var(--space-2)", alignContent: "start" }}>
              <StepBadge n={i + 1} tone="acid" label={`Passo ${i + 1}`} />
              <h2 className="h3">{p.titulo}</h2>
              <p className="body-sm" style={{ opacity: 0.8 }}>{p.texto}</p>
            </li>
          ))}
        </ol>
      </Card>

      <section style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        {PRINCIPIOS.map((p) => (
          <Card key={p.titulo}>
            <Card.Title>{p.titulo}</Card.Title>
            <Card.Text>{p.texto}</Card.Text>
          </Card>
        ))}
      </section>

      <section style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-4)", alignItems: "center", justifyContent: "space-between" }}>
        <p className="h2" style={{ margin: 0 }}>O Creator Staffy está em teste fechado.</p>
        <Link href="/contato" className="cs-btn cs-btn-accent cs-btn-auto">
          Fale com a gente
        </Link>
      </section>
    </main>
  );
}
