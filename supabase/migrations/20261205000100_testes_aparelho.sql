-- Plano 07c0: teste do aparelho. Cada pessoa salva o resultado do próprio aparelho (qualquer papel,
-- porque testar não altera a creator); lê o próprio, e o operador da creator lê os de todos.

CREATE FUNCTION privado.minhas_creators_operador() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.creator_id FROM public.membros m WHERE m.user_id = (SELECT auth.uid()) AND m.papel = 'operador'
$$;
REVOKE ALL ON FUNCTION privado.minhas_creators_operador() FROM public, anon;
GRANT EXECUTE ON FUNCTION privado.minhas_creators_operador() TO authenticated, service_role;

CREATE TABLE public.testes_aparelho (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  aparelho_id text NOT NULL CHECK (char_length(aparelho_id) BETWEEN 1 AND 64),
  aparelho text NOT NULL CHECK (char_length(aparelho) BETWEEN 1 AND 120),
  -- objeto pequeno: a rota já valida o formato; isto barra lixo gravado direto pela API
  resultado jsonb NOT NULL CHECK (jsonb_typeof(resultado) = 'object' AND pg_column_size(resultado) < 16384),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX testes_aparelho_creator ON public.testes_aparelho (creator_id, criado_em DESC);

ALTER TABLE public.testes_aparelho ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.testes_aparelho TO authenticated;
GRANT ALL ON public.testes_aparelho TO service_role;

CREATE POLICY testes_aparelho_insere ON public.testes_aparelho FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND creator_id IN (SELECT privado.minhas_creators()));
CREATE POLICY testes_aparelho_le ON public.testes_aparelho FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR creator_id IN (SELECT privado.minhas_creators_operador()));
