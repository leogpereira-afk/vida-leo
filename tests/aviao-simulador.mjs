import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setup} from './helpers/dom.mjs';

const codigo=readFileSync(new URL('../publico/aviao-simulador.js',import.meta.url),'utf8');
const tarifas={horaCentavos:{manutencao:1200,reservaMotor:500,combustivel:4000,oleo:300},pousoCentavos:[1500,3300],hangaragemCentavos:[3000,7200]};
const base={hIda:1,mIda:15,hVolta:0,mVolta:15,pousos:2,pernoites:1,extras:500,unitPouso:null,unitHangar:null};

test('estimativa em centavos usa os dois trechos, faixas, cotação zero e extras uma vez',()=>{
  const ctx=vm.createContext({tarifas,base});
  vm.runInContext(codigo,ctx);
  const calc=patch=>JSON.parse(vm.runInContext('JSON.stringify(estimarVooAviao(tarifas,{...base,...'+JSON.stringify(patch)+'}))',ctx));
  assert.deepEqual(calc({}).total,[15500,23300]);
  assert.deepEqual(calc({unitPouso:0,unitHangar:1800}).total,[11300,11300]);
  assert.deepEqual(calc({hVolta:0,mVolta:0,pousos:0,pernoites:0,extras:0}).total,[7500,7500]);
  assert.equal(calc({mIda:60}),null);
  assert.equal(calc({pousos:-1}),null);
  assert.equal(calc({hIda:0,mIda:0,hVolta:0,mVolta:0}),null);
});

test('aba do avião calcula ao digitar e preserva a simulação sem gravar no financeiro',()=>{
  const {ctx,run,document}=setup();
  ctx.amostra=tarifas;
  run("E.aviao.tarifasVoo=amostra;E.aviao.matricula='PS-ABC';location.search='?aba=simular';vAviao(document.getElementById('main'))");
  let painel=document.querySelector('.aviao-simulador');
  assert.ok(painel);
  assert.match(painel.textContent,/60,00 por hora/);
  function mudar(chave,valor){
    const inp=painel.querySelector('input[name="'+chave+'"]');
    inp.value=valor;inp.dispatchEvent(new document.defaultView.Event('input',{bubbles:true}));
  }
  const estado=run('JSON.stringify(E)');
  mudar('hIda','2');mudar('unitPouso','10.00');
  assert.match(painel.querySelector('strong').textContent,/130,00/);
  run("document.getElementById('main').replaceChildren();vAviao(document.getElementById('main'))");
  painel=document.querySelector('.aviao-simulador');
  assert.equal(painel.querySelector('input[name=hIda]').value,'2');
  assert.equal(run('JSON.stringify(E)'),estado);
});

test('venda da cota considera mensalidades ainda abertas, antecipações e meses sem lançamento',()=>{
  const ctx=vm.createContext({cadastro:{
    manutencaoMinha:50.25,
    mensalidades:[
      {competencia:'2031-01-01',status:'Pago',minhaCota:40.10,pagoEm:'2030-12-05'},
      {competencia:'2031-02-01',status:'A Vencer',minhaCota:45.20},
      {competencia:'2031-03-01',status:'Cancelado',minhaCota:800}
    ]
  },historico:{aporte:1000,gastosPagos:50.15}});
  vm.runInContext(codigo,ctx);
  const calc=(preco,meses)=>JSON.parse(vm.runInContext(
    'JSON.stringify(estimarVendaAviao(cadastro,historico,'+JSON.stringify(preco)+','+JSON.stringify(meses)+',"2030-12-07"))',ctx));
  const r=calc('R$ 2.000,10','3');
  assert.deepEqual([r.mensalidades,r.custo,r.resultado],[9545,114560,85450]);
  assert.equal(calc('2000.10','0').resultado,94995);
  assert.equal(calc('0','3').resultado,-114560);
  assert.equal(calc('','3'),null);
  assert.equal(calc('2000','1.5'),null);
  ctx.cadastro.manutencaoMinha=null;
  assert.equal(calc('2000','2').mensalidades,4520);
  assert.equal(calc('2000','3').mensalidades,null);
  assert.equal(calc('2000','0').mensalidades,0);
  ctx.cadastro.manutencaoMinha=0;
  assert.equal(calc('2000','3').mensalidades,4520);
});

