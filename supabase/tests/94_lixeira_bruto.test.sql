-- 07d: bruto (ou sessão com bruto enviado) só vai para a lixeira pela dona.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000da';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000dc';
  ca uuid; s uuid; s2 uuid; b uuid; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'dd@t'), (oper, 'od@t');
  INSERT INTO creators (nome) VALUES ('A14') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador');
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'bruto') RETURNING id INTO s;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'preparando') RETURNING id INTO s2;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s, 1, 'b.mov', 'enviado', 10) RETURNING id INTO b;

  PERFORM testes.como(oper);
  erro := testes.falha(format('UPDATE brutos SET na_lixeira_em = now() WHERE id = %L', b));
  ASSERT erro IS NOT NULL, 'operador não põe bruto na lixeira';
  erro := testes.falha(format('UPDATE sessoes SET na_lixeira_em = now() WHERE id = %L', s));
  ASSERT erro IS NOT NULL, 'operador não põe na lixeira sessão com bruto enviado';
  UPDATE sessoes SET na_lixeira_em = now() WHERE id = s2;
  RESET ROLE;
  ASSERT (SELECT na_lixeira_em FROM sessoes WHERE id = s2) IS NOT NULL, 'sessão sem bruto o operador pode';

  PERFORM testes.como(dona);
  UPDATE brutos SET na_lixeira_em = now() WHERE id = b;
  RESET ROLE;
  ASSERT (SELECT na_lixeira_em FROM brutos WHERE id = b) IS NOT NULL, 'a dona põe';
END $$;

-- 07d: pausa do cronômetro da revisão
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000ea';
  ment uuid := 'aaaaaaaa-0000-0000-0000-0000000000ed';
  ca uuid; s uuid; l jsonb; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'de@t'), (ment, 'me@t');
  INSERT INTO creators (nome) VALUES ('A15') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, ment, 'mentora');
  INSERT INTO sessoes (creator_id, status, config) VALUES (ca, 'validando', '{"pausas":{"prep":[[1,2]]}}') RETURNING id INTO s;
  PERFORM testes.como(dona);
  PERFORM pausa_revisao(s, true);
  PERFORM pausa_revisao(s, true);
  RESET ROLE;
  l := (SELECT config #> '{pausas,val}' FROM sessoes WHERE id = s);
  ASSERT jsonb_array_length(l) = 1 AND l -> 0 -> 1 = 'null'::jsonb, 'abre uma pausa só';
  ASSERT (SELECT config #> '{pausas,prep}' FROM sessoes WHERE id = s) = '[[1,2]]'::jsonb, 'não mexe nas outras pausas';
  PERFORM testes.como(dona);
  PERFORM pausa_revisao(s, false);
  RESET ROLE;
  l := (SELECT config #> '{pausas,val}' FROM sessoes WHERE id = s);
  ASSERT jsonb_typeof(l -> 0 -> 1) = 'number', 'fecha a pausa';
  PERFORM testes.como(ment);
  erro := testes.falha(format('SELECT pausa_revisao(%L, true)', s));
  ASSERT erro IS NOT NULL, 'mentora não pausa';
  RESET ROLE;
END $$;
