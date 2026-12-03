-- Plano 07c2: take descartado (na lixeira) não conta como bruto enviado para "Mandar para edição".
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000ba';
  ca uuid; pa uuid; s uuid; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'db@t');
  INSERT INTO creators (nome) VALUES ('A12') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'p12', 'P12') RETURNING id INTO pa;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, pa, 'bruto') RETURNING id INTO s;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, na_lixeira_em) VALUES (ca, s, 1, 'c1-gancho-G1-t1.mp4', 'enviado', now());
  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT mandar_para_edicao(%L)', s));
  ASSERT erro IS NOT NULL, 'mandar só com take na lixeira deveria falhar';
  RESET ROLE;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status) VALUES (ca, s, 2, 'c1-gancho-G1-t2.mp4', 'enviado');
  PERFORM testes.como(dona);
  ASSERT mandar_para_edicao(s) IS NOT NULL, 'com um take bom, mandar passa';
  RESET ROLE;
END $$;
