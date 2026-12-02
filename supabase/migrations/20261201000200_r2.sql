-- Plano 06: arquivos no R2. Brutos criados e concluídos só pelo servidor; lixeira com 30 dias antes de
-- apagar o arquivo; marca de postado; funções que a rotina diária usa para achar e marcar o que apagou.

ALTER TABLE public.brutos
  ADD COLUMN upload_id text,
  ADD COLUMN na_lixeira_em timestamptz,
  ADD COLUMN arquivo_apagado_em timestamptz;
ALTER TABLE public.videos
  ADD COLUMN postado_em timestamptz,
  ADD COLUMN na_lixeira_em timestamptz,
  ADD COLUMN arquivo_apagado_em timestamptz;
ALTER TABLE public.sessoes ADD COLUMN na_lixeira_em timestamptz;

CREATE INDEX brutos_lixeira_idx ON public.brutos (na_lixeira_em) WHERE na_lixeira_em IS NOT NULL AND arquivo_apagado_em IS NULL;
CREATE INDEX videos_lixeira_idx ON public.videos (na_lixeira_em) WHERE na_lixeira_em IS NOT NULL AND arquivo_apagado_em IS NULL;
CREATE INDEX sessoes_lixeira_idx ON public.sessoes (na_lixeira_em) WHERE na_lixeira_em IS NOT NULL;

-- brutos: o app só lê, reordena, anota e manda para a lixeira. Criar, concluir e o tamanho são do servidor.
REVOKE INSERT, UPDATE ON public.brutos FROM authenticated;
GRANT UPDATE (ordem, meta, deleted_at, na_lixeira_em) ON public.brutos TO authenticated;
-- videos: a creator marca postado e manda para a lixeira; arquivo_apagado_em é da rotina.
GRANT UPDATE (postado_em, na_lixeira_em) ON public.videos TO authenticated;

-- A data de entrada na lixeira vem do servidor: o app não antecipa a limpeza de 30 dias.
-- Entrar = now(); quem já está na lixeira mantém a data; restaurar (NULL) é livre. Vale só para o app (authenticated).
CREATE FUNCTION privado.data_da_lixeira() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' AND NEW.na_lixeira_em IS NOT NULL THEN
    IF TG_OP = 'UPDATE' AND OLD.na_lixeira_em IS NOT NULL THEN
      NEW.na_lixeira_em := OLD.na_lixeira_em;
    ELSE
      NEW.na_lixeira_em := now();
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER data_da_lixeira BEFORE INSERT OR UPDATE OF na_lixeira_em ON public.sessoes
  FOR EACH ROW EXECUTE FUNCTION privado.data_da_lixeira();
CREATE TRIGGER data_da_lixeira BEFORE UPDATE OF na_lixeira_em ON public.brutos
  FOR EACH ROW EXECUTE FUNCTION privado.data_da_lixeira();
CREATE TRIGGER data_da_lixeira BEFORE UPDATE OF na_lixeira_em ON public.videos
  FOR EACH ROW EXECUTE FUNCTION privado.data_da_lixeira();

------------------------------------------------------------------ rotina da lixeira
-- Itens cujo arquivo pode sair do R2: na lixeira (o próprio ou a sessão) desde antes de p_antes.
-- deleted_at sozinho (ex.: linha sumida numa reimportação) nunca apaga arquivo.
CREATE FUNCTION public.arquivos_para_apagar(p_antes timestamptz)
RETURNS TABLE (tabela text, id uuid, chaves text[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT 'brutos'::text, b.id, ARRAY[b.r2_key]
    FROM public.brutos b JOIN public.sessoes s ON s.id = b.sessao_id
   WHERE b.arquivo_apagado_em IS NULL AND b.r2_key IS NOT NULL
     AND (b.na_lixeira_em < p_antes OR s.na_lixeira_em < p_antes)
  UNION ALL
  SELECT 'videos'::text, v.id, array_remove(ARRAY[v.r2_key, v.capa_r2_key], NULL)
    FROM public.videos v JOIN public.sessoes s ON s.id = v.sessao_id
   WHERE v.arquivo_apagado_em IS NULL AND (v.r2_key IS NOT NULL OR v.capa_r2_key IS NOT NULL)
     AND (v.na_lixeira_em < p_antes OR s.na_lixeira_em < p_antes)
$$;

CREATE FUNCTION public.marcar_arquivo_apagado(p_tabela text, p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_tabela = 'brutos' THEN
    UPDATE public.brutos SET arquivo_apagado_em = now() WHERE id = p_id AND arquivo_apagado_em IS NULL;
  ELSIF p_tabela = 'videos' THEN
    UPDATE public.videos SET arquivo_apagado_em = now() WHERE id = p_id AND arquivo_apagado_em IS NULL;
  ELSE
    RAISE EXCEPTION 'tabela desconhecida: %', p_tabela;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.arquivos_para_apagar(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marcar_arquivo_apagado(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arquivos_para_apagar(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.marcar_arquivo_apagado(text, uuid) TO service_role;
