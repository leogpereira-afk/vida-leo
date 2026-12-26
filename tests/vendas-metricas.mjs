import test from 'node:test';
import assert from 'node:assert/strict';
import {aplicar, inicial} from '../publico/placas/crm-dominio.mjs';
import {analisar} from '../publico/placas/vendas-metricas.mjs';

const hoje = '2024-02-29';
const ver = (e, op={}) => analisar(e, {hoje,...op});
const ml = 'Mercado Livre';
function venda(e, dia, linhas, fechamento=ml) {
  const n = e.crm_oportunidades.length+1, ref = 'AT-'+n;
  e = aplicar(e, {tipo:'salvar',dados:{
    ref,entrada:'2023-12-01',origem:'Instagram Direct',canal:'WhatsApp',segmento:'Pisos',
    evento:'EV-'+n,referenciaCanal:'WA-'+n,aceita:true,pedido:'PD-'+n,fechamento,
    fase:'Conferência financeira',responsavel:'Financeiro',proximo:'Validar pagamento na origem',
    linhas:linhas.map(([sku,qtd]) => ({sku,qtd}))
  }});
  e = aplicar(e, {tipo:'financeiro',ref,versao:1,confirmar:true,dataPagamento:dia});
  for (const [sku,,dados] of linhas) {
    if (dados) e = aplicar(e,{tipo:'item',ref,versao:1,sku,dados});
  }
  return e;
}
const completa = {receita:'100,05',custos:'45',taxas:'5,05',frete:'0'};
const uma = [['PDP04-40',1,completa]];

test('Janela inclusiva em ano bissexto, comparação de mesmo tamanho e semanas vazias', () => {
  let e = inicial();
  for (const dia of ['2024-01-04','2024-01-05','2024-02-01','2024-02-02','2024-02-29','2024-03-01'])
    e = venda(e,dia,uma);
  const antes = structuredClone(e);
  const r = ver(e);
  assert.equal(r.inicio,'2024-02-02');
  assert.equal(r.fim,hoje);
  assert.equal(r.total.unidades,2);
  assert.equal(r.anterior.unidades,2);
  assert.deepEqual(r.semanas,[
    {inicio:'2024-02-02',fim:'2024-02-08',unidades:1,pedidos:1,placas:1},
    {inicio:'2024-02-09',fim:'2024-02-15',unidades:0,pedidos:0,placas:0},
    {inicio:'2024-02-16',fim:'2024-02-22',unidades:0,pedidos:0,placas:0},
    {inicio:'2024-02-23',fim:hoje,unidades:1,pedidos:1,placas:1}
  ]);
  assert.equal(ver(e,{dias:56}).total.pedidos,4);
  assert.equal(ver(e,{dias:84}).total.pedidos,5);
  assert.equal(ver(e,{dias:84}).semanas.length,12);
  assert.deepEqual(e,antes);
});

test('Kits, devoluções, canal de fechamento, segmentos do catálogo e deduplicação por pedido', () => {
  let e = venda(inicial(),hoje,[
    ['KIT01-30',3,{...completa,devolvidas:2}],
    ['KIT01-40',2,completa],
    ['PDM01-40',4,completa],
  ]);
  e = venda(e,hoje,uma,'Nuvemshop');
  const {total,ranking,semanas} = ver(e);
  assert.deepEqual(total,{id:'total',nome:'Período atual',pedidos:2,unidades:8,pagas:10,
    devolvidas:2,placas:20,receita:40020,contribuicao:20000,margem:20000/40020,pendencias:0});
  assert.equal(semanas.at(-1).pedidos,2);
  assert.equal(semanas.at(-1).placas,20);
  assert.equal(ranking[0].id,'PDM01-40');
  assert.equal(ranking[0].unidades,4);
  assert.equal(ver(e,{grupo:'canal'}).ranking[0].id,ml);
  assert.equal(ver(e,{canal:'WhatsApp'}).total.pedidos,0);
  assert.equal(ver(e,{canal:ml}).total.pedidos,1);
  assert.equal(ver(e,{canal:ml,grupo:'modelo'}).ranking.find(r => r.id==='KIT01').pedidos,1);
  assert.equal(ver(e,{grupo:'segmento'}).ranking.length,2);
  assert.equal(ver(e,{segmento:'Marmorarias e bancadas'}).total.placas,4);
  assert.equal(ver(e,{grupo:'lado'}).ranking[0].id,'40');
  assert.equal(ver(e,{tipo:'avulsa'}).total.unidades,5);
  assert.equal(ver(e,{tipo:'kit',canal:ml,lado:40,segmento:'Pisos e revestimentos'}).total.placas,10);
});

