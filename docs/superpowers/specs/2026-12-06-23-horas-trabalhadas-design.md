# 23 — Horas trabalhadas na Agenda

Aprovado pelo Victor em 06/12 (caminhos A + B; totais por dia, semana e mês).

## Por quê
A Vanessa quer ver quanto tempo de fato trabalhou; o "Esta semana" deve contar trabalho real; a mentora acompanha.

## O que conta
- Curadoria, gravação e revisão de uma gravação. Edição não (não é tempo dela). Toques rápidos (pôr na lista,
  enviar para edição, marcar postado) não.
- Só o tempo da dona. Operador e mentora não somam.

## Como mede (descoberta na leitura do código)
O app já guarda, ao vivo, início/fim de cada etapa da sessão com pausas (`prep_ini/fim`, `rec_ini/fim`,
`val_ini/fim`, `pausas`). Isso vira o caminho A. O caminho B é um registro novo, minuto a minuto:

- **B — ponto (daqui para a frente):** com a página da gravação aberta e visível, o app bate o ponto a cada minuto
  (`bater_ponto(sessao, etapa)`). Na curadoria e na revisão só bate se ela mexeu nos últimos 10 minutos; na gravação
  pelo app ou com o roteiro na tela, bate mesmo sem toque. O banco estende o último bloco se o ponto anterior foi há
  até 10 minutos; senão abre outro. Tabela `trabalho` (creator, sessão, etapa, início, fim). Só a dona registra.
- **Gravação no app Câmera:** a página fica escondida, então o ponto não bate. A gravação usa o intervalo
  `rec_ini → rec_fim` (sem as pausas), limitado a 3 h por trecho, quando não houver ponto dela.
- **A — passado (aproximado):** sessões sem nenhum ponto daquela etapa usam os intervalos já guardados, sem as pausas,
  com cada trecho limitado a 3 h, e aparecem como "aproximado".

## Onde aparece
- Agenda, Dia: blocos "feito" (curadoria/gravação/revisão · produto · início–fim), visual próprio, sem lembrete;
  "aproximado" quando vier do passado. Se a gravação tem compromisso ligado (sessão do compromisso), o compromisso
  mostra "feito · 1 h 20" e o bloco não aparece de novo.
- Agenda, Dia/Semana/Mês: "Trabalhado: 3 h 20 min" do período, com curadoria · gravação · revisão. Semana e Mês:
  o total de cada dia; tocar no dia abre o Dia.
- Estúdio, Esta semana: as horas de cada dia junto do gravadas/planejadas.
- Mentora vê tudo, não edita (nada aqui é editável).

## Fora
Editar/apagar bloco à mão; metas de horas; tempo do operador.

## Decisões do Claude (o Victor pode mudar)
- Pausa por inatividade: 10 min. Trecho de gravação sem ponto: no máximo 3 h.
- Bloco que atravessa a meia-noite conta em cada dia a parte daquele dia (fuso de São Paulo).
- Sessão na lixeira continua contando (o trabalho aconteceu).
- Na Semana a grade mostra só o total por dia; os blocos ficam no Dia.

## Ajustes da revisão final
- Gravação vem sempre do intervalo guardado (registro ao vivo de "gravar" a "terminei") e conta como feito, não
  aproximado. Curadoria e revisão do intervalo guardado são aproximadas e só valem antes do primeiro ponto da etapa.
- Tempo em que dois blocos se sobrepõem conta uma vez: primeiro o registrado, depois gravação, revisão, curadoria.
- Passado (aproximado): trecho sem fim conhecido não conta e cada trecho vale no máximo 1 h (a tela não pausava com o celular bloqueado). No Dia, blocos da mesma gravação e etapa com até 10 min de intervalo aparecem juntos; menos de 1 min não aparece.
- O bloco do ponto termina até 10 min depois do último toque (a regra de inatividade); aceito como margem.
- Sessão de teste não bate ponto. Totais abaixo de 1 minuto não aparecem na grade.
