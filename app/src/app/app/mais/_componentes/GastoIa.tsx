import { Card } from "@/design-system";

const brl = (v: number) => v.toFixed(2).replace(".", ",");

/** 08c (operador): quanto a IA custou neste mês para a creator e o limite combinado. Só avisa; ninguém é bloqueado. */
export function GastoIa({ usd, limite }: { usd: number; limite: number }) {
  return (
    <Card>
      <h2 className="h3">Custo de IA</h2>
      <p className="body-sm">{`IA no mês: US$ ${brl(usd)} de US$ ${brl(limite)}`}</p>
      {usd > limite ? (
        <p className="prep-aviso" role="status">
          Passou do limite de IA do mês
        </p>
      ) : null}
    </Card>
  );
}
