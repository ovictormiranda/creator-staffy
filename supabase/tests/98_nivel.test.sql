-- 08c: nível da edição (pro | pro_max) no pedido, ao mandar e ao editar de novo; custo de IA do mês só para o operador.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000c1';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000c2';
  ca uuid; s1 uuid; s2 uuid; j1 uuid; j2 uuid; j3 uuid; erro text; c numeric;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'dc@t'), (oper, 'oc@t');
  INSERT INTO creators (nome) VALUES ('A20') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador');
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'bruto') RETURNING id INTO s1;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'bruto') RETURNING id INTO s2;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s1, 1, 'a.mov', 'enviado', 10), (ca, s2, 1, 'b.mov', 'enviado', 10);

  PERFORM testes.como(dona);
  j1 := mandar_para_edicao(s1, 'pro_max');
  ASSERT (SELECT nivel FROM jobs WHERE id = j1) = 'pro_max', 'mandar com pro_max';
  ASSERT mandar_para_edicao(s1, 'pro') = j1, 'mandar de novo devolve o mesmo job';
  ASSERT (SELECT nivel FROM jobs WHERE id = j1) = 'pro_max', 'nível do job que já existe não muda';
  j2 := mandar_para_edicao(s2);
  ASSERT (SELECT nivel FROM jobs WHERE id = j2) = 'pro', 'sem nível = pro';
  erro := testes.falha(format('SELECT mandar_para_edicao(%L, ''ultra'')', s2)); ASSERT erro IS NOT NULL, 'nível inválido falha';
  RESET ROLE;

  -- editar de novo: herda o nível do último pedido; ou o pedido
  UPDATE jobs SET status = 'pronto', custo_ia_usd = 3.5 WHERE id = j1;
  INSERT INTO videos (creator_id, sessao_id, job_id, n) VALUES (ca, s1, j1, 1);
  PERFORM testes.como(dona);
  j3 := reeditar_sessao(s1, 'cortou errado');
  ASSERT (SELECT nivel FROM jobs WHERE id = j3) = 'pro_max', 'reeditar herda pro_max';
  RESET ROLE;
  UPDATE jobs SET status = 'pronto', custo_ia_usd = 1.25 WHERE id = j3;
  PERFORM testes.como(dona);
  j3 := reeditar_sessao(s1, 'x y z', 'pro');
  ASSERT (SELECT nivel FROM jobs WHERE id = j3) = 'pro', 'reeditar com pro';
  RESET ROLE;

  -- custo do mês: soma do mês (job do mês passado fora); só operador
  UPDATE jobs SET custo_ia_usd = 9, created_at = now() - interval '40 days' WHERE id = j2;
  PERFORM testes.como(oper);
  c := custo_ia_do_mes(ca);
  ASSERT c = 4.75, 'custo do mês: ' || c;
  RESET ROLE;
  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT custo_ia_do_mes(%L)', ca)); ASSERT erro IS NOT NULL, 'dona não vê custo do mês';
  RESET ROLE;
END $$;
