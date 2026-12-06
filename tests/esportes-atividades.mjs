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
    assert.match(p.querySelector('.eativ-status').textContent,new RegExp(aviso));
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
