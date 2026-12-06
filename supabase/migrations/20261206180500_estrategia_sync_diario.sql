-- Uma configuração privada para o dono da Central e para a fonte Impresilk.
-- A preferência pode ser desligada pelo painel e é preservada no redeploy.
create table if not exists public.leo_estrategia_sync (
  id boolean primary key default true check (id),
  habilitado boolean not null default true,
  tentativa timestamptz,
  sucesso timestamptz,
  atualizado timestamptz,
  problema text,
  trava uuid,
  ate timestamptz,
  fontes jsonb
);
alter table public.leo_estrategia_sync enable row level security;
revoke all on public.leo_estrategia_sync from public, anon, authenticated;
grant select,insert,update on public.leo_estrategia_sync to service_role;
insert into public.leo_estrategia_sync(id) values(true) on conflict(id) do nothing;

create or replace function public.leo_estrategia_sync_devida(
  habilitado boolean, tentativa timestamptz, sucesso timestamptz, agora timestamptz)
returns boolean language sql stable set search_path='' as $$
  select habilitado
    and (agora at time zone 'America/Sao_Paulo')::time >= time '06:00'
    and (sucesso is null or (sucesso at time zone 'America/Sao_Paulo')::date < (agora at time zone 'America/Sao_Paulo')::date)
    and (tentativa is null or tentativa <= agora - interval '55 minutes')
$$;
revoke all on function public.leo_estrategia_sync_devida(boolean,timestamptz,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.leo_estrategia_sync_devida(boolean,timestamptz,timestamptz,timestamptz) to service_role;

-- Trava atômica entre agendador, primeiro acesso e atualização manual.
-- O identificador é verificado de novo na gravação para que um processo
-- expirado não possa sobrepor um retrato mais novo.
create or replace function public.leo_estrategia_sync_iniciar(modo text)
returns uuid language plpgsql set search_path='' as $$
declare obtida uuid;
begin
  update public.leo_estrategia_sync as s
  set trava=gen_random_uuid(), ate=now()+interval '4 minutes', tentativa=now()
  where s.id and (s.trava is null or s.ate <= now())
    and (modo = 'manual'
      or (modo = 'inicial' and s.fontes is null and (s.tentativa is null or s.tentativa < now()-interval '1 minute'))
      or (modo = 'diario' and public.leo_estrategia_sync_devida(s.habilitado,s.tentativa,s.sucesso,now())))
  returning s.trava into obtida;
  return obtida;
end $$;
revoke all on function public.leo_estrategia_sync_iniciar(text) from public,anon,authenticated;
grant execute on function public.leo_estrategia_sync_iniciar(text) to service_role;

-- Segredo exclusivo do job; nem a conta da interface nem o repositório o recebem.
insert into public.leo_config(chave,valor,atualizado_em)
select 'estrategia_cron_token',jsonb_build_object('token',encode(gen_random_bytes(32),'hex')),now()
where not exists(select 1 from public.leo_config where chave='estrategia_cron_token')
on conflict(chave) do nothing;

-- pg_cron usa UTC. O critério em hora local respeita o fuso sem depender
-- de uma compensação fixa. Após sucesso, os ticks seguintes não fazem HTTP.
select cron.schedule('leo-estrategia-impresilk-diario', '0 * * * *', $job$
  do $cron$
  begin
    if exists(select 1 from public.leo_estrategia_sync s where s.id
        and (s.trava is null or s.ate <= now())
        and public.leo_estrategia_sync_devida(s.habilitado,s.tentativa,s.sucesso,now()))
    then
      perform net.http_post(
        url:='https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync',
        headers:=jsonb_build_object('Content-Type','application/json','x-leo-cron',(select valor->>'token' from public.leo_config where chave='estrategia_cron_token')),
        body:='{"acao":"estrategiaSyncCron"}'::jsonb,timeout_milliseconds:=95000);
    end if;
  end $cron$;
$job$);
