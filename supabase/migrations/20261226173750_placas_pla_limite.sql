-- Orçamento local do Plá, não uma leitura da franquia ou fatura da Meta.
-- Cada autorização de envio no WhatsApp consome uma reserva. Falhas e
-- envios sem confirmação continuam contando. O Direct não consome reservas.
alter table leo_placas.pla_eventos add column reservada_em timestamptz;

-- O horário da mensagem não comprova a hora do envio. Na atualização,
-- considerar tentativas anteriores como recém-reservadas por segurança.
update leo_placas.pla_eventos set reservada_em = statement_timestamp()
where canal = 'wa' and envio <> 'sem_envio';
create index pla_reservas_wa on leo_placas.pla_eventos (reservada_em)
  where reservada_em is not null;
update leo_placas.pla_canais set pausado = true
where id = 'wa' and not pausado
  and (select count(*) from leo_placas.pla_eventos where reservada_em is not null) >= 1000;

-- Preservar as validações existentes. Só o dono da função pode executar
-- a operação interna sem passar pela trava.
alter function leo_placas.pla(text,jsonb) rename to pla_operacao;
revoke all on function leo_placas.pla_operacao(text,jsonb)
  from public, anon, authenticated, service_role;

create function leo_placas.pla(p_acao text, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog
as $$
declare
  v_limite constant integer := 1000;
  v_janela constant interval := interval '768 hours'; -- 32 dias de 24 h
  v_wa boolean := (p_dados->>'canal') = 'wa';
  v_corte timestamptz;
  v_reservadas bigint;
  v_resultado jsonb;
  v_acao text := p_acao;
begin
  if v_wa and p_acao in ('registrar','retomar') then
    -- Serializar a contagem, a decisão, o registro e a pausa na mesma
    -- transação, inclusive quando há dois pedidos para a última reserva.
    perform 1 from leo_placas.pla_canais where id = 'wa' for update;
    v_corte := clock_timestamp() - v_janela;
    select count(*) into v_reservadas from leo_placas.pla_eventos
      where reservada_em > v_corte;
    if v_reservadas >= v_limite then
      if p_acao = 'retomar' then
        v_acao := 'pausar';
      else
        -- Registrar a entrada normalmente no CRM, sem autorizar resposta.
        update leo_placas.pla_canais set pausado = true where id = 'wa' and not pausado;
      end if;
    end if;
  end if;

  v_resultado := leo_placas.pla_operacao(v_acao,p_dados);

  if v_wa and p_acao = 'registrar' and v_resultado @> '{"ok":true,"enviar":true}' then
    if v_reservadas >= v_limite then raise exception 'Limite do WhatsApp atingido'; end if;
    update leo_placas.pla_eventos set reservada_em = clock_timestamp()
      where evento = p_dados->>'evento' and canal = 'wa'
        and envio = 'enviando' and reservada_em is null;
    if not found then raise exception 'Falha ao reservar envio do WhatsApp'; end if;
    if v_reservadas + 1 >= v_limite then
      update leo_placas.pla_canais set pausado = true where id = 'wa';
    end if;
  end if;

  if p_acao in ('status','pausar','retomar') then
    v_corte := clock_timestamp() - v_janela;
    select count(*) into v_reservadas from leo_placas.pla_eventos
      where reservada_em > v_corte;
    select jsonb_set(v_resultado,'{canais}',jsonb_agg(
      case when item->>'id' = 'wa'
        then item || jsonb_build_object('reservadas',v_reservadas,'limite',v_limite)
        else item end order by pos))
      into v_resultado
      from jsonb_array_elements(v_resultado->'canais') with ordinality as c(item,pos);
  end if;
  return v_resultado;
end;
$$;
revoke all on function leo_placas.pla(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function leo_placas.pla(text,jsonb) to service_role;
