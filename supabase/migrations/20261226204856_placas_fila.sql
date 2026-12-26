-- Sinais operacionais separados da ficha e do formato dos arquivos 05/06.
-- Os horários antigos sem evidência permanecem nulos.
alter table leo_placas.pla_eventos add column recebido_em timestamptz;
alter table leo_placas.pla_eventos alter column recebido_em set default clock_timestamp();
create table leo_placas.pla_fluxo (
  ref text primary key references leo_placas.crm_oportunidades(ref),
  atividade timestamptz,
  espera timestamptz,
  assumida timestamptz
);
create table leo_placas.pla_versoes (
  ref text references leo_placas.crm_oportunidades(ref),
  versao integer check(versao>0),
  linhas jsonb not null check(jsonb_typeof(linhas)='array'),
  entrega boolean not null,
  substituida timestamptz not null default clock_timestamp(),
  primary key(ref,versao)
);
alter table leo_placas.pla_fluxo enable row level security;
alter table leo_placas.pla_versoes enable row level security;
revoke all on leo_placas.pla_fluxo,leo_placas.pla_versoes from public,anon,authenticated,service_role;
create function leo_placas.aguarda_equipe(r jsonb) returns boolean
language sql immutable security invoker set search_path=pg_catalog as $$
  select r->>'fase' not in ('Fechado','Cancelado','Perdido') and
    (r->>'fase'='Atendimento humano'
      or r->>'fase'='Cotação solicitada' and r->>'proximo' not in ('Aguardar retorno','Confirmar aceite')
      or r->>'fase'='Conferência financeira' and not (r->>'pago')::boolean
      or coalesce(r->>'bloqueio','')<>'' or jsonb_array_length(r->'pendentes')>0)
$$;
revoke all on function leo_placas.aguarda_equipe(jsonb) from public,anon,authenticated,service_role;
insert into leo_placas.pla_fluxo(ref,espera)
select o.ref,case when e.humano and leo_placas.aguarda_equipe(o.registro)
  then to_timestamp(e.instante/1000.0) end
from leo_placas.crm_oportunidades o left join leo_placas.pla_eventos e on e.evento=o.evento;

create function leo_placas.acompanhar() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare
  agora timestamptz := clock_timestamp();
  pendente boolean := leo_placas.aguarda_equipe(new.registro);
  nova_espera boolean := true;
begin
  if tg_op='UPDATE' then
    if new.registro is not distinct from old.registro then return new; end if;
    if new.versao<>old.versao then
      if new.versao<>old.versao+1 then raise exception 'Versão inconsistente'; end if;
      insert into leo_placas.pla_versoes(ref,versao,linhas,entrega)
        values(old.ref,old.versao,old.registro->'linhas',(old.registro->>'entrega')::boolean);
    end if;
    nova_espera := new.fase<>old.fase or new.canal<>old.canal or new.versao<>old.versao
      or not leo_placas.aguarda_equipe(old.registro);
  end if;
  insert into leo_placas.pla_fluxo as f(ref,atividade,espera)
    values(new.ref,agora,case when pendente then agora end)
    on conflict(ref) do update set atividade=agora,
      espera=case when not pendente then null
        when nova_espera or f.assumida is not null and new.evento<>old.evento then agora
        else coalesce(f.espera,agora) end,
      assumida=case when pendente and not nova_espera and old.evento=new.evento then f.assumida end;
  return new;
end;
$$;
revoke all on function leo_placas.acompanhar() from public,anon,authenticated,service_role;
create trigger placas_acompanhar after insert or update on leo_placas.crm_oportunidades
  for each row execute function leo_placas.acompanhar();

create function leo_placas.fila(p_acao text,p_dados jsonb) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
  ficha leo_placas.crm_oportunidades%rowtype;
begin
  if p_acao='painel' then
    return jsonb_build_object('agora',clock_timestamp(),'revisao',(select revisao from leo_placas.controle where unico),
      'webhooks',(select jsonb_object_agg(canal,ultima) from
        (select canal,max(recebido_em) ultima from leo_placas.pla_eventos group by canal) h),
      'fluxo',coalesce((select jsonb_agg(to_jsonb(f)) from leo_placas.pla_fluxo f),'[]'::jsonb));
  end if;
  if p_acao='versoes' then
    return jsonb_build_object('versoes',coalesce((select jsonb_agg(to_jsonb(v) order by versao desc)
      from leo_placas.pla_versoes v where v.ref=p_dados->>'ref'),'[]'::jsonb));
  end if;
  if p_acao='assumir' then
    -- Mesmo bloqueio e mesma ordem de aquisição usados pelo CRM.
    perform 1 from leo_placas.controle where unico and revisao=(p_dados->>'revisao')::bigint for update;
    if not found then return '{"ok":false}'::jsonb; end if;
    select * into ficha from leo_placas.crm_oportunidades where ref=p_dados->>'ref' for update;
    if not found or ficha.versao is distinct from (p_dados->>'versao')::int
      or ficha.evento is distinct from p_dados->>'evento' or ficha.fase is distinct from p_dados->>'fase'
      or not leo_placas.aguarda_equipe(ficha.registro) then return '{"ok":false}'::jsonb; end if;
    update leo_placas.pla_fluxo set assumida=clock_timestamp(),atividade=clock_timestamp()
      where ref=ficha.ref and assumida is null;
    return jsonb_build_object('ok',found);
  end if;
  raise exception 'Operação inválida';
end;
$$;
create function public.leo_placas_fila(p_acao text,p_dados jsonb) returns jsonb
language sql volatile security invoker set search_path=pg_catalog
as $$ select leo_placas.fila(p_acao,p_dados) $$;
revoke all on function leo_placas.fila(text,jsonb),public.leo_placas_fila(text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function leo_placas.fila(text,jsonb),public.leo_placas_fila(text,jsonb) to service_role;
