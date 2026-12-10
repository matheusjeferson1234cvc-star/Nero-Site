-- Configurações compartilhadas do Recrutamento V2 entre o Nero Site e o Nero Bot.
-- Os dados das inscrições continuam no armazenamento local do bot.
ALTER TABLE public.guild_settings
  ADD COLUMN IF NOT EXISTS recruitment_v2_config jsonb,
  ADD COLUMN IF NOT EXISTS recruitment_v2_updated_at timestamptz;

COMMENT ON COLUMN public.guild_settings.recruitment_v2_config IS
  'Configuração do Recrutamento V2: canais, cargos, status, exigência de imagem e perguntas.';
COMMENT ON COLUMN public.guild_settings.recruitment_v2_updated_at IS
  'Última alteração da configuração compartilhada do Recrutamento V2.';
