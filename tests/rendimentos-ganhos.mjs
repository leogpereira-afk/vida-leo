import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({Date});
function carregar(nome){
  vm.runInContext(readFileSync(new URL('../publico/'+nome,import.meta.url),'utf8'),ctx);
}
carregar('rendimentos-modelo.js');
carregar('rendimentos-dashboards-modelo.js');
const M=vm.runInContext('RendimentosModelo',ctx);
const D=vm.runInContext('RendimentosDashboardsModelo',ctx);
const hoje='2026-06-18';
const item=(valor,extra={})=>({data:'2026-06-10',empresa:'Alfa',valor,...extra});

test('natureza explícita prevalece, incluindo sobre o tipo ou a empresa do legado',()=>{
  for(const n of ['recorrente','extraordinario','permuta','repasse']){
    const x={natureza:n,empresa:'Aplicação',tipo:'Permuta'};
    assert.equal(M.natureza(x),n);
    assert.equal(M.forma(x),['recorrente','extraordinario'].includes(n)?'dinheiro':n);
  }
  assert.equal(M.natureza({natureza:'inexistente',tipo:'Pró-labore'}),'pendente');
});

test('classificação de leitura aceita grafias antigas e deixa ambiguidades a classificar',()=>{
  const casos={
    recorrente:['Pró-Labore','pro labore','Aluguel','Rendimento de aplicação','Dividendos recorrentes','Investimento',' INVESTIMENTOS '],
    extraordinario:['Lucro de imóvel','Dividendos pontuais','Venda de bem','Bônus em dinheiro'],
    permuta:['Permuta','(Permuta) Material','Material ( Permuta )','Recebimento em bens'],
    repasse:['Reembolso','Devolução','Repasse','Transferência','Transferência entre contas próprias'],
    pendente:['','Dividendos','Lucro','Ajuste de fechamento','Casa Amaral','Carro','Btg PF','Lote','Sem permuta'],
  };
  for(const [n,tipos] of Object.entries(casos))for(const tipo of tipos){
    assert.equal(M.natureza({tipo,empresa:'Alfa'}),n,tipo);
  }
  assert.equal(M.natureza({empresa:'Aluguéis'}),'recorrente');
  assert.equal(M.natureza({empresa:'Aplicação',tipo:'BTG PF'}),'recorrente');
  assert.equal(M.natureza({empresa:'Aplicação',tipo:'Reembolso'}),'repasse');
  assert.equal(M.natureza({empresa:'Aplicação',forma:'permuta'}),'permuta');
  assert.equal(M.natureza({obs:'Materiais (permuta)'}),'permuta');
  for(const empresa of ['Impresilk','Fortemais','Domo','Aplicação simulada']){
    assert.equal(M.natureza({empresa,obs:'venda sem permuta'}),'pendente');
  }
});

test('centavos, ajustes e lançamentos sem natureza preservam a composição, sem previsões nem mutação',()=>{
  const registros=[
    item(0.1,{tipo:'Investimento'}),item('0.20',{tipo:'Pró-labore'}),
    item(10,{natureza:'extraordinario'}),item(-1.01,{natureza:'extraordinario'}),
    item(250.54,{tipo:'Permuta'}),item(100,{tipo:'Repasse'}),item(11),item(0),
    item(99,{data:'2026-06-19',tipo:'Aluguel'}),item(80,{situacao:'Previsto'}),
    item(42,{data:'2026-02-30'}),item(''),item(false),null
  ];
  const antes=structuredClone(registros);
  assert.deepEqual({...M.resumoGanhos(registros,hoje)},{
    recorrente:0.3,extraordinario:8.99,dinheiro:9.29,permuta:250.54,repasse:100,
    pendente:11,total:259.83,nPendentes:2,nPrevistos:2
  });
  assert.deepEqual(registros,antes);
});

