-- Base "00 - Inteligência da marca • 3 mm • 25-12-2026".
-- Aplicar por inteiro antes de atualizar leo-sync. Não importa os registros de 2 mm.
create schema leo_placas;
revoke all on schema leo_placas from public, anon, authenticated, service_role;

-- Gerado das variantes e componentes de 03-Catalogo/catalogo.json. Não há RPC de edição.
create table leo_placas.catalogo_skus (
  sku text primary key,
  lado_cm smallint not null check (lado_cm in (30, 40)),
  componentes text[] not null check (cardinality(componentes) between 1 and 5),
  material text not null default 'Acrílico transparente' check (material = 'Acrílico transparente'),
  espessura_mm smallint not null default 3 check (espessura_mm = 3),
  check (sku ~ '^(PD[A-Z]{1,2}|KIT)[0-9]{2}-(30|40)$' and right(sku, 2) = lado_cm::text)
);
insert into leo_placas.catalogo_skus(sku, lado_cm, componentes) values
  ('PDP04-30', 30, '{PDP04-30}'),
  ('PDP04-40', 40, '{PDP04-40}'),
  ('PDP05-30', 30, '{PDP05-30}'),
  ('PDP05-40', 40, '{PDP05-40}'),
  ('PDP09-30', 30, '{PDP09-30}'),
  ('PDP09-40', 40, '{PDP09-40}'),
  ('PDP12-30', 30, '{PDP12-30}'),
  ('PDP12-40', 40, '{PDP12-40}'),
  ('PDP13-30', 30, '{PDP13-30}'),
  ('PDP13-40', 40, '{PDP13-40}'),
  ('KIT01-30', 30, '{PDP12-30,PDP13-30,PDP04-30,PDP05-30,PDP09-30}'),
  ('KIT01-40', 40, '{PDP12-40,PDP13-40,PDP04-40,PDP05-40,PDP09-40}'),
  ('KIT09-30', 30, '{PDP12-30,PDP04-30}'),
  ('KIT09-40', 40, '{PDP12-40,PDP04-40}'),
  ('PDA01-30', 30, '{PDA01-30}'),
  ('PDA01-40', 40, '{PDA01-40}'),
  ('PDA02-30', 30, '{PDA02-30}'),
  ('PDA02-40', 40, '{PDA02-40}'),
  ('PDA03-30', 30, '{PDA03-30}'),
  ('PDA03-40', 40, '{PDA03-40}'),
  ('PDA04-30', 30, '{PDA04-30}'),
  ('PDA04-40', 40, '{PDA04-40}'),
  ('KIT07-30', 30, '{PDA01-30,PDA02-30,PDA03-30,PDA04-30}'),
  ('KIT07-40', 40, '{PDA01-40,PDA02-40,PDA03-40,PDA04-40}'),
  ('KIT10-30', 30, '{PDA01-30,PDA04-30}'),
  ('KIT10-40', 40, '{PDA01-40,PDA04-40}'),
  ('PDM01-30', 30, '{PDM01-30}'),
  ('PDM01-40', 40, '{PDM01-40}'),
  ('PDM02-30', 30, '{PDM02-30}'),
  ('PDM02-40', 40, '{PDM02-40}'),
  ('PDM03-30', 30, '{PDM03-30}'),
  ('PDM03-40', 40, '{PDM03-40}'),
  ('PDM04-30', 30, '{PDM04-30}'),
  ('PDM04-40', 40, '{PDM04-40}'),
  ('KIT06-30', 30, '{PDM01-30,PDM02-30,PDM03-30,PDM04-30}'),
  ('KIT06-40', 40, '{PDM01-40,PDM02-40,PDM03-40,PDM04-40}'),
  ('KIT11-30', 30, '{PDA02-30,PDM02-30}'),
  ('KIT11-40', 40, '{PDA02-40,PDM02-40}'),
  ('PDTI01-30', 30, '{PDTI01-30}'),
  ('PDTI01-40', 40, '{PDTI01-40}'),
  ('PDTI02-30', 30, '{PDTI02-30}'),
  ('PDTI02-40', 40, '{PDTI02-40}'),
  ('KIT04-30', 30, '{PDTI01-30,PDTI02-30}'),
  ('KIT04-40', 40, '{PDTI01-40,PDTI02-40}'),
  ('PDC01-30', 30, '{PDC01-30}'),
  ('PDC01-40', 40, '{PDC01-40}'),
  ('KIT05-30', 30, '{PDC01-30,PDE01-30}'),
  ('KIT05-40', 40, '{PDC01-40,PDE01-40}'),
  ('PDE01-30', 30, '{PDE01-30}'),
  ('PDE01-40', 40, '{PDE01-40}'),
  ('PDE02-30', 30, '{PDE02-30}'),
  ('PDE02-40', 40, '{PDE02-40}'),
  ('KIT02-30', 30, '{PDE01-30,PDE02-30}'),
  ('KIT02-40', 40, '{PDE01-40,PDE02-40}'),
  ('PDF01-30', 30, '{PDF01-30}'),
  ('PDF01-40', 40, '{PDF01-40}'),
  ('PDF02-30', 30, '{PDF02-30}'),
  ('PDF02-40', 40, '{PDF02-40}'),
  ('KIT03-30', 30, '{PDF02-30,PDF01-30}'),
  ('KIT03-40', 40, '{PDF02-40,PDF01-40}'),
  ('PDDO01-30', 30, '{PDDO01-30}'),
  ('PDDO01-40', 40, '{PDDO01-40}'),
  ('PDDO02-30', 30, '{PDDO02-30}'),
  ('PDDO02-40', 40, '{PDDO02-40}'),
  ('KIT08-30', 30, '{PDDO01-30,PDDO02-30}'),
  ('KIT08-40', 40, '{PDDO01-40,PDDO02-40}'),
  ('KIT12-30', 30, '{PDDO01-30,PDP09-30,PDM01-30}'),
  ('KIT12-40', 40, '{PDDO01-40,PDP09-40,PDM01-40}');

