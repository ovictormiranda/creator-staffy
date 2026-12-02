-- Plano 07b1: agenda da rotina (compromissos com repetição e exceções), visibilidade por tipo,
-- avisos push por usuário, frase do dia por creator e link de assinatura (.ics) por usuário.

CREATE TABLE public.compromissos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  criado_por uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('gravacao', 'live', 'treino', 'estudo', 'trabalho', 'casa', 'outro')),
  titulo text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 120),
  produto_id uuid,
  sessao_id uuid,
  dia_inteiro boolean NOT NULL DEFAULT false,
  inicio timestamptz NOT NULL,
  fim timestamptz NOT NULL,
  rrule text,
  visibilidade text NOT NULL CHECK (visibilidade IN ('equipe', 'so_eu')),
  aviso_min int CHECK (aviso_min IN (0, 5, 15, 30, 60, 1440)),
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (fim > inicio),
  CHECK (tipo <> 'gravacao' OR produto_id IS NOT NULL),
  UNIQUE (creator_id, id),
  FOREIGN KEY (creator_id, produto_id) REFERENCES public.produtos (creator_id, id),
  FOREIGN KEY (creator_id, sessao_id) REFERENCES public.sessoes (creator_id, id)
);
CREATE INDEX compromissos_creator_inicio_idx ON public.compromissos (creator_id, inicio) WHERE deleted_at IS NULL;
CREATE INDEX compromissos_aviso_idx ON public.compromissos (inicio) WHERE aviso_min IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE public.compromisso_ocorrencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL,
  compromisso_id uuid NOT NULL,
  inicio_original timestamptz NOT NULL,
  novo_inicio timestamptz,
  novo_fim timestamptz,
  status text CHECK (status IN ('aconteceu', 'adiado', 'cancelado')),
  marcado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((novo_inicio IS NULL) = (novo_fim IS NULL)),
  CHECK (novo_fim IS NULL OR novo_fim > novo_inicio),
  UNIQUE (compromisso_id, inicio_original),
  FOREIGN KEY (creator_id, compromisso_id) REFERENCES public.compromissos (creator_id, id)
);

CREATE TABLE public.avisos_push (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint LIKE 'https://%'),
  p256dh text NOT NULL,
  auth text NOT NULL,
  aparelho text,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  ultima_falha timestamptz
);

CREATE TABLE public.frases_do_dia (
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  dia date NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('motivacional', 'inspiracional', 'versiculo')),
  texto text NOT NULL,
  referencia text,
  aplicacao text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (creator_id, dia)
);

-- Só o servidor: o que já foi avisado e os tokens do link .ics (fora da Data API).
CREATE TABLE privado.avisos_enviados (
  compromisso_id uuid NOT NULL REFERENCES public.compromissos (id),
  inicio_ocorrencia timestamptz NOT NULL,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (compromisso_id, inicio_ocorrencia)
);
CREATE TABLE privado.agenda_feed (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  token text NOT NULL UNIQUE,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, creator_id)
);
REVOKE ALL ON privado.avisos_enviados, privado.agenda_feed FROM PUBLIC, anon, authenticated;

------------------------------------------------------------------ gatilhos
-- Visibilidade padrão pelo tipo; criado_por sempre quem está logado (o app não escolhe).
CREATE FUNCTION privado.compromisso_padrao() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.visibilidade IS NULL THEN
      NEW.visibilidade := CASE WHEN NEW.tipo IN ('gravacao', 'live') THEN 'equipe' ELSE 'so_eu' END;
    END IF;
    IF current_user = 'authenticated' THEN NEW.criado_por := auth.uid(); END IF;
  ELSE
    NEW.criado_por := OLD.criado_por;
    NEW.creator_id := OLD.creator_id;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER compromisso_padrao BEFORE INSERT OR UPDATE ON public.compromissos
  FOR EACH ROW EXECUTE FUNCTION privado.compromisso_padrao();

------------------------------------------------------------------ regras de acesso
-- Vê: membro da creator, e (aberto para a equipe ou criado por quem pede). Escreve: dona/operador, mesma condição.
CREATE FUNCTION privado.compromisso_visivel(p_compromisso uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.compromissos c
    WHERE c.id = p_compromisso AND (c.visibilidade = 'equipe' OR c.criado_por = (SELECT auth.uid())))
$$;
GRANT EXECUTE ON FUNCTION privado.compromisso_visivel(uuid) TO authenticated, service_role;

ALTER TABLE public.compromissos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compromisso_ocorrencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avisos_push ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frases_do_dia ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.compromissos, public.compromisso_ocorrencias, public.avisos_push TO authenticated;
GRANT SELECT ON public.frases_do_dia TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compromissos, public.compromisso_ocorrencias, public.avisos_push, public.frases_do_dia TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON privado.avisos_enviados, privado.agenda_feed TO service_role;

