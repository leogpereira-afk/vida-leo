import test from 'node:test';
import assert from 'node:assert/strict';
import {faturaItau,lerFaturaItau} from '../publico/gastos/itau-fatura.mjs';

function pagina(){return {width:595,items:[]};}
function linha(p,x,y,campos){
  for(const [offset,s] of campos)p.items.push({x:x+offset,y,s});
}
function identificador(p,x,y,s){linha(p,x,y,[[0,s]]);}
function saldo(p,x,y,nome,valor){linha(p,x,y,[[0,nome],[170,valor]]);}
function compra(p,x,y,data,desc,valor){linha(p,x,y,[[0,data],[27,desc],[170,valor]]);}

function exemplo(){
  const capa=pagina(),detalhe=pagina(),fim=pagina();
  identificador(capa,50,780,'Banco Itaú S.A.');
  identificador(capa,450,765,'Resumo da fatura em R$');
  identificador(capa,220,730,'Vencimento: 08/01/2030');
  identificador(capa,220,715,'Emissão: 29/12/2029');
  saldo(capa,365,730,'Total da fatura anterior','20,00');
  saldo(capa,365,715,'Pagamento efetuado em 08/12/2029','- 20,00');
  saldo(capa,365,700,'Saldo financiado','0,00');
  saldo(capa,365,685,'Lançamentos atuais','28,67');
  saldo(capa,365,670,'Total desta fatura','28,67');
  identificador(detalhe,149,700,'Lançamentos: compras e saques');
  identificador(detalhe,149,690,'Cartão exemplo (final 1234)');
  compra(detalhe,149,675,'23/11','Loja Modelo02/04','15,00');
  identificador(detalhe,176,665,'VESTUÁRIO .CIDADE');
  saldo(detalhe,149,620,'Lançamentos no cartão (final 1234)','15,00');
  identificador(detalhe,365,700,'Lançamentos: compras e saques');
  identificador(detalhe,365,690,'Outro cartão(final 5678)');
  compra(detalhe,365,675,'22/12','Loja Modelo','6,50');
  compra(detalhe,365,660,'23/12','Cupom de compra','- 1,50');
  saldo(detalhe,365,645,'Lançamentos no cartão (final 5678)','5,00');
  identificador(detalhe,365,630,'Lançamentos internacionais');
  identificador(detalhe,365,618,'Cartão exemplo (final 1234)');
  compra(detalhe,365,600,'25/12','Loja exterior','8,40');
  linha(detalhe,365,590,[[27,'CIDADE'],[100,'2,00'],[134,'USD'],[155,'2,00']]);
  identificador(detalhe,392,575,'Dólar de Conversão R$ 4,20');
  saldo(detalhe,365,540,'Total transações inter. em R$','8,40');
  saldo(detalhe,365,530,'Repasse de IOF em R$','0,27');
  saldo(detalhe,365,520,'Total lançamentos inter. em R$','8,67');
  identificador(fim,149,700,'Lançamentos: produtos e serviços');
  compra(fim,149,680,'12/12','ANUIDADE01/12','3,20');
  linha(fim,149,670,[[27,'Titular'],[51,'1234']]);
  compra(fim,149,660,'21/12','ESTORNO DE ANUIDADE','- 3,20');
  linha(fim,149,650,[[27,'Titular'],[51,'1234']]);
  saldo(fim,149,640,'Lançamentos produtos e serviços','0,00');
  saldo(fim,149,625,'Total dos lançamentos atuais','28,67');
  identificador(fim,365,700,'Compras parceladas - próximas faturas');
  compra(fim,365,685,'23/11','Loja Modelo03/04','15,00');
  return [capa,detalhe,fim];
}

test('reconhece a capa e confere compras, créditos, IOF e tarifas em centavos',()=>{
  const pdf=exemplo(),{statement:s,rows}=lerFaturaItau(pdf);
  assert.equal(s.month,'2030-01');
  assert.equal(s.total,2867);
  assert.equal(s.priorPayment,-2000);
  assert.equal(s.purchases,3337);
  assert.equal(s.credits,-470);
  assert.equal(rows.length,7);
  assert.equal(rows.reduce((n,r)=>n+r.amount,0),s.current);
  assert.ok(rows.every(r=>r.statementType==='itau-card'&&r.date==='2030-01-08'));
  assert.deepEqual(rows.map(r=>r.cardLast4),['1234','5678','5678','1234','1234','1234','1234']);
  assert.deepEqual([rows[0].desc,rows[0].installment,rows[0].purchaseDate,rows[0].cardCategory],['Loja Modelo','02/04','2029-11-23','VESTUÁRIO']);
  assert.equal(rows[2].kind,'estorno');
  assert.deepEqual(rows.filter(r=>r.statementCharge).map(r=>[r.statementCharge,r.amount]),[['iof',27],['fee',320],['fee',-320]]);
  assert.equal(rows.at(-1).kind,'estorno');
  assert.ok(!rows.some(r=>r.amount===-2000||r.installment==='03/04'));
});

test('capa ou parcela inválida e cada nível de total divergente bloqueiam a prévia',()=>{
  const mismatches=[
    [0,'Total desta fatura'],[0,'Saldo financiado'],[1,'Lançamentos no cartão (final 1234)'],
    [1,'Total transações inter. em R$'],[1,'Repasse de IOF em R$'],[1,'Total lançamentos inter. em R$'],
    [2,'Lançamentos produtos e serviços'],[2,'Total dos lançamentos atuais']
  ];
  for(const [n,label] of mismatches){
    const p=exemplo(),arr=p[n].items,index=arr.findIndex(i=>i.s===label);
    arr[index+1].s='4,44';
    assert.throws(()=>lerFaturaItau(p),/não fechou/,label);
  }
  for(const [old,next] of [['Banco Itaú S.A.','Outro banco'],['Loja Modelo02/04','Loja Modelo06/04'],['Vencimento: 08/01/2030','Vencimento: 33/01/2030']]){
    const p=exemplo();
    p.flatMap(x=>x.items).find(i=>i.s===old).s=next;
    assert.throws(()=>lerFaturaItau(p),/não fechou/);
  }
  assert.equal(faturaItau(['Banco Itaú S.A.','Extrato mensal']),false);
});

test('preserva créditos com natureza desconhecida e aceita somente o IOF efetivamente lançado',()=>{
  const pdf=exemplo(),arr=pdf[1].items;
  arr.find(i=>i.s==='Cupom de compra').s='Mercado Exemplo';
  const p=pdf[2];
  saldo(p,365,670,'IOF em eventual financiamento','9.999,99');
  const resultado=lerFaturaItau(pdf);
  assert.equal(resultado.rows.filter(r=>r.statementCharge==='iof').length,1);
  assert.equal(resultado.rows[2].kind,'revisar');
});
