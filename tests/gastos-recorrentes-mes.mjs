import test from 'node:test';
import assert from 'node:assert/strict';
import {resumoComRecorrentes} from '../publico/gastos/modelo.mjs';
import '../publico/gastos-conta.js';

const conta = 'banco-exemplo';
const mes = '2030-04';
const plano = (patch={}) => ({
  id:'assinatura-teste',desc:'Serviço ilustrativo',amount:900,cycle:'Mensal',cat:'Software',
  account:conta,owner:'pessoal',...patch
});
const compra = (patch={}) => ({
  id:'compra-ilustrativa',desc:'Livraria local',amount:1200,kind:'compra',cat:'Livros',
  date:mes+'-15',account:conta,owner:'pessoal',...patch
});
const calcular = (plans, rows=[], months=[mes], owner='', account='') =>
  resumoComRecorrentes({plans,rows},months,owner,account);

test('soma lançados líquidos e previstos em centavos, respeita divisão e mantém transferências fora do consumo',()=>{
  const rows = [
    compra({parts:[{cat:'Livros',amount:700},{cat:'Material',amount:500}]}),
    compra({kind:'estorno',amount:-200}),
    compra({kind:'fatura'}), compra({kind:'transferencia'}), compra({kind:'revisar'})
  ];
  const r=calcular([plano(),plano({id:'segundo',cat:'Material',amount:600})],rows);
  assert.deepEqual([r.lancado,r.previsto,r.total],[1000,1500,2500]);
  assert.deepEqual(r.grupos,[
    {nome:'Material',lancado:500,previsto:600,total:1100},
    {nome:'Software',lancado:0,previsto:900,total:900},
    {nome:'Livros',lancado:500,previsto:0,total:500}
  ]);
});

test('cobrança já lançada substitui o previsto; só coincidência de valor ou categoria nunca basta',()=>{
  const p=plano({account:'sem-fonte'});
  const a=compra({desc:'Compra no débito autorizada · SERVIÇO ILUSTRATIVO',cat:p.cat,amount:p.amount});
  const r=calcular([p],[a,compra({desc:'Outro serviço',cat:p.cat,amount:p.amount})]);
  assert.deepEqual([r.lancado,r.previsto,r.total,r.conciliados],[1800,0,1800,1]);
  const semVinculo=calcular([p],[{...a,owner:'empresa:outra'}]);
  assert.equal(semVinculo.previsto,900);
  assert.equal(calcular([p],[{...a,kind:'revisar'}]).previsto,900);
  assert.equal(calcular([p],[{...a,kind:'estorno',amount:-900}]).previsto,900);
  const atualizado=calcular([p],[{...a,cycle:'mensal',amount:850}]);
  assert.equal(atualizado.total,850);
});

test('anuais e início do compromisso respeitam o calendário e o filtro da fonte',()=>{
  const todos = Array.from({length:12},(_,i)=>'2030-'+String(i+1).padStart(2,'0'));
  const anual=plano({cycle:'anual',amount:10001});
  assert.equal(calcular([anual],[],todos).total,10001);
  assert.equal(calcular([anual],[],todos).semMesAnual,1);
  const comMes=plano({cycle:'Anual',amount:11000,renewalMonth:'2031-05'});
  assert.equal(calcular([comMes]).total,0);
  assert.equal(calcular([comMes],[],todos).total,11000);
  const p=plano({account:'outra',startMonth:'2030-05'});
  assert.equal(calcular([p,anual],[],[mes],'','outra').temPrevisao,false);
  assert.equal(calcular([p],[],['2030-05','2030-05']).total,900);
  assert.equal(calcular([plano({date:'2030-05-01'})]).temPrevisao,false);
  const pago=compra({date:'2030-05-02',desc:anual.desc,amount:anual.amount});
  assert.equal(calcular([anual],[pago],todos).total,10001);
  assert.equal(calcular([anual],[pago]).previsto,0);
});

test('adapta as cobranças antigas e mantém o grupo salvo ao reclassificar o cadastro',async()=>{
  const state={
    casa:[{id:'casa',item:'Internet',categoria:'Moradia',ciclo:'mensal',valor:100}],
    assinaturas:[
      {id:'ativa',nome:'Revista',valor:240,ciclo:'anual',dia:15},
      {id:'cancelada',nome:'Antiga',valor:13,ciclo:'mensal',status:'cancelada'},
      {id:'atividade',nome:'Esporte',valor:50,ciclo:'Mensal',esporteInicioCobranca:'2030-06'}],
    seguros:[{id:'apolice',item:'Teste',valor:1300,ciclo:'anual',renova:'2030-06-20'}],
    gastosPainel:{planClasses:[{id:'assinaturas:ativa',cat:'Leitura',sub:''}]}
  };
  const api=globalThis.GastosConta.criar({estado:()=>state,autorizado:()=>true,confirmarBase:async()=>{}});
  const {db}=await api.ler({});
  const r=resumoComRecorrentes(db,[mes]);
  assert.equal(r.previsto,12000);
  assert.equal(r.semMesAnual,1);
  assert.deepEqual(r.grupos.map(g=>g.nome),['Moradia','Leitura']);
  assert.equal(resumoComRecorrentes(db,['2030-06']).previsto,147000);
});

test('uma cobrança liquida somente uma das duas recorrências equivalentes',()=>{
  const p=plano(), pagamentos=[compra({desc:p.desc,amount:p.amount})];
  const r=calcular([p,{...p,id:'segundo-contrato'}],pagamentos);
  assert.equal(r.conciliados,1);
  assert.equal(r.lancado,900);
  assert.equal(r.previsto,900);
  assert.equal(r.total,1800);
});
