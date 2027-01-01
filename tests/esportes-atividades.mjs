import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/dom.mjs';

test('recortes de calendário incluem domingos, viradas de ano e fevereiro bissexto', () => {
  const {run} = setup();
  function limites(unidade, dia) { return JSON.parse(run('JSON.stringify(EsportesAtividades.intervalo('+JSON.stringify(unidade)+','+JSON.stringify(dia)+'))')); }
  assert.deepEqual(limites('semana','2025-01-05'),{inicio:'2024-12-30',fim:'2025-01-05'});
  assert.deepEqual(limites('dia','2024-02-29'),{inicio:'2024-02-29',fim:'2024-02-29'});
  assert.deepEqual(limites('mes','2024-02-29'),{inicio:'2024-02-01',fim:'2024-02-29'});
  assert.deepEqual(limites('ano','2025-12-31'),{inicio:'2025-01-01',fim:'2025-12-31'});
});

test('visão semanal e card inicial leem a mesma atividade uma vez e kcal ausente não vira zero', async () => {
  const {run,document} = setup();
  run(`
    E.esportes={atividadesManuais:[{id:'m1',data:hoje(), modalidade:'hyrox', stravaId:'81', duracaoSeg:1500,calorias:null},
      {id:'m2',data:hoje(),modalidade:'musculacao',duracaoSeg:1800, calorias:null}]};
    stravaCache={atividades:[
      {id:'81',tipo:'Workout',inicioLocal:hoje()+'T10:00:00',calorias:120,movingTime:1200},
      {id:'82',tipo:'MountainBikeRide',inicioLocal:hoje()+'T07:00:00',distanciaM:8000, calorias:0,movingTime:1400}],
      atualizadoEm:new Date().toISOString(),gear:[],em:Date.now()};
    document.body.append(EsportesAtividades.inicio(()=>{}),EsportesAtividades.painel());
  `);
  await Promise.resolve();
  assert.match(document.querySelector('.eativ-inicio').textContent,/3 treinos · 120 kcal em 2 de 3 treinos/);
  const painel=document.querySelector('.eativ-painel');
  assert.match(painel.querySelector('.eativ-kpis').textContent,/3 treinos/);
  assert.match(painel.querySelector('.eativ-kpis').textContent,/120 kcal em 2 de 3 treinos/);
  assert.equal(painel.querySelectorAll('li').length,3);
  assert.match(painel.textContent,/Manual \+ Strava/);
  const filtro=painel.querySelector('[aria-label="Filtrar modalidade"]');
  filtro.querySelector('[value=mtb]').selected=true;
  filtro.onchange();
  assert.equal(painel.querySelectorAll('li').length,1);
  assert.match(painel.querySelector('li').textContent,/Mountain Bike · .+ · 8 km · 0 kcal/);
});

test('lançamento manual e vinculação posterior pelo formulário sobrevivem à releitura e não duplicam', async () => {
  const {run,document} = setup();
  run(`E.esportes={locais:[{id:'local-teste'}]};stravaCache={atividades:[],em:Date.now()}; document.body.append(EsportesAtividades.painel({modalidade:'hyrox'}))`);
  await Promise.resolve();
  const painel=document.querySelector('.eativ-painel');
  const clicar=t=>[...painel.querySelectorAll('button')].find(b=>b.textContent===t).click();
  clicar('Registrar treino');
  const form=painel.querySelector('form');
  form.querySelector('[name=minutos]').value='31';
  form.querySelector('[name=calorias]').value='175';
  form.onsubmit({preventDefault(){}});
  assert.equal(run('E.esportes.atividadesManuais.length'),1);
  assert.equal(run('E.esportes.atividadesManuais[0].duracaoSeg'),1860);
  assert.equal(run('E.esportes.locais.length'),1);
  run(`stravaCache.atividades=[{id:'101',tipo:'Workout',inicioLocal:hoje()+'T09:00:00',movingTime:2000}]`);
  clicar('Editar');
  const novo=painel.querySelector('form'), select=novo.querySelector('[name=stravaId]');
  select.querySelector('[value="101"]').selected=true;
  novo.onsubmit({preventDefault(){}});
  assert.equal(run('E.esportes.atividadesManuais[0].stravaId'),'101');
  assert.equal(painel.querySelectorAll('li').length,1);
  assert.match(painel.querySelector('li').textContent,/Manual \+ Strava/);
  assert.match(painel.querySelector('.eativ-kpis').textContent,/175 kcal/);
  const card=run('EsportesAtividades.inicio(()=>{})');
  await Promise.resolve();
  assert.match(card.textContent,/1 treino · 175 kcal/);
});

