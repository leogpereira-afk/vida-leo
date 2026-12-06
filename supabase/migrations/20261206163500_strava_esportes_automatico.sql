-- A assinatura do Strava usa a rota privada e um desafio separado na confirmação.
insert into public.leo_config (chave, valor, atualizado_em)
values ('strava_webhook_config', jsonb_build_object(
  'rota', encode(gen_random_bytes(24), 'hex'),
  'verificador', encode(gen_random_bytes(24), 'hex')
), now())
on conflict (chave) do nothing;

-- A lista precisa descobrir um treino mesmo quando todos os detalhes já foram lidos.
do $mig$
declare
  chamada text := $job$
    do $cron$
    begin
      if exists (select 1 from public.leo_config where chave = 'strava_refresh')
         and exists (select 1 from public.leo_config where chave = 'cron_token' and length(valor->>'token') >= 32) then
        perform net.http_post(
          url := 'https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-leo-cron', (select valor->>'token' from public.leo_config where chave = 'cron_token')
          ),
          body := '{"acao":"stravaSincronizarCron"}'::jsonb,
          timeout_milliseconds := 95000
        );
      end if;
    end
    $cron$;
  $job$;
begin
  -- Pelo nome, pg_cron atualiza a tarefa existente no mesmo usuário.
  perform cron.schedule('leo-strava-detalhes', '2-59/5 * * * *', chamada);
  -- O job diário foi criado diretamente em produção. Só o retiramos se executar
  -- a mesma chamada, no mesmo banco e usuário, e a tarefa de cinco minutos estiver ativa.
  perform cron.unschedule(d.jobid)
    from cron.job d
    join cron.job novo on novo.jobname = 'leo-strava-detalhes'
      and novo.username = d.username and novo.database = d.database and novo.active
    where d.jobname = 'leo-strava-atualizacao-diaria'
      and regexp_replace(d.command, '[[:space:]]+', '', 'g') =
          regexp_replace(chamada, '[[:space:]]+', '', 'g');
end
$mig$;
