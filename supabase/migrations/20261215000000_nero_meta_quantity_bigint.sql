-- Mantém os valores existentes e o padrão de uma unidade.
begin;
alter table public.nero_meta_submissions
  drop constraint if exists nero_meta_submissions_quantity_check,
  alter column quantity type bigint using quantity::bigint;
alter table public.nero_meta_submissions
  add constraint nero_meta_submissions_quantity_check
  check (quantity between 1 and 999999999999);
commit;
