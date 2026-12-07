-- 20: lixeira de produtos e sessões (30 dias, volta exatamente como saiu) e 21: planejamento "O que vem a seguir".

-- ---------- lixeira ----------
ALTER TABLE public.produtos ADD COLUMN na_lixeira_em timestamptz;
CREATE INDEX produtos_lixeira_idx ON public.produtos (na_lixeira_em) WHERE na_lixeira_em IS NOT NULL;

-- Produto: some de tudo (deleted_at, que todas as consultas já filtram) e marca o instante na lixeira; as sessões
-- vivas dele vão junto com o MESMO instante, para restaurar devolver só essas. Sai do planejamento.
CREATE FUNCTION public.excluir_produto(p_produto uuid) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c uuid; t timestamptz := now();
BEGIN
  SELECT creator_id INTO c FROM public.produtos
   WHERE id = p_produto AND deleted_at IS NULL AND creator_id IN (SELECT privado.minhas_creators_escrita())
     FOR UPDATE;
  IF c IS NULL THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege'; END IF;
  -- como em lixeira_bruto_so_dona (que aqui não dispara: a função roda como dona do banco)
  IF NOT privado.dona_da_creator(c) AND EXISTS (
    SELECT 1 FROM public.brutos b JOIN public.sessoes s ON s.id = b.sessao_id
     WHERE s.produto_id = p_produto AND s.na_lixeira_em IS NULL AND s.deleted_at IS NULL
       AND b.status = 'enviado' AND b.na_lixeira_em IS NULL AND b.arquivo_apagado_em IS NULL) THEN
    RAISE EXCEPTION 'só a dona apaga vídeos brutos' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF EXISTS (SELECT 1 FROM public.jobs j JOIN public.sessoes s ON s.id = j.sessao_id
              WHERE s.produto_id = p_produto AND s.na_lixeira_em IS NULL AND s.deleted_at IS NULL
                AND j.deleted_at IS NULL AND j.status IN ('na_fila', 'processando')) THEN
    RAISE EXCEPTION 'edicao_andando' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.produtos SET deleted_at = t, na_lixeira_em = t, updated_at = t WHERE id = p_produto;
  UPDATE public.sessoes SET na_lixeira_em = t
   WHERE produto_id = p_produto AND na_lixeira_em IS NULL AND deleted_at IS NULL;
  DELETE FROM public.planejamento WHERE produto_id = p_produto;
  RETURN t;
END $$;

-- Sessão: vai para a lixeira (as telas e a limpeza já entendem sessoes.na_lixeira_em); nunca com edição andando.
CREATE FUNCTION public.excluir_sessao(p_sessao uuid) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c uuid; t timestamptz := now();
BEGIN
  SELECT creator_id INTO c FROM public.sessoes
   WHERE id = p_sessao AND deleted_at IS NULL AND na_lixeira_em IS NULL
     AND creator_id IN (SELECT privado.minhas_creators_escrita())
     FOR UPDATE;
  IF c IS NULL THEN RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT privado.dona_da_creator(c) AND EXISTS (
    SELECT 1 FROM public.brutos b WHERE b.sessao_id = p_sessao AND b.status = 'enviado' AND b.na_lixeira_em IS NULL AND b.arquivo_apagado_em IS NULL) THEN
    RAISE EXCEPTION 'só a dona apaga vídeos brutos' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF EXISTS (SELECT 1 FROM public.jobs WHERE sessao_id = p_sessao AND deleted_at IS NULL AND status IN ('na_fila', 'processando')) THEN
    RAISE EXCEPTION 'edicao_andando' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.sessoes SET na_lixeira_em = t WHERE id = p_sessao;
  RETURN t;
END $$;

-- Sessão com edição na fila ou processando não vai para a lixeira por nenhum caminho do app (UPDATE direto ou
-- função); só a rotina (service_role) passa.
CREATE FUNCTION privado.lixeira_sem_edicao() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user <> 'service_role' AND NEW.na_lixeira_em IS NOT NULL AND OLD.na_lixeira_em IS NULL AND EXISTS (
    SELECT 1 FROM public.jobs j WHERE j.sessao_id = NEW.id AND j.deleted_at IS NULL AND j.status IN ('na_fila', 'processando')) THEN
    RAISE EXCEPTION 'edicao_andando' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER lixeira_sem_edicao BEFORE UPDATE OF na_lixeira_em ON public.sessoes
  FOR EACH ROW EXECUTE FUNCTION privado.lixeira_sem_edicao();