test('erro ao salvar mantém o formulário e o estado anterior', async () => {
  const {run,document} = setup();
  run(`E.esportes={atividadesManuais:[]};stravaCache={atividades:[],em:Date.now()};document.body.append(EsportesAtividades.painel())`);
  await Promise.resolve();
  [...document.querySelectorAll('.eativ-painel button')].find(b=>b.textContent==='Registrar treino').click();
  run(`guardarEstadoLocal=()=>{throw Error('storage cheio')}`);
  const form=document.querySelector('.eativ-painel form');
  form.onsubmit({preventDefault(){}});
  assert.match(form.querySelector('[role=alert]').textContent,/Não foi possível salvar/);
  assert.equal(run('E.esportes.atividadesManuais.length'),0);
});

test('Início e painel mostram o estado real da consulta Strava e a cobertura parcial', async () => {
  const {run,ctx}=setup();
  for (const [sync, aviso] of [
    [{autorizado:false},'precisa de autorização'],
    [{resultado:{precisaAutorizar:true}},'precisa de autorização'],
    [{resultado:{erro:'rede'}},'Falha na última sincronização'],
    [{resultado:{orcamentoEsgotado:true}},'Sincronização parcial'],
    [{parcial:true},'Sincronização parcial']]) {
    ctx.sinc=sync;
    run('stravaCache={atividades:[],em:Date.now(),sync:sinc}');
    const a=run('EsportesAtividades.inicio(()=>{})'), p=run('EsportesAtividades.painel()');
    await Promise.resolve();
    assert.match(a.textContent,new RegExp(aviso));
    assert.match(p.querySelector(':scope > .eativ-status').textContent,new RegExp(aviso));
  }
});

test('montar o Início usa leitura passiva e o botão Atualizar Strava dispara uma única sincronização', async () => {
  const app=setup({hostname:'leogpereira-afk.github.io'}), acoes=[];
  app.ctx.localStorage={getItem:k=>k==='cl_token'?'sessao-sintetica':null,setItem(){},removeItem(){}};
  app.ctx.fetch=async(_,op)=>{
    const corpo=JSON.parse(op.body); acoes.push(corpo);
    return {status:200,ok:true,json:async()=>({atividades:[],sync:{autorizado:true}})};
  };
  app.run('document.body.append(EsportesAtividades.inicio(()=>{}))');
  await app.run('stravaPedido');
  const p=app.run('EsportesAtividades.painel()');
  await Promise.resolve();
  assert.deepEqual(acoes,[{acao:'stravaLer',sincronizar:false}]);
  [...p.querySelectorAll('button')].find(x=>x.textContent==='Atualizar Strava').click();
  await app.run('stravaPedido');
  assert.deepEqual(acoes,[{acao:'stravaLer',sincronizar:false},{acao:'stravaLer',sincronizar:true}]);
});

test('histórico anual soma todas as atividades recebidas mesmo quando a lista visível é paginada', async () => {
  const app=setup();
  app.run(`stravaCache={atividades:Array.from({length:1001},(_,i)=>({id:String(i+1),tipo:'Run',inicioLocal:hoje()+'T09:00:00',calorias:1})),em:Date.now()}`);
  const p=app.run('EsportesAtividades.painel({})');
  await Promise.resolve();
  p.querySelector('[data-unidade=ano]').click();
  assert.match(p.querySelector('.eativ-kpis').textContent,/1001 treinos/);
  assert.match(p.querySelector('.eativ-kpis').textContent,/1\.001 kcal/);
  assert.equal(p.querySelectorAll('li').length,50);
  for(let i=0;i<20;i++) [...p.querySelectorAll('button')].find(b=>b.textContent==='Ver mais atividades').click();
  assert.equal(p.querySelectorAll('li').length,1001);
});

test('classifica os pedais e os títulos HYROX sem presumir a modalidade de treinos genéricos', () => {
  const {run}=setup();
  const saida=run(`EsportesAtividades.juntar([],[
    ...['Ride','GravelRide','VirtualRide','MountainBikeRide','EBikeRide','EMountainBikeRide'].map(tipo=>({id:tipo,tipo})),
    {id:'circuito',tipo:'Workout',nome:'HYROX - circuito'},
    {id:'aula',tipo:'Workout',nome:'Treino de Hyrox'},
    {id:'generico',tipo:'Workout'},
    {id:'corrida',tipo:'Run'},
    {id:'forca',tipo:'WeightTraining'},
    {id:'prova',tipo:'HybridRacing'}
  ].map(a=>({...a,inicioLocal:hoje()+'T09:00:00'})))`);
  const modalidades=Object.fromEntries(Array.from(saida,a=>[a.stravaId,a.modalidade]));
  for(const tipo of ['Ride','GravelRide','VirtualRide','MountainBikeRide','EBikeRide','EMountainBikeRide'])assert.equal(modalidades[tipo],'mtb');
  assert.equal(modalidades.circuito,'hyrox');
  assert.equal(modalidades.aula,'hyrox');
  assert.equal(modalidades.generico,'outros');
  assert.equal(modalidades.corrida,'corrida');
  assert.equal(modalidades.forca,'musculacao');
  assert.equal(modalidades.prova,'hyrox');
});

