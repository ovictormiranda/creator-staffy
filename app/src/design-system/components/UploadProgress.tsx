import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { fmtBytes, fmtEta } from "./format";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";

export interface UploadProgressProps {
  name: string;
  /** Em bytes. */
  size: number;
  /** Em bytes. */
  loaded?: number;
  status?: "uploading" | "paused" | "done" | "error";
  /** Segundos restantes. */
  eta?: number;
  /** Alternativa a loaded/size: fração de 0 a 1. */
  progress?: number;
  error?: string;
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  className?: string;
}

export function UploadProgress(p: UploadProgressProps) {
  const status = p.status || "uploading";
  const pct = p.size ? Math.min(100, Math.round(((p.loaded || 0) / p.size) * 100)) : Math.round((p.progress || 0) * 100);

  let meta: React.ReactNode;
  if (status === "done") {
    meta = [<Chip key="c" tone="success">Enviado</Chip>, <span key="s">{fmtBytes(p.size)}</span>];
  } else if (status === "error") {
    meta = [
      <span key="e" className="cs-field-error">
        <Icon name="alert" size="sm" />
        {p.error || "Falha no envio"}
      </span>,
      <span key="s">{`${pct}% enviado`}</span>,
    ];
  } else {
    meta = [
      <b key="p">{`${pct}%`}</b>,
      <span key="s">{`${fmtBytes(p.loaded)} de ${fmtBytes(p.size)}`}</span>,
      <span key="t">{status === "paused" ? "Pausado" : fmtEta(p.eta)}</span>,
    ];
  }

  const acoes: React.ReactNode[] = [];
  if (status === "uploading") acoes.push(<IconButton key="pa" icon="pause" label="Pausar envio" size="auto" variant="ghost" onClick={p.onPause} />);
  if (status === "paused") acoes.push(<IconButton key="re" icon="play" label="Retomar envio" size="auto" variant="ghost" onClick={p.onResume} />);
  if (status === "error") acoes.push(<Button key="rt" variant="secondary" size="auto" icon="refresh" onClick={p.onRetry}>Tentar de novo</Button>);
  if (status !== "done") acoes.push(<IconButton key="ca" icon="close" label="Cancelar envio" size="auto" variant="ghost" onClick={p.onCancel} />);

  return (
    <div className={cn("cs-up", p.className)} data-status={status}>
      <span className="cs-up-thumb">
        <Icon name="video" />
      </span>
      <div className="cs-up-main">
        <span className="cs-up-name" title={p.name}>
          {p.name}
        </span>
        {status !== "done" ? (
          <span className="cs-up-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Envio de ${p.name}`}>
            <span className="cs-up-fill" style={{ width: `${pct}%` }} />
          </span>
        ) : null}
        <span className="cs-up-meta">{meta}</span>
      </div>
      <div className="cs-up-actions">{acoes}</div>
    </div>
  );
}
