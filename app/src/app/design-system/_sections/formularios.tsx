import { Checkbox, DatePicker, RadioGroup, Select, Stepper, Switch, TextArea, TextField } from "@/design-system";
import { Exemplo, Secao } from "./exemplo";

const grade = { display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" } as const;

export function SecaoFormularios() {
  return (
    <Secao titulo="Formulários">
      <div style={grade}>
        <Exemplo nome="TextField">
          <TextField label="Nome do produto" help="Como aparece no TikTok Shop" icon="bag" placeholder="Vestido estampado" />
        </Exemplo>
        <Exemplo nome="TextArea">
          <TextArea label="Legenda" maxLength={150} defaultValue="Achei o vestido perfeito para o verão e ele custa menos do que você imagina." />
        </Exemplo>
        <Exemplo nome="Select">
          <Select label="Cenário" placeholder="Escolha" defaultValue="" options={["Sala", "Quarto", "Varanda"]} />
        </Exemplo>
        <Exemplo nome="DatePicker">
          <DatePicker label="Dia da gravação" defaultValue="2026-11-30" />
        </Exemplo>
        <Exemplo nome="Checkbox">
          <Checkbox label="Tenho a amostra" help="Chegou em 28/11" size="lg" defaultChecked />
        </Exemplo>
        <Exemplo nome="Switch">
          <Switch label="Marcar como teste" help="Não entra nas métricas" />
        </Exemplo>
        <Exemplo nome="RadioGroup">
          <RadioGroup label="Montagem" defaultValue="mesmo" options={[{ value: "mesmo", label: "Mesmo cenário", help: "Tudo no mesmo canto" }, { value: "troca", label: "Uma troca" }, { value: "aleatorio", label: "Aleatório" }]} />
        </Exemplo>
        <Exemplo nome="Stepper">
          <Stepper label="Quantos vídeos" min={2} max={60} step={2} defaultValue={30} />
        </Exemplo>
      </div>
    </Secao>
  );
}