-- A revisão única funciona como bloqueio para os três conjuntos de linhas.
create table leo_placas.controle (
  unico boolean primary key check (unico),
  revisao bigint not null check (revisao between 0 and 9007199254740991)
);
insert into leo_placas.controle values (true, 0);

-- Apenas o domínio validado da função pode formar registro. Mantemos as chaves
-- relacionais geradas do próprio JSON, sem uma segunda versão editável dos dados.
create table leo_placas.crm_oportunidades (
  registro jsonb not null check (jsonb_typeof(registro) = 'object'),
  ordem bigint not null,
  ref text generated always as (registro->>'ref') stored primary key check (ref <> ''),
  entrada text generated always as (registro->>'entrada') stored not null,
  origem text generated always as (registro->>'origem') stored not null,
  segmento text generated always as (registro->>'segmento') stored not null,
  palavra text generated always as (registro->>'palavra') stored not null,
  aplicacao text generated always as (registro->>'aplicacao') stored not null,
  fase text generated always as (registro->>'fase') stored not null,
  responsavel text generated always as (registro->>'responsavel') stored not null,
  proximo text generated always as (registro->>'proximo') stored not null,
  retorno text generated always as (registro->>'retorno') stored not null,
  fechamento text generated always as (registro->>'fechamento') stored not null,
  perda text generated always as (registro->>'perda') stored not null,
  pedido text generated always as (nullif(registro->>'pedido', '')) stored unique,
  versao integer generated always as ((registro->>'versao')::integer) stored not null,
  evento text generated always as (registro->>'evento') stored not null unique check (evento <> ''),
  canal text generated always as (registro->>'canal') stored not null,
  referencia_canal text generated always as (registro->>'referenciaCanal') stored not null,
  aceita boolean generated always as ((registro->>'aceita')::boolean) stored not null,
  pago boolean generated always as ((registro->>'pago')::boolean) stored not null,
  os text generated always as (nullif(registro->>'os', '')) stored unique,
  check (versao > 0 and jsonb_typeof(registro->'pago') = 'boolean' and jsonb_typeof(registro->'aceita') = 'boolean'),
  check (not pago or (aceita and pedido is not null and fechamento <> '')),
  check (os is null or pago),
  check (registro - array['ref','entrada','origem','canal','referenciaCanal','evento','segmento',
    'palavra','aplicacao','fase','responsavel','proximo','retorno','versao','aceita','pago','pedido',
    'fechamento','os','perda','osAnterior','bloqueio','linhas','pendentes','entrega','cepDisponivel'] = '{}'::jsonb),
  unique (ref, pedido, versao, pago, fechamento)
);

