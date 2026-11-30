begin;
alter table public.escuta_cases add column reporter_id uuid references auth.users(id);
-- Relatos anônimos não são vinculados a uma conta. Casos antigos permanecem sem dono.
alter table public.escuta_cases add constraint escuta_anonymous_has_no_owner check(not anonymous or reporter_id is null);
create index escuta_cases_reporter_idx on public.escuta_cases(reporter_id);
-- Defesa adicional de propriedade. O acesso direto continua revogado; somente o servidor consulta.
revoke all on public.escuta_cases from anon, authenticated;
create policy escuta_read_own on public.escuta_cases for select to authenticated
using (reporter_id = (select auth.uid()));
commit;