test('renomear um treino no Strava para HYROX atualiza calendário e aba abertos uma vez e preserva a edição', async () => {
  const {run,document,ctx}=setup({hostname:'leogpereira-afk.github.io'});
  const pedidos=[], timers=new Map();
  let n=0;
  ctx.setTimeout=(fn,ms)=>{timers.set(++n,{fn,ms});return n;};
  ctx.clearTimeout=id=>timers.delete(id);
  ctx.localStorage={getItem:k=>k==='cl_token'?'sessao-sintetica':null,setItem(){},removeItem(){}};
  const cardio={id:'teste-cardio',tipo:'Workout',nome:'Treino de HYROX',inicioLocal:run('hoje()')+'T09:00:00'};
  ctx.fetch=async(_,op)=>{
    pedidos.push(JSON.parse(op.body));
    return {status:200,ok:true,json:async()=>({atividades:[cardio,{...cardio}],sync:{autorizado:true}})};
  };
  ctx.antes={...cardio,nome:'Treino matinal'};
  run(`stravaCache={atividades:[antes],em:Date.now()}; E.esportes={atividadesManuais:[]};
    document.body.append(EsportesAtividades.painel({calendario:EsportesCalendario.render}),
      EsportesAtividades.painel({modalidade:'hyrox'}))`);
  await Promise.resolve();
  const [calendario,aba]=document.querySelectorAll('.eativ-painel');
  assert.equal(aba.querySelectorAll('.eativ-lista li').length,0);
  assert.equal(calendario.querySelectorAll('.eativ-lista li').length,1);
  aba.querySelector('.eativ-primario').click();
  const form=aba.querySelector('form');
  form.querySelector('[name=nome]').value='Rascunho';
  const tick=async()=>{const t=[...timers.values()][0];assert.ok(t,'O painel deve conferir o Strava sem o clique em Atualizar');await t.fn();};
  run('stravaCache.em-=10*60000');
  await tick();
  assert.deepEqual(pedidos,[{acao:'stravaLer',sincronizar:false}]);
  assert.equal(calendario.querySelector('[data-data="'+run('hoje()')+'"] .ecl-real').textContent,'1');
  assert.equal(aba.querySelectorAll('.eativ-lista li').length,1);
  assert.equal(calendario.querySelectorAll('.eativ-lista li').length,1);
  assert.match(calendario.querySelector('.eativ-lista').textContent,/Treino de HYROX/);
  assert.equal(aba.querySelector('form'),form);
  assert.equal(form.querySelector('[name=nome]').value,'Rascunho');
  const linha=aba.querySelector('.eativ-lista li');
  run('stravaCache.em-=10*60000');
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  await tick();
  assert.equal(pedidos.length,1,'a aba em segundo plano pausa as leituras');
  Object.defineProperty(document,'hidden',{value:false,configurable:true});
  document.dispatchEvent(new document.defaultView.Event('visibilitychange'));
  await new Promise(setImmediate);
  assert.equal(aba.querySelector('.eativ-lista li'),linha,'a releitura sem mudanças preserva a lista aberta');
  aba.remove();calendario.remove();
  run('stravaCache.em-=10*60000');
  await tick();
  assert.equal(pedidos.length,2);
  assert.equal(timers.size,0);
});

