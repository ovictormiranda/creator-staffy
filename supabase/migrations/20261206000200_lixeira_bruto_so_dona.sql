-- Plano 07d (revisão final): bruto só sai com o aceite da dona (decisão de 03/12).
-- O app (authenticated) só põe na lixeira um bruto, ou uma sessão com bruto enviado, se quem pede é a dona.
-- liberar_brutos (SECURITY DEFINER, confere a dona) e a rotina (service_role) não passam por aqui.
CREATE FUNCTION privado.lixeira_bruto_so_dona() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user = 'authenticated' AND NEW.na_lixeira_em IS NOT NULL AND OLD.na_lixeira_em IS NULL
     AND NOT privado.dona_da_creator(NEW.creator_id) THEN
    IF TG_TABLE_NAME = 'brutos' OR EXISTS (
      SELECT 1 FROM public.brutos b WHERE b.sessao_id = NEW.id AND b.status = 'enviado' AND b.na_lixeira_em IS NULL AND b.arquivo_apagado_em IS NULL
    ) THEN
      RAISE EXCEPTION 'só a dona apaga vídeos brutos' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $$;
-- current_user precisa ser quem chama: a função roda como invoker (dona_da_creator é definer e liberada ao app).

CREATE TRIGGER lixeira_bruto_so_dona BEFORE UPDATE OF na_lixeira_em ON public.brutos
  FOR EACH ROW EXECUTE FUNCTION privado.lixeira_bruto_so_dona();
CREATE TRIGGER lixeira_bruto_so_dona BEFORE UPDATE OF na_lixeira_em ON public.sessoes
  FOR EACH ROW EXECUTE FUNCTION privado.lixeira_bruto_so_dona();