-- Restaurar: só dentro dos 30 dias; produto traz de volta as sessões que saíram com ele (mesmo instante).
-- false = não havia o que restaurar (já restaurado, fora do prazo ou não está na lixeira).
CREATE FUNCTION public.restaurar(p_tipo text, p_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c uuid; t timestamptz; limite timestamptz := now() - interval '30 days'; prod_lixo timestamptz;
BEGIN
  IF p_tipo = 'produto' THEN
    SELECT creator_id, na_lixeira_em INTO c, t FROM public.produtos WHERE id = p_id;
  ELSIF p_tipo = 'sessao' THEN
    SELECT s.creator_id, s.na_lixeira_em, p.na_lixeira_em INTO c, t, prod_lixo
      FROM public.sessoes s LEFT JOIN public.produtos p ON p.id = s.produto_id WHERE s.id = p_id AND s.deleted_at IS NULL;
  ELSE
    RAISE EXCEPTION 'tipo inválido' USING ERRCODE = '22023';
  END IF;
  IF c IS NULL OR c NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF t IS NULL OR t < limite THEN RETURN false; END IF;
  IF p_tipo = 'produto' THEN
    UPDATE public.produtos SET deleted_at = NULL, na_lixeira_em = NULL, updated_at = now() WHERE id = p_id;
    UPDATE public.sessoes SET na_lixeira_em = NULL WHERE produto_id = p_id AND na_lixeira_em = t;
  ELSE
    IF prod_lixo IS NOT NULL THEN RAISE EXCEPTION 'produto_na_lixeira' USING ERRCODE = 'P0001'; END IF;
    UPDATE public.sessoes SET na_lixeira_em = NULL WHERE id = p_id;
  END IF;
  RETURN true;
END $$;

-- O que está na lixeira (últimos 30 dias): produtos e sessões excluídas direto (não as que saíram com o produto).
CREATE FUNCTION public.lixeira(p_creator uuid)
RETURNS TABLE (tipo text, id uuid, nome text, excluido_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT 'produto'::text, p.id, p.nome, p.na_lixeira_em
    FROM public.produtos p
   WHERE p.creator_id = p_creator AND p.creator_id IN (SELECT privado.minhas_creators())
     AND p.na_lixeira_em >= now() - interval '30 days'
  UNION ALL
  SELECT 'sessao'::text, s.id,
         coalesce(p.nome, s.config->>'produto_nome', CASE WHEN s.tipo = 'avulso' THEN 'Vídeo avulso' ELSE 'Gravação' END),
         s.na_lixeira_em
    FROM public.sessoes s LEFT JOIN public.produtos p ON p.id = s.produto_id
   WHERE s.creator_id = p_creator AND s.creator_id IN (SELECT privado.minhas_creators())
     AND s.deleted_at IS NULL AND s.na_lixeira_em >= now() - interval '30 days'
     AND (p.na_lixeira_em IS NULL OR p.na_lixeira_em <> s.na_lixeira_em)
  ORDER BY 4 DESC
$$;

REVOKE ALL ON FUNCTION public.excluir_produto(uuid), public.excluir_sessao(uuid), public.restaurar(text, uuid), public.lixeira(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.excluir_produto(uuid), public.excluir_sessao(uuid), public.restaurar(text, uuid), public.lixeira(uuid) TO authenticated;

-- ---------- planejamento ----------
CREATE TABLE public.planejamento (
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  produto_id uuid NOT NULL REFERENCES public.produtos (id),
  posicao int NOT NULL DEFAULT 0,
  adicionado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (creator_id, produto_id)
);
ALTER TABLE public.planejamento ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.planejamento TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planejamento TO service_role;
CREATE POLICY planejamento_ler ON public.planejamento FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()));
CREATE POLICY planejamento_escrever ON public.planejamento FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()));
CREATE POLICY planejamento_mudar ON public.planejamento FOR UPDATE TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators_escrita()))
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()));

-- Grava a ordem de uma vez (posição = índice na lista).
CREATE FUNCTION public.ordenar_planejamento(p_creator uuid, p_produtos uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.planejamento pl SET posicao = x.i - 1
    FROM unnest(p_produtos) WITH ORDINALITY AS x(produto_id, i)
   WHERE pl.creator_id = p_creator AND pl.produto_id = x.produto_id;
END $$;
REVOKE ALL ON FUNCTION public.ordenar_planejamento(uuid, uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ordenar_planejamento(uuid, uuid[]) TO authenticated;

-- Tirar da lista (sem DELETE para o app, como no resto do banco): só dona/operador da creator.
CREATE FUNCTION public.tirar_do_planejamento(p_creator uuid, p_produto uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.planejamento WHERE creator_id = p_creator AND produto_id = p_produto;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.tirar_do_planejamento(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tirar_do_planejamento(uuid, uuid) TO authenticated;