test('todo o histórico de MTB reúne pedais de vários anos uma vez, inclusive sem trilha', async () => {
  const app=setup();
  app.run(`
    E.esportes={atividadesManuais:[{id:'manual',stravaId:'1',data:'2011-01-01',modalidade:'mtb'}]};
    stravaCache={atividades:[],em:Date.now()};
    const pedal=(id,tipo,data)=>({id,tipo,inicioLocal:data+'T08:00:00',distanciaM:1000});
    stravaCache.atividades.push(pedal('1','Ride','2011-01-01'),pedal('2','Run','2011-01-01'),
      ...Array.from({length:53},(_,i)=>pedal(String(i+3),'MountainBikeRide',i===0?hoje():'2014-03-01')));
  `);
  const p=app.run('EsportesAtividades.painel({modalidade:"mtb",calendario:()=>document.createElement("aside")})');
  await Promise.resolve();
  const botao=p.querySelector('[data-unidade=tudo]');
  assert.ok(botao);
  assert.equal(p.querySelector('.eativ-kpis strong').textContent,'1 treino');
  botao.click();
  assert.equal(botao.getAttribute('aria-pressed'),'true');
  assert.equal(p.querySelector('.eativ-setas').hidden,true);
  assert.equal(p.querySelector('aside'),null);
  assert.match(p.querySelector('.eativ-kpis').textContent,/54 treinos/);
  assert.equal(p.querySelectorAll('.eativ-lista li').length,50);
  [...p.querySelectorAll('button')].find(b=>b.textContent==='Ver mais atividades').click();
  assert.equal(p.querySelectorAll('.eativ-lista li').length,54);
  [...p.querySelectorAll('button')].find(b=>b.textContent==='Editar').click();
  const form=p.querySelector('form');
  assert.equal(form.querySelector('[name=data]').value,'2011-01-01');
  form.onsubmit({preventDefault(){}});
  assert.match(p.querySelector('.eativ-kpis').textContent,/54 treinos/);
  assert.equal(app.run('E.esportes.atividadesManuais.length'),1);
  p.querySelector('[data-unidade=semana]').click();
  assert.equal(p.querySelector('.eativ-setas').hidden,false);
  assert.ok(p.querySelector('aside'));
  assert.equal(p.querySelector('.eativ-kpis strong').textContent,'1 treino');
  assert.equal(app.run('EsportesAtividades.painel({})').querySelector('[data-unidade=tudo]'),null);
  app.run('stravaCache.atividades=[]; E.esportes.atividadesManuais=[]');
  botao.click();
  assert.match(p.querySelector('.eativ-kpis').textContent,/0 treinos/);
  assert.ok(p.querySelector('.eativ-vazio'));
});

test('todo o histórico de corrida reúne rua, trilha e corrida virtual uma vez por ID', async () => {
  const {run}=setup();
  run(`
    E.esportes={atividadesManuais:[{id:'manual',stravaId:'31',data:'2012-02-03',modalidade:'corrida'}]};
    const rua={id:'31',tipo:'Run',nome:'Rua',inicioLocal:'2012-02-03T10:00:00',distanciaM:1000};
    stravaCache={atividades:[rua,{...rua},
      {id:'32',tipo:'TrailRun',nome:'Trilha',inicioLocal:'2012-02-03T15:00:00',distanciaM:2000},
      {id:'33',tipo:'VirtualRun',nome:'Esteira virtual',inicioLocal:'2016-05-06T08:00:00',distanciaM:3000},
      {id:'34',tipo:'MountainBikeRide',nome:'Pedal',inicioLocal:'2016-05-06T07:00:00',distanciaM:9000}
    ],em:Date.now()};
  `);
  const painel=run('EsportesAtividades.painel({modalidade:"corrida"})');
  await Promise.resolve();
  assert.equal(painel.querySelector('[data-unidade=semana]').getAttribute('aria-pressed'),'true');
  const historico=painel.querySelector('[data-unidade=tudo]');
  assert.ok(historico);
  historico.click();
  assert.equal(painel.querySelector('.eativ-kpis strong').textContent,'3 treinos');
  assert.match(painel.querySelector('.eativ-kpis').textContent,/6 km/);
  assert.deepEqual([...painel.querySelectorAll('.eativ-lista .eativ-nome')].map(b=>b.textContent),
    ['Esteira virtual','Trilha','Rua']);
});

test('todo o histórico de musculação preserva sessões distintas e conta uma vez cada vínculo com o Strava', async () => {
  const {run}=setup();
  run(`
    E.esportes={atividadesManuais:[{id:'manual-forca',stravaId:'41',data:'2014-08-03',modalidade:'musculacao'}]};
    const treino={id:'41',tipo:'WeightTraining',nome:'Treino A',inicioLocal:'2014-08-03T07:00:00',calorias:40};
    stravaCache={atividades:[treino,{...treino},
      {...treino,id:'42',nome:'Treino B',inicioLocal:'2014-08-03T16:00:00',calorias:60},
      {...treino,id:'43',nome:'Treino C',inicioLocal:'2018-03-15T08:00:00',calorias:80},
      {...treino,id:'44',tipo:'Workout',nome:'Treino geral'},
      {...treino,id:'45',tipo:'Run',nome:'Corrida'}
    ],em:Date.now()};
  `);
  const painel=run('EsportesAtividades.painel({modalidade:"musculacao"})');
  await Promise.resolve();
  const historico=painel.querySelector('[data-unidade=tudo]');
  assert.ok(historico);
  historico.click();
  assert.equal(painel.querySelector('.eativ-kpis strong').textContent,'3 treinos');
  assert.match(painel.querySelector('.eativ-kpis').textContent,/180 kcal/);
  assert.deepEqual([...painel.querySelectorAll('.eativ-lista .eativ-nome')].map(b=>b.textContent),
    ['Treino C','Treino B','Treino A']);
});

