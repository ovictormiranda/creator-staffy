-- Contador de tentativas do login (plano 07a): só o servidor (service_role) chama, e a janela expira.
DO $$
DECLARE
  erro text;
BEGIN
  PERFORM testes.como_servico();
  ASSERT public.registrar_tentativa_login('ip:1', 3, 600), '1ª tentativa deveria passar';
  ASSERT public.registrar_tentativa_login('ip:1', 3, 600), '2ª tentativa deveria passar';
  ASSERT public.registrar_tentativa_login('ip:1', 3, 600), '3ª tentativa deveria passar';
  ASSERT NOT public.registrar_tentativa_login('ip:1', 3, 600), '4ª tentativa deveria ser barrada';
  ASSERT public.registrar_tentativa_login('ip:2', 3, 600), 'outra chave não é afetada';
  RESET ROLE;

  -- tentativas mais velhas que a janela não contam
  INSERT INTO privado.tentativas_login (chave, em)
    SELECT 'email:velho', now() - interval '20 minutes' FROM generate_series(1, 5);
  PERFORM testes.como_servico();
  ASSERT public.registrar_tentativa_login('email:velho', 3, 600), 'linhas fora da janela não deveriam contar';
  RESET ROLE;
  ASSERT (SELECT count(*) FROM privado.tentativas_login WHERE chave = 'email:velho') = 1,
    'linhas fora da janela deveriam ser apagadas';

  -- só o servidor chama
  PERFORM testes.como_anon();
  erro := testes.falha($q$SELECT public.registrar_tentativa_login('x', 3, 600)$q$);
  ASSERT erro LIKE 'permission denied%', format('anon: %s', erro);
  RESET ROLE;
  PERFORM testes.como('aaaaaaaa-0000-0000-0000-00000000001a');
  erro := testes.falha($q$SELECT public.registrar_tentativa_login('x', 3, 600)$q$);
  ASSERT erro LIKE 'permission denied%', format('authenticated: %s', erro);
  RESET ROLE;
  ASSERT NOT has_schema_privilege('anon', 'privado', 'USAGE'), 'anon não deveria ver o schema privado';
  ASSERT NOT has_table_privilege('authenticated', 'privado.tentativas_login', 'SELECT'), 'authenticated não deveria ler as tentativas';
END $$;