test('filtros combináveis e gráficos excluem repasses sem apagá-los nem ressuscitar histórico',()=>{
  const rendimentos=[
    item(50,{id:'r',tipo:'Aluguel',instituicao:'Banco A'}),
    item(10,{id:'e',natureza:'extraordinario',instituicao:'Banco A'}),
    item(15,{id:'p',tipo:'Permuta',instituicao:'Banco B'}),
    item(500,{id:'t',natureza:'repasse',instituicao:'Banco B'}),
    item(700,{id:'f',tipo:'Aluguel',instituicao:'Banco A',data:'2026-06-21'})
  ];
  const hist={anos:[2026],totalAno:[900]};
  const d=M.construir(rendimentos,hist,hoje);
  assert.equal(d.recorte().length,5);
  const filtro={anos:[2026],meses:[6],empresas:['Alfa'],instituicao:'Banco A',natureza:'recorrente',forma:'dinheiro',situacao:'Realizados'};
  assert.deepEqual(Array.from(d.recorte(filtro),x=>x.id),['r']);
  assert.equal(d.recorte({...filtro,forma:'permuta'}).length,0);
  assert.equal(d.recorte({natureza:'repasse'})[0].id,'t');
  assert.equal(d.analisar().total,75);
  assert.equal(d.analisar().media,75);
  assert.equal(d.analisar().conciliacao[0].atual,75);
  const a=D.criar(rendimentos,hist,hoje);
  assert.equal(a.diarios(2026,6).at(-1).valor,75);
  assert.equal(a.grupos('instituicao').find(x=>x.nome==='Banco B').valor,15);
  assert.deepEqual(Array.from(a.registrosDo(a.anual()[0]),x=>x.id),['r','e','p']);
  assert.equal(D.criar(rendimentos,hist,hoje,{forma:'dinheiro'}).analise.total,60);
  assert.equal(D.criar(rendimentos,hist,hoje,{natureza:'permuta'}).analise.total,15);
  assert.equal(M.construir([rendimentos[3]],hist,hoje).celula(2026).valor,null);
});

test('gastos pessoais usam competência, estorno e compras da fatura uma única vez',()=>{
  const mes='2026-06',gasto=(valor,extra={})=>({mes,valor,...extra});
  const estado={
    gastos:[
      gasto(11.1,{id:'c',data:'2026-05-31',idImportacaoFatura:'f',importacaoFatura:{banco:'A'}}),
      gasto(0.2),gasto(-1.01,{natureza:'Estorno'}),
      gasto(7,{aviaoTipo:'mensalidades'}),gasto(3,{holdingImovelId:'i',holdingDespesaId:'cond'}),
      gasto(100,{mes:'2026-05'}),gasto(100,{id:'oculto'}),gasto(100,{kind:'fatura'}),
      gasto(100,{classe:'Pagamento de fatura'}),gasto(100,{escopoGasto:'obra'}),gasto(100,{projetoObra:'P'}),
      gasto(100,{empresaId:'pj'}),gasto(100,{empresa:'Alfa'}),gasto(100,{detalheGastos:{owner:'empresa:pj'}}),
      gasto(100,{natureza:'Despesa empresarial'}),gasto(100,{aviaoTipo:'aportes'}),
      gasto(100,{holdingParcelaId:'p'}),gasto(100,{holdingPagamentoId:'r'}),
      gasto(100,{holdingImovelId:'i',holdingDespesaId:'inv'}),gasto(100,{classe:'Aquisição de imóvel'})
    ],
    holdingImoveis:[{id:'i',despesas:[{id:'cond',tipo:'condominio'},{id:'inv',tipo:'investimento'}]}],
    gastosPainel:{idsForaGastosPessoais:['oculto'],movimentos:[{kind:'fatura',amount:1110},{kind:'compra',amount:1110}]}
  };
  const antes=structuredClone(estado);
  assert.equal(M.gastosPessoais(estado,mes),20.29);
  carregar('gastos-conta.js');
  assert.equal(M.gastosPessoais(estado,mes),20.29);
  assert.deepEqual(estado,antes);
});

test('cópia mensal mantém classificação e IRPF sem transportar o crédito nem o valor',()=>{
  const fonte=item(42,{id:'a',data:'2026-01-31',natureza:'recorrente',forma:'dinheiro',irpf:'isento',
    movimentoId:'credito',conciliacao:{id:'credito'},situacao:'Recebido'});
  const {registro}=M.prepararCopia([fonte],'2026-01').itens[0];
  assert.equal(registro.data,'2026-02-28');
  for(const k of ['natureza','forma','irpf'])assert.equal(registro[k],fonte[k]);
  for(const k of ['valor','movimentoId','conciliacao','situacao'])assert.equal(k in registro,false);
});

test('gasto dividido considera só a parcela pessoal e ignora divisões desatualizadas',()=>{
  const mes='2026-06';
  const detalheGastos={parts:[{cat:'Mercado',amount:4825},{cat:'Custo da obra',amount:1500}]};
  const estado={gastos:[
    {mes,classe:'Mercado',valor:63.25,detalheGastos},
    {mes,classe:'Mercado',valor:22.15,detalheGastos},
  ]};
  assert.equal(M.gastosPessoais(estado,mes),70.4);
});
