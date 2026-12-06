import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function app() {
  const a=setup();
  a.run("E.esportes={atividadesManuais:[]};stravaCache={atividades:[],em:Date.now()};");
  return a;
}
function abrir(a,mod,op={}) {
  const host=a.document.createElement('section');
  a.ctx.hostRegistro=host;
  a.ctx.opRegistro={modalidade:mod,...op};
  a.run('EsportesAtividades.abrirRegistro(hostRegistro,opRegistro)');
  return host;
}
const campo=(host,n)=>host.querySelector('[name="'+n+'"]');
const clicar=(host,t)=>[...host.querySelectorAll('button')].find(b=>b.textContent===t).click();
function escolher(s,v) {
  const opcao=[...s.querySelectorAll('option')].find(o=>o.value===v);
  assert.ok(opcao,'opção '+v);opcao.selected=true;s.onchange?.();
}
function salvar(host) {host.querySelector('form').onsubmit({preventDefault(){}});}
function json(a,js) {return JSON.parse(a.run('JSON.stringify('+js+')'));}

test('corrida retroativa calcula pace em min/km, edita o vínculo e evita registros duplicados',()=>{
  const a=app(),dia='2025-09-10',host=abrir(a,'corrida',{data:dia});
  campo(host,'local').value='Parque de teste';campo(host,'nome').value='Percurso de teste';
  campo(host,'minutos').value='24';campo(host,'segundos').value='35';campo(host,'distancia').value='5';
  campo(host,'distancia').oninput();assert.equal(host.querySelector('output').textContent,'Ritmo médio · 4:55 min/km');
  escolher(campo(host,'tipoSessao'),'Prova');salvar(host);
  a.run("stravaCache.atividades=[{id:'run-test',nome:'Corrida importada',tipo:'Run',distanciaM:5000,movingTime:1475,inicioLocal:'2025-09-10T08:05:00'}]");
  const s=json(a,'EsportesAtividades.atividades()').find(x=>!x.manualId);
  const imp=abrir(a,'corrida',{atividade:s}), candidata=imp.querySelector('label select:not([name])');
  escolher(candidata,json(a,'E.esportes.atividadesManuais[0].id'));
  salvar(imp);
  const itens=json(a,'EsportesAtividades.atividades()');
  assert.equal(itens.length,1);assert.equal(itens[0].fonte,'Manual + Strava');assert.equal(itens[0].local,'Parque de teste');
  assert.equal(itens[0].tipoSessao,'Prova');assert.equal(itens[0].duracaoSeg,1475);assert.equal(itens[0].calorias,null);
  const edi=abrir(a,'corrida',{atividade:itens[0]});campo(edi,'minutos').value='25';salvar(edi);
  assert.equal(json(a,'EsportesAtividades.atividades()[0]').duracaoSeg,1535);
});

test('HYROX admite treino parcial, tempos exatos, locais recentes e comparação da mesma estação',()=>{
  const a=app();
  for(const [dia,t] of [['2025-09-13','3:02'],['2025-09-06','3:25']]){
    const h=abrir(a,'hyrox',{data:dia});
    campo(h,'local').value='Box de teste';campo(h,'minutos').value='20';campo(h,'segundos').value='30';
    escolher(campo(h,'tipoSessao'),'Simulado');clicar(h,'Adicionar parcial');
    escolher(campo(h,'parcialTipo'),'hyrox-skierg');campo(h,'parcialTempo').value=t;
    clicar(h,'Adicionar parcial');const partes=h.querySelectorAll('[name=parcialTipo]');
    escolher(partes[1],'hyrox-sled-pull');salvar(h);
  }
  const dados=json(a,'EsportesAtividades.atividades()');
  assert.equal(dados[0].detalhes.parciais.length,2);assert.equal(dados[0].detalhes.parciais[1].segundos,null);
  assert.equal(dados[0].duracaoSeg,1230);
  const form=abrir(a,'hyrox');assert.ok(form.querySelector('datalist option[value="Box de teste"]'));
  const h=a.run("EsportesAtividades.painel({modalidade:'hyrox'})");
  assert.match(h.querySelector('.eativ-comparacao table').textContent,/3:02/);
  assert.match(h.querySelector('.eativ-comparacao table').textContent,/3:25/);
  clicar(form,'Adicionar parcial');escolher(campo(form,'parcialTipo'),'run-1');campo(form,'parcialTempo').value='2:83';
  salvar(form);assert.match(form.querySelector('[role=alert]').textContent,/min:seg/);
});

