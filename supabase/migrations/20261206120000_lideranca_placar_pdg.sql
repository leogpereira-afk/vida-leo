-- Vínculos privados conferidos entre a ficha da Central e a identidade estável do RH.
-- A leitura do placar nunca altera ciclos, missões ou fichas de qualquer dos sistemas.
create table public.leo_lideranca_vinculos_pdg (
  chave text not null references public.leo_config(chave) on delete cascade
    check (chave ~ '^lideranca:v1:[0-9a-f]{64}$'),
  pessoa_id text not null check (btrim(pessoa_id) <> ''),
  rh_id text not null check (btrim(rh_id) <> ''),
  primary key (chave, pessoa_id),
  unique (chave, rh_id)
);

alter table public.leo_lideranca_vinculos_pdg enable row level security;
revoke all on public.leo_lideranca_vinculos_pdg from public, anon, authenticated, service_role;
grant select on public.leo_lideranca_vinculos_pdg to service_role;

create function public.leo_lideranca_placar(p_chave text)
returns jsonb
language sql stable security invoker
set search_path = pg_catalog
as $$
  with ciclo as (
    select id, versao, atualizado_em, registro
    from public.virada_ciclos
    where ativo
  ), participantes as (
    select p->>'rhId' as rh_id, p->>'id' as participante_id,
           count(*) over (partition by p->>'rhId') as por_rh,
           count(*) over (partition by p->>'id') as por_participante
    from ciclo, jsonb_array_elements(registro->'participantes') p
  ), missoes as (
    -- xpVirada usa a primeira ocorrência de cada missão do participante.
    select distinct on (m->>'participanteId', m->>'id')
           m->>'participanteId' as participante_id, m->>'status' as estado
    from ciclo, jsonb_array_elements(registro->'missoes') with ordinality lista(m, ordem)
    where jsonb_typeof(m->'id') = 'string' and m->>'id' <> ''
    order by m->>'participanteId', m->>'id', ordem
  ), saldos as (
    select participante_id, 10 * count(*) as xp
    from missoes where estado = 'validada' group by participante_id
  ), fichas as (
    select v.pessoa_id, p.participante_id, coalesce(s.xp, 0) as xp
    from public.leo_lideranca_vinculos_pdg v
    left join participantes p on p.rh_id = v.rh_id and p.por_rh = 1
       and p.por_participante = 1 and p.participante_id <> ''
    left join saldos s on s.participante_id = p.participante_id
    where v.chave = p_chave
  )
  select jsonb_build_object(
    'cycleId', (select id from ciclo),
    'version', (select versao from ciclo),
    'sourceUpdatedAt', (select atualizado_em from ciclo),
    'scores', coalesce(jsonb_agg(jsonb_build_object('personId', pessoa_id, 'points', xp)
      order by pessoa_id) filter (where participante_id is not null), '[]'::jsonb),
    'unavailable', coalesce(jsonb_agg(pessoa_id order by pessoa_id)
      filter (where participante_id is null), '[]'::jsonb)
  )
  from fichas;
$$;

revoke all on function public.leo_lideranca_placar(text) from public, anon, authenticated;
grant execute on function public.leo_lideranca_placar(text) to service_role;
