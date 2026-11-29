import { EmptyState, Heatmap, InsightBanner, ProgressBar, StatCard, WeekBoard } from "@/design-system";
import { Exemplo, Secao } from "./exemplo";

const grade = { display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" } as const;

export function SecaoDados() {
  return (
    <Secao titulo="Dados">
      <Exemplo nome="StatCard">
        <div style={grade}>
          <StatCard label="GMV da semana" value="R$ 12,4 mil" delta="18%" comparison="vs semana passada" />
          <StatCard label="Views" value="182 mil" delta="6%" trend="down" comparison="vs semana passada" />
        </div>
      </Exemplo>
      <Exemplo nome="ProgressBar">
        <ProgressBar label="Vídeos aprovados hoje" value={22} max={30} display="22 de 30" />
      </Exemplo>
      <Exemplo nome="Heatmap">
        <Heatmap rows={["Seg", "Ter", "Qua"]} cols={["9h", "12h", "18h", "21h"]} data={[[0.1, 0.3, 0.8, 0.6], [0.2, 0.5, 0.9, 0.4], [0, 0.2, 0.6, 0.75]]} highlight={[1, 2]} label="Quando seu público assiste" />
      </Exemplo>
      <Exemplo nome="WeekBoard">
        <WeekBoard
          days={[
            { label: "Seg", date: 30, today: true, posts: [{ title: "Vestido estampado · gancho de preço", time: "12h", platform: "TikTok", status: "Scheduled" }] },
            { label: "Ter", date: 1, posts: [{ title: "Blusa um ombro só", time: "18h", platform: "TikTok", status: "Posted" }] },
            { label: "Qua", date: 2 },
          ]}
          emptyText="Nada programado"
        />
      </Exemplo>
      <Exemplo nome="InsightBanner">
        <InsightBanner badge="+32%" action="Por que subiu?">Os vídeos de resposta a comentário estão vendendo mais por mil views.</InsightBanner>
      </Exemplo>
      <Exemplo nome="EmptyState">
        <EmptyState icon="video" title="Nenhum vídeo para revisar" text="Envie o bruto da gravação para gerar os vídeos." action="Enviar bruto" actionIcon="upload" />
      </Exemplo>
    </Secao>
  );
}
