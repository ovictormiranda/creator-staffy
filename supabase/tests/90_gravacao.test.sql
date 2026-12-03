-- Plano 07c1: etapas da gravação no salvamento, mandar para edição (sem duplicar) e marcar como editado.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-00000000009a';
  oper uuid := 'aaaaaaaa-0000-0000-0000-00000000009c';
  ment uuid := 'aaaaaaaa-0000-0000-0000-00000000009d';
  fora uuid := 'aaaaaaaa-0000-0000-0000-00000000009f';
  ca uuid; pa uuid; s uuid; b1 uuid; j1 uuid; j2 uuid; base timestamptz; r jsonb; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd9@t'), (oper, 'o9@t'), (ment, 'm9@t'), (fora, 'f9@t');
  INSERT INTO creators (nome) VALUES ('A9') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (ca, ment, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'p9', 'P9') RETURNING id INTO pa;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, pa, 'pronto') RETURNING id INTO s;

  -- 1. transições aceitas e recusadas
  PERFORM testes.como(dona);
  FOR r IN SELECT jsonb_build_object('para', x) FROM unnest(ARRAY['gravando', 'bruto', 'gravando', 'preparando', 'pronto', 'gravando', 'bruto']) AS x LOOP
    SELECT updated_at INTO base FROM sessoes WHERE id = s;
    ASSERT (salvar_sessao(s, base, r->>'para', '{}', '{}', '{}', '[]')->>'ok')::boolean, 'transição para ' || (r->>'para') || ' deveria passar';
  END LOOP;
  -- o salvamento junta as ações de ~1 s: finalizar + gravar chega como preparando → gravando, etc.
  FOR r IN SELECT jsonb_build_object('para', x) FROM unnest(ARRAY['pronto', 'preparando', 'gravando', 'preparando', 'bruto', 'pronto', 'bruto']) AS x LOOP
    SELECT updated_at INTO base FROM sessoes WHERE id = s;
    ASSERT (salvar_sessao(s, base, r->>'para', '{}', '{}', '{}', '[]')->>'ok')::boolean, 'salto para ' || (r->>'para') || ' deveria passar';
  END LOOP;
  SELECT updated_at INTO base FROM sessoes WHERE id = s;
  erro := testes.falha(format('SELECT salvar_sessao(%L, %L, %L, %L, %L, %L, %L)', s, base, 'gravado', '{}', '{}', '{}', '[]'));
  ASSERT erro IS NOT NULL, 'bruto → gravado pelo salvamento deveria falhar';

  -- 2. mandar sem bruto, com bruto pela metade, com bruto enviado
  erro := testes.falha(format('SELECT mandar_para_edicao(%L)', s));
  ASSERT erro IS NOT NULL, 'mandar sem bruto deveria falhar';
  RESET ROLE;
  INSERT INTO brutos (creator_id, sessao_id, status, nome) VALUES (ca, s, 'enviando', 'a.mov') RETURNING id INTO b1;
  INSERT INTO brutos (creator_id, sessao_id, status, nome) VALUES (ca, s, 'enviado', 'b.mov');
  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT mandar_para_edicao(%L)', s));
  ASSERT erro IS NOT NULL, 'mandar com bruto pela metade deveria falhar';
  RESET ROLE;
  UPDATE brutos SET status = 'falhou' WHERE id = b1;
  PERFORM testes.como(oper);
  j1 := mandar_para_edicao(s);
  ASSERT (SELECT status FROM sessoes WHERE id = s) = 'gravado', 'deveria marcar gravado';
  ASSERT (SELECT status FROM jobs WHERE id = j1) = 'na_fila', 'pedido deveria nascer na fila';
  j2 := mandar_para_edicao(s);
  ASSERT j1 = j2, 'mandar duas vezes criou dois pedidos';
  ASSERT (SELECT count(*) FROM jobs WHERE sessao_id = s) = 1, 'deveria haver um pedido só';

  -- 3. mentora não manda nem marca editado; quem não é membro não marca
  PERFORM testes.como(ment);
  erro := testes.falha(format('SELECT mandar_para_edicao(%L)', s));
  ASSERT erro IS NOT NULL, 'mentora não deveria mandar';
  erro := testes.falha(format('SELECT marcar_editado(%L)', j1));
  ASSERT erro IS NOT NULL, 'mentora não deveria marcar editado';
  PERFORM testes.como(fora);
  erro := testes.falha(format('SELECT marcar_editado(%L)', j1));
  ASSERT erro IS NOT NULL, 'quem não é membro não deveria marcar editado';

  -- 3b. aparelho desatualizado (ainda em gravando) salvando depois do envio → conflito, não erro
  PERFORM testes.como(dona);
  r := salvar_sessao(s, '2000-01-01Z', 'gravando', '{}', '{}', '{}', '[]');
  ASSERT NOT (r->>'ok')::boolean, 'base velha deveria dar conflito, mesmo com transição que não vale';
  ASSERT r->'sessao'->>'status' = 'gravado', 'o conflito deveria devolver a etapa atual';

  -- 4. operador marca editado
  PERFORM testes.como(oper);
  PERFORM marcar_editado(j1);
  RESET ROLE;
  ASSERT (SELECT status FROM jobs WHERE id = j1) = 'pronto', 'deveria ficar pronto';
  ASSERT (SELECT terminado_em FROM jobs WHERE id = j1) IS NOT NULL, 'deveria anotar terminado_em';
END $$;