test('e-bike agrupa a mesma trilha, distingue assistência e conserva dados de consumo, incluindo zero',()=>{
  const a=app();
  for(const [dia,trilha,bat] of [['2025-08-01','Trilha Á','40'],['2025-08-08','trilha a','35']]){
    const h=abrir(a,'mtb',{data:dia});campo(h,'local').value=trilha;campo(h,'minutos').value='75';
    campo(h,'distancia').value='18.50';campo(h,'elevacao').value='278';campo(h,'bateriaInicio').value='80';campo(h,'bateriaFim').value=bat;
    assert.equal(campo(h,'eletrica').value,'sim');escolher(campo(h,'assistencia'),'Trail');salvar(h);
  }
  const p=a.run("EsportesAtividades.painel({modalidade:'mtb'})");
  const tabela=p.querySelector('.eativ-comparacao table');
  assert.equal(tabela.querySelectorAll('tbody tr').length,2);assert.match(tabela.textContent,/45 p.p./);assert.match(tabela.textContent,/40 p.p./);
  const dados=json(a,`EsportesAtividades.juntar([], [{id:'eb',tipo:'EBikeRide',inicioLocal:'2025-08-06T09:00:00',elevacao:0}])`);
  assert.equal(dados[0].modalidade,'mtb');assert.equal(dados[0].detalhes.eletrica,'sim');assert.equal(dados[0].detalhes.elevacao,0);
});

test('musculação registra objetivo independente do esforço e mostra a última carga ao escolher o exercício',()=>{
  const a=app(),h=abrir(a,'musculacao',{data:'2025-09-12'});
  escolher(campo(h,'objetivo'),'Ganho de massa muscular');escolher(campo(h,'esforco'),'Moderado');
  clicar(h,'Adicionar série');escolher(campo(h,'exercicio'),'musculacao-supino-barra');
  campo(h,'carga').value='22.5';campo(h,'repeticoes').value='8';campo(h,'rir').value='2';salvar(h);
  const proximo=abrir(a,'musculacao',{data:'2025-09-13'});clicar(proximo,'Adicionar série');
  escolher(campo(proximo,'exercicio'),'musculacao-supino-barra');
  assert.match(proximo.textContent,/Última carga em .+22,5 kg × 8/);
  const p=a.run("EsportesAtividades.painel({modalidade:'musculacao'})");
  assert.match(p.querySelector('.eativ-comparacao').textContent,/22,5 kg/);
  const dados=json(a,'EsportesAtividades.atividades()[0]');
  assert.equal(dados.detalhes.esforco,'Moderado');assert.equal(dados.detalhes.objetivo,'Ganho de massa muscular');
  assert.equal(dados.detalhes.series[0].rir,2);
});

test('sessões antigas continuam válidas, backups inválidos e edições concorrentes são detectados',()=>{
  const a=app();
  assert.equal(a.run("EsportesAtividades.validarBackup([{id:'legado',data:'2025-03-01',modalidade:'corrida'}])"),true);
  assert.throws(()=>a.run("EsportesAtividades.validarBackup([{detalhes:{series:'inválida'}}])"),/inválida/);
  a.run("E.esportes.atividadesManuais=[{id:'legado',modalidade:'corrida',data:'2025-03-01',nome:'Primeira'}]");
  const h=abrir(a,'corrida',{atividade:json(a,'EsportesAtividades.atividades()[0]')});
  a.run("E.esportes.atividadesManuais[0].nome='revisada'");
  salvar(h);assert.match(h.querySelector('[role=alert]').textContent,/alterado/);assert.equal(a.run('E.esportes.atividadesManuais[0].nome'),'revisada');
});
