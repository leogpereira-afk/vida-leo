-- Provisionar as duas chaves independentes do Marketing no Vault antes de migrar.
-- A rotina não recebe os valores na migração nem exige cópias no navegador.
-- A função não importa autorizações, não reutiliza dados da Impresilk e não
-- concede acesso ao navegador. Um erro aborta a transação inteira.
do $preflight$
begin
  if (select count(distinct decrypted_secret) from vault.decrypted_secrets
      where name in ('LEO_MKT_CRON','LEO_MKT_CHAVE') and decrypted_secret ~ '^[0-9a-f]{64}$') <> 2
    or not has_schema_privilege('service_role','vault','usage')
    or not has_table_privilege('service_role','vault.decrypted_secrets','select') then
    raise exception 'Verifique as chaves exclusivas do Marketing e o acesso do serviço ao Vault.';
  end if;
  if not exists (select 1 from pg_extension where extname='pg_cron')
    or not exists (select 1 from pg_extension where extname='pg_net') then
    raise exception 'Habilite pg_cron e pg_net para agendar a coleta de Marketing.';
  end if;
  -- Não alterar a configuração global da tabela compartilhada. Se ela não
  -- estiver protegida, interromper antes de criar qualquer objeto.
  if not exists (select 1 from pg_class where oid=to_regclass('public.painel_cache') and relrowsecurity) then
    raise exception 'Confirme a proteção RLS do cache antes de habilitar Marketing.';
  end if;
end $preflight$;

-- Uma política permissiva de outro módulo não pode abrir estes dados da Central.
-- Em uma política ALL o USING também vale como WITH CHECK quando este é omitido.
create policy leo_marketing_privado_v1 on public.painel_cache
  as restrictive for all to anon, authenticated
  using (coalesce(chave,'') !~ '^leo_marketing_(conteudo_v1$|cadastros_v1$|backup_|(fortemais|domo|minaslab|impresilk)_(cron$|admin$|direto_))');


-- A fila HTTP recebe só uma assinatura de uso único por marca, válida por
-- até dois minutos. O relógio de emissão e o de conferência são do banco.
-- O invocador já precisa possuir o acesso ao Vault. Não elevar privilégios.
create function public.leo_marketing_material(marca text, instante bigint)
returns jsonb language sql stable security invoker set search_path='' as $material$
  select jsonb_build_object(
    'chave', max(decrypted_secret) filter (where name='LEO_MKT_CHAVE'),
    'assinatura', case when marca in ('fortemais','domo','minaslab')
      and instante between floor(extract(epoch from now()))::bigint-120 and floor(extract(epoch from now()))::bigint
      then encode(sha256(convert_to(encode(extensions.hmac(
        marca||':'||instante::text, max(decrypted_secret) filter (where name='LEO_MKT_CRON'), 'sha256'
      ),'hex'),'UTF8')), 'hex') end
  )
  from vault.decrypted_secrets
  where current_user='service_role' and name in ('LEO_MKT_CRON','LEO_MKT_CHAVE')
$material$;
revoke all on function public.leo_marketing_material(text,bigint) from public, anon, authenticated;
grant execute on function public.leo_marketing_material(text,bigint) to service_role;

-- Somente conteúdo cifrado na Edge Function com AES-GCM, inclusive nos backups.
create table if not exists public.leo_marketing_vinculos (
  chave text primary key check (chave ~ '^(fortemais|domo|minaslab)/(ativo_(ga4|search|perfil|instagram|meta_ads|google_ads)|token_(google|google_ads|meta)|pagina_instagram|(pedido|pendente)_[a-f0-9]{64})$'),
  valor text not null check (length(valor) between 32 and 65536),
  revisao uuid not null default gen_random_uuid()
);
alter table public.leo_marketing_vinculos enable row level security;
revoke all on public.leo_marketing_vinculos from public, anon, authenticated;
grant select, insert, update, delete on public.leo_marketing_vinculos to service_role;

