begin;
alter table public.escuta_cases
 add column if not exists department text not null default 'Não classificado' check (length(department) between 1 and 80),
 add column if not exists tags text[] not null default '{}' check (cardinality(tags) <= 10),
 add column if not exists archived boolean not null default false;
create index if not exists escuta_cases_management_idx on public.escuta_cases(archived,created_at desc);
create index if not exists escuta_cases_department_idx on public.escuta_cases(department);
-- Mantém RLS e permissões existentes; nenhum dado de autoria é acrescentado.
commit;
