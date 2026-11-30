-- Calço do Supabase para testes locais: só o que as migrações e as regras de acesso usam.
-- No Supabase de verdade isto já existe; este arquivo nunca é aplicado lá.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
-- O Supabase concede tudo nas tabelas novas de public a estes papéis; quem protege é o RLS.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

-- Auxiliares dos testes: trocam de papel e de usuário dentro da transação do teste.
CREATE SCHEMA testes;
GRANT USAGE ON SCHEMA testes TO anon, authenticated, service_role;
CREATE FUNCTION testes.como(u uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END $$;
CREATE FUNCTION testes.como_anon() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('role', 'anon', true);
END $$;
CREATE FUNCTION testes.como_servico() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('role', 'service_role', true);
END $$;
-- Espera que o comando falhe (por regra de acesso, check etc.). Devolve a mensagem do erro.
CREATE FUNCTION testes.falha(comando text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE comando;
  RAISE EXCEPTION 'deveria ter falhado: %', comando USING ERRCODE = 'P0099';
EXCEPTION
  WHEN SQLSTATE 'P0099' THEN RAISE;
  WHEN OTHERS THEN RETURN SQLERRM;
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA testes TO anon, authenticated, service_role;
