-- Plano 05: tabelas de desempenho e documentos, coluna de legado em videos, tipo curto_base e data original das edições importadas.
DO $$
DECLARE
  dona_a uuid := 'aaaaaaaa-0000-0000-0000-00000000005a';
  dona_b uuid := 'bbbbbbbb-0000-0000-0000-00000000005a';
  ca uuid; cb uuid; sa uuid; t text; erro text; n int; quando timestamptz;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona_a, 'a5@t'), (dona_b, 'b5@t');
  INSERT INTO creators (nome) VALUES ('A5') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('B5') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona_a, 'dona'), (cb, dona_b, 'dona');

  INSERT INTO desempenho_videos (creator_id, legado_id, tiktok_video_id, views) VALUES (ca, 'v1', 'v1', 10), (cb, 'v1', 'v1', 20);
  INSERT INTO gmv (creator_id, legado_id, tiktok_video_id, valor) VALUES (ca, 'g1', 'v1', 1.5), (cb, 'g1', 'v1', 2.5);
  INSERT INTO comentarios (creator_id, legado_id, tiktok_video_id, autor_hash, texto) VALUES (ca, 'c1', 'v1', 'h', 'oi'), (cb, 'c1', 'v1', 'h', 'oi');
  INSERT INTO respostas_roteiro (creator_id, legado_id, fala) VALUES (ca, 'r1', 'x'), (cb, 'r1', 'x');
  INSERT INTO documentos_legado (creator_id, legado_id, caminho, tipo, conteudo, sha256) VALUES (ca, 'd1', 'a.md', 'analise', '#', 's'), (cb, 'd1', 'a.md', 'analise', '#', 's');

  -- 1. regras de acesso: a dona de A só vê as linhas de A; ninguém do app escreve nelas; anon não lê
  FOREACH t IN ARRAY ARRAY['desempenho_videos','gmv','comentarios','respostas_roteiro','documentos_legado'] LOOP
    ASSERT has_table_privilege('authenticated', 'public.' || t, 'SELECT'), format('authenticated sem SELECT em %s', t);
    ASSERT has_table_privilege('service_role', 'public.' || t, 'INSERT'), format('service_role sem INSERT em %s', t);
    ASSERT NOT has_table_privilege('authenticated', 'public.' || t, 'INSERT'), format('authenticated com INSERT em %s', t);
    ASSERT NOT has_table_privilege('authenticated', 'public.' || t, 'UPDATE'), format('authenticated com UPDATE em %s', t);
    ASSERT NOT has_table_privilege('authenticated', 'public.' || t, 'DELETE'), format('authenticated com DELETE em %s', t);
    ASSERT NOT has_table_privilege('anon', 'public.' || t, 'SELECT'), format('anon lê %s', t);
    PERFORM testes.como(dona_a);
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    RESET ROLE;
    ASSERT n = 1, format('dona de A vê %s linhas em %s (esperado 1)', n, t);
  END LOOP;

  -- 2. videos.legado: o app não altera
  ASSERT NOT has_column_privilege('authenticated', 'public.videos', 'legado', 'UPDATE'), 'authenticated altera videos.legado';

  -- 3. referencias aceita curto_base
  INSERT INTO referencias (tipo, chave) VALUES ('curto_base', 'Moda');

  -- 4. data original das edições: só para a importação (papel postgres e legado_id)
  INSERT INTO eventos (creator_id, tipo, legado_id, criado_em) VALUES (ca, 'trocar', 'e1', '2026-11-01T10:00:00Z') RETURNING criado_em INTO quando;
  ASSERT quando = '2026-11-01T10:00:00Z', format('evento importado perdeu a data: %s', quando);
  INSERT INTO eventos (creator_id, tipo, criado_em) VALUES (ca, 'trocar', '2026-11-01T10:00:00Z') RETURNING criado_em INTO quando;
  ASSERT quando > now() - interval '1 minute', 'evento sem legado_id deveria ganhar now()';
  PERFORM testes.como(dona_a);
  INSERT INTO eventos (creator_id, user_id, tipo, legado_id, criado_em) VALUES (ca, dona_a, 'trocar', 'e2', '2026-11-01T10:00:00Z') RETURNING criado_em INTO quando;
  RESET ROLE;
  ASSERT quando > now() - interval '1 minute', 'o app não pode escolher a data do evento';
END $$;