CREATE POLICY ler ON public.compromissos FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()) AND (visibilidade = 'equipe' OR criado_por = (SELECT auth.uid())));
CREATE POLICY incluir ON public.compromissos FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()));
CREATE POLICY alterar ON public.compromissos FOR UPDATE TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators_escrita()) AND (visibilidade = 'equipe' OR criado_por = (SELECT auth.uid())))
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()) AND (visibilidade = 'equipe' OR criado_por = (SELECT auth.uid())));

CREATE POLICY ler ON public.compromisso_ocorrencias FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()) AND privado.compromisso_visivel(compromisso_id));
CREATE POLICY incluir ON public.compromisso_ocorrencias FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()) AND privado.compromisso_visivel(compromisso_id));
CREATE POLICY alterar ON public.compromisso_ocorrencias FOR UPDATE TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators_escrita()) AND privado.compromisso_visivel(compromisso_id))
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()) AND privado.compromisso_visivel(compromisso_id));

CREATE POLICY proprias ON public.avisos_push FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY ler ON public.frases_do_dia FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()));

-- "Editar todos" com novo horário: as ocorrências já marcadas andam junto com a série.
-- Roda com o RLS de quem chama (só quem pode editar a série consegue). Em duas etapas para não esbarrar
-- na unicidade (compromisso_id, inicio_original) no meio do caminho.
CREATE FUNCTION public.deslocar_ocorrencias(p_compromisso uuid, p_segundos int) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  UPDATE public.compromisso_ocorrencias SET inicio_original = inicio_original + interval '1000 years'
   WHERE compromisso_id = p_compromisso;
  UPDATE public.compromisso_ocorrencias SET inicio_original = inicio_original - interval '1000 years' + make_interval(secs => p_segundos), updated_at = now()
   WHERE compromisso_id = p_compromisso AND inicio_original > now() + interval '900 years';
$$;
REVOKE ALL ON FUNCTION public.deslocar_ocorrencias(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deslocar_ocorrencias(uuid, int) TO authenticated, service_role;

-- Inscrição de avisos deste aparelho para quem está logado. Se o aparelho já estava inscrito por outra pessoa
-- (iPad compartilhado), ele passa para quem entrou agora: os avisos da pessoa anterior param de chegar aqui.
CREATE FUNCTION public.inscrever_push(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'sem login'; END IF;
  INSERT INTO public.avisos_push (user_id, endpoint, p256dh, auth, aparelho, ativo)
    VALUES ((SELECT auth.uid()), p_endpoint, p_p256dh, p_auth, p_aparelho, true)
    ON CONFLICT (endpoint) DO UPDATE
      SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, aparelho = EXCLUDED.aparelho, ativo = true, ultima_falha = NULL;
END $$;
REVOKE ALL ON FUNCTION public.inscrever_push(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.inscrever_push(text, text, text, text) TO authenticated;

------------------------------------------------------------------ funções do servidor
CREATE FUNCTION public.trocar_token_feed(p_user uuid, p_creator uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
-- Dois uuid v4 aleatórios (244 bits), sem depender da extensão pgcrypto.
DECLARE t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.membros WHERE user_id = p_user AND creator_id = p_creator) THEN
    RAISE EXCEPTION 'não é membro';
  END IF;
  INSERT INTO privado.agenda_feed (user_id, creator_id, token) VALUES (p_user, p_creator, t)
    ON CONFLICT (user_id, creator_id) DO UPDATE SET token = EXCLUDED.token, criado_em = now();
  RETURN t;
END $$;

CREATE FUNCTION public.dono_do_feed(p_token text) RETURNS TABLE (user_id uuid, creator_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT f.user_id, f.creator_id FROM privado.agenda_feed f
    JOIN public.membros m ON m.user_id = f.user_id AND m.creator_id = f.creator_id
   WHERE f.token = p_token
$$;

CREATE FUNCTION public.token_feed(p_user uuid, p_creator uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT f.token FROM privado.agenda_feed f WHERE f.user_id = p_user AND f.creator_id = p_creator
$$;

-- true só para quem registrou primeiro: o aviso sai uma vez, mesmo com dois disparos ao mesmo tempo.
CREATE FUNCTION public.registrar_aviso(p_compromisso uuid, p_inicio timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO privado.avisos_enviados (compromisso_id, inicio_ocorrencia) VALUES (p_compromisso, p_inicio)
    ON CONFLICT DO NOTHING;
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.trocar_token_feed(uuid, uuid), public.token_feed(uuid, uuid), public.dono_do_feed(text), public.registrar_aviso(uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trocar_token_feed(uuid, uuid), public.token_feed(uuid, uuid), public.dono_do_feed(text), public.registrar_aviso(uuid, timestamptz)
  TO service_role;
