import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function app(){
 const a=setup();
 a.run(`
 E.rendHist={anos:[2025],totalAno:[99999]};
 E.rendimentos=[
  {id:'a',empresa:'Alfa',data:'2025-03-04',valor:120,tipo:'Pró-labore',instituicao:'BTG',irpf:'tributavel'},
  {id:'b',empresa:'Beta',data:'2025-03-04',valor:40,natureza:'extraordinario',instituicao:'Caixa'},
  {id:'c',empresa:'Alfa',data:'2025-02-20',valor:80,natureza:'permuta',instituicao:'Sem instituição'},
  {id:'d',empresa:'Gama',data:'2025-03-04',valor:200,natureza:'repasse'},
  {id:'e',empresa:'Gama',data:'2025-03-04',valor:30},
  {id:'f',empresa:'Beta',data:'2025-03-04',valor:50,natureza:'recorrente',situacao:'Previsto'}
 ];
 E.gastos=[{mes:'2025-03',valor:40,classe:'Mercado'},{mes:'2025-03',valor:800,classe:'Obra'}];
 E.reservas=[{nome:'Reserva Um',valor:14.45},{nome:'Reserva Dois',valor:5.55}];
 E.rendimentosMetas={'2025':{mensal:20,anual:240,totalAnual:300,totalMensal:50}};
 filtro.rendAno=2025;atual='rendimentos';tela();
 const calcularGanhos=(f={})=>RendimentosGanhos.calcular(RendimentosModelo.construir(E.rendimentos,E.rendHist,'2025-06-02'),{anos:[2025],meses:[],empresas:[],...f},E,'2025-06-02',30);
 `);
 return a;
}

