-- NERO • Quantidade informada no formulário de metas
-- Aditivo e compatível com registros existentes.
alter table public.nero_meta_submissions
  add column if not exists quantity integer not null default 1
  check (quantity between 1 and 99999);
