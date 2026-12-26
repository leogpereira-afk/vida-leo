import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {placasFixture} from './helpers/placas-fixture.mjs';
import '../publico/placas/modelo.js';
import '../publico/placas/desempenho.js';

const {PDModelo:M,PDDesempenho:{calcular,render}}=globalThis;
const {modelos,kits}=placasFixture(M);
const produtos=[...modelos,...kits];
const agora=Date.parse('2026-12-17T18:15:00Z');
function pedido(id,etapa,linhas,origem='Instagram',criado=agora) {
  return {id,ref:id,etapa,origem,criado,retorno:'',total:etapa==='Consulta'?null:10950,
    linhas:linhas.map(([sku,qtd])=>({sku,qtd}))};
}
function fixture(){
  return [
    pedido('a','Pagamento conferido',[['PDP04-15',2],['PDP04-30',5],['PDP05-15',3],['PDE01-30',1]]),
    pedido('b','Entregue',[['PDE01-30',8]],'WhatsApp'),
    pedido('c','Consulta',[['PDP04-15',10],['PDP04-40',1]]),
    pedido('d','Aguardando pagamento',[['PDP05-30',4]],'WhatsApp'),
    pedido('e','Cancelado',[['PDDO02-40',200]])
  ];
}
function dados(pedidos){return M.validar({...M.inicial(),pedidos})}
function resumo(op={},pedidos=fixture()){return calcular(dados(pedidos),produtos,M,{agora,...op})}

test('Mais vendidos separa pagamentos, consultas e cancelados sem modificar pedidos nem ratear receitas',()=>{
  const d=dados(fixture()),antes=JSON.stringify(d);
  const {totais,ranking,etapas}=calcular(d,produtos,M);
  assert.deepEqual(totais,{vendidas:19,pagos:2,abertas:2,pendentes:15,registros:4,conversao:0.5,
    placasPagas:19,placasAbertas:15});
  assert.deepEqual(ranking.map(x=>[x.id,x.vendidas,x.pagos]),[['PDE01',9,2],['PDP04',7,1],['PDP05',3,1]]);
  assert.equal(ranking[1].abertas,1);
  assert.equal(ranking[1].pendentes,11);
  assert.equal(ranking[1].conversao,0.5);
  assert.equal(Object.hasOwn(etapas,'Cancelado'),false);
  assert.equal(Object.values(etapas).reduce((a,b)=>a+b),4);
  assert.equal(etapas['Pagamento conferido'],1);
  assert.equal(etapas.Entregue,1);
  assert.equal(etapas['Aguardando pagamento'],1);
  assert.equal(etapas.Consulta,1);
  assert.equal(JSON.stringify(d),antes);
  const novo=dados(fixture());
  novo.pedidos[0].total*=2;
  assert.deepEqual(calcular(novo,produtos,M),{totais,ranking,etapas});
});

test('um pedido com várias linhas conta uma vez por tamanho, categoria e origem e soma todas as unidades',()=>{
  const tabela=grupo=>resumo({grupo}).ranking.map(x=>[x.id,x.vendidas,x.pagos,x.abertas,x.pendentes]);
  assert.deepEqual(tabela('tamanho'),[['30 × 30 cm',14,2,1,4],['15 × 15 cm',5,1,1,10]]);
  assert.deepEqual(tabela('categoria'),[['Pisos e Revestimentos',10,1,2,15],['Enxoval',9,2,0,0]]);
  assert.deepEqual(tabela('origem'),[['Instagram',11,1,1,11],['WhatsApp',8,1,1,4]]);
  assert.deepEqual(tabela('sku'),[
    ['PDE01-30',9,2,0,0],['PDP04-30',5,1,0,0],['PDP05-15',3,1,0,0],['PDP04-15',2,1,1,10]
  ]);
});

