-- Regras de acesso por creator.
-- Leitura: qualquer membro (dona, mentora, operador). Escrita: dona e operador. Ninguém apaga (só lixeira).
-- O worker e as rotas administrativas usam a chave secret (papel service_role, que passa por cima do RLS).

CREATE FUNCTION public.papel_em(c uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.papel FROM public.membros m WHERE m.creator_id = c AND m.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.papel_em(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.papel_em(uuid) TO authenticated, service_role;

-- anon não lê nem grava nada em public (o login não passa por estas tabelas).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

-- Tabelas comuns: ler se membro; incluir e alterar se dona ou operador; sem DELETE.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['produtos','amostras','roteiros','agenda','sessoes','brutos','videos','dna_docs'] LOOP
    EXECUTE format('CREATE POLICY ler ON public.%I FOR SELECT TO authenticated
                    USING ((SELECT public.papel_em(creator_id)) IS NOT NULL)', t);
    EXECUTE format('CREATE POLICY incluir ON public.%I FOR INSERT TO authenticated
                    WITH CHECK ((SELECT public.papel_em(creator_id)) IN (''dona'', ''operador''))', t);
    EXECUTE format('CREATE POLICY alterar ON public.%I FOR UPDATE TO authenticated
                    USING ((SELECT public.papel_em(creator_id)) IN (''dona'', ''operador''))
                    WITH CHECK ((SELECT public.papel_em(creator_id)) IN (''dona'', ''operador''))', t);
  END LOOP;
END $$;

-- jobs: o app cria o pedido; só o worker (service_role) muda o andamento.
CREATE POLICY ler ON public.jobs FOR SELECT TO authenticated
  USING ((SELECT public.papel_em(creator_id)) IS NOT NULL);
CREATE POLICY incluir ON public.jobs FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.papel_em(creator_id)) IN ('dona', 'operador'));

-- eventos: histórico só de inclusão, sempre em nome de quem está logado.
CREATE POLICY ler ON public.eventos FOR SELECT TO authenticated
  USING ((SELECT public.papel_em(creator_id)) IS NOT NULL);
CREATE POLICY incluir ON public.eventos FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.papel_em(creator_id)) IN ('dona', 'operador') AND user_id = (SELECT auth.uid()));

-- creators e membros: cada um vê as creators de que participa e o próprio vínculo; escrita só pelo serviço.
CREATE POLICY ler ON public.creators FOR SELECT TO authenticated
  USING ((SELECT public.papel_em(id)) IS NOT NULL);
CREATE POLICY ler ON public.membros FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- referências: as globais (sem creator) para qualquer pessoa logada; as de uma creator para os membros.
CREATE POLICY ler ON public.referencias FOR SELECT TO authenticated
  USING (creator_id IS NULL OR (SELECT public.papel_em(creator_id)) IS NOT NULL);
