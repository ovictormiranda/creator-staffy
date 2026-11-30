-- Regras de acesso por creator.
-- Leitura: qualquer membro (dona, mentora, operador). Escrita: dona e operador. Ninguém apaga (só lixeira).
-- O worker e as rotas administrativas usam a chave secret (papel service_role, que passa por cima do RLS).
-- Desde 2026 o Supabase não concede privilégios por padrão nas tabelas novas: tudo aqui é explícito.

-- Funções de apoio num schema que a Data API não expõe.
CREATE SCHEMA privado;
REVOKE ALL ON SCHEMA privado FROM public;
GRANT USAGE ON SCHEMA privado TO authenticated, service_role;

-- Creators de que a pessoa logada participa (qualquer papel) e em que pode gravar (dona ou operador).
CREATE FUNCTION privado.minhas_creators() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.creator_id FROM public.membros m WHERE m.user_id = (SELECT auth.uid())
$$;
CREATE FUNCTION privado.minhas_creators_escrita() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.creator_id FROM public.membros m
  WHERE m.user_id = (SELECT auth.uid()) AND m.papel IN ('dona', 'operador')
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA privado FROM public, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA privado TO authenticated, service_role;

-- Funções de public (gatilhos) não são chamáveis pela API; e as futuras também não, por padrão.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM public, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM public, anon;

-- anon não lê nem grava nada em public (o login não passa por estas tabelas).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

------------------------------------------------------------------ privilégios
-- Tabelas comuns: ler, incluir e alterar (o RLS decide quem). Nunca DELETE para usuários.
GRANT SELECT, INSERT, UPDATE ON public.produtos, public.amostras, public.roteiros, public.agenda,
  public.sessoes, public.dna_docs TO authenticated;
-- brutos: o app registra e atualiza, mas a chave no R2 só o servidor grava.
GRANT SELECT ON public.brutos TO authenticated;
GRANT INSERT (creator_id, sessao_id, ordem, nome, tamanho_bytes, duracao_s, status, meta, is_teste),
      UPDATE (ordem, nome, tamanho_bytes, duracao_s, status, meta, deleted_at, is_teste)
  ON public.brutos TO authenticated;
-- videos: criados pelo worker; a creator revisa (textos, status, motivo…), sem mexer nas chaves do R2.
GRANT SELECT ON public.videos TO authenticated;
GRANT UPDATE (nome, textos, status, motivo, tempo_revisao_ms, arquivado, baixado_em, deleted_at, is_teste)
  ON public.videos TO authenticated;
-- jobs e eventos: só incluir (o gatilho de jobs zera os campos do worker; eventos é imutável).
GRANT SELECT, INSERT ON public.jobs, public.eventos TO authenticated;
-- creators, membros, referências: só leitura.
GRANT SELECT ON public.creators, public.membros, public.referencias TO authenticated;

-- service_role (worker e rotas administrativas): tudo, menos alterar ou apagar o histórico.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.creators, public.membros, public.produtos, public.amostras,
  public.roteiros, public.agenda, public.sessoes, public.brutos, public.jobs, public.videos, public.dna_docs,
  public.referencias TO service_role;
GRANT SELECT, INSERT ON public.eventos TO service_role;

------------------------------------------------------------------ políticas
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['produtos','amostras','roteiros','agenda','sessoes','brutos','videos','dna_docs'] LOOP
    EXECUTE format('CREATE POLICY ler ON public.%I FOR SELECT TO authenticated
                    USING (creator_id IN (SELECT privado.minhas_creators()))', t);
    EXECUTE format('CREATE POLICY incluir ON public.%I FOR INSERT TO authenticated
                    WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()))', t);
    EXECUTE format('CREATE POLICY alterar ON public.%I FOR UPDATE TO authenticated
                    USING (creator_id IN (SELECT privado.minhas_creators_escrita()))
                    WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()))', t);
  END LOOP;
END $$;

CREATE POLICY ler ON public.jobs FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()));
CREATE POLICY incluir ON public.jobs FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()));

CREATE POLICY ler ON public.eventos FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()));
CREATE POLICY incluir ON public.eventos FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()) AND user_id = (SELECT auth.uid()));

CREATE POLICY ler ON public.creators FOR SELECT TO authenticated
  USING (id IN (SELECT privado.minhas_creators()));
CREATE POLICY ler ON public.membros FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY ler ON public.referencias FOR SELECT TO authenticated
  USING (creator_id IS NULL OR creator_id IN (SELECT privado.minhas_creators()));