test('kits, avulsas e modelos compartilhados contam uma vez por pedido e preservam as medidas',()=>{
  const d=dados([
    pedido('a','Produção',[['KIT01-15',2],['KIT02-30',1],['PDP04-15',4]]),
    pedido('b','Entregue',[['PDP04-30',1]]),
    pedido('c','Consulta',[['KIT02-40',2],['PDE01-40',1]]),
    pedido('d','Cancelado',[['KIT01-40',20]])
  ]);
  const comercial=calcular(d,produtos,M);
  assert.equal(comercial.totais.vendidas,8);
  assert.equal(comercial.totais.pendentes,3);
  assert.equal(comercial.totais.placasPagas,12);
  assert.equal(comercial.totais.placasAbertas,7);
  assert.equal(comercial.totais.registros,3);
  assert.deepEqual(comercial.ranking.map(r=>[r.id,r.vendidas]),[['PDP04',5],['KIT01',2],['KIT02',1]]);
  const fisico=calcular(d,produtos,M,{grupo:'placas'});
  assert.deepEqual(fisico.totais,comercial.totais);
  assert.deepEqual(fisico.ranking.map(x=>[x.id,x.vendidas,x.pagos]),[
    ['PDP04',8,2],['PDP05',2,1],['PDE01',1,1],['PDP09',1,1]
  ]);
  assert.equal(fisico.ranking.reduce((n,x)=>n+x.vendidas,0),fisico.totais.placasPagas);
  assert.deepEqual(fisico.ranking[0].medidas.vendidas,{15:6,30:2});
  assert.equal(fisico.ranking[0].conversao,2/3);
  const abertas=calcular(d,produtos,M,{grupo:'placas',ordem:'pendentes'});
  assert.deepEqual(abertas.ranking.map(x=>[x.id,x.pendentes,x.abertas]),[
    ['PDE01',3,1],['PDP04',2,1],['PDP09',2,1]
  ]);
  assert.deepEqual(abertas.ranking[0].medidas.pendentes,{40:3});
});

test('filtro de origem e ordenação distinguem demanda e vendas, inclusive produtos só consultados',()=>{
  const {totais,ranking}=resumo({origem:'WhatsApp',ordem:'abertas'});
  assert.equal(totais.registros,2);
  assert.equal(totais.vendidas,8);
  assert.equal(totais.conversao,0.5);
  assert.deepEqual(ranking.map(x=>x.id),['PDP05']);
  assert.deepEqual(resumo({grupo:'sku',ordem:'pendentes'}).ranking.map(x=>x.id),['PDP04-15','PDP05-30','PDP04-40']);
  assert.deepEqual(resumo({ordem:'pagos'}).ranking.map(x=>x.pagos),[2,1,1]);
});

test('cada etapa participa uma única vez e só entra nas vendas após a confirmação',()=>{
  const pedidos=M.etapas.map((etapa,i)=>pedido('etapa-'+i,etapa,[['PDP04-15',2]]));
  const {totais,ranking,etapas}=resumo({},pedidos);
  assert.equal(totais.abertas,3);
  assert.equal(totais.pagos,4);
  assert.equal(totais.vendidas,8);
  assert.equal(totais.conversao,4/7);
  assert.equal(ranking[0].registros,7);
  assert.ok(Object.values(etapas).every(n=>n===1));
});

test('sem dados ou só cancelados a conversão fica indisponível, com consultas sem venda é zero',()=>{
  for(const pedidos of [[],[fixture()[4]]]){
    const {totais,ranking}=resumo({},pedidos);
    assert.equal(totais.conversao,null);
    assert.equal(totais.registros,0);
    assert.deepEqual(ranking,[]);
  }
  const {totais,ranking}=resumo({},[fixture()[2]]);
  assert.equal(totais.conversao,0);
  assert.equal(totais.abertas,1);
  assert.equal(totais.vendidas,0);
  assert.deepEqual(ranking,[]);
});

