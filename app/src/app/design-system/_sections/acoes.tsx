import { ActionBar, Avatar, Button, Card, Chip, Icon, IconButton, SourceTag, StepBadge } from "@/design-system";
import { Exemplo, Secao, linha } from "./exemplo";

export function SecaoAcoes() {
  return (
    <Secao titulo="Ações e identificação">
      <Exemplo nome="Button">
        <div style={linha}>
          <Button variant="primary" size="auto">Usar este plano</Button>
          <Button variant="accent" size="auto">Aprovar</Button>
          <Button variant="secondary" size="auto" iconRight>Meu alcance subiu?</Button>
          <Button variant="ghost" size="auto">Agora não</Button>
          <Button variant="secondary" size="auto" disabled>Desabilitado</Button>
        </div>
      </Exemplo>
      <Exemplo nome="IconButton">
        <div style={linha}>
          <IconButton icon="bell" label="Avisos" count={3} size="auto" />
          <IconButton icon="settings" label="Configurações" size="auto" variant="ghost" />
        </div>
      </Exemplo>
      <Exemplo nome="Icon">
        <div style={linha}>
          {Icon.names.map((n) => (
            <Icon key={n} name={n} label={n} />
          ))}
        </div>
      </Exemplo>
      <Exemplo nome="Chip">
        <div style={linha}>
          <Chip tone="acid" dot>Em uso</Chip>
          <Chip tone="ink">Programado</Chip>
          <Chip>Moda</Chip>
          <Chip tone="outline">Só na primeira vez</Chip>
          <Chip tone="success">Aprovado</Chip>
          <Chip tone="danger">Reprovado · Corte errado no meio da frase do gancho</Chip>
        </div>
      </Exemplo>
      <Exemplo nome="StepBadge">
        <div style={linha}>
          <StepBadge n={1} tone="acid" /> <StepBadge n={2} /> <StepBadge n={3} size="lg" />
        </div>
      </Exemplo>
      <Exemplo nome="Avatar">
        <div style={linha}>
          <Avatar name="Vanessa Lopes" showName /> <Avatar name="Victor Miranda" size="lg" />
        </div>
      </Exemplo>
      <Exemplo nome="SourceTag">
        <div style={linha}>
          {(["ref", "padrao", "ia", "editado", "comentario"] as const).map((s) => (
            <SourceTag key={s} source={s} />
          ))}
          <SourceTag source="ia" inUse />
        </div>
      </Exemplo>
      <Exemplo nome="Card">
        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <Card><Card.Title>Card padrão</Card.Title><Card.Text>Conteúdo sobre o fundo ground.</Card.Text></Card>
          <Card tone="ink" hero><Card.Title>Painel de destaque</Card.Title><Card.Text>Um por tela.</Card.Text></Card>
          <Card tone="acid"><Card.Title>Número do dia</Card.Title><Card.Text>30 vídeos aprovados</Card.Text></Card>
        </div>
      </Exemplo>
      <Exemplo nome="ActionBar">
        <ActionBar>
          <Button variant="secondary" size="auto">Reprovar</Button>
          <Button variant="accent" size="auto">Aprovar</Button>
        </ActionBar>
      </Exemplo>
    </Secao>
  );
}
