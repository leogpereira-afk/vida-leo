-- Teste em PostgreSQL descartável com leo_config, virada_ciclos e a migração do placar.
begin;
do $$
declare
  chave_teste constant text := 'lideranca:v1:' || repeat('a',64);
  outra_conta constant text := 'lideranca:v1:' || repeat('b',64);
  ciclo_teste constant uuid := '00000000-0000-4000-8000-000000000001';
  participantes jsonb := '[{"id":"p1","rhId":"rh1"},{"id":"p2","rhId":"rh2"}]';
  missoes jsonb := '[
    {"id":"m1","participanteId":"p1","status":"validada","xp":800},
    {"id":"m1","participanteId":"p1","status":"validada"},
    {"id":"m2","participanteId":"p1","status":"em_validacao"},
    {"id":"m3","participanteId":"p2","status":"validada"},
    {"id":"m4","participanteId":"p2","status":"validada"}
  ]';
  dados jsonb;
  resposta jsonb;
begin
  if current_setting('testes.base_ficticia',true) is distinct from 'sim'
      or exists(select 1 from public.virada_ciclos) then
    raise exception 'Este teste requer banco descartável e vazio.';
  end if;
  insert into public.leo_config(chave,valor) values(chave_teste,'{}'),(outra_conta,'{}');
  insert into public.leo_lideranca_vinculos_pdg values
      (chave_teste,'ficha-a','rh1'), (chave_teste,'ficha-b','rh2'),
      (chave_teste,'ausente','rh3'), (outra_conta,'outra-ficha','rh1');
  resposta := public.leo_lideranca_placar(chave_teste);
  if resposta->'cycleId' <> 'null' or resposta->'scores' <> '[]' or
    resposta->'unavailable' <> '["ausente","ficha-a","ficha-b"]' then
    raise exception 'Ciclo ausente virou saldo.';
  end if;
  dados := jsonb_build_object('id',ciclo_teste,'versao',1,'dias',90,'participantes',participantes,
                              'missoes',missoes,'mural','[]'::jsonb,'historico','[]'::jsonb);
  insert into public.virada_ciclos(id,ativo,versao,registro) values(ciclo_teste,true,1,dados);
  resposta := public.leo_lideranca_placar(chave_teste);
  if resposta->'scores' <> '[{"personId":"ficha-a","points":10},{"personId":"ficha-b","points":20}]'
    or resposta->'unavailable' <> '["ausente"]' or resposta->>'version' <> '1' then
    raise exception 'Saldo, escopo de conta ou ausência incorretos: %',resposta;
  end if;
  -- Reabrir a primeira ocorrência retira o crédito; a cópia repetida é desconsiderada.
  dados := jsonb_set(jsonb_set(dados,'{missoes,0,status}','"em_andamento"'),'{versao}','2');
  update public.virada_ciclos set versao=2,registro=dados where id=ciclo_teste;
  if public.leo_lideranca_placar(chave_teste)#>>'{scores,0,points}' <> '0' then
    raise exception 'Reabertura não retirou o crédito.';
  end if;
  -- Se dois participantes apontam para o mesmo RH, nenhuma das fichas ambíguas ganha saldo.
  dados := jsonb_set(dados,'{participantes}',participantes || '[{"id":"p3","rhId":"rh1"}]');
  update public.virada_ciclos set registro=dados where id=ciclo_teste;
  if public.leo_lideranca_placar(chave_teste)->'unavailable' <> '["ausente","ficha-a"]' then
    raise exception 'A identidade ambígua deveria ficar indisponível.';
  end if;
  if has_function_privilege('anon','public.leo_lideranca_placar(text)','EXECUTE')
    or has_function_privilege('authenticated','public.leo_lideranca_placar(text)','EXECUTE')
    or not has_function_privilege('service_role','public.leo_lideranca_placar(text)','EXECUTE')
    or has_table_privilege('service_role','public.leo_lideranca_vinculos_pdg','INSERT') then
    raise exception 'Os privilégios da leitura do placar estão incorretos.';
  end if;
end $$;
rollback;
