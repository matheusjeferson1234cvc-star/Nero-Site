-- Nero Manager • base compartilhada de sincronização e configurações por módulo.
-- Idempotente: pode ser executada mais de uma vez sem apagar dados existentes.

ALTER TABLE public.guild_settings
  ADD COLUMN IF NOT EXISTS time_off jsonb NOT NULL DEFAULT '{"weekly":{"all":[0]},"dates":[]}'::jsonb,
  ADD COLUMN IF NOT EXISTS point_mode text NOT NULL DEFAULT 'team',
  ADD COLUMN IF NOT EXISTS bot_config jsonb,
  ADD COLUMN IF NOT EXISTS bot_config_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bot_config_applied_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bot_config_applied_at timestamptz,
  ADD COLUMN IF NOT EXISTS recruitment_v2_config jsonb,
  ADD COLUMN IF NOT EXISTS recruitment_v2_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS meta_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS bot_last_seen_at timestamptz,
  ADD COLUMN IF NOT EXISTS bot_sync_last_success_at timestamptz,
  ADD COLUMN IF NOT EXISTS bot_sync_last_error text;

CREATE TABLE IF NOT EXISTS public.nero_module_configs (
  guild_id text NOT NULL REFERENCES public.guild_settings(guild_id) ON DELETE CASCADE,
  module_key text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision bigint NOT NULL DEFAULT 0,
  applied_revision bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text,
  PRIMARY KEY (guild_id, module_key),
  CONSTRAINT nero_module_configs_object CHECK (jsonb_typeof(config) = 'object'),
  CONSTRAINT nero_module_configs_revision CHECK (revision >= 0 AND applied_revision >= 0)
);

CREATE TABLE IF NOT EXISTS public.nero_module_snapshots (
  guild_id text PRIMARY KEY REFERENCES public.guild_settings(guild_id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nero_module_snapshots_object CHECK (jsonb_typeof(snapshot) = 'object')
);

CREATE TABLE IF NOT EXISTS public.nero_exam_snapshots (
  guild_id text PRIMARY KEY REFERENCES public.guild_settings(guild_id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.nero_exam_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id text NOT NULL REFERENCES public.guild_settings(guild_id) ON DELETE CASCADE,
  actor text NOT NULL,
  action text NOT NULL CHECK (action IN ('save','toggle','assign','grade','publish','config')),
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','error')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS nero_module_configs_guild_idx
  ON public.nero_module_configs(guild_id, module_key);
CREATE INDEX IF NOT EXISTS nero_exam_jobs_pending_idx
  ON public.nero_exam_jobs(guild_id, status, created_at);

ALTER TABLE public.nero_module_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nero_module_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nero_exam_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nero_exam_jobs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.nero_module_configs FROM anon, authenticated;
REVOKE ALL ON public.nero_module_snapshots FROM anon, authenticated;
REVOKE ALL ON public.nero_exam_snapshots FROM anon, authenticated;
REVOKE ALL ON public.nero_exam_jobs FROM anon, authenticated;
GRANT ALL ON public.nero_module_configs TO service_role;
GRANT ALL ON public.nero_module_snapshots TO service_role;
GRANT ALL ON public.nero_exam_snapshots TO service_role;
GRANT ALL ON public.nero_exam_jobs TO service_role;
