import { AchievementCard, GoalRing, LevelProgress, Scoreboard, StreakBadge, TimerCard } from "@/design-system";
import { Exemplo, Secao } from "./exemplo";

const grade = { display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" } as const;
const historico = [true, true, false, true, true, true, true, false, true, true, true, true, true, true];

export function SecaoGamificacao() {
  return (
    <Secao titulo="Placar e gamificação">
      <Exemplo nome="Scoreboard">
        <Scoreboard items={[{ label: "Aprovados hoje", value: 22, hint: "meta 30" }, { label: "Gravados", value: "8 de 15" }, { label: "Tempo de revisão", value: "14 min" }]} />
      </Exemplo>
      <div style={grade}>
        <Exemplo nome="TimerCard">
          <TimerCard today={{ Preparação: 900, Gravação: 1500 }} />
        </Exemplo>
        <Exemplo nome="StreakBadge">
          <StreakBadge days={6} history={historico} today="2026-11-29T12:00:00" />
        </Exemplo>
        <Exemplo nome="GoalRing">
          <GoalRing value={22} max={30} unit="vídeos" label="Meta do dia" hint="Faltam 8" />
        </Exemplo>
        <Exemplo nome="LevelProgress">
          <LevelProgress level={2} title="Constante" current={140} target={200} />
        </Exemplo>
        <Exemplo nome="AchievementCard">
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <AchievementCard title="Primeira leva" description="30 vídeos aprovados num dia" unlocked date="27/11" />
            <AchievementCard title="Semana cheia" description="7 dias seguidos postando" progress={{ value: 6, max: 7 }} />
          </div>
        </Exemplo>
      </div>
    </Secao>
  );
}