test('Sem ratear devoluções novamente e sem considerar devolução integral como novo pedido', () => {
  const e = venda(inicial(),hoje,[['KIT09-40',3,{devolvidas:3,receita:'0',custos:'2',taxas:'0',frete:'8'}]]);
  const {total,semanas} = ver(e);
  assert.equal(total.pedidos,0);
  assert.equal(total.unidades,0);
  assert.equal(total.pagas,3);
  assert.equal(total.devolvidas,3);
  assert.equal(total.placas,0);
  assert.equal(total.receita,0);
  assert.equal(total.contribuicao,-1000);
  assert.equal(total.margem,null);
  assert.equal(total.pendencias,0);
  assert.equal(semanas.at(-1).pedidos,0);
  const perda = venda(e,hoje,[['PDP04-40',1,{...completa,receita:'50,05'}]]);
  assert.equal(ver(perda).total.margem,-1000/5005);
});

test('Um campo incompleto impede total parcial daquele campo, preservando o restante', () => {
  let e = venda(inicial(),hoje,uma);
  e = venda(e,hoje,[['KIT09-40',1,{receita:'1,01'}]]);
  const r = ver(e);
  assert.equal(r.total.pendencias,1);
  assert.equal(r.total.receita,10106);
  assert.equal(r.total.contribuicao,null);
  assert.equal(r.total.margem,null);
  assert.equal(r.ranking.find(x => x.id==='PDP04-40').contribuicao,5000);
  e = venda(e,hoje,[['PDP05-40',1]]);
  assert.equal(ver(e).total.pendencias,2);
  assert.equal(ver(e).total.receita,null);
  assert.equal(ver(e).total.placas,4);
});

test('Somente itens vinculados ao pagamento validado e aos SKUs oficiais entram no realizado', () => {
  const e = venda(inicial(),hoje,uma);
  for (const extra of [{sku:'PDP04-15'},{ref:'AT-2'},{versao:2},{pedido:'PX-2'},
    {pagas:1.5},{devolvidas:2},{fechamento:'WhatsApp'},{dataPagamento:'2024-02-31'}])
    e.itens_por_pedido.push({...e.itens_por_pedido[0],...extra});
  assert.equal(ver(e).total.unidades,1);
  e.crm_oportunidades[0].pago = false;
  assert.deepEqual(ver(e),ver(inicial()));
});

function amostra(dias=['02','03','09','16','17'], sku='KIT09-40') {
  let e = inicial();
  for (const [i,dia] of dias.entries()) {
    const qtd = [1,2,1,2,1][i];
    const dados = {receita:qtd===1?'10,01':'20,02',custos:qtd===1?'5,01':'10,02',taxas:'0',frete:'0'};
    e = venda(e,'2024-02-'+dia,[[sku,qtd,dados]]);
  }
  return e;
}

test('A previsão só aparece com pelo menos cinco pedidos positivos em três semanas', () => {
  for (const e of [inicial(),amostra(['02','09','16','23']),amostra(['02','03','04','09','10'])]) {
    const r = ver(e);
    for (const p of [r.previsao,...r.ranking.map(g => g.previsao)]) {
      assert.match(p.motivo,/5 pedidos.*3 semanas/);
      for (const k of ['unidades','placas','pedidos','receita','contribuicao','min','max']) assert.equal(p[k],null);
    }
  }
});

test('Ritmo por dia da janela inteira, extremos semanais e projeção própria de cada grupo', () => {
  const e = amostra();
  const r = ver(e);
  assert.deepEqual(r.previsao,{unidades:8,placas:15,pedidos:5,receita:7508,contribuicao:3750,min:0,max:13,motivo:''});
  assert.deepEqual(r.ranking[0].previsao,r.previsao);
  assert.equal(ver(e,{horizonte:60}).previsao.placas,30);
  assert.equal(ver(e,{horizonte:90,dias:56}).previsao.unidades,11);
  const outro = venda(e,hoje,[['PDP04-40',1]],'Nuvemshop');
  const m = ver(outro,{grupo:'canal'});
  assert.equal(m.previsao.unidades,9);
  assert.equal(m.previsao.receita,null);
  assert.equal(m.previsao.contribuicao,null);
  assert.deepEqual(m.ranking.find(x => x.id===ml).previsao,r.previsao);
  assert.equal(m.ranking.find(x => x.id==='Nuvemshop').previsao.unidades,null);
});

test('Períodos inválidos, dimensões antigas e grupos inexistentes não ampliam o filtro', () => {
  for (const op of [{dias:7},{hoje:'2024-02-30'},{grupo:'origem'},{tipo:'outro'},{lado:15},{horizonte:120}])
    assert.throws(() => ver(inicial(),op),/filtros/);
});
