export interface HeatmapProps {
  rows: string[];
  cols: string[];
  /** Valores linhas × colunas de 0 a 1, em 4 níveis de violeta (<0,15, <0,4, <0,7, ≥0,7). */
  data: number[][];
  /** [linha, coluna] da célula a contornar. */
  highlight?: [number, number];
  legend?: boolean;
  label?: string;
  className?: string;
}

const nivel = (v: number) => (v >= 0.7 ? 3 : v >= 0.4 ? 2 : v >= 0.15 ? 1 : 0);

export function Heatmap({ rows = [], cols = [], data = [], highlight, legend, label, className }: HeatmapProps) {
  const grade: React.ReactNode[] = [
    <span key="c" />,
    ...cols.map((c) => (
      <span key={`h${c}`} className="cs-heat-col">
        {c}
      </span>
    )),
  ];
  rows.forEach((r, ri) => {
    grade.push(
      <span key={`r${r}`} className="cs-heat-row">
        {r}
      </span>,
    );
    cols.forEach((c, ci) => {
      const v = (data[ri] || [])[ci] || 0;
      grade.push(
        <span
          key={r + c}
          className={`cs-heat-cell cs-heat-l${nivel(v)}`}
          data-hl={highlight?.[0] === ri && highlight?.[1] === ci ? "true" : undefined}
          title={`${r} ${c}: ${Math.round(v * 100)}%`}
        />,
      );
    });
  });
  return (
    <div className={className}>
      {legend !== false ? (
        <div className="cs-heat-legend">
          <span>
            <i className="cs-heat-l1" />
            Under 40%
          </span>
          <span>
            <i className="cs-heat-l2" />
            40–70%
          </span>
          <span>
            <i className="cs-heat-l3" />
            Over 70%
          </span>
        </div>
      ) : null}
      <div
        className="cs-heat"
        role="img"
        aria-label={label || "Activity heatmap"}
        style={{ gridTemplateColumns: `40px repeat(${cols.length}, 1fr)` }}
      >
        {grade}
      </div>
    </div>
  );
}