test('todo o histórico de HYROX reúne Cardio, HybridRacing e treinos nomeados uma vez por ID', async () => {
  const {run}=setup();
  run(`
    E.esportes={atividadesManuais:[{id:'manual-hibrido',stravaId:'52',data:'2013-05-12',modalidade:'hyrox'}]};
    const base={tipo:'Cardio',nome:'Sessão A',inicioLocal:'2013-05-12T08:00:00',calorias:40};
    const prova={...base,id:'52',tipo:'Workout',nome:'HYROX local',inicioLocal:'2013-05-12T17:00:00',calorias:80};
    stravaCache={atividades:[
      {...base,id:'51'},prova,{...prova},
      {...base,id:'53',tipo:'HybridRacing',nome:'Evento',inicioLocal:'2015-10-04T11:00:00',calorias:100},
      {...base,id:'54',tipo:'Workout',nome:'Treino HYROX',inicioLocal:'2016-07-13T09:00:00',calorias:60},
      {...base,id:'55',tipo:'WeightTraining',nome:'Cardio com pesos'},
      {...base,id:'56',tipo:'Workout',nome:'Cardio',inicioLocal:'2015-11-01T07:00:00'},
      {...base,id:'57',tipo:'Run',nome:'Cardio na pista'},
      {...base,id:'58',tipo:'HYROX',nome:'Circuito',inicioLocal:'2016-08-01T07:00:00'}
    ],em:Date.now()};
  `);
  const painel=run('EsportesAtividades.painel({modalidade:"hyrox"})');
  await Promise.resolve();
  const historico=painel.querySelector('[data-unidade=tudo]');
  assert.ok(historico);
  historico.click();
  assert.equal(painel.querySelector('.eativ-kpis strong').textContent,'6 treinos');
  assert.match(painel.querySelector('.eativ-kpis').textContent,/360 kcal/);
  assert.deepEqual([...painel.querySelectorAll('.eativ-lista .eativ-nome')].map(b=>b.textContent),
    ['Circuito','Treino HYROX','Cardio','Evento','HYROX local','Sessão A']);
});

test('HYROX vinculado usa tempo decorrido e preserva a duração editada na Central', () => {
  const {run}=setup();
  const duracoes=run(`
    const strava={id:'61',tipo:'Workout',nome:'Sessão',inicioLocal:'2015-05-11T12:00:00',movingTime:400,elapsedTime:600};
    const manual={id:'m6',stravaId:'61',data:'2015-05-11',modalidade:'hyrox',duracaoSeg:500};
    [manual,{...manual,metricasEditadas:['duracaoSeg']}, {...manual,modalidade:'corrida'}]
      .map(m=>EsportesAtividades.juntar([m],[strava])[0].duracaoSeg);
  `);
  assert.deepEqual(Array.from(duracoes),[600,500,400]);
});

test('links diretos das quatro modalidades abrem todo o histórico com preferências independentes', () => {
  const {ctx,run,document}=setup();
  const selecionado=seletor=>document.querySelector(seletor)?.getAttribute('aria-pressed');
  ctx.location.search='?hyrox=aquecimentos';
  run('irTela("esportes-hyrox")');
  assert.equal(selecionado('[data-aba=aquecimentos]'),'true');
  for(const [modalidade,periodo] of [['mtb','mes'],['corrida','ano'],['musculacao','dia'],['hyrox','semana']]){
    ctx.location.search='?'+modalidade+'=historico';
    const abrir=()=>run('irTela('+JSON.stringify('esportes-'+modalidade)+')');
    abrir();
    assert.equal(selecionado('[data-aba=atividades]'),'true');
    assert.equal(selecionado('[data-unidade=tudo]'),'true');
    document.querySelector('[data-unidade='+periodo+']').click();
    document.querySelector('[data-aba=manual]').click();
    abrir();
    assert.equal(selecionado('[data-aba=manual]'),'true');
    document.querySelector('[data-aba=atividades]').click();
    assert.equal(selecionado('[data-unidade='+periodo+']'),'true');
  }
  ctx.location.search='?mtb=historico';
  run('irTela("esportes-mtb")');
  assert.equal(selecionado('[data-unidade=mes]'),'true');
});
