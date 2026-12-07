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

-- Uma vez: o que já está andando entra na lista (o Estúdio não tem mais "Suas gravações"). Gravação, edição e
-- revisão em aberto entram; curadoria só se for da última semana (as antigas paradas ficam na aba Produtos).
INSERT INTO public.planejamento (creator_id, produto_id, posicao)
SELECT creator_id, produto_id,
       (coalesce((SELECT max(pl.posicao) + 1 FROM public.planejamento pl WHERE pl.creator_id = x.creator_id), 0)
        + row_number() OVER (PARTITION BY creator_id ORDER BY ultima) - 1)::int
  FROM (
    SELECT s.creator_id, s.produto_id, max(s.created_at) AS ultima
      FROM public.sessoes s JOIN public.produtos p ON p.id = s.produto_id AND p.deleted_at IS NULL
     WHERE s.deleted_at IS NULL AND s.na_lixeira_em IS NULL AND NOT s.is_teste AND s.tipo <> 'avulso'
       AND (s.status IN ('gravando', 'bruto', 'gravado', 'validando')
            OR (s.status IN ('preparando', 'pronto') AND s.created_at > now() - interval '7 days'))
     GROUP BY s.creator_id, s.produto_id
  ) x
ON CONFLICT (creator_id, produto_id) DO NOTHING;