create table leo_placas.eventos (
  registro jsonb not null check (jsonb_typeof(registro) = 'object'),
  ordem bigint not null,
  id text generated always as (registro->>'id') stored primary key check (id <> ''),
  ref text generated always as (registro->>'ref') stored not null references leo_placas.crm_oportunidades(ref),
  canal text generated always as (registro->>'canal') stored not null,
  referencia_canal text generated always as (registro->>'referenciaCanal') stored not null,
  check (registro - array['id','ref','canal','referenciaCanal'] = '{}'::jsonb),
  unique (ref, id, canal, referencia_canal)
);
alter table leo_placas.crm_oportunidades add foreign key (ref, evento, canal, referencia_canal)
  references leo_placas.eventos(ref, id, canal, referencia_canal) deferrable initially deferred;

-- Os valores monetários são centavos inteiros ou nulos. Itens em conferência
-- continuam na oportunidade. Aqui só cabe o pedido efetivamente validado.
create table leo_placas.itens_por_pedido (
  registro jsonb not null check (jsonb_typeof(registro) = 'object'),
  ordem bigint not null,
  ref text generated always as (registro->>'ref') stored not null,
  pedido text generated always as (registro->>'pedido') stored not null check (pedido <> ''),
  versao integer generated always as ((registro->>'versao')::integer) stored not null,
  data_pagamento text generated always as (registro->>'dataPagamento') stored not null,
  fechamento text generated always as (registro->>'fechamento') stored not null,
  observacao text generated always as (registro->>'observacao') stored not null,
  pago boolean not null default true check (pago),
  sku text generated always as (registro->>'sku') stored not null references leo_placas.catalogo_skus(sku),
  pagas integer generated always as ((registro->>'pagas')::integer) stored not null check (pagas > 0),
  devolvidas integer generated always as ((registro->>'devolvidas')::integer) stored not null,
  receita bigint generated always as ((registro->>'receita')::bigint) stored,
  custos bigint generated always as ((registro->>'custos')::bigint) stored,
  taxas bigint generated always as ((registro->>'taxas')::bigint) stored,
  frete bigint generated always as ((registro->>'frete')::bigint) stored,
  contribuicao bigint generated always as ((registro->>'contribuicao')::bigint) stored,
  check (jsonb_typeof(registro->'pagas') = 'number' and jsonb_typeof(registro->'devolvidas') = 'number'),
  check (devolvidas between 0 and pagas),
  check (receita >= 0 and custos >= 0 and taxas >= 0 and frete >= 0),
  check (receita <> 0 or devolvidas = pagas),
  check (contribuicao is not distinct from (receita - custos - taxas - frete)),
  check (registro - array['ref','pedido','versao','dataPagamento','fechamento','sku','pagas',
    'devolvidas','receita','custos','taxas','frete','contribuicao','observacao'] = '{}'::jsonb),
  primary key (ref, versao, sku),
  foreign key (ref, pedido, versao, pago, fechamento) references leo_placas.crm_oportunidades(ref, pedido, versao, pago, fechamento)
);
create index itens_por_pedido_sku on leo_placas.itens_por_pedido(sku);

alter table leo_placas.catalogo_skus enable row level security;
alter table leo_placas.crm_oportunidades enable row level security;
alter table leo_placas.itens_por_pedido enable row level security;
alter table leo_placas.eventos enable row level security;
alter table leo_placas.controle enable row level security;
revoke all on all tables in schema leo_placas from public, anon, authenticated, service_role;

