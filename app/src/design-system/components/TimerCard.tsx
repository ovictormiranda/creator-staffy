"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Card } from "./Card";
import { fmtClock, fmtDur } from "./format";
import { SegmentedControl } from "./SegmentedControl";

type Status = "idle" | "running" | "paused" | "done";

export interface TimerCardProps {
  stages?: string[];
  defaultStage?: string;
  /** Segundos por etapa hoje. */
  today?: Record<string, number>;
  title?: string;
  onComplete?: (stage: string, seconds: number) => void;
  status?: Status;
  elapsed?: number;
  className?: string;
}

const ETAPAS = ["Preparação", "Gravação", "Edição", "Revisão"];

export function TimerCard(p: TimerCardProps) {
  const etapas = p.stages || ETAPAS;
  const [etapa, setEtapa] = useState(p.defaultStage || etapas[0]);
  const [status, setStatus] = useState<Status>(p.status || "idle");
  const [decorrido, setDecorrido] = useState(p.elapsed || 0);
  const [totais, setTotais] = useState<Record<string, number>>(p.today || {});

  useEffect(() => {
    if (status !== "running") return;
    const t = setInterval(() => setDecorrido((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  const concluir = () => {
    setTotais({ ...totais, [etapa]: (totais[etapa] || 0) + decorrido });
    setStatus("done");
    p.onComplete?.(etapa, decorrido);
  };

  const total = etapas.reduce((a, s) => a + (totais[s] || 0), 0) + (status !== "done" ? decorrido : 0);
  const rotulo = {
    idle: "Pronto para começar",
    running: `Contando · ${etapa}`,
    paused: "Pausado",
    done: `Etapa concluída em ${fmtDur(decorrido)}`,
  }[status];
  const relogio = fmtClock(decorrido);
  const mostrador = relogio.length < 6 ? `0:${relogio.length < 5 ? "0" : ""}${relogio}` : relogio;

  const acoes =
    status === "idle" ? [
      <Button key="s" variant="primary" size="auto" icon="play" onClick={() => setStatus("running")}>Iniciar</Button>,
    ] : status === "running" ? [
      <Button key="p" variant="secondary" size="auto" icon="pause" onClick={() => setStatus("paused")}>Pausar</Button>,
      <Button key="c" variant="primary" size="auto" icon="check" onClick={concluir}>Concluir</Button>,
    ] : status === "paused" ? [
      <Button key="r" variant="primary" size="auto" icon="play" onClick={() => setStatus("running")}>Retomar</Button>,
      <Button key="c" variant="secondary" size="auto" icon="check" onClick={concluir}>Concluir</Button>,
    ] : [
      <Button key="n" variant="secondary" size="auto" icon="refresh" onClick={() => { setDecorrido(0); setStatus("idle"); }}>Nova sessão</Button>,
    ];

  return (
    <Card className={cn("cs-timer", p.className)} data-status={status}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <Card.Title>{p.title || "Cronômetro"}</Card.Title>
        <span className="cs-timer-status">
          <span className="cs-timer-dot" />
          {rotulo}
        </span>
      </div>
      <SegmentedControl
        label="Etapa"
        options={etapas}
        value={etapa}
        onChange={(v) => {
          if (status === "running") return;
          setEtapa(v);
          setDecorrido(0);
          setStatus("idle");
        }}
      />
      <div className="cs-timer-display" role="timer" aria-live="off">{mostrador}</div>
      <div className="cs-timer-actions">{acoes}</div>
      <div className="cs-timer-today">
        <span className="cs-timer-total">
          Hoje: <b>{fmtDur(total)}</b>
        </span>
        {etapas.map((s) => (
          <div key={s}>
            <span>{s}</span>
            <b>{fmtDur((totais[s] || 0) + (s === etapa && status !== "done" ? decorrido : 0))}</b>
          </div>
        ))}
      </div>
    </Card>
  );
}
