"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { fmtClock } from "./format";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { RejectSheet, type Motivo } from "./RejectSheet";
import { toast } from "./Toast";
import { VersionedField, type FieldVersion, type VersionedFieldProps } from "./VersionedField";

type Campo = "headline" | "caption" | "hashtags";
type Status = "pendente" | "carregando" | "aprovado" | "reprovado" | "arquivado";

export interface VideoReviewPlayerProps {
  src?: string;
  poster?: string;
  title?: string;
  /** Em segundos. */
  duration?: number;
  index?: number;
  total?: number;
  fields?: Partial<Record<Campo, FieldVersion[]>>;
  status?: Status;
  rejectReason?: string;
  loading?: boolean;
  startTime?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onApprove?: () => void;
  /** Chamado ao desfazer uma aprovação ou reprovação (pela barra ou pelo aviso). */
  onUndo?: () => void;
  onReject?: (r: { reasons: string[]; note: string }) => void;
  onSave?: () => void;
  onCopy?: (text: string) => void;
  /** "Gerar com IA" num campo; devolve uma Promise do novo texto. */
  onGenerate?: (field: Campo, current: string, index: number) => Promise<FieldVersion> | void;
  /** Só documentação: força um campo em "gerando" / abre o menu "…" dele. */
  generating?: Campo;
  openMenu?: Campo;
  /** Mantém a folha de reprovação dentro do pai (previews). */
  contained?: boolean;
  className?: string;
}

