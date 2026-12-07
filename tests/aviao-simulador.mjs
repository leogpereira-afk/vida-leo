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
