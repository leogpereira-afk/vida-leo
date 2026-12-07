import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bancoDeGastosVazio, setContas, contas, conta, coverage, mesesHistorico,
  meses, ultimo, shift, dataISO, categorias, preparar, filterRows, money
} from '../publico/gastos/modelo.mjs';

const bank = {id:'b-1', owner:'titular-1', name:'Conta de teste', type:'Banco'};
const card = {id:'c-2', owner:'empresa-2', name:'Cartão de teste', type:'Cartão'};
function fresh(accounts=[bank,card]) {
  const db = bancoDeGastosVazio('2024-02-29');
  db.accounts = accounts;
  setContas(accounts,db);
  return db;
}

test('as fontes são da sessão corrente; fonte desconhecida não vira banco', () => {
  const db = fresh();
  db.rows = [{account:'antiga',owner:'titular-1',date:'3/2/2024'}];
  setContas(db.accounts,db);
  assert.deepEqual(contas.map(a=>a.id),[bank.id,card.id,'antiga']);
  assert.equal(conta(card.id).type,'cartao');
  assert.equal(conta('antiga').type,'desconhecido');
  const next = fresh([]);
  assert.deepEqual(contas,[]);
  assert.deepEqual(mesesHistorico(next),[]);
  assert.equal(conta('antiga').name,'Fonte sem cadastro');
  assert.deepEqual(next.rows,[]);
});

test('datas civis, formato brasileiro, ano bissexto e intervalos sem registros', () => {
  assert.equal(dataISO('2/2/2024'),'2024-02-02');
  assert.equal(dataISO('2024-02-29T23:59:59-03:00'),'2024-02-29');
  assert.equal(dataISO('29/02/2023'),'');
  assert.equal(ultimo('2024-02'),'2024-02-29');
  assert.equal(shift('2023-12',1),'2024-01');
  assert.equal(meses('2024-02','ano').length,12);
  const db = fresh();
  db.docs=[{account:bank.id,from:'01/12/2023',to:'31/12/2023',confirmed:true}];
  db.rows=[{account:card.id,owner:bank.owner,date:'2024-02-29'}];
  assert.deepEqual(mesesHistorico(db,bank.owner),['2023-12','2024-01','2024-02']);
  assert.equal(filterRows(db,['2024-02'],bank.owner,card.id).length,1);
  assert.deepEqual(mesesHistorico(db,'',bank.id),['2023-12']);
  assert.equal(coverage(db,'2023-12','',bank.id).ok,true);
  assert.equal(coverage(db,'2024-01').ok,false);
});

test('a média usa meses explicitamente completos, inclusive zero, preserva estornos e rateios', () => {
  const db = fresh([bank]);
  db.docs=[
    {account:bank.id,from:'2024-01-01',to:'2024-01-09',confirmed:true},
    {account:bank.id,from:'2024-01-10',to:'2024-01-31',confirmed:true},
    {account:bank.id,from:'2024-02-01',to:'2024-02-29',confirmed:true},
    {account:bank.id,from:'2024-03-01',to:'2024-03-31'},
    {account:bank.id,from:'2024-04-01',to:'2024-04-14',confirmed:true},
    {account:bank.id,from:'2024-04-16',to:'2024-04-30',confirmed:true}
  ];
  db.rows=[
    {id:'1',account:bank.id,owner:bank.owner,kind:'compra',date:'2024-01-04',amount:1000,parts:[{cat:'A',amount:750},{cat:'B',amount:250}]},
    {id:'2',account:bank.id,owner:bank.owner,kind:'estorno',date:'2024-01-06',amount:-100,cat:'A'},
    {id:'3',account:bank.id,owner:bank.owner,kind:'fatura',date:'2024-01-07',amount:1000},
    {id:'4',account:bank.id,owner:bank.owner,kind:'compra',date:'2024-03-12',amount:110,cat:'A'}
  ];
  const view = categorias(db,['2024-01','2024-02','2024-03','2024-04']);
  assert.deepEqual(view.complete,['2024-01','2024-02']);
  assert.equal(view.total,1010);
  assert.equal(view.groups[0].average,325);
  assert.equal(view.groups[1].average,125);
  assert.equal(categorias(db,['2024-03']).groups[0].average,null);
  assert.equal(money(null),'—');
});

test('uma reimportação preserva lançamentos repetidos legítimos e identifica sobreposição ou correção', () => {
  const db = fresh();
  const doc = {account:bank.id,id:'d',hash:'f1'};
  const expense={date:'29/2/2024',desc:'Loja de teste',amount:10000,kind:'compra'};
  const first=preparar(db,doc,[expense,expense,{...expense,ref:'fit1'},{...expense,ref:'fit2'}]);
  assert.equal(first.filter(x=>x.dup||x.similar).length,0);
  assert.equal(new Set(first.map(x=>x.key)).size,4);
  db.rows=first;
  assert.ok(preparar(db,doc,[expense,expense]).every(x=>x.dup));
  assert.equal(preparar(db,{...doc,hash:'f2'},[expense])[0].similar,true);
  const correction=preparar(db,doc,[{...expense,ref:'fit1',amount:9500}])[0];
  assert.equal(correction.dup,false);
  assert.equal(correction.similar,true);
  assert.ok(!first.some(row=>row.key===correction.key));
  const other=preparar(db,{...doc,account:card.id},[{...expense,ref:'fit1'}])[0];
  assert.equal(other.dup,false);
  assert.equal(other.similar,false);
  assert.equal(preparar(db,doc,[{...expense,ref:'fit1',desc:'Texto corrigido'}])[0].dup,true);
  assert.throws(()=>preparar(db,{...doc,account:'desconhecida'},[expense]),/Selecione/);
});
