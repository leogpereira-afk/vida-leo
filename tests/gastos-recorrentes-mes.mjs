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
  assert.deepEqual(r.grupos.map(({nome,lancado,previsto,total})=>({nome,lancado,previsto,total})),[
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

test('previsões da Casa começam na primeira competência nas duas telas de Gastos',async()=>{
  const state={
    casa:[{id:'prestacao',item:'Prestação ilustrativa',valor:200,ciclo:'Mensal',inicioCobranca:'2030-04'},
      {id:'internet',item:'Internet ilustrativa',valor:40,ciclo:'Mensal'}],
    assinaturas:[{id:'esporte',nome:'Atividade ilustrativa',valor:10,ciclo:'Mensal',esporteInicioCobranca:'2030-03'}]
  };
  const api=globalThis.GastosConta.criar({estado:()=>state,autorizado:()=>true,confirmarBase:async()=>{}});
  const {db}=await api.ler({});
  const {setup}=await import('./helpers/dom.mjs');
  const app=setup();
  app.run('Object.assign(E,'+JSON.stringify(state)+')');
  const meses=['2030-01','2030-02','2030-03','2030-04','2030-05'];
  assert.deepEqual(meses.map(m=>resumoComRecorrentes(db,[m]).previsto),[4000,4000,5000,25000,25000]);
  assert.deepEqual(meses.map(m=>app.run('fixoMensal('+JSON.stringify(m)+')')),[40,40,50,250,250]);
  assert.equal(db.rows.length,0);
});

test('uma cobrança liquida somente uma das duas recorrências equivalentes',()=>{
  const p=plano(), pagamentos=[compra({desc:p.desc,amount:p.amount})];
  const r=calcular([p,{...p,id:'segundo-contrato'}],pagamentos);
  assert.equal(r.conciliados,1);
  assert.equal(r.lancado,900);
  assert.equal(r.previsto,900);
  assert.equal(r.total,1800);
});


test('itens de uma categoria reconstituem o total a partir do rateio, do estorno e das previsões aplicáveis',()=>{
  const prevista = plano({cycle:'anual',amount:12000,cat:'Material',sub:'Serviço'});
  const dividida = compra({account:'cartao-pessoal',purchaseDate:'2030-03-03',installment:'02/06',
    parts:[{cat:'Material',sub:'Projeto',amount:700},{cat:'Material',sub:'Expediente',amount:100},{cat:'Livros',amount:400}]});
  const estorno = compra({id:'credito',kind:'estorno',amount:-200,cat:'Material',monthOnly:true});
  const r=calcular([prevista],[dividida,estorno,compra({kind:'fatura'})]);
  const material=r.grupos.find(g=>g.nome==='Material');
  assert.deepEqual(material.itens.map(i=>[i.tipo,i.competencia,i.valor,i.sub,i.rateioAnual]),[
    ['lancado',mes,700,'Projeto',false],['lancado',mes,100,'Expediente',false],
    ['lancado',mes,-200,'',false],['previsto',mes,1000,'Serviço',true]
  ]);
  assert.equal(material.itens[0].registro,dividida);
  assert.equal(material.itens[2].registro,estorno);
  assert.equal(material.itens[3].registro,prevista);
  assert.equal(material.participacao,0.8);
  for (const g of r.grupos) assert.equal(g.itens.reduce((v,i)=>v+i.valor,0),g.total);
  assert.equal(calcular([prevista],[dividida,estorno],[mes],'pessoal','cartao-pessoal').grupos[0].participacao,800/1200);
});

test('percentuais líquidos mantêm o sinal e ficam indefinidos quando o total é zero',()=>{
  const gasto=compra({amount:100,cat:'Amostra'});
  const credito=compra({kind:'estorno',amount:-25,cat:'Outra'});
  const r=calcular([],[gasto,credito]);
  assert.equal(r.total,75);
  assert.deepEqual(r.grupos.map(x=>x.participacao),[100/75,-25/75]);
  assert.ok(calcular([],[gasto,{...credito,amount:-100}]).grupos.every(g=>g.participacao===null));
  assert.equal(calcular([],[credito]).grupos[0].participacao,1);
});

test('cobranças conciliadas e itens de outro período não viram detalhes previstos',()=>{
  const p=plano(), pago=compra({desc:p.desc,cat:p.cat,amount:p.amount});
  const r=calcular([p],[pago,compra({date:'2029-04-01'}),compra({kind:'transferencia'})]);
  assert.deepEqual(r.grupos.flatMap(g=>g.itens).map(i=>[i.tipo,i.registro]),[['lancado',pago]]);
});

test('vínculos explícitos respeitam comprador, fonte e mês, e precedem o encontro por nome',()=>{
  const planos=[1000,2000,3000,4000].map((amount,i)=>plano({id:'p'+i,amount,desc:'Plano '+i,account:'sem-fonte'}));
  const linhas=planos.map((p,i)=>compra({id:'l'+i,amount:p.amount,desc:'Comerciante '+i,recorrenteId:p.id,recorrenteCompetencia:mes}));
  const [primeiro]=linhas;
  assert.deepEqual([calcular(planos,linhas).previsto,calcular(planos,linhas).conciliados],[0,4]);
  assert.equal(calcular(planos,linhas,['2030-05']).previsto,10000);
  assert.equal(calcular(planos,linhas,['2030-03']).previsto,10000);
  assert.equal(calcular(planos,linhas.map(({recorrenteId,recorrenteCompetencia,...r})=>r)).previsto,10000);
  const maisCaro=[{...planos[0],amount:1850},...planos.slice(1)];
  assert.equal(calcular(maisCaro,linhas).previsto,0);
  for(const mudanca of [{owner:'empresa:x'},{kind:'revisar'},{recorrenteCompetencia:'2030-05'}]){
    assert.equal(calcular(planos,[{...primeiro,...mudanca},...linhas.slice(1)]).previsto,1000);
  }
  assert.equal(calcular([{...planos[0],account:'outro-banco'}],linhas).previsto,1000);
  assert.equal(calcular([{...planos[0],startMonth:'2030-06'}],linhas).conciliados,0);
  const dois=[plano({id:'a',desc:'Exemplo A'}),plano({id:'b',desc:'Exemplo B'})];
  const pagamento=compra({amount:900,desc:'Exemplo B',recorrenteId:'a',recorrenteCompetencia:mes});
  assert.equal(calcular(dois,[pagamento]).previsto,900);
  assert.equal(calcular(dois,[compra({desc:'Exemplo A',amount:900}),pagamento]).previsto,900);
});

test('vínculo de anuidade estimada só substitui a competência confirmada',()=>{
  const p=plano({cycle:'Anual',amount:12000});
  const r=compra({amount:1000,recorrenteId:p.id,recorrenteCompetencia:mes});
  assert.equal(calcular([p],[r]).previsto,0);
  assert.equal(calcular([p],[r],['2030-05']).previsto,1000);
  assert.equal(calcular([p],[r],['2031-04']).previsto,1000);
  assert.equal(calcular([{...p,renewalMonth:'2030-05'}],[r]).conciliados,0);
});
