import test from 'node:test';
import assert from 'node:assert/strict';
import {faturaBTG,lerFaturaBTG} from '../publico/gastos/btg-fatura.mjs';

const capa=['Banco BTG Pactual S.A','Fatura de Janeiro de 2025','Período de compras: 03/12 até 03/01','Vencimento: 07/01'];
const pdf=()=>[
  [['Resumo da Fatura Atual'],['Total de compras e despesas dessa fatura R$ 42,25',
    'Total de créditos recebidos -R$ 2,00','Total de pagamentos feitos pelo cliente -R$ 12,00',
    'Total da fatura anterior R$ 12,00','Total a pagar R$ 40,25']],
  [['10 Dez Pagamento de fatura - R$ 12,00','10 Dez Compra sintética (4/5) R$ 31,25',
    '28 Dez Cancelamento de compra parcelada - R$ 1,00','28 Dez Cancelamento de compra parcelada - R$ 1,00'],
   ['02 Jan Loja internacional US$ 2,00','Cotação da moeda - R$ 5,50']],
  [[],['Conversão para Real - R$ 11,00']]
];

test('identifica fatura de cartão BTG e fecha compras, crédito e valor a pagar',()=>{
  assert.ok(faturaBTG(capa));
  assert.equal(faturaBTG(['BTG Pactual','Extrato do período']),false);
  assert.equal(faturaBTG(['Fatura de Janeiro de 2025','Outro banco']),false);
  const {rows,statement}=lerFaturaBTG(capa,pdf());
  assert.deepEqual(statement,{type:'btg-card',month:'2025-01',dueDate:'2025-01-07',periodStart:'2024-12-03',periodEnd:'2025-01-03',
    purchases:4225,credits:-200,priorPayment:-1200,priorBalance:1200,total:4025});
  assert.equal(rows.length,4);
  assert.ok(rows.every(r=>r.date==='2025-01-07'&&r.statementMonth==='2025-01'));
  assert.deepEqual(rows.map(r=>[r.kind,r.amount]),[['compra',3125],['estorno',-100],['estorno',-100],['compra',1100]]);
  assert.deepEqual(rows.map(r=>r.purchaseDate),['2024-12-10','2024-12-28','2024-12-28','2025-01-02']);
  assert.equal(rows[0].installment,'4/5');
  assert.equal(rows[0].desc,'Compra sintética');
});
test('exige fechamento de créditos, despesas, quitação anterior e conversões mesmo se o líquido coincidir',()=>{
  for(const modificar of [
    p=>p[1][0].splice(0,1), p=>p[1][0].splice(2,1),p=>p[2][1].splice(0,1),
    p=>p[1][0].push('03 Jan Loja sem valor'),p=>p[1][0].push('03 Jan Loja não extraída R$ 0,15','03 Jan Estorno − R$ 0,15'),
    p=>p[0][1][4]='Total a pagar R$ 40,26',p=>p[0][1].splice(0,1)
  ]) {const pages=pdf();modificar(pages);assert.throws(()=>lerFaturaBTG(capa,pages),/conciliados/);}
});
test('conserva crédito de natureza incerta para revisão e o dia/mês original de parcela antiga',()=>{
  const pages=pdf();
  pages[1][0][2]='28 Dez Crédito promocional −R$ 1,00';
  pages[1][0][1]='10 Dez Compra sintética (14/24) R$ 31,25';
  const {rows}=lerFaturaBTG(capa,pages);
  assert.equal(rows[1].kind,'revisar');
  assert.equal(rows[0].purchaseDayMonth,'10/12');
  assert.equal(rows[0].purchaseDate,undefined);
});
