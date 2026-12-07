import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';
test('dashboard reconcilia centavos, separa aquisição, cancelados e datas de pagamento',()=>{
 const {run}=setup();
 run(`E.aviao.aportes=[{valor:99999}];E.aviao.mensalidades=[{minhaCota:100.10,status:'Pago',competencia:'2025-12-01',pagoEm:'2026-01-05'},{minhaCota:40,status:'A Vencer',vencimento:'2027-01-01'}];E.aviao.despesas=[{natureza:'avulso',minhaCota:20.20,valorTotal:200,status:'Pago',pagoEm:'2026-01-06'},{minhaCota:30,status:'Pago',data:'2026-02-01'},{minhaCota:500,status:'Cancelado',pagoEm:'2026-01-06'}]`);
 assert.equal(run("gastosDashboardAviao(E.aviao).pago"),150.30);
 assert.equal(run("gastosDashboardAviao(E.aviao,'2026').pago"),120.30);
 assert.equal(run("gastosDashboardAviao(E.aviao,'2026').meses[0].valor"),120.30);
 assert.equal(run("gastosDashboardAviao(E.aviao).semData"),1);
 assert.equal(run("gastosDashboardAviao(E.aviao).total"),190.30);
 assert.equal(run("resumoPlanilhaAviao(E.aviao).minhaParte"),30);
});
test('custos têm cadastro e aparecem na lista unificada, com data obrigatória quando pagos',async()=>{
 const {run,document}=setup();run("modalRegistroAviao('despesas',null,'avulso')");
 assert.ok(document.querySelector('input[data-k=fornecedor]'));
 assert.equal(document.querySelector('[data-k=viagemId]'),null);
 const preencher=(k,v)=>{const i=document.querySelector(`[data-k=${k}]`);if(i.tagName==='SELECT'){i.querySelector(`[value="${v}"]`).selected=true}else i.value=v;i.gravarEntrada?.()};
 preencher('descricao','Equipamento de exemplo');preencher('minhaCota','25,50');preencher('status','Pago');
 const salvar=()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Salvar registro').click();salvar();
 assert.equal(run('E.aviao.despesas.length'),0);
 preencher('pagoEm','2026-01-08');salvar();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(run('E.aviao.despesas[0].natureza'),'avulso');
 assert.equal(run('E.aviao.despesas[0].valorTotal'),null);
 assert.equal(run('E.aviao.despesas[0].minhaCota'),25.50);
 run("filtro.aviaoCustosMes='';vPlanilhaAviao(document.getElementById('main'))");
 assert.match(document.getElementById('main').textContent,/Equipamento de exemplo/);
 run("document.getElementById('main').replaceChildren();filtro.aviaoPlanilha='avulsos';vPlanilhaAviao(document.getElementById('main'))");
 assert.match(document.getElementById('main').textContent,/Equipamento de exemplo/);
});
test('dashboard vazio renderiza, preserva os dados e permite abrir um lançamento',()=>{
 const {run,document}=setup();run("vDashboardAviao(document.getElementById('main'))");assert.match(document.getElementById('main').textContent,/Nenhum pagamento/);
 run("E.aviao.despesas=[{id:'t',natureza:'avulso',data:'2026-01-01',pagoEm:'2026-01-02',descricao:'Exemplo',minhaCota:10,status:'Pago'}];document.getElementById('main').replaceChildren();vDashboardAviao(document.getElementById('main'))");
 document.querySelector('.av-pagos-destaque button').click();
 assert.match(document.querySelector('.av-extrato').textContent,/Exemplo/);
 document.querySelector('.av-extrato button').click();assert.match(document.querySelector('[role=dialog]').textContent,/Editar custo da aeronave/);
 assert.equal(run('E.aviao.despesas.length'),1);
});

test('total desembolsado soma aquisição e pagamentos de todo o histórico, mesmo com filtro anual',()=>{
 const {run,document}=setup();
 run("E.aviao.aportes=[{valor:1000.10},{valor:2000.20}];E.aviao.valorCotaAtual=9000;E.aviao.mensalidades=[{minhaCota:100.10,status:'Pago',pagoEm:'2025-01-05'},{minhaCota:800,status:'A Vencer',vencimento:'2026-01-05'}];E.aviao.despesas=[{minhaCota:20.20,status:'Pago',pagoEm:'2026-01-06'},{minhaCota:500,status:'Cancelado'},{minhaCota:900,status:'Pendente'}]");
 assert.equal(run("gastosDashboardAviao(E.aviao,'2026').pago"),20.20);
 assert.equal(run("gastosDashboardAviao(E.aviao,'2026').desembolsado"),3120.60);
 run("filtro.aviaoGastosAno='2026';vDashboardAviao(document.getElementById('main'))");
 const final=document.querySelector('.aviao-dashboard').lastElementChild;
 assert.match(final.textContent,/Total desembolsado na aeronave/);
 assert.match(final.textContent,/3\.120,60/);
 assert.match(final.textContent,/independentemente do filtro/);
});

