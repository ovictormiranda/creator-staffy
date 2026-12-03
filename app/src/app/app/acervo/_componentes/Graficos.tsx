/** Gráficos de uma série (barras), em SVG próprio: cor única do sistema, ponta arredondada, números numa tabela. */

interface Ponto {
  rotulo: string;
  valor: number;
}
const COR = "var(--violet-500)";
const R = 4;

/** Retângulo com só a ponta de dados arredondada (a base fica reta no eixo). */
function barraVertical(x: number, y: number, w: number, h: number): string {
  if (h <= 0) return "";
  const r = Math.min(R, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function barraDeitada(x: number, y: number, w: number, h: number): string {
  if (w <= 0) return "";
  const r = Math.min(R, h / 2, w);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

function Tabela({ titulo, dados }: { titulo: string; dados: Ponto[] }) {
  return (
    <details className="acv-numeros">
      <summary className="caption">Ver números</summary>
      <table>
        <caption className="sr-only">{titulo}</caption>
        <tbody>
          {dados.map((d) => (
            <tr key={d.rotulo}>
              <th scope="row">{d.rotulo}</th>
              <td>{d.valor}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const vazio = (dados: Ponto[]) => dados.every((d) => d.valor === 0);
const resumo = (titulo: string, dados: Ponto[]) => `${titulo}: ${dados.filter((d) => d.valor).map((d) => `${d.rotulo} ${d.valor}`).join(", ") || "nada"}`;

/** Barras em pé (ex.: postagens por dia). */
export function Barras({ titulo, dados }: { titulo: string; dados: Ponto[] }) {
  if (!dados.length || vazio(dados)) return <p className="caption acv-vazio">Nada neste período</p>;
  const W = 320, H = 120, base = H - 16, gap = 2;
  const max = Math.max(...dados.map((d) => d.valor));
  const w = Math.max(2, (W - gap * (dados.length - 1)) / dados.length);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="acv-grafico" role="img" aria-label={resumo(titulo, dados)}>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line)" strokeWidth={1} />
        {dados.map((d, i) => {
          const x = i * (w + gap);
          const h = (d.valor / max) * (base - 14);
          return (
            <g key={d.rotulo} className="acv-marca">
              <rect x={x} y={0} width={w + gap} height={base} fill="transparent" />
              <path d={barraVertical(x, base - h, w, h)} fill={COR} />
              <title>{`${d.rotulo}: ${d.valor}`}</title>
            </g>
          );
        })}
        <text x={0} y={H - 2} className="acv-eixo">{dados[0].rotulo}</text>
        <text x={W} y={H - 2} textAnchor="end" className="acv-eixo">{dados.at(-1)!.rotulo}</text>
        <text x={0} y={10} className="acv-eixo">máx. {max}</text>
      </svg>
      <Tabela titulo={titulo} dados={dados} />
    </>
  );
}

/** Barras deitadas com o nome e o número ao lado (ex.: por produto, funil). */
export function BarrasDeitadas({ titulo, dados }: { titulo: string; dados: Ponto[] }) {
  if (!dados.length || vazio(dados)) return <p className="caption acv-vazio">Nada neste período</p>;
  const W = 320, linha = 36, h = 12;
  const max = Math.max(...dados.map((d) => d.valor));
  return (
    <svg viewBox={`0 0 ${W} ${linha * dados.length}`} className="acv-grafico" role="img" aria-label={resumo(titulo, dados)}>
      {dados.map((d, i) => {
        const y = i * linha;
        const w = (d.valor / max) * (W - 40);
        return (
          <g key={d.rotulo} className="acv-marca">
            <text x={0} y={y + 12} className="acv-rotulo">{d.rotulo}</text>
            <path d={barraDeitada(0, y + 18, w, h)} fill={COR} />
            <text x={w + 6} y={y + 28} className="acv-valor">{d.valor}</text>
            <title>{`${d.rotulo}: ${d.valor}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