test('topo separa o total classificado dos registros, média inclui lacunas e poupança não usa bens',()=>{
 const a=app(),g=a.run('calcularGanhos()');
 assert.equal(g.registrado,270);assert.equal(g.r.total,240);assert.equal(g.r.dinheiro,160);
 assert.equal(g.r.pendente,30);assert.equal(g.media,20);assert.equal(g.nMeses,6);
 assert.equal(g.taxa,75);assert.equal(g.cobertura,4);assert.equal(g.aReceber,20);
 assert.equal(a.document.querySelectorAll('.rg-card').length,4);
 assert.equal(a.document.querySelectorAll('.rg-col').length,12);
 assert.equal(a.document.querySelectorAll('.rg-ref').length,2);
 assert.deepEqual([...a.document.querySelectorAll('.rg-meta strong')].map(b=>b.textContent),['50%','80%']);
 const antes=a.run('JSON.stringify(E)');
 a.document.querySelector('.rg-reservas').onclick();
 assert.match(a.document.querySelector('.modal').textContent,/Reserva Dois/);
 assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('ambos os gráficos aplicam o mesmo filtro e abrem somente os itens correspondentes',()=>{
 const a=app(),antes=a.run('JSON.stringify(E)');
 a.document.querySelector('[data-forma=dinheiro]').onclick();
 assert.equal(a.document.querySelectorAll('.rg-ref').length,1);
 assert.equal(a.document.querySelectorAll('.rg-fonte').length,2);
 assert.match(a.document.querySelector('.rg-fonte').textContent,/75%/);
 assert.equal(a.document.querySelectorAll('.rg-col .rg-permuta').length,0);
 a.document.querySelector('[data-forma=permuta]').onclick();
 assert.equal(a.document.querySelectorAll('.rg-ref').length,0);
 assert.equal(a.document.querySelectorAll('.rg-fonte').length,1);
 assert.equal(a.document.querySelectorAll('.rg-col .rg-recorrente').length,0);
 a.document.querySelector('.rg-fonte').onclick();
 assert.deepEqual([...a.document.querySelectorAll('[data-ra-lanc]')].map(x=>x.dataset.raLanc),['c']);
 assert.equal(a.document.querySelectorAll('.rg-badges>span').length,4);
 a.run("Object.assign(RendimentosUI.estado(),{aba:'resumo',empresas:[],graficoForma:'todos'});tela()");
 a.document.querySelector('.rg-col[data-mes="3"]').onclick();
 assert.deepEqual([...a.document.querySelectorAll('[data-ra-lanc]')].map(x=>x.dataset.raLanc).sort(),['a','b']);
 assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('revisão identifica pendências, filtros da lista e exportação respeitam as seleções',()=>{
 const a=app();a.document.querySelector('.rg-revisao button').onclick();
 assert.deepEqual([...a.document.querySelectorAll('[data-ra-lanc]')].map(x=>x.dataset.raLanc),['e']);
 a.run("Object.assign(RendimentosUI.estado(),{natureza:'recorrente',forma:'dinheiro',instituicao:'BTG',empresas:['Alfa'],meses:[3]});tela()");
 const linhas=a.run('RendimentosUI.exportData()');
 assert.equal(linhas.filter(x=>/^2025-/.test(x[0])).length,1);
 assert.equal(linhas.find(x=>x[0]==='Em dinheiro')[1],120);
 assert.equal(linhas.find(x=>x[0]==='2025-03-04')[9],'Tributável');
 assert.equal(a.document.querySelectorAll('.rg-filtros select').length,3);
});

test('metas persistem no ano escolhido sem alterar registros e rejeitam edição concorrente',()=>{
 const a=app(),antes=a.run('JSON.stringify(E.rendimentos)');
 function alterar(v){
  const f=a.document.querySelector('.ff-form');f.querySelector('[name=mensal]').value=v;
  f.onsubmit({preventDefault(){}});
 }
 a.document.querySelector('.rg-editar').onclick();alterar('1.234,56');
 assert.equal(a.run('E.rendimentosMetas[2025].mensal'),1234.56);
 assert.match(a.document.querySelector('.rg-info').textContent,/1\.234,56/);
 a.document.querySelector('.rg-editar').onclick();a.run('E.rendimentosMetas[2025].mensal=90');alterar('70');
 assert.equal(a.run('E.rendimentosMetas[2025].mensal'),90);
 assert.match(a.document.querySelector('.ff-error').textContent,/mudaram/);
 assert.equal(a.run('JSON.stringify(E.rendimentos)'),antes);
});

test('poupança não conclui uma taxa sem gastos pessoais nem para uma empresa ou intervalo parcial',()=>{
 const a=app();
 assert.equal(a.run("calcularGanhos({empresas:['Alfa']}).taxa"),null);
 assert.equal(a.run("calcularGanhos({de:'2025-03-02'}).taxa"),null);
 assert.equal(a.run("E.gastos.shift();calcularGanhos().taxa"),null);
 a.run("E.rendimentos=[];E.rendHist={};E.reservas=[];tela()");
 assert.equal(a.document.querySelector('.rg-k1 .rg-valor').textContent,'—');
 assert.equal(a.document.querySelector('.rg-k3 .rg-valor').textContent,'—');
 assert.ok(a.document.querySelector('.rg-vazio'));
});

test('início e saldo de caixa desconsideram bens, repasses, previsões, patrimônio e entradas ambíguas',()=>{
 const a=setup();
 a.run(`const mm=mesAtual();E.rendimentos=[
   {natureza:'recorrente',valor:110},{natureza:'extraordinario',valor:10},
   {natureza:'permuta',valor:50},{natureza:'repasse',valor:200},{valor:80},
   {natureza:'recorrente',valor:100,situacao:'Previsto'}
 ].map((x,i)=>({...x,data:mm+'-01',id:'r'+i}));
 E.gastos=[{mes:mm,classe:'Casa',valor:40},{mes:mm,classe:'Obra',valor:300},{mes:mm,valor:500,aviaoTipo:'aportes'}];
 atual='inicio';tela()`);
 assert.equal(a.document.querySelector('[data-kpi=rendimentos] .val').textContent,a.run('brl(120)'));
 assert.match(a.document.querySelector('[data-kpi=rendimentos]').textContent,/170,00 combinados.*Parcial/);
 assert.ok([...a.document.querySelectorAll('[data-bid=ini-dash] svg rect title')].at(-1).textContent.endsWith(a.run('brl(80)')));
});

test('cadastros antigos com grafias diferentes aparecem em um filtro sem regravar o extrato',()=>{
 const a=app();
 a.run(`E.rendimentos[0].instituicao='BTG Pactual';E.rendimentos[0].tipo='Pró-Labore';
 E.rendimentos[2].instituicao='bt';
 Object.assign(RendimentosUI.estado(),{aba:'lancamentos',tipo:'Pró-labore',instituicao:'BTG'});tela()`);
 assert.ok(a.document.querySelector('[data-ra-lanc=a]'));
 assert.equal(a.run('RendimentosUI.exportData().find(x=>x[0]==="Em dinheiro")[1]'),120);
 assert.equal(a.run('E.rendimentos[0].tipo'),'Pró-Labore');
 assert.notEqual([...a.document.querySelectorAll('.rg-filtros option')].some(o=>o.value==='bt'),true);
 a.run("Object.assign(RendimentosUI.estado(),{tipo:'',instituicao:'Não informada'});tela()");
 assert.ok(a.document.querySelector('[data-ra-lanc=c]'));
});

test('detalhe do saldo e exportação dos gráficos usam os mesmos valores dos cards',()=>{
 const a=app();
 a.document.querySelector('.rg-calculo').onclick();
 const modal=a.document.querySelector('.modal');
 assert.match(modal.textContent,/Gastos pessoais lançados.*40,00/);
 assert.match(modal.textContent,/Resultado parcial/);
 const exportacao=a.run('RendimentosUI.exportData()');
 assert.equal(exportacao.find(x=>x[0]==='Poupança (%)')[1],75);
 assert.equal(exportacao.find(x=>x[0]==='Recebíveis atuais')[1],20);
 assert.equal(exportacao.find(x=>x[0]==='Total classificado')[1],240);
});

test('guardar metas não deixa alterações locais se a gravação falhar',()=>{
 const a=app();
 a.run("guardarEstadoLocal=()=>{throw Error('Sem espaço')}");
 const antes=a.run('JSON.stringify(E)');
 a.document.querySelector('.rg-editar').onclick();
 const f=a.document.querySelector('.ff-form');
 f.querySelector('[name=mensal]').value='280,00';
 f.onsubmit({preventDefault(){}});
 assert.equal(a.run('JSON.stringify(E)'),antes);
 assert.match(f.querySelector('.ff-error').textContent,/Sem espaço/);
});