test('diferença estimada desconta todos os desembolsos, permite negativo e distingue valor ausente de zero',()=>{
 const {run,document}=setup();
 run("E.aviao.aportes=[{valor:1000.10}];E.aviao.mensalidades=[{minhaCota:100.20,status:'Pago'},{minhaCota:800,status:'A Vencer'}];E.aviao.valorCotaAtual=1500.50");
 assert.equal(run('gastosDashboardAviao(E.aviao).diferencaAtual'),400.20);
 run('E.aviao.valorCotaAtual=1000');assert.equal(run('gastosDashboardAviao(E.aviao).diferencaAtual'),-100.30);
 run('E.aviao.valorCotaAtual=null');assert.equal(run('gastosDashboardAviao(E.aviao).diferencaAtual'),null);
 run('E.aviao.valorCotaAtual=0');assert.equal(run('gastosDashboardAviao(E.aviao).diferencaAtual'),-1100.30);
 run("filtro.aviaoAba='visao';vAviao(document.getElementById('main'))");
 assert.match(document.getElementById('main').textContent,/Diferença estimada sobre o total desembolsado/);
 assert.match(document.getElementById('main').textContent,/Não é lucro realizado/);
});

test('participação abate os custos pagos do ganho estimado sobre as duas bases',()=>{
 const {run,document}=setup();
 run("E.aviao.aportes=[{valor:1000.10}];E.aviao.valorCotaAtual=1600.30;E.aviao.valorReferencia=1100.20;E.aviao.mensalidades=[{minhaCota:100.20,status:'Pago',pagoEm:'2025-02-01'},{minhaCota:800,status:'A Vencer'}];E.aviao.despesas=[{minhaCota:20.05,status:'Pago',natureza:'avulso'},{minhaCota:500,status:'Cancelado'}];E.gastos=[{valor:100.20,aviaoTipo:'mensalidades'}];filtro.aviaoGastosAno='2030'");
 const render=()=>{
   run("document.getElementById('main').replaceChildren();vParticipacaoAviao(document.getElementById('main'))");
   return new Map([...document.querySelectorAll('[data-bid="av-valores"] dl div')]
     .map(item=>[item.querySelector('dt').textContent,item.querySelector('dd').textContent]));
 };
 let valores=render();
 assert.match(valores.get('Custos pagos acumulados · minha parte'),/120,25/);
 assert.match(valores.get('Total desembolsado'),/1\.120,35/);
 assert.match(valores.get('Resultado líquido estimado sobre aporte'),/479,95/);
 assert.match(valores.get('Resultado líquido estimado sobre referência'),/379,85/);
 run("E.aviao.mensalidades[1].status='Pago'");
 valores=render();
 assert.match(valores.get('Custos pagos acumulados · minha parte'),/920,25/);
 assert.match(valores.get('Resultado líquido estimado sobre aporte'),/-.*320,05/);
 assert.match(valores.get('Resultado líquido estimado sobre referência'),/-.*420,15/);
});

test('percentual usa desembolso histórico e não divide por base zero',()=>{
 const {run,document}=setup();
 run("E.aviao.aportes=[{valor:800}];E.aviao.despesas=[{minhaCota:200,status:'Pago'},{minhaCota:900,status:'Pendente'}];E.aviao.valorCotaAtual=1250");
 assert.equal(run('gastosDashboardAviao(E.aviao).percentualDiferenca'),25);
 run("filtro.aviaoAba='visao';vAviao(document.getElementById('main'))");
 assert.match(document.getElementById('main').textContent,/25,00% sobre o total desembolsado/);
 run('E.aviao.valorCotaAtual=500');assert.equal(run('gastosDashboardAviao(E.aviao).percentualDiferenca'),-50);
 run('E.aviao.valorCotaAtual=null');assert.equal(run('gastosDashboardAviao(E.aviao).percentualDiferenca'),null);
 run('E.aviao.valorCotaAtual=100;E.aviao.aportes=[];E.aviao.despesas=[]');assert.equal(run('gastosDashboardAviao(E.aviao).percentualDiferenca'),null);
});

test('meses começam no primeiro pagamento e os detalhes anuais respeitam a data paga',()=>{
 const {run,document}=setup();
 run(`E.aviao.mensalidades=[];E.aviao.despesas=[
 {descricao:'Anterior',data:'2024-10-05',pagoEm:'2025-01-02',minhaCota:10,status:'Pago'},
 {descricao:'Atual',data:'2025-12-05',pagoEm:'2026-02-02',minhaCota:12.34,status:'Pago'},
 {descricao:'Futuro',data:'2027-02-02',minhaCota:999,status:'Pendente'}];
 filtro.aviaoGastosAno='2026';vDashboardAviao(document.getElementById('main'))`);
 const painel=document.querySelector('.aviao-dashboard');
 assert.match(painel.textContent,/Primeiro pagamento registrado em janeiro de 2025/);
 const mes=[...painel.querySelectorAll('button')].find(b=>b.textContent.includes('fevereiro de 2026'));
 assert.match(mes.textContent,/12,34/);mes.click();
 const detalhe=document.querySelector('.av-extrato');
 assert.match(detalhe.textContent,/Atual/);assert.doesNotMatch(detalhe.textContent,/Anterior|Futuro/);
});

