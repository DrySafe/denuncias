-- Estrutura inicial isolada por prefixo. Aplicar pelo SQL Editor ou Supabase CLI.
-- Nenhum acesso direto do navegador: autorização futura será feita no servidor.
begin;
create table public.escuta_companies (
 id uuid primary key default gen_random_uuid(), name text not null,
 created_at timestamptz not null default now()
);
create table public.escuta_units (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.escuta_companies(id), name text not null
);
create table public.escuta_cases (
 id uuid primary key default gen_random_uuid(),
 protocol text not null unique,
 tracking_key_hash text not null,
 company_id uuid references public.escuta_companies(id),
 unit_id uuid references public.escuta_units(id),
 narrative text not null check(length(narrative)>=20),
 anonymous boolean not null default true,
 involves_hr boolean not null default false,
 status text not null default 'received' check(status in ('received','triage','investigation','decision','measures','monitoring','closed','redirected')),
 severity text check(severity in ('low','medium','high')),
 outcome text check(outcome in ('substantiated','partially_substantiated','unsubstantiated','inconclusive')),
 created_at timestamptz not null default now(),
 closed_at timestamptz, monitoring_until timestamptz
);
-- Identidade separada do conteúdo do relato; nunca retornar em consultas gerais.
create table public.escuta_identities (
 case_id uuid primary key references public.escuta_cases(id),
 name text not null, contact text
);
create table public.escuta_assignments (
 case_id uuid not null references public.escuta_cases(id),
 user_id uuid not null references auth.users(id),
 role text not null check(role in ('hr','independent','investigator')),
 conflict_declared_at timestamptz,
 primary key(case_id,user_id)
);
create table public.escuta_messages (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.escuta_cases(id),
 author_type text not null check(author_type in ('reporter','staff')),
 body text not null, created_at timestamptz not null default now()
);
create table public.escuta_events (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.escuta_cases(id),
 actor_id uuid references auth.users(id),
 event_type text not null, created_at timestamptz not null default now()
);
alter table public.escuta_companies enable row level security;
alter table public.escuta_units enable row level security;
alter table public.escuta_cases enable row level security;
alter table public.escuta_identities enable row level security;
alter table public.escuta_assignments enable row level security;
alter table public.escuta_messages enable row level security;
alter table public.escuta_events enable row level security;
revoke all on public.escuta_companies, public.escuta_units, public.escuta_cases, public.escuta_identities, public.escuta_assignments, public.escuta_messages, public.escuta_events from anon, authenticated;
grant all on public.escuta_companies, public.escuta_units, public.escuta_cases, public.escuta_identities, public.escuta_assignments, public.escuta_messages, public.escuta_events to service_role;
commit;
