-- =====================================================================
-- Habbit Do · 015_descricoes
-- Descrição opcional (texto puro, até 1000 caracteres) nos blocos das rotinas
-- e nas tarefas avulsas do Hoje. `null` = sem descrição.
-- Os modelos (user_templates.blocks, jsonb) guardam a descrição dentro de cada bloco,
-- sem coluna nova; o app corta em 1000 caracteres antes de gravar.
-- A RLS de blocks (001) e day_tasks (013) já cobre as colunas novas.
-- =====================================================================

alter table public.blocks    add column if not exists description text;
alter table public.day_tasks add column if not exists description text;

alter table public.blocks drop constraint if exists blocks_description_check;
alter table public.blocks add constraint blocks_description_check
  check (description is null or char_length(description) <= 1000);

alter table public.day_tasks drop constraint if exists day_tasks_description_check;
alter table public.day_tasks add constraint day_tasks_description_check
  check (description is null or char_length(description) <= 1000);

-- A API (PostgREST) passa a enxergar as colunas novas na hora.
notify pgrst, 'reload schema';

-- Conferência: falha a migration se alguma tabela pública ficar sem RLS.
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if missing is not null then
    raise exception 'Tabelas sem RLS: %', missing;
  end if;
end;
$$;