export function VideoReviewPlayer(p: VideoReviewPlayerProps) {
  const [status, setStatus] = useState<Status>(p.status || "pendente");
  const [statusDaProp, setStatusDaProp] = useState(p.status);
  if (p.status !== statusDaProp) {
    setStatusDaProp(p.status);
    setStatus(p.status || "pendente");
  }
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [tocando, setTocando] = useState(false);
  const [tempo, setTempo] = useState(p.startTime || 0);
  const [mudo, setMudo] = useState(true);
  const [folha, setFolha] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inicioX = useRef<number | null>(null);
  const textos = useRef<Partial<Record<Campo, string>>>({});

  const duracao = p.duration || 34;
  const carregando = p.loading || status === "carregando";
  const arquivado = status === "arquivado";

  useEffect(() => {
    if (!tocando || p.src) return;
    const t = setInterval(() => {
      setTempo((x) => {
        if (x + 0.25 >= duracao) {
          setTocando(false);
          return duracao;
        }
        return x + 0.25;
      });
    }, 250);
    return () => clearInterval(t);
  }, [tocando, p.src, duracao]);

  const alternarPlay = () => {
    if (carregando || arquivado) return;
    const v = videoRef.current;
    if (v) {
      if (v.paused) void v.play();
      else v.pause();
    } else {
      if (tempo >= duracao) setTempo(0);
      setTocando(!tocando);
    }
  };
  const irPara = (t: number) => {
    setTempo(t);
    if (videoRef.current) videoRef.current.currentTime = t;
  };
  const navegar = (d: number) => {
    setTocando(false);
    setTempo(0);
    (d < 0 ? p.onPrev : p.onNext)?.();
  };
  const desfazer = () => {
    setStatus("pendente");
    p.onUndo?.();
  };
  const aprovar = () => {
    setStatus("aprovado");
    p.onApprove?.();
    toast({ tone: "success", message: "Vídeo aprovado", action: "Desfazer", onAction: desfazer });
  };
  const reprovar = (m: Motivo, reasons: string[], note: string) => {
    setMotivo(m);
    setStatus("reprovado");
    setFolha(false);
    p.onReject?.({ reasons, note });
    toast({ tone: "info", message: "Vídeo reprovado", action: "Desfazer", onAction: desfazer });
  };
  const copiar = () => {
    const txt = `${textos.current.caption || ""}\n\n${textos.current.hashtags || ""}`;
    try {
      void navigator.clipboard?.writeText(txt);
    } catch {
      // sem área de transferência (ex.: http sem https); o onCopy ainda recebe o texto
    }
    p.onCopy?.(txt);
    toast({ tone: "success", message: "Legenda e hashtags copiadas" });
  };
  const salvarNoAparelho = () => {
    if (p.onSave) p.onSave();
    else if (p.src) {
      const a = document.createElement("a");
      a.href = p.src;
      a.download = `${p.title || "video"}.mp4`;
      a.click();
    }
    toast({ tone: "success", message: "Download iniciado. O vídeo vai para a galeria." });
  };

  const rr = motivo || (p.rejectReason ? { label: p.rejectReason, text: p.rejectReason, note: "" } : null);
  const selo =
    status === "aprovado" ? <Chip tone="success">Aprovado</Chip>
    : status === "reprovado" ? <Chip tone="danger">{"Reprovado" + (rr ? ` · ${rr.label}` : "")}</Chip>
    : arquivado ? <Chip tone="neutral" icon="lock">Arquivado</Chip>
    : carregando ? <Chip tone="outline">Carregando</Chip>
    : <Chip tone="outline">Aguardando revisão</Chip>;

  const campos = p.fields || {};
  const campo = (chave: Campo, rotulo: string, extra: Partial<VersionedFieldProps>) => {
    if (carregando) {
      return (
        <div key={chave} className="cs-vf">
          <span className="cs-vf-label">{rotulo}</span>
          <span className="cs-vr-skel" style={{ width: "90%" }} />
          <span className="cs-vr-skel" style={{ width: "60%" }} />
        </div>
      );
    }
    return (
      <VersionedField
        key={chave + (p.index || 0)}
        label={rotulo}
        versions={campos[chave] || [""]}
        readOnly={arquivado}
        onValue={(t) => {
          textos.current[chave] = t;
        }}
        onGenerate={p.onGenerate ? (t, vi) => p.onGenerate?.(chave, t, vi) : undefined}
        state={p.generating === chave ? "generating" : undefined}
        menuOpen={p.openMenu === chave}
        {...extra}
      />
    );
  };
  const pct = duracao ? (tempo / duracao) * 100 : 0;

  return (
    <div className={cn("cs-vr", p.className)}>
      <div className="cs-vr-left">
        <div className="cs-vr-player">
          <div
            className="cs-vr-video"
            data-playing={tocando ? "true" : undefined}
            onPointerDown={(e) => {
              inicioX.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (inicioX.current == null) return;
              const dx = e.clientX - inicioX.current;
              inicioX.current = null;
              if (Math.abs(dx) > 60) navegar(dx < 0 ? 1 : -1);
            }}
          >
            {p.src && !arquivado && !carregando ? (
              <video
                ref={videoRef}
                src={p.src}
                poster={p.poster}
                muted={mudo}
                playsInline
                onPlay={() => setTocando(true)}
                onPause={() => setTocando(false)}
                onTimeUpdate={(e) => setTempo(e.currentTarget.currentTime)}
              />
            ) : p.poster ? (
              // eslint-disable-next-line @next/next/no-img-element -- capa vinda de URL assinada, sem otimização do Next
              <img src={p.poster} alt="" />
            ) : (
              <div className="cs-vr-poster">
                <Icon name={carregando ? "refresh" : "video"} className={carregando ? "cs-spin" : undefined} />
                <span>{carregando ? "Carregando vídeo…" : p.title || "Capa do vídeo"}</span>
              </div>
            )}
            <span className="cs-vr-badge">{selo}</span>
            {!carregando && !arquivado ? (
              <button type="button" className="cs-vr-play" aria-label={tocando ? "Pausar" : "Reproduzir"} onClick={alternarPlay}>
                <Icon name={tocando ? "pause" : "play"} />
              </button>
            ) : null}
          </div>
          {!arquivado ? (
            <div className="cs-vr-controls">
              <span className="cs-vr-time">{`${fmtClock(tempo)} / ${fmtClock(duracao)}`}</span>
              <div
                className="cs-vr-seek"
                role="slider"
                tabIndex={0}
                aria-label="Posição do vídeo"
                aria-valuemin={0}
                aria-valuemax={Math.round(duracao)}
                aria-valuenow={Math.round(tempo)}
                aria-valuetext={fmtClock(tempo)}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  irPara(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duracao);
                }}
                onKeyDown={(e) => {
                  const d = e.key === "ArrowRight" ? 5 : e.key === "ArrowLeft" ? -5 : 0;
                  if (!d) return;
                  e.preventDefault();
                  irPara(Math.max(0, Math.min(duracao, tempo + d)));
                }}
              >
                <span className="cs-vr-seek-fill" style={{ width: `${pct}%` }} />
              </div>
              <button type="button" className="cs-vr-ctl" aria-label={mudo ? "Ativar som" : "Silenciar"} onClick={() => setMudo(!mudo)}>
                <Icon name={mudo ? "mute" : "volume"} />
              </button>
            </div>
          ) : null}
        </div>
        <div className="cs-vr-nav">
          <IconButton icon="chevronLeft" label="Vídeo anterior" size="auto" disabled={!p.onPrev && !((p.index ?? 0) > 1)} onClick={() => navegar(-1)} />
          <span className="cs-vr-count" aria-live="polite">{`Vídeo ${p.index || 1} de ${p.total || 1}`}</span>
          <IconButton icon="chevronRight" label="Próximo vídeo" size="auto" disabled={!p.onNext && !((p.index ?? 0) < (p.total ?? 0))} onClick={() => navegar(1)} />
        </div>
      </div>
      <div className="cs-vr-right">
        <div className="cs-vr-head">
          <h2>{p.title || "Revisão"}</h2>
          {selo}
        </div>
        {status === "reprovado" && rr ? <p className="cs-vr-note">{`Motivo: ${rr.text}${rr.note ? ` — ${rr.note}` : ""}`}</p> : null}
        {arquivado ? (
          <p className="cs-vr-note">Este vídeo foi arquivado. O arquivo não está mais disponível, mas a capa e os textos ficam guardados.</p>
        ) : null}
        {campo("headline", "Headline", { headline: true })}
        {campo("caption", "Legenda", { maxLength: 2200 })}
        {campo("hashtags", "Hashtags", { hashtags: true })}
        <div className="cs-vr-secondary">
          {!arquivado ? (
            <Button variant="secondary" size="auto" icon="download" disabled={carregando} onClick={salvarNoAparelho}>Salvar no aparelho</Button>
          ) : null}
          <Button variant="secondary" size="auto" icon="copy" disabled={carregando} onClick={copiar}>Copiar legenda + hashtags</Button>
        </div>
        {arquivado ? null : status === "pendente" || carregando ? (
          <div className="cs-vr-actions">
            <Button variant="secondary" size="auto" disabled={carregando} onClick={() => setFolha(true)}>Reprovar</Button>
            <Button variant="accent" size="auto" disabled={carregando} onClick={aprovar}>Aprovar</Button>
          </div>
        ) : (
          <div className="cs-vr-actions cs-vr-actions-one">
            <Button variant="ghost" size="auto" onClick={desfazer}>
              {status === "aprovado" ? "Desfazer aprovação" : "Desfazer reprovação"}
            </Button>
          </div>
        )}
      </div>
      <RejectSheet open={folha} contained={p.contained} onClose={() => setFolha(false)} onConfirm={reprovar} />
    </div>
  );
}
