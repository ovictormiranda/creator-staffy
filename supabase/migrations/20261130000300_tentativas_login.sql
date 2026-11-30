-- Plano 07a: limite de tentativas na conferência do código de login.
-- A conferência roda no servidor (Vercel), então o Supabase vê um IP só; o limite por IP de quem acessa
-- e por e-mail (em hash) fica aqui. Só a chave secret (service_role) chama a função.

CREATE TABLE privado.tentativas_login (
  chave text NOT NULL,
  em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tentativas_login_chave_em_idx ON privado.tentativas_login (chave, em);
REVOKE ALL ON privado.tentativas_login FROM PUBLIC, anon, authenticated;

-- Devolve true e registra a tentativa se a chave ainda não atingiu o limite dentro da janela;
-- senão devolve false sem registrar. Apaga as tentativas da chave que já saíram da janela.
CREATE FUNCTION public.registrar_tentativa_login(p_chave text, p_limite int, p_janela_segundos int)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  inicio timestamptz := now() - make_interval(secs => p_janela_segundos);
  total int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_chave));
  DELETE FROM privado.tentativas_login WHERE chave = p_chave AND em < inicio;
  SELECT count(*) INTO total FROM privado.tentativas_login WHERE chave = p_chave;
  IF total >= p_limite THEN
    RETURN false;
  END IF;
  INSERT INTO privado.tentativas_login (chave) VALUES (p_chave);
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.registrar_tentativa_login(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_tentativa_login(text, int, int) TO service_role;