test('mês selecionado concilia extrato e categorias e conserva os meses sem pagamento entre registros',()=>{
  const {run,document}=setup();
  run(`E.aviao.despesas=[
    {id:'p1',descricao:'Seguro de exemplo',categoria:'Seguro',minhaCota:73.19,pagoEm:'2026-02-03',status:'Pago'},
    {id:'p2',descricao:'Combustível de exemplo',categoria:'Combustível',minhaCota:15.48,pagoEm:'2026-04-02',status:'Pago'},
    {id:'p3',descricao:'Outro abastecimento',categoria:'Combustível',minhaCota:10.22,pagoEm:'2026-04-03',status:'Pago'},
    {id:'a',descricao:'Parcela em aberto',minhaCota:58,status:'Pendente',data:'2026-04-03'}];
    filtro.aviaoGastosAno='2026';filtro.aviaoGastosMes='2026-04';vDashboardAviao(document.getElementById('main'))`);
  const chart=[...document.querySelectorAll('.av-fin-coluna')];
  assert.equal(chart.length,3);
  assert.match(chart[1].getAttribute('aria-label'),/março de 2026.*0 pagamentos/);
  const resumo=document.querySelector('.av-fin-saldos button').textContent;
  assert.match(resumo,/abril de 2026.*25,70.*2 pagamentos/);
  assert.match(document.querySelector('.av-fin-ranking').textContent,/Combustível.*25,70/);
  const linhas=[...document.querySelectorAll('.av-fin-lista .av-fin-movimento b')].map(x=>x.textContent);
  assert.deepEqual(linhas,['Outro abastecimento','Combustível de exemplo']);
  chart[1].click();assert.match(document.querySelector('[role=dialog]').textContent,/Nenhum lançamento/);
  run("filtro.aviaoGastosMes='2026-03';document.getElementById('main').replaceChildren();vDashboardAviao(document.getElementById('main'))");
  const seletor=document.querySelector('[aria-label="Mês dos pagamentos"]');
  assert.ok(seletor.querySelector('[value="2026-03"]').selected);
  assert.ok(seletor.querySelector('[value="2026-04"]'));
  assert.match(document.querySelector('.av-fin-saldos button').textContent,/março de 2026.*0,00/);
  assert.match(document.querySelector('.av-fin-lista').textContent,/Nenhum pagamento/);
});

test('fila prioriza vencimentos em aberto e busca inclusive fornecedor sem acentos',()=>{
  const {run,document}=setup();
  run(`E.aviao.despesas=[
    {id:'p1',descricao:'Custo pago',minhaCota:11,data:'2026-03-01',pagoEm:'2026-03-05',status:'Pago'},
    {id:'a1',descricao:'Custo agendado',fornecedor:'Oficina São João',minhaCota:24,data:'2026-09-02',status:'Pendente'},
    {id:'a2',descricao:'Custo anterior',minhaCota:27,data:'2026-06-02',status:'Pendente'}];
    vPlanilhaAviao(document.getElementById('main'))`);
  const rows=[...document.querySelectorAll('.av-fin-livro tbody tr')];
  assert.match(rows[0].textContent,/Custo anterior/);
  assert.equal(rows[0].querySelector('.aviao-apagar-custo').closest('details').hasAttribute('open'),false);
  const search=document.querySelector('.av-fin-busca input');
  search.value='sao joao';search.oninput();
  assert.deepEqual(rows.map(row=>!row.hidden),[false,true,false]);
  assert.equal(document.querySelector('.av-fin-busca [role=status]').textContent,'1 lançamento');
  assert.match(document.querySelector('.av-fin-saldos').textContent,/62,00/);
  search.value='Nenhuma oficina';search.oninput();
  assert.equal(document.querySelector('.av-fin-livro > .av-fin-vazio').hidden,false);
});

test('histórico completo conserva pagamentos sem data e distingue o mesmo mês em anos diferentes',()=>{
  const {run,document}=setup();
  run(`E.aviao.despesas=[
    {id:'p1',descricao:'Anterior',minhaCota:32,pagoEm:'2024-01-08',status:'Pago'},
    {id:'p2',descricao:'Mais recente',minhaCota:43,pagoEm:'2026-01-08',status:'Pago'},
    {id:'p3',descricao:'Antigo sem data',minhaCota:18,status:'Pago'}];
    filtro.aviaoGastosAno='';vDashboardAviao(document.getElementById('main'))`);
  const opcoes=document.querySelector('[aria-label="Mês dos pagamentos"]');
  assert.equal(opcoes.querySelector('[value="2024-01"]').textContent,'janeiro de 2024');
  assert.equal(opcoes.querySelector('[value="2026-01"]').textContent,'janeiro de 2026');
  assert.match(document.querySelector('.av-fin-saldos button').textContent,/93,00.*3 pagamentos/);
  assert.match(document.querySelector('.av-fin-lista').textContent,/Antigo sem data.*Sem data/);
  assert.deepEqual([...document.querySelectorAll('.av-fin-coluna b')].map(x=>x.textContent),['2024','2025','2026']);
});