test('datas de criação usam o calendário de Brasília e incluem os dois extremos do intervalo',()=>{
  const datas=['2026-11-30T23:59:00-03:00','2026-12-01T00:00:00-03:00','2026-12-11T02:59:59Z',
    '2026-12-11T03:00:00Z','2026-12-18T02:59:59Z','2026-12-18T03:00:00Z'];
  const pedidos=datas.map((dia,i)=>pedido('dia-'+i,'Produção',[['PDE01-15',2**i]],'Outro',Date.parse(dia)));
  const unidades=op=>resumo(op,pedidos).totais.vendidas;
  assert.equal(unidades({periodo:'semana'}),8+16);
  assert.equal(unidades({periodo:'mes'}),2+4+8+16);
  assert.equal(unidades({periodo:'trinta'}),1+2+4+8+16);
  assert.equal(unidades({periodo:'intervalo',de:'2026-12-10',ate:'2026-12-11'}),4+8);
  assert.equal(unidades({periodo:'intervalo',de:'2026-12-17',ate:'2026-12-17'}),16);
  assert.equal(unidades({periodo:'mes',origem:'Instagram'}),0);
  assert.throws(()=>unidades({periodo:'intervalo',de:'2026-12-11',ate:'2026-12-10'}));
});

function painel(pedidos){
  const {document,Event}=parseHTML('<html><body><main></main></body></html>');
  const main=document.querySelector('main');
  render(main,dados(pedidos),produtos,M);
  const buscar=s=>main.querySelector(s);
  function escolher(nome,valor){
    const campo=buscar('[name="'+nome+'"]');
    if(campo.localName==='select')campo.querySelector('[value="'+valor+'"]').selected=true;
    else campo.value=valor;
    campo.dispatchEvent(new Event('change',{bubbles:true}));
  }
  return {main,buscar,escolher};
}

test('DOM troca dimensões, período e canal sem expor identificador, valores ou dados do cliente',()=>{
  const pedidos=fixture();
  pedidos[0].ref='Atendimento privado';
  const {buscar,escolher}=painel(pedidos);
  const tela=()=>buscar('.pd-resultados').textContent;
  assert.match(buscar('.pd-posicoes li').textContent,/PDE01/);
  assert.doesNotMatch(tela(),/Atendimento privado|R\$|NaN|undefined/);
  escolher('grupo','placas');
  assert.match(buscar('.pd-posicoes li').textContent,/9 de 30 × 30 cm/);
  assert.match(buscar('[name=ordem]').textContent,/Placas vendidas/);
  escolher('grupo','origem');
  assert.match(buscar('.pd-posicoes li').textContent,/Instagram/);
  escolher('origem','WhatsApp');
  assert.doesNotMatch(buscar('.pd-posicoes').textContent,/Instagram/);
  escolher('ordem','abertas');
  assert.match(buscar('.pd-posicoes li').textContent,/1 consulta/);
  escolher('periodo','intervalo');
  assert.equal(buscar('.pd-intervalo').hidden,false);
  escolher('de','2026-12-17');
  escolher('ate','2026-12-16');
  assert.ok(buscar('[role=alert]'));
  escolher('ate','2026-12-17');
  assert.match(tela(),/WhatsApp/);
  escolher('origem','Nuvemshop');
  assert.match(tela(),/Nenhum registro/);
  assert.equal(buscar('.pd-posicoes'),null);
});

test('DOM vazio não exibe campeão fictício e consultas sozinhas não viram vendas',()=>{
  const vazio=painel([]);
  assert.match(vazio.buscar('.pd-resultados').textContent,/Ainda não há dados/);
  assert.match(vazio.buscar('.pd-resultados').textContent,/CRM e pedidos/);
  assert.doesNotMatch(vazio.buscar('.pd-vendas').textContent,/Registre uma consulta|Orçamentos/);
  assert.equal(vazio.buscar('.pd-vendas [data-acao="novo"]'),null);
  assert.equal(vazio.buscar('.pd-posicoes'),null);
  const consulta=painel([fixture()[2]]);
  assert.equal(consulta.buscar('.pd-posicoes'),null);
  consulta.buscar('[data-ordem=abertas]').click();
  assert.match(consulta.buscar('.pd-posicoes').textContent,/PDP04/);
  assert.match(consulta.buscar('.pd-posicoes').textContent,/0 pedidos pagos/);
});
