begin;
-- Contador separado, sem usuário, protocolo, relato ou IP em texto.
create table if not exists public.escuta_tracking_limits (
 bucket text primary key check (bucket ~ '^[a-f0-9]{64}$'),
 failures integer not null default 0,
 stage integer not null default 0,
 expires_at timestamptz not null,
 blocked_until timestamptz
);
alter table public.escuta_tracking_limits enable row level security;
revoke all on public.escuta_tracking_limits from anon, authenticated;
grant all on public.escuta_tracking_limits to service_role;

create or replace function public.escuta_verify_tracking(p_bucket text,p_protocol text,p_key_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 lim public.escuta_tracking_limits%rowtype;
 rec public.escuta_cases%rowtype;
 ts timestamptz := clock_timestamp();
 delay_seconds integer;
 next_stage integer;
begin
 if p_bucket !~ '^[a-f0-9]{64}$' or p_key_hash !~ '^[a-f0-9]{64}$' then
  raise exception 'Invalid verification input';
 end if;
 insert into public.escuta_tracking_limits(bucket,expires_at) values(p_bucket,ts+interval '24 hours') on conflict do nothing;
 select * into lim from public.escuta_tracking_limits where bucket=p_bucket for update;
 -- O relógio é obtido depois da espera pelo lock, inclusive em requisições concorrentes.
 ts := clock_timestamp();
 if lim.expires_at <= ts then
  update public.escuta_tracking_limits set failures=0,stage=0,blocked_until=null,expires_at=ts+interval '24 hours' where bucket=p_bucket returning * into lim;
 end if;
 if lim.blocked_until > ts then
  return jsonb_build_object('allowed',false,'retry_after',ceil(extract(epoch from lim.blocked_until-ts))::integer);
 end if;
 select * into rec from public.escuta_cases where protocol=p_protocol and anonymous=true and tracking_key_hash=p_key_hash;
 if found then
  update public.escuta_tracking_limits set failures=0,blocked_until=null where bucket=p_bucket;
  return jsonb_build_object('allowed',true,'record',jsonb_build_object('id',rec.id,'protocol',rec.protocol,'narrative',rec.narrative,'status',rec.status,'created_at',rec.created_at));
 end if;
 if lim.stage=0 and lim.failures=0 then
  update public.escuta_tracking_limits set expires_at=ts+interval '24 hours' where bucket=p_bucket;
 end if;
 if lim.failures+1 >= 3 then
  next_stage := least(lim.stage+1,4);
  delay_seconds := (array[300,600,1800,3600])[next_stage];
  update public.escuta_tracking_limits set failures=0,stage=next_stage,blocked_until=ts+make_interval(secs=>delay_seconds) where bucket=p_bucket;
  return jsonb_build_object('allowed',false,'retry_after',delay_seconds);
 end if;
 update public.escuta_tracking_limits set failures=failures+1,blocked_until=null where bucket=p_bucket;
 return jsonb_build_object('allowed',false,'retry_after',0);
end;
$$;
revoke all on function public.escuta_verify_tracking(text,text,text) from public,anon,authenticated;
grant execute on function public.escuta_verify_tracking(text,text,text) to service_role;
-- Expirados deixam de valer automaticamente. Limpeza diária opcional:
-- delete from public.escuta_tracking_limits where expires_at < now();
commit;
