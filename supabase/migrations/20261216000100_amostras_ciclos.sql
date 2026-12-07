-- 24: um produto tem zero ou muitas amostras (cada uma com prazo e entrega) e o planejamento passa a ter um item por
-- ciclo (o mesmo produto pode aparecer mais de uma vez), cada item ligado à sua gravação.

-- ---------------------------------------------------------------- amostras: várias por produto
DROP INDEX public.amostras_um_por_produto;
CREATE INDEX amostras_produto_idx ON public.amostras (creator_id, produto_id) WHERE deleted_at IS NULL;

ALTER TABLE public.amostra_entregas ADD COLUMN amostra_id uuid REFERENCES public.amostras (id);
GRANT INSERT (amostra_id) ON public.amostra_entregas TO authenticated;

-- Amostra nova de um produto: pedi (aguardando) ou recebi (prazo, com a data). "Antigo" não é amostra.
CREATE FUNCTION public.nova_amostra(p_produto uuid, p_controle text, p_recebido date DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE c uuid; id_novo uuid; hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_controle NOT IN ('prazo', 'aguardando') THEN RAISE EXCEPTION 'controle inválido' USING ERRCODE = '22023'; END IF;
  IF p_controle = 'prazo' AND (p_recebido IS NULL OR p_recebido > hoje) THEN RAISE EXCEPTION 'data inválida' USING ERRCODE = '22023'; END IF;
  SELECT creator_id INTO c FROM public.produtos
   WHERE id = p_produto AND deleted_at IS NULL AND creator_id IN (SELECT privado.minhas_creators_escrita());
  IF c IS NULL THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege'; END IF;
  INSERT INTO public.amostras (creator_id, produto_id, status, controle, recebido_em)
  VALUES (c, p_produto, CASE WHEN p_controle = 'aguardando' THEN 'pedi' ELSE 'tenho' END, p_controle,
          CASE WHEN p_controle = 'prazo' THEN p_recebido END)
  RETURNING id INTO id_novo;
  RETURN id_novo;
END $$;

-- Muda uma amostra (recebi em tal dia / ainda não recebi).
CREATE FUNCTION public.mudar_amostra(p_amostra uuid, p_controle text, p_recebido date DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_controle NOT IN ('prazo', 'aguardando') THEN RAISE EXCEPTION 'controle inválido' USING ERRCODE = '22023'; END IF;
  IF p_controle = 'prazo' AND (p_recebido IS NULL OR p_recebido > hoje) THEN RAISE EXCEPTION 'data inválida' USING ERRCODE = '22023'; END IF;
  UPDATE public.amostras
     SET controle = p_controle,
         recebido_em = CASE WHEN p_controle = 'prazo' THEN p_recebido ELSE recebido_em END,
         status = CASE WHEN p_controle = 'aguardando' THEN 'pedi' ELSE 'tenho' END,
         updated_at = now()
   WHERE id = p_amostra AND deleted_at IS NULL AND creator_id IN (SELECT privado.minhas_creators_escrita());
  IF NOT FOUND THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege'; END IF;
END $$;

-- Tira uma amostra registrada por engano.
CREATE FUNCTION public.remover_amostra(p_amostra uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  UPDATE public.amostras SET deleted_at = now(), updated_at = now()
   WHERE id = p_amostra AND deleted_at IS NULL AND creator_id IN (SELECT privado.minhas_creators_escrita());
  IF NOT FOUND THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.nova_amostra(uuid, text, date), public.mudar_amostra(uuid, text, date), public.remover_amostra(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.nova_amostra(uuid, text, date), public.mudar_amostra(uuid, text, date), public.remover_amostra(uuid) TO authenticated;

-- A antiga (uma por produto) agora mexe só na amostra mais nova do produto.
CREATE OR REPLACE FUNCTION public.definir_amostra(p_produto uuid, p_controle text, p_recebido date DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  c uuid; alvo uuid;
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_controle NOT IN ('prazo', 'aguardando', 'antigo') THEN RAISE EXCEPTION 'controle inválido' USING ERRCODE = '22023'; END IF;
  IF p_controle = 'prazo' AND (p_recebido IS NULL OR p_recebido > hoje) THEN RAISE EXCEPTION 'data inválida' USING ERRCODE = '22023'; END IF;
  SELECT creator_id INTO c FROM public.produtos WHERE id = p_produto AND creator_id IN (SELECT privado.minhas_creators_escrita());
  IF c IS NULL THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT id INTO alvo FROM public.amostras WHERE creator_id = c AND produto_id = p_produto AND deleted_at IS NULL
   ORDER BY created_at DESC, id DESC LIMIT 1;
  IF alvo IS NOT NULL THEN
    UPDATE public.amostras
       SET controle = p_controle,
           recebido_em = CASE WHEN p_controle = 'prazo' THEN p_recebido ELSE recebido_em END,
           status = CASE WHEN p_controle = 'aguardando' THEN 'pedi' ELSE 'tenho' END,
           updated_at = now()
     WHERE id = alvo;
  ELSE
    INSERT INTO public.amostras (creator_id, produto_id, status, controle, recebido_em)
    VALUES (c, p_produto, CASE WHEN p_controle = 'aguardando' THEN 'pedi' ELSE 'tenho' END, p_controle,
            CASE WHEN p_controle = 'prazo' THEN p_recebido END);
  END IF;
END $$;

-- Amostra cumprida — mesma regra do app (lib/produtos/amostras.ts situacoesDoProduto): a entrega ligada à amostra
-- conta (feita depois do recebimento); a sem ligação e o vídeo postado pelo app vão, em ordem de data, para a amostra
-- recebida mais antiga ainda sem entrega, recebida até aquele dia.
CREATE FUNCTION privado.amostra_cumprida(p_amostra uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE c uuid; p uuid; feitas uuid[]; e record; alvo uuid;
BEGIN
  SELECT creator_id, produto_id INTO c, p FROM public.amostras WHERE id = p_amostra;
  IF c IS NULL THEN RETURN false; END IF;
  SELECT coalesce(array_agg(DISTINCT a.id), '{}') INTO feitas
    FROM public.amostras a JOIN public.amostra_entregas x ON x.amostra_id = a.id AND x.deleted_at IS NULL
   WHERE a.creator_id = c AND a.produto_id = p AND a.deleted_at IS NULL AND a.controle = 'prazo' AND x.feito_em >= a.recebido_em;
  FOR e IN
    SELECT dia, id FROM (
      SELECT x.feito_em AS dia, x.id::text AS id FROM public.amostra_entregas x
       WHERE x.creator_id = c AND x.produto_id = p AND x.deleted_at IS NULL
         AND (x.amostra_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.amostras o WHERE o.id = x.amostra_id AND o.deleted_at IS NULL AND o.produto_id = p))
      UNION ALL
      SELECT (v.postado_em AT TIME ZONE 'America/Sao_Paulo')::date, v.id::text FROM public.videos v JOIN public.sessoes s ON s.id = v.sessao_id
       WHERE s.creator_id = c AND s.produto_id = p AND v.deleted_at IS NULL AND v.postado_em IS NOT NULL
    ) t ORDER BY dia, id
  LOOP
    SELECT a.id INTO alvo FROM public.amostras a
     WHERE a.creator_id = c AND a.produto_id = p AND a.deleted_at IS NULL AND a.controle = 'prazo'
       AND a.recebido_em <= e.dia AND NOT (a.id = ANY (feitas))
     ORDER BY a.recebido_em, a.id LIMIT 1;
    IF alvo IS NOT NULL THEN feitas := feitas || alvo; END IF;
  END LOOP;
  RETURN p_amostra = ANY (feitas);
END $$;
REVOKE ALL ON FUNCTION privado.amostra_cumprida(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.avisos_amostra_pendentes(p_agora timestamptz DEFAULT now()) RETURNS TABLE (
  amostra_id uuid, produto_id uuid, produto text, marco int, vence_em date, destinatarios uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH local AS (SELECT (p_agora AT TIME ZONE 'America/Sao_Paulo') AS t),
  hoje AS (SELECT t::date AS dia, extract(hour FROM t) AS hora FROM local),
  devidas AS (
    SELECT a.id, a.creator_id, a.produto_id, p.nome, (a.recebido_em + a.prazo_dias) AS vence,
           (a.recebido_em + a.prazo_dias) - h.dia AS faltam, a.recebido_em
    FROM public.amostras a
    JOIN public.produtos p ON p.id = a.produto_id AND p.creator_id = a.creator_id AND p.deleted_at IS NULL
    CROSS JOIN hoje h
    WHERE a.deleted_at IS NULL AND a.controle = 'prazo' AND h.hora >= 10
      AND (a.recebido_em + a.prazo_dias) - h.dia IN (5, 3, 0)
  )
  SELECT d.id, d.produto_id, d.nome, d.faltam, d.vence,
    coalesce((SELECT array_agg(m.user_id ORDER BY m.user_id) FROM public.membros m
      WHERE m.creator_id = d.creator_id AND m.papel IN ('dona', 'operador')), '{}')
  FROM devidas d
  WHERE NOT EXISTS (SELECT 1 FROM privado.avisos_amostra x WHERE x.amostra_id = d.id AND x.marco = d.faltam)
    AND NOT privado.amostra_cumprida(d.id)
  ORDER BY d.vence, d.nome
$$;

-- ---------------------------------------------------------------- planejamento: um item por ciclo
ALTER TABLE public.planejamento
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN sessao_id uuid REFERENCES public.sessoes (id) ON DELETE SET NULL;
ALTER TABLE public.planejamento DROP CONSTRAINT planejamento_pkey;
ALTER TABLE public.planejamento ADD PRIMARY KEY (id);
CREATE UNIQUE INDEX planejamento_sessao_unica ON public.planejamento (sessao_id) WHERE sessao_id IS NOT NULL;
CREATE INDEX planejamento_creator_idx ON public.planejamento (creator_id, posicao);

-- O que já está na lista liga na gravação mais nova do produto ainda viva.
UPDATE public.planejamento pl SET sessao_id = (
  SELECT s.id FROM public.sessoes s
   WHERE s.creator_id = pl.creator_id AND s.produto_id = pl.produto_id AND s.deleted_at IS NULL
     AND s.na_lixeira_em IS NULL AND NOT s.is_teste AND s.tipo <> 'avulso'
   ORDER BY s.created_at DESC LIMIT 1);

-- O app só muda a posição; inserir só produto da própria creator (a ligação com a gravação é do banco).
REVOKE INSERT, UPDATE ON public.planejamento FROM authenticated;
GRANT INSERT (creator_id, produto_id, posicao) ON public.planejamento TO authenticated;
GRANT UPDATE (posicao) ON public.planejamento TO authenticated;
DROP POLICY planejamento_escrever ON public.planejamento;
CREATE POLICY planejamento_escrever ON public.planejamento FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita())
    AND EXISTS (SELECT 1 FROM public.produtos p WHERE p.id = produto_id AND p.creator_id = planejamento.creator_id AND p.deleted_at IS NULL));

-- As de antes (um item por produto) continuam valendo até o app novo entrar no ar: agem no item mais antigo.
CREATE OR REPLACE FUNCTION public.ordenar_planejamento(p_creator uuid, p_produtos uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.planejamento pl SET posicao = x.i - 1
    FROM unnest(p_produtos) WITH ORDINALITY AS x(produto_id, i)
   WHERE pl.creator_id = p_creator AND pl.produto_id = x.produto_id;
END $$;
CREATE OR REPLACE FUNCTION public.tirar_do_planejamento(p_creator uuid, p_produto uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.planejamento WHERE id = (SELECT id FROM public.planejamento
    WHERE creator_id = p_creator AND produto_id = p_produto ORDER BY adicionado_em, posicao LIMIT 1);
  RETURN FOUND;
END $$;

CREATE FUNCTION public.ordenar_planejamento_itens(p_creator uuid, p_itens uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.planejamento pl SET posicao = x.i - 1
    FROM unnest(p_itens) WITH ORDINALITY AS x(id, i)
   WHERE pl.creator_id = p_creator AND pl.id = x.id;
END $$;

CREATE FUNCTION public.tirar_item_planejamento(p_creator uuid, p_item uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.planejamento WHERE creator_id = p_creator AND id = p_item;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.ordenar_planejamento_itens(uuid, uuid[]), public.tirar_item_planejamento(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ordenar_planejamento_itens(uuid, uuid[]), public.tirar_item_planejamento(uuid, uuid) TO authenticated;

-- Desfazer a remoção: o item volta com o mesmo id e, se a gravação ainda não estiver em outro item, ligado a ela.
CREATE FUNCTION public.voltar_item_planejamento(p_creator uuid, p_item uuid, p_produto uuid, p_sessao uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s uuid := NULL;
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita())
     OR NOT EXISTS (SELECT 1 FROM public.produtos WHERE id = p_produto AND creator_id = p_creator AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_sessao IS NOT NULL AND EXISTS (SELECT 1 FROM public.sessoes WHERE id = p_sessao AND creator_id = p_creator AND produto_id = p_produto)
     AND NOT EXISTS (SELECT 1 FROM public.planejamento WHERE sessao_id = p_sessao) THEN
    s := p_sessao;
  END IF;
  INSERT INTO public.planejamento (id, creator_id, produto_id, posicao, sessao_id)
  VALUES (p_item, p_creator, p_produto, coalesce((SELECT max(posicao) + 1 FROM public.planejamento WHERE creator_id = p_creator), 0), s)
  ON CONFLICT (id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.voltar_item_planejamento(uuid, uuid, uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.voltar_item_planejamento(uuid, uuid, uuid, uuid) TO authenticated;

-- Gravação nova (ou restaurada da lixeira sem item): liga no item livre do produto que está mais acima na lista (sem
-- gravação ou com a gravação apagada/na lixeira); sem item livre, entra no fim. Teste e avulso não entram.
CREATE OR REPLACE FUNCTION privado.entrar_no_planejamento() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE livre uuid;
BEGIN
  IF NEW.produto_id IS NULL OR NEW.is_teste OR NEW.tipo = 'avulso' OR NEW.deleted_at IS NOT NULL OR NEW.na_lixeira_em IS NOT NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.planejamento WHERE sessao_id = NEW.id) THEN RETURN NEW; END IF;
  SELECT pl.id INTO livre FROM public.planejamento pl
    LEFT JOIN public.sessoes s ON s.id = pl.sessao_id
   WHERE pl.creator_id = NEW.creator_id AND pl.produto_id = NEW.produto_id
     AND (pl.sessao_id IS NULL OR s.deleted_at IS NOT NULL OR s.na_lixeira_em IS NOT NULL)
   ORDER BY pl.posicao, pl.adicionado_em LIMIT 1 FOR UPDATE OF pl;
  IF livre IS NOT NULL THEN
    UPDATE public.planejamento SET sessao_id = NEW.id WHERE id = livre;
  ELSE
    INSERT INTO public.planejamento (creator_id, produto_id, posicao, sessao_id)
    SELECT NEW.creator_id, NEW.produto_id,
           coalesce((SELECT max(posicao) + 1 FROM public.planejamento WHERE creator_id = NEW.creator_id), 0), NEW.id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER voltar_ao_planejamento AFTER UPDATE OF na_lixeira_em ON public.sessoes
  FOR EACH ROW WHEN (OLD.na_lixeira_em IS NOT NULL AND NEW.na_lixeira_em IS NULL)
  EXECUTE FUNCTION privado.entrar_no_planejamento();