-- A leitura é uma só consulta MVCC. As funções com privilégios de proprietário
-- ficam no schema interno e usam somente objetos qualificados, sem SQL dinâmico.
create function leo_placas.ler() returns jsonb language sql stable security definer
set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'revisao', revisao,
    'crm_oportunidades', coalesce((select jsonb_agg(registro order by ordem) from leo_placas.crm_oportunidades), '[]'::jsonb),
    'itens_por_pedido', coalesce((select jsonb_agg(registro order by ordem) from leo_placas.itens_por_pedido), '[]'::jsonb),
    'eventos', coalesce((select jsonb_agg(registro order by ordem) from leo_placas.eventos), '[]'::jsonb)
  ) from leo_placas.controle where unico;
$$;

create function leo_placas.salvar(p_revisao bigint, p_estado jsonb)
returns boolean language plpgsql volatile security definer
set search_path = pg_catalog
as $$
begin
  if (p_estado->>'revisao')::bigint is distinct from p_revisao + 1
     or jsonb_typeof(p_estado->'crm_oportunidades') is distinct from 'array'
     or jsonb_typeof(p_estado->'itens_por_pedido') is distinct from 'array'
     or jsonb_typeof(p_estado->'eventos') is distinct from 'array' then
    raise exception 'Revisão ou estrutura inválida';
  end if;
  -- Duas sessões podem ler a mesma revisão. Só uma alcança as escritas.
  -- Qualquer falha posterior reverte também este incremento.
  update leo_placas.controle set revisao = revisao + 1 where unico and revisao = p_revisao;
  if not found then return false; end if;

  insert into leo_placas.crm_oportunidades as o (registro, ordem)
    select * from jsonb_array_elements(p_estado->'crm_oportunidades') with ordinality
    on conflict (ref) do update set registro = excluded.registro, ordem = excluded.ordem
    where (o.registro, o.ordem) is distinct from (excluded.registro, excluded.ordem);

  insert into leo_placas.itens_por_pedido as i (registro, ordem)
    select * from jsonb_array_elements(p_estado->'itens_por_pedido') with ordinality
    on conflict (ref, versao, sku) do update set registro = excluded.registro, ordem = excluded.ordem
    where (i.registro, i.ordem) is distinct from (excluded.registro, excluded.ordem);

  -- Histórico imutável. Repetições, alterações e remoções não podem deixar
  -- a resposta do servidor diferente do estado efetivamente gravado.
  insert into leo_placas.eventos (registro, ordem)
    select * from jsonb_array_elements(p_estado->'eventos') with ordinality
    on conflict (id) do nothing;
  if exists (
    select 1 from leo_placas.eventos where referencia_canal <> ''
    group by canal, referencia_canal having count(distinct ref) > 1
  ) or leo_placas.ler() is distinct from p_estado then
    raise exception 'Estado inconsistente';
  end if;
  return true;
end;
$$;

-- PostgREST enxerga apenas as duas RPC. Nem a conta técnica tem permissão
-- de DML direto no catálogo, nas tabelas do CRM ou na revisão.
create function public.leo_placas_crm_ler() returns jsonb language sql stable security invoker
set search_path = pg_catalog as $$ select leo_placas.ler(); $$;
create function public.leo_placas_crm_salvar(p_revisao bigint, p_estado jsonb)
returns boolean language sql volatile security invoker
set search_path = pg_catalog as $$ select leo_placas.salvar(p_revisao, p_estado); $$;
revoke all on all functions in schema leo_placas from public, anon, authenticated, service_role;
revoke all on function public.leo_placas_crm_ler(), public.leo_placas_crm_salvar(bigint, jsonb)
  from public, anon, authenticated, service_role;
grant usage on schema leo_placas to service_role;
grant execute on function leo_placas.ler(), leo_placas.salvar(bigint, jsonb),
  public.leo_placas_crm_ler(), public.leo_placas_crm_salvar(bigint, jsonb) to service_role;