create table if not exists public.leo_marketing_resguardos (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  chave text not null,
  anterior jsonb not null
);
alter table public.leo_marketing_resguardos enable row level security;
revoke all on public.leo_marketing_resguardos from public, anon, authenticated, service_role;
grant select, insert on public.leo_marketing_resguardos to service_role;

-- Salva a linha que será de fato substituída, sob a trava da própria alteração.
-- Uma primeira inclusão registra a ausência anterior. A conferência da escrita
-- principal é feita por SELECT posterior no adaptador da função.
create or replace function public.leo_marketing_resguardar()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  registro jsonb;
  alvo text;
  identificador uuid;
begin
  if tg_op='INSERT' then
    registro:='null'::jsonb;
    alvo:=new.chave;
  else
    registro:=to_jsonb(old);
    alvo:=old.chave;
  end if;
  insert into public.leo_marketing_resguardos(chave,anterior)
    values(alvo,registro) returning id into identificador;
  if not exists (select 1 from public.leo_marketing_resguardos
        where id=identificador and chave=alvo and anterior=registro) then
    raise exception 'Backup do vínculo não confirmado.';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

revoke all on function public.leo_marketing_resguardar() from public, anon, authenticated;
grant execute on function public.leo_marketing_resguardar() to service_role;
create or replace trigger leo_marketing_backup_previo
  before insert or update or delete on public.leo_marketing_vinculos
  for each row execute function public.leo_marketing_resguardar();

-- O horário local é testado no banco, sem presumir um deslocamento UTC fixo.
-- A autorização é resolvida no momento da execução e não aparece em cron.job.
-- Um job por empresa reduz a concorrência e isola limites de tempo dos provedores.
do $agenda$
declare
  marca text;
  nome text;
  minuto text;
  snapshot_job jsonb;
  copia uuid;
  comando text;
  agendado bigint;
begin
  for marca, minuto in values ('fortemais','0'),('domo','3'),('minaslab','6') loop
    nome:='leo-marketing-'||marca||'-diario';
    select coalesce(jsonb_agg(to_jsonb(j)), '[]'::jsonb) into snapshot_job
      from cron.job j where j.jobname=nome and j.username=current_user;
    insert into public.leo_marketing_resguardos(chave,anterior)
      values('cron/'||nome,snapshot_job) returning id into copia;
    if not exists (select 1 from public.leo_marketing_resguardos b
          where b.id=copia and b.chave='cron/'||nome and b.anterior=snapshot_job) then
      raise exception 'Backup do agendamento não confirmado.';
    end if;
    comando:=format($job$
      select net.http_post(
        url:='https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync',
        headers:=jsonb_build_object('content-type','application/json',
          'x-leo-marketing-em', floor(extract(epoch from now()))::bigint::text,
          'x-leo-marketing-cron', encode(extensions.hmac(
            %L||':'||floor(extract(epoch from now()))::bigint::text,
            (select decrypted_secret from vault.decrypted_secrets where name='LEO_MKT_CRON'), 'sha256'),'hex')),
        body:=jsonb_build_object('acao','marketingColetaCron','empresa',%L),
        timeout_milliseconds:=110000
      ) where extract(hour from now() at time zone 'America/Sao_Paulo')=6;
    $job$, marca, marca);
    select cron.schedule(nome,minuto||' * * * *',comando) into agendado;
    if not exists (select 1 from cron.job j where j.jobid=agendado
         and j.username=current_user and j.jobname=nome and j.active
         and j.schedule=minuto||' * * * *' and j.command=comando) then
      raise exception 'Agendamento de Marketing não confirmado.';
    end if;
  end loop;
end $agenda$;

select jobname, schedule, active from cron.job
where jobname in ('leo-marketing-fortemais-diario','leo-marketing-domo-diario','leo-marketing-minaslab-diario')
  and username=current_user
order by jobname;