test('simulação de venda recalcula e conserva o rascunho sem criar lançamentos',()=>{
  const {document,run}=setup();
  run("E.aviao.valorCotaAtual=1500;E.aviao.aportes=[{valor:1000}];E.aviao.manutencaoMinha=20;E.aviao.despesas=[{status:'Pago',minhaCota:40}];filtro.aviaoAba='sobre';vAviao(document.getElementById('main'))");
  const dados=run('JSON.stringify(E)');
  const sim=document.querySelector('.aviao-sim-venda');
  assert.ok(sim?.closest('[data-bid="av-valores"]'));
  const mudar=(nome,valor)=>{
    const campo=sim.querySelector('input[name="'+nome+'"]');
    campo.value=valor;
    campo.dispatchEvent(new document.defaultView.Event('input',{bubbles:true}));
  };
  assert.match(sim.querySelector('strong').textContent,/460,00/);
  mudar('precoVenda','1.200,00');mudar('mesesVenda','3');
  assert.match(sim.querySelector('strong').textContent,/100,00/);
  mudar('precoVenda','900,00');
  assert.match(sim.querySelector('strong').textContent,/-.*200,00/);
  mudar('precoVenda','');
  assert.doesNotMatch(sim.querySelector('strong').textContent,/200,00/);
  mudar('precoVenda','1.200,00');
  run("document.getElementById('main').replaceChildren();vAviao(document.getElementById('main'))");
  assert.equal(document.querySelector('.aviao-sim-venda input[name="precoVenda"]').value,'1.200,00');
  assert.equal(run('JSON.stringify(E)'),dados);
});

test('sem tarifa cadastrada exige os custos aplicáveis e simula sem criar uma despesa',()=>{
  const {run,document}=setup();
  run("filtro.aviaoAba='simular';vAviao(document.getElementById('main'))");
  const antes=run('JSON.stringify(E)');
  const painel=document.querySelector('.av-sim-rota'), resultado=painel.querySelector('.aviao-sim-total strong');
  function digitar(campo,valor){
    const input=painel.querySelector('[name="'+campo+'"]');
    input.value=valor;input.dispatchEvent(new document.defaultView.Event('input',{bubbles:true}));
  }
  digitar('origem','Cidade A');digitar('destino','Cidade B');
  digitar('hIda','2');
  assert.match(resultado.textContent,/hora de voo/);
  digitar('unitHora','50');
  assert.match(resultado.textContent,/tarifa por pouso/);
  digitar('unitPouso','10');
  assert.match(resultado.textContent,/110,00/);
  digitar('pernoites','1');
  assert.match(resultado.textContent,/hangaragem/);
  digitar('unitHangar','0');
  const trecho=[...painel.querySelectorAll('.av-sim-direcao button')];
  trecho[1].click();digitar('hVolta','1');
  assert.match(resultado.textContent,/160,00/);
  trecho[0].click();
  assert.match(resultado.textContent,/110,00/);
  assert.equal(painel.querySelector('.av-sim-rota-legenda').textContent,'Cidade A → Cidade B');
  assert.equal(run('JSON.stringify(E)'),antes);
});

test('agenda do avião separa próximas, realizadas, sem data e canceladas e abre a ficha certa',()=>{
  const {run,document}=setup();
  run(`E.viagens=[
    {id:'a',evento:'Futura',gastos:240,ida:'2090-06-21',volta:'2090-06-24',status:'Confirmado',aviaoId:'principal'},
    {id:'b',evento:'Realizada',ida:'2000-12-31',volta:'2001-01-01',status:'Realizado',aviaoId:'principal'},
    {id:'c',evento:'Sem previsão',status:'Em Planejamento',aviaoId:'principal'},
    {id:'d',evento:'Desmarcada',ida:'2090-07-10',status:'Cancelado',aviaoId:'principal'}];
    filtro.aviaoAba='viagens';vAviao(document.getElementById('main'));modalViagem=v=>globalThis.fichaAberta=v.id`);
  const area=document.querySelector('.av-viagens-painel');
  const nomes=()=>[...area.querySelectorAll('h4 button')].map(b=>b.textContent);
  const mostrar=rotulo=>[...area.querySelectorAll('[role=group] button')].find(b=>b.textContent===rotulo).click();
  assert.deepEqual(nomes(),['Futura']);
  assert.match(area.querySelector('.av-viagens-balanco').textContent,/Gastos lançados.*0,00/);
  assert.match(area.querySelector('.av-viagem-identificacao').textContent,/Orçamento.*240,00/);
  mostrar('Histórico');
  assert.deepEqual(nomes(),['Realizada']);
  area.querySelector('h4 button').click();assert.equal(run('fichaAberta'),'b');
  mostrar('Todas');
  assert.equal(nomes().length,4);
  assert.match(area.textContent,/Datas a conferir/);assert.match(area.textContent,/Canceladas/);
  const ano=area.querySelector('select');ano.querySelector('[value="2001"]').selected=true;ano.onchange();
  assert.deepEqual(nomes(),['Realizada']);
});
