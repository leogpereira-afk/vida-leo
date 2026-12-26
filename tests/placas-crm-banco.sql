-- Aplicar depois da migração em PostgreSQL de teste, com anon, authenticated
-- e service_role existentes. Os registros fictícios são revertidos ao fim.
begin;

do $$
declare papel text;
begin
  assert (select count(*) from leo_placas.catalogo_skus) = 68;
  assert (select count(*) from leo_placas.catalogo_skus where cardinality(componentes) > 1) = 24;
  foreach papel in array array['anon','authenticated','service_role'] loop
    assert not has_table_privilege(papel, 'leo_placas.catalogo_skus', 'INSERT, UPDATE, DELETE, TRUNCATE');
    assert not has_table_privilege(papel, 'leo_placas.crm_oportunidades', 'SELECT, INSERT, UPDATE, DELETE');
    assert has_function_privilege(papel, 'public.leo_placas_crm_ler()', 'EXECUTE') = (papel = 'service_role');
    assert has_function_privilege(papel, 'public.leo_placas_crm_salvar(bigint,jsonb)', 'EXECUTE') = (papel = 'service_role');
  end loop;
end;
$$;

set local role service_role;
do $$
declare
  e jsonb := '{"revisao":1,"crm_oportunidades":[{
    "ref":"AT-1","entrada":"2026-12-25","origem":"Instagram Direct","canal":"Instagram Direct",
    "referenciaCanal":"IG-1","evento":"EV-1","segmento":"","palavra":"","aplicacao":"",
    "fase":"Consulta recebida","responsavel":"Comercial","proximo":"Responder à consulta",
    "retorno":"","versao":1,"aceita":false,"pago":false,"pedido":"","fechamento":"","os":"","perda":""
  }],"itens_por_pedido":[],"eventos":[{"id":"EV-1","ref":"AT-1","canal":"Instagram Direct","referenciaCanal":"IG-1"}]}';
  pago jsonb;
  invalido jsonb;
  item jsonb := '{"ref":"AT-1","pedido":"PED-1","versao":1,"dataPagamento":"2026-12-26","fechamento":"WhatsApp",
    "sku":"KIT09-30","pagas":2,"devolvidas":0,"receita":null,"custos":null,"taxas":null,"frete":null,
    "contribuicao":null,"observacao":""}';
  gravou boolean;
begin
  assert public.leo_placas_crm_ler() = '{"revisao":0,"crm_oportunidades":[],"itens_por_pedido":[],"eventos":[]}'::jsonb;
  gravou := public.leo_placas_crm_salvar(0,e);
  assert gravou;
  gravou := public.leo_placas_crm_salvar(0,e);
  assert not gravou;
  assert public.leo_placas_crm_ler() = e;
  pago := jsonb_set(e, '{crm_oportunidades,0}', e#>'{crm_oportunidades,0}' ||
    '{"canal":"WhatsApp","referenciaCanal":"WA-1","evento":"EV-2","pedido":"PED-1",
    "fechamento":"WhatsApp","aceita":true,"pago":true,"fase":"Conferência financeira"}'::jsonb)
    || jsonb_build_object('revisao',2,'itens_por_pedido',jsonb_build_array(item),
      'eventos',(e->'eventos') || '[{"id":"EV-2","ref":"AT-1","canal":"WhatsApp","referenciaCanal":"WA-1"}]'::jsonb);

  for invalido in select unnest(array[
    jsonb_set(pago, '{crm_oportunidades,0,pago}', 'false'),
    jsonb_set(pago, '{crm_oportunidades,0,aceita}', 'false'),
    jsonb_set(pago, '{crm_oportunidades,0,telefone}', '"bloqueado"'),
    jsonb_set(pago, '{itens_por_pedido,0,sku}', '"KIT09-15"'),
    jsonb_set(pago, '{itens_por_pedido,0,pagas}', '1.5'),
    jsonb_set(pago, '{itens_por_pedido,0,pagas}', '"2"'),
    jsonb_set(pago, '{itens_por_pedido,0,devolvidas}', '3'),
    jsonb_set(pago, '{itens_por_pedido,0,contribuicao}', '100'),
    jsonb_set(pago, '{itens_por_pedido,0,pedido}', '"PED-2"'),
    jsonb_set(pago, '{eventos,0,ref}', '"AT-2"'),
    jsonb_set(pago, '{eventos,1,id}', '"EV-1"')
  ]) loop
    begin
      perform public.leo_placas_crm_salvar(1,invalido);
      raise exception using errcode = 'XX000', message = 'O banco aceitou dados inválidos';
    exception when integrity_constraint_violation or invalid_text_representation or raise_exception then
      assert public.leo_placas_crm_ler() = e;
    end;
  end loop;
  gravou := public.leo_placas_crm_salvar(1,pago);
  assert gravou;
  assert public.leo_placas_crm_ler() = pago;
end;
$$;
rollback;
