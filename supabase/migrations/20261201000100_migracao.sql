-- Plano 05: destino da migração do protótipo.
-- Tabelas de desempenho (do SQLite) e documentos de histórico; legado dos vídeos; tipo curto_base;
-- data original das edições importadas.

CREATE TABLE public.desempenho_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  tiktok_video_id text NOT NULL,
  produto_id uuid,
  publicado_em timestamptz,
  duracao_s numeric,
  legenda text,
  hashtags text,
  views int,
  curtidas int,
  comentarios int,
  compart int,
  salvos int,
  transcricao text,
  gancho text,
  cta text,
  tipo_gancho text,
  formato text,
  falado boolean,
  dados jsonb NOT NULL DEFAULT '{}',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id),
  FOREIGN KEY (creator_id, produto_id) REFERENCES public.produtos (creator_id, id)
);

CREATE TABLE public.gmv (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  tiktok_video_id text,
  titulo text,
  periodo_ini date,
  periodo_fim date,
  valor numeric,
  itens int,
  views_app int,
  fonte text,
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.comentarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  tiktok_video_id text,
  autor_hash text,
  texto text,
  curtidas int,
  publicado_em timestamptz,
  n_respostas int,
  ela_respondeu boolean,
  tema text,
  pergunta boolean,
  usado_em text,
  dados jsonb NOT NULL DEFAULT '{}',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.respostas_roteiro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  comentario_legado_id text,
  produto_id uuid,
  tipo text,
  fala text,
  status text,
  dados jsonb NOT NULL DEFAULT '{}',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id),
  FOREIGN KEY (creator_id, produto_id) REFERENCES public.produtos (creator_id, id)
);

CREATE TABLE public.documentos_legado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  caminho text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('analise', 'tsv', 'json', 'agenda_antiga')),
  conteudo text NOT NULL,
  sha256 text NOT NULL,
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE INDEX desempenho_videos_creator_idx ON public.desempenho_videos (creator_id);
CREATE INDEX gmv_creator_idx ON public.gmv (creator_id);
CREATE INDEX comentarios_creator_idx ON public.comentarios (creator_id);
CREATE INDEX respostas_roteiro_creator_idx ON public.respostas_roteiro (creator_id);
CREATE INDEX documentos_legado_creator_idx ON public.documentos_legado (creator_id);

-- Mesmos gatilhos das outras tabelas da creator.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['desempenho_videos','gmv','comentarios','respostas_roteiro','documentos_legado'] LOOP
    EXECUTE format('CREATE TRIGGER tocar_updated_at BEFORE UPDATE ON public.%I
                    FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at()', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
    EXECUTE format('CREATE POLICY ler ON public.%I FOR SELECT TO authenticated
                    USING (creator_id IN (SELECT privado.minhas_creators()))', t);
  END LOOP;
END $$;

-- Arquivo de origem de cada vídeo (nome e blob do artifact) até o plano 06 subir para o R2.
-- O app lê (SELECT da tabela) mas não altera (UPDATE é por coluna e não inclui esta).
ALTER TABLE public.videos ADD COLUMN legado jsonb NOT NULL DEFAULT '{}';

-- curtos_base da curadoria.
ALTER TABLE public.referencias DROP CONSTRAINT referencias_tipo_check;
ALTER TABLE public.referencias ADD CONSTRAINT referencias_tipo_check
  CHECK (tipo IN ('video', 'catalogo', 'creator', 'insight', 'template', 'cta',
                  'modulo_base', 'curto_base', 'formato', 'exemplo'));

-- Edições importadas mantêm a data original. Só quando quem grava é o próprio banco (papel postgres,
-- que aplica a importação) e a linha veio do protótipo (legado_id). Para o app, sempre now().
CREATE OR REPLACE FUNCTION public.eventos_data() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT (current_user = 'postgres' AND NEW.legado_id IS NOT NULL AND NEW.criado_em IS NOT NULL) THEN
    NEW.criado_em := now();
  END IF;
  RETURN NEW;
END $$;
