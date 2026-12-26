-- Controle do Plá. Os dois canais começam pausados. Somente o servidor
-- autenticado pode consultar e aplicar um evento já validado pelo domínio.
create table leo_placas.pla_canais (
  id text primary key check (id in ('wa','ig')),
  pausado boolean not null default true
);
insert into leo_placas.pla_canais(id) values ('wa'),('ig');

-- Sem corpo, remetente, destinatário ou resposta da conversa. Os identificadores
-- opacos devem corresponder ao evento imutável gravado na mesma transação.
create table leo_placas.pla_eventos (
  evento text primary key check (evento = upper(evento::uuid::text)),
  canal text not null references leo_placas.pla_canais(id),
  conversa text not null check (conversa = upper(conversa::uuid::text)),
  nome_canal text generated always as
    (case canal when 'wa' then 'WhatsApp' else 'Instagram Direct' end) stored,
  ref text not null,
  instante bigint not null check (instante between 1 and 9007199254740991),
  revisao bigint not null unique,
  humano boolean not null,
  envio text not null check (envio in ('sem_envio','enviando','enviada','falhou')),
  -- Guarda unicamente o identificador opaco emitido pelo servidor, nunca o código digitado.
  oferta text unique check (oferta is null or oferta = upper(oferta::uuid::text)),
  expira_em timestamptz,
  consumida_em timestamptz,
  check ((oferta is null) = (expira_em is null)),
  check (oferta is null or envio <> 'sem_envio'),
  check (consumida_em is null or (oferta is not null and envio='enviada' and consumida_em < expira_em)),
  foreign key (ref,evento,nome_canal,conversa)
    references leo_placas.eventos(ref,id,canal,referencia_canal)
);
create index pla_eventos_conversa on leo_placas.pla_eventos(canal, conversa, instante desc, revisao desc);

-- Só os campos estruturados da última pergunta são necessários para continuar.
-- A janela é verificada no banco na leitura e não afeta a fase comercial.
create table leo_placas.pla_pendencias (
  canal text not null references leo_placas.pla_canais(id),
  conversa text not null check (conversa = upper(conversa::uuid::text)),
  evento text not null unique references leo_placas.pla_eventos(evento),
  codigo text not null,
  lado smallint not null check (lado in (0,30,40)),
  quantidade integer not null check (quantidade between 0 and 9999),
  espera text not null check (espera in ('','modelo','lado','quantidade','confirmacao','equipe','sugestao')),
  -- O sufixo abaixo serve apenas para verificar que o código base existe.
  sku_base text generated always as (nullif(codigo,'') || '-30') stored
    references leo_placas.catalogo_skus(sku),
  primary key (canal,conversa)
);
alter table leo_placas.pla_canais enable row level security;
alter table leo_placas.pla_eventos enable row level security;
alter table leo_placas.pla_pendencias enable row level security;
revoke all on leo_placas.pla_canais, leo_placas.pla_eventos, leo_placas.pla_pendencias
 from public, anon, authenticated, service_role;

-- A conversa que ofereceu a troca ainda precisa estar vinculada à ficha.
-- Uma conversa já vinculada a outra ficha nunca pode assumir esse atendimento.
create function leo_placas.vinculo_pla(p_troca text,p_destino text,p_conversa text)
returns text language sql stable security invoker set search_path = pg_catalog
as $$
  select e.ref from leo_placas.pla_eventos e
  join leo_placas.crm_oportunidades o on o.ref=e.ref
    and o.canal=e.nome_canal and o.referencia_canal=e.conversa
  where e.oferta=p_troca and e.envio='enviada' and e.canal<>p_destino
    and e.conversa<>p_conversa and e.consumida_em is null and e.expira_em>statement_timestamp()
    and not exists(select 1 from leo_placas.eventos a
      where a.referencia_canal=p_conversa and a.ref<>e.ref);
$$;
revoke all on function leo_placas.vinculo_pla(text,text,text) from public,anon,authenticated,service_role;

