-- 21b: o planejamento é tudo que está andando. Começou uma gravação de um produto fora da lista (pela Agenda, pela
-- página do produto, por onde for), o produto entra no fim. Teste e vídeo avulso não entram.
CREATE FUNCTION privado.entrar_no_planejamento() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.produto_id IS NOT NULL AND NOT NEW.is_teste AND NEW.tipo <> 'avulso' AND NEW.deleted_at IS NULL THEN
    INSERT INTO public.planejamento (creator_id, produto_id, posicao)
    SELECT NEW.creator_id, NEW.produto_id,
           coalesce((SELECT max(posicao) + 1 FROM public.planejamento WHERE creator_id = NEW.creator_id), 0)
    ON CONFLICT (creator_id, produto_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION privado.entrar_no_planejamento() FROM public, anon, authenticated;

CREATE TRIGGER entrar_no_planejamento AFTER INSERT ON public.sessoes
  FOR EACH ROW EXECUTE FUNCTION privado.entrar_no_planejamento();
