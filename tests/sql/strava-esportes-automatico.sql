-- Pós-condições da migração, somente leitura, sem devolver valores da configuração.
do $teste$
declare
  job cron.job%rowtype;
begin
  select * into strict job from cron.job
   where jobname = 'leo-strava-detalhes' and username = current_user;
  if not job.active or job.schedule <> '2-59/5 * * * *' or
     job.command like '%perf_lido%' or strpos(job.command, 'stravaSincronizarCron') = 0 then
    raise exception 'A tarefa de descoberta precisa rodar mesmo com a fila de detalhes vazia.';
  end if;
  if exists (
    select 1 from cron.job d where d.jobname = 'leo-strava-atualizacao-diaria'
      and d.username = job.username and d.database = job.database
      and regexp_replace(d.command, '[[:space:]]+', '', 'g') =
          regexp_replace(job.command, '[[:space:]]+', '', 'g')
  ) then
    raise exception 'A descoberta está agendada em duplicidade.';
  end if;
  if not exists (
    select 1 from public.leo_config where chave = 'strava_webhook_config'
      and valor->>'rota' ~ '^[0-9a-f]{48}$' and valor->>'verificador' ~ '^[0-9a-f]{48}$'
      and valor->>'rota' <> valor->>'verificador'
  ) then
    raise exception 'A configuração privada da assinatura está incompleta.';
  end if;
end
$teste$;