create function leo_placas.pla(p_acao text,p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog
as $$
declare
  v_canal text := p_dados->>'canal';
  v_conversa text := p_dados->>'conversa';
  v_evento text := p_dados->>'evento';
  v_troca text := p_dados->>'troca';
  v_oferta text := p_dados->>'oferta';
  v_destino text := case v_canal when 'wa' then 'WhatsApp' else 'Instagram Direct' end;
  v_consumida timestamptz;
  v_ref text := p_dados->>'ref';
  v_pendencia jsonb := p_dados->'pendencia';
  v_novo jsonb := p_dados->'novo';
  v_atual jsonb;
  v_antes jsonb;
  v_depois jsonb;
  v_revisao bigint;
  v_instante bigint;
  v_pausado boolean;
  v_enviar boolean;
  v_resultado jsonb;
begin
  if jsonb_typeof(p_dados) is distinct from 'object' then
    raise exception 'Comando inválido';
  end if;
  if p_acao in ('pausar','retomar') then
    update leo_placas.pla_canais set pausado = (p_acao = 'pausar') where id = v_canal;
    if not found then raise exception 'Canal inválido'; end if;
  end if;
  if p_acao in ('status','pausar','retomar') then
    -- Um envio em processamento ou sem confirmação conta uma vez. O
    -- encaminhamento conta uma vez por ficha ainda na etapa de revisão.
    with resumo as (
      select c.id,c.pausado,count(e.evento) as recebidas,
        count(*) filter(where e.envio='enviada') as enviadas,
        count(*) filter(where e.envio in ('enviando','falhou')) +
        count(*) filter(where e.humano and e.envio not in ('enviando','falhou')
          and o.evento=e.evento and o.fase in ('Atendimento humano','Cotação solicitada')) as pendentes,
        to_timestamp(max(e.instante)::double precision / 1000) as ultima
      from leo_placas.pla_canais c
      left join leo_placas.pla_eventos e on e.canal=c.id
      left join leo_placas.crm_oportunidades o on o.ref=e.ref
      group by c.id,c.pausado
    )
    select jsonb_build_object('canais',jsonb_agg(to_jsonb(r) order by r.id desc))
    into v_resultado from resumo r;
    return v_resultado;
  end if;
  if v_evento is null or v_evento <> upper(v_evento::uuid::text) then
    raise exception 'Identificador inválido';
  end if;
  if p_acao='finalizar' then
    if jsonb_typeof(p_dados->'sucesso') is distinct from 'boolean' then
      raise exception 'Resultado obrigatório';
    end if;
    update leo_placas.pla_eventos
      set envio=case when (p_dados->>'sucesso')::boolean then 'enviada' else 'falhou' end
      where evento=v_evento and envio='enviando';
    return jsonb_build_object('ok',found);
  end if;
  if v_canal is null or v_canal not in ('wa','ig') or v_conversa is null
    or v_conversa <> upper(v_conversa::uuid::text) then
    raise exception 'Canal ou conversa inválida';
  end if;
  if p_acao='ler' then
    -- Leitura consistente da revisão, estado da conversa e chave de repetição.
    select jsonb_build_object('estado',leo_placas.ler(),'pausado',c.pausado,
      'duplicado',exists(select 1 from leo_placas.eventos where id=v_evento),
      'ultimo',coalesce(e.instante,0),
      'pendencia',case when p.evento is not null and
          e.instante > extract(epoch from statement_timestamp() - interval '24 hours') * 1000
        then jsonb_build_object('codigo',p.codigo,'lado',p.lado,'quantidade',p.quantidade,'espera',p.espera)
        else null end)
      || case when v_troca is null then '{}'::jsonb
           else jsonb_build_object('vinculo',origem.ref,'pendenciaOrigem',origem.pendencia) end
    into v_resultado
    from leo_placas.pla_canais c
    left join lateral (
      select evento,instante from leo_placas.pla_eventos
      where canal=c.id and conversa=v_conversa
      order by instante desc,revisao desc limit 1
    ) e on true
    left join leo_placas.pla_pendencias p on p.evento=e.evento
    -- Só transportar o contexto que motivou a oferta se continua sendo o
    -- último evento da ficha. Um convite anterior nunca recupera dados novos.
    left join lateral (
      select f.ref, case when q.evento is not null then
        jsonb_build_object('codigo',q.codigo,'lado',q.lado,'quantidade',q.quantidade,'espera',q.espera)
        else null end as pendencia
      from leo_placas.pla_eventos f
      join leo_placas.crm_oportunidades o on o.ref=f.ref
      left join leo_placas.pla_pendencias q on q.evento=f.evento and f.evento=o.evento
        and f.instante > extract(epoch from statement_timestamp() - interval '24 hours') * 1000
      where f.oferta=v_troca and f.ref=leo_placas.vinculo_pla(v_troca,c.id,v_conversa)
    ) origem on v_troca is not null
    where c.id=v_canal;
    return v_resultado;
  end if;
  if p_acao is distinct from 'registrar' then raise exception 'Ação inválida'; end if;
  -- Serializa junto da pausa, das edições humanas e dos eventos paralelos.
  select pausado into strict v_pausado from leo_placas.pla_canais where id=v_canal for share;
  select revisao into strict v_revisao from leo_placas.controle where unico for update;
  if exists(select 1 from leo_placas.eventos where id=v_evento) then
    return '{"ok":true,"enviar":false}'::jsonb;
  end if;
  if (p_dados->>'revisao')::bigint is distinct from v_revisao then
    return '{"ok":false}'::jsonb;
  end if;
  if jsonb_typeof(p_dados->'responder') is distinct from 'boolean'
    or jsonb_typeof(p_dados->'humano') is distinct from 'boolean'
    or jsonb_typeof(p_dados->'instante') is distinct from 'number'
    or jsonb_typeof(v_pendencia) is distinct from 'object'
    or v_pendencia-array['codigo','lado','quantidade','espera'] <> '{}'::jsonb
    or jsonb_typeof(v_pendencia->'codigo') is distinct from 'string'
    or jsonb_typeof(v_pendencia->'lado') is distinct from 'number'
    or jsonb_typeof(v_pendencia->'quantidade') is distinct from 'number'
    or jsonb_typeof(v_pendencia->'espera') is distinct from 'string' then
    raise exception 'Controle do evento inválido';
  end if;
  v_instante := (p_dados->>'instante')::bigint;
  v_enviar := not v_pausado and (p_dados->>'responder')::boolean
    and v_instante > extract(epoch from clock_timestamp() - interval '24 hours') * 1000;
  v_atual := leo_placas.ler();
  select registro into v_antes from leo_placas.crm_oportunidades where ref=v_ref;
  select value into strict v_depois from jsonb_array_elements(v_novo->'crm_oportunidades')
    where value->>'ref'=v_ref;
  -- A revisão está bloqueada. A troca pode voltar a uma conversa já
  -- comprovada ou usar uma oferta válida recebida no outro canal.
  if v_troca is not null or (v_antes is not null and
      (v_antes->>'canal' is distinct from v_destino or v_antes->>'referenciaCanal' is distinct from v_conversa)) then
    if v_antes is null or v_depois->>'canal' is distinct from v_destino
      or v_depois->>'referenciaCanal' is distinct from v_conversa
      or v_depois->>'evento' is distinct from v_evento
      or v_depois-array['canal','referenciaCanal','evento']
          is distinct from v_antes-array['canal','referenciaCanal','evento']
      or (v_troca is not null and leo_placas.vinculo_pla(v_troca,v_canal,v_conversa) is distinct from v_ref)
      or (v_troca is null and not exists(select 1 from leo_placas.eventos
          where ref=v_ref and canal=v_destino and referencia_canal=v_conversa))
    then return '{"ok":false}'::jsonb; end if;
  end if;
  if v_enviar and v_oferta is not null and
     (v_oferta !~ '^[A-F0-9]{8}(-[A-F0-9]{4}){3}-[A-F0-9]{12}$'
       or exists(select 1 from leo_placas.pla_eventos where oferta=v_oferta)) then
    return '{"ok":false}'::jsonb;
  end if;
  -- O Plá só acrescenta o evento de uma conversa. Nunca aprova, recebe,
  -- cria pedido ou OS, nem modifica itens financeiros ou uma segunda ficha.
  if v_novo->'itens_por_pedido' is distinct from v_atual->'itens_por_pedido'
    or v_novo->'eventos' is distinct from (v_atual->'eventos' || jsonb_build_object(
      'ref',v_ref,'id',v_evento,'referenciaCanal',v_conversa,
      'canal',case v_canal when 'wa' then 'WhatsApp' else 'Instagram Direct' end))
    or v_depois->>'evento' is distinct from v_evento
    or (select jsonb_agg(value order by ord) from jsonb_array_elements(v_novo->'crm_oportunidades')
          with ordinality as t(value,ord) where value->>'ref'<>v_ref)
       is distinct from (select jsonb_agg(registro order by ordem) from leo_placas.crm_oportunidades where ref<>v_ref)
    or (v_antes is null and (not (v_depois @> '{"aceita":false,"pago":false,"pedido":"","os":"","fechamento":"","pendentes":[]}'::jsonb)
        or v_depois ? 'osAnterior'))
    or (v_antes is not null and exists(
      select 1 from unnest(array['pago','aceita','pedido','fechamento','os','osAnterior','pendentes','origem','entrada']) k
      where v_depois->k is distinct from v_antes->k))
    or (v_depois->>'fase' in ('Produção','Fechado','Expedição e pós-venda','Conferência financeira')
        and v_depois->>'fase' is distinct from v_antes->>'fase') then
    raise exception 'Transição incompatível com atendimento';
  end if;
  if v_troca is not null then
    v_consumida := clock_timestamp();
    update leo_placas.pla_eventos set consumida_em=v_consumida
      where oferta=v_troca and ref=v_ref and canal<>v_canal and envio='enviada'
        and consumida_em is null and expira_em>v_consumida;
    if not found then return '{"ok":false}'::jsonb; end if;
  end if;
  -- O bloqueio prévio garante a revisão. Uma falha posterior reverte inclusive o consumo.
  if not leo_placas.salvar(v_revisao,v_novo) then raise exception 'Conflito na gravação'; end if;
  insert into leo_placas.pla_eventos(evento,canal,conversa,ref,instante,revisao,humano,envio,oferta,expira_em)
    values(v_evento,v_canal,v_conversa,v_ref,v_instante,v_revisao+1,
      (p_dados->>'humano')::boolean,case when v_enviar then 'enviando' else 'sem_envio' end,
      case when v_enviar then v_oferta end,
      case when v_enviar and v_oferta is not null then clock_timestamp() + interval '15 minutes' end);
  -- Uma mensagem atrasada não apaga a memória da mais recente.
  if not exists(select 1 from leo_placas.pla_eventos where canal=v_canal and conversa=v_conversa and instante>v_instante) then
    insert into leo_placas.pla_pendencias(canal,conversa,evento,codigo,lado,quantidade,espera)
      values(v_canal,v_conversa,v_evento,v_pendencia->>'codigo',(v_pendencia->>'lado')::smallint,
        (v_pendencia->>'quantidade')::int,v_pendencia->>'espera')
    on conflict(canal,conversa) do update set evento=excluded.evento,codigo=excluded.codigo,
      lado=excluded.lado,quantidade=excluded.quantidade,espera=excluded.espera;
  end if;
  return jsonb_build_object('ok',true,'enviar',v_enviar);
end;
$$;

create function public.leo_placas_pla(p_acao text,p_dados jsonb)
returns jsonb language sql volatile security invoker
set search_path = pg_catalog as $$ select leo_placas.pla(p_acao,p_dados); $$;
revoke all on function leo_placas.pla(text,jsonb),public.leo_placas_pla(text,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function leo_placas.pla(text,jsonb),public.leo_placas_pla(text,jsonb) to service_role;
