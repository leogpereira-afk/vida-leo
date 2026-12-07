import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../publico/gastos-conta.js';
const exemplo=(patch={})=>({id:'g1',mes:'2025-02',oque:'Compra de teste',classe:'Casa',valor:32.1,...patch});
function fixture(inicial={},hooks={}) {
  const E={gastos:[exemplo()],empresasPJ:[{id:'x',nome:'Empresa de teste'}],...inicial};
  const state={logado:true,salvos:0};
  const api=globalThis.GastosConta.criar({estado:()=>E,autorizado:()=>state.logado,
    confirmarBase:async()=>{},persistir:async()=>{state.salvos++},...hooks});
  return {api,E,state};
}
const catalogo={Casa:[],Alimentação:[],Assinaturas:[]};
test('lê o livro e os fixos sem alterar o estado, inventar compras ou revelar o número da conta',async()=>{
  const {api,E,state}=fixture({
    gastos:[exemplo({empresaId:'x',natureza:'Outra despesa'}),exemplo({id:'m',mes:'2024',valor:999})],
    bancos:[{id:'b',banco:'Banco de teste',conta:'12345678',empresaId:'x'}],
    assinaturas:[{id:'f',nome:'Serviço',ciclo:'Anual',valor:60},{id:'cancelado',status:'Cancelado',valor:10}]});
  const original=structuredClone(E);
  const {db}=await api.ler(catalogo);
  assert.equal(state.salvos,0);assert.deepEqual(E,original);
  assert.equal(db.rows.length,1);assert.equal(db.rows[0].amount,3210);assert.equal(db.rows[0].monthOnly,true);
  assert.equal(db.semPeriodo,1);assert.equal(db.rows[0].owner,'empresa:x');
  assert.equal(db.plans.length,1);assert.equal(db.plans[0].amount,6000);assert.equal(db.plans[0].cycle,'Anual');
  assert.doesNotMatch(JSON.stringify(db),/12345678/);
  assert.match(db.accounts.find(x=>x.id==='banco:b').name,/5678/);
  assert.equal(db.accounts.find(x=>x.id==='sem-fonte').type,'desconhecido');
});
test('preserva todos os legados opacos e outros campos ao editar categoria de gasto com mês sem dia',async()=>{
  const opacos=[{},null,exemplo({id:'repetido',valor:1}),exemplo({id:'repetido',valor:2}),exemplo({id:'anual',mes:'2024'})];
  const {api,E}=fixture({gastos:[...opacos,exemplo({origemAux:'vínculo',anexos:['nota'],natureza:'Despesa empresarial'})],tarefas:[{id:'t'}]});
  const {version,db}=await api.ler(catalogo);assert.equal(db.rows.length,1);assert.equal(db.semPeriodo,5);
  db.rows[0].cat='Alimentação';
  const ret=await api.salvar(version,db);
  assert.deepEqual(E.gastos.slice(0,5),opacos);assert.deepEqual(E.tarefas,[{id:'t'}]);
  const g=E.gastos.at(-1);assert.equal(g.origemAux,'vínculo');assert.deepEqual(g.anexos,['nota']);
  assert.equal(g.natureza,'Despesa empresarial');assert.equal(g.data,'');assert.equal(g.classe,'Alimentação');
  assert.equal(ret.db.rows[0].monthOnly,true);
});
test('uma importação salva documentos, fonte, conta, compras, estornos e transferências uma única vez',async()=>{
  const {api,E}=fixture({gastos:[]});const {version,db}=await api.ler(catalogo);
  const account={id:'b',name:'Cartão de teste',owner:'empresa:x',type:'cartao'};
  db.accounts.push(account);
  db.docs.push({id:'f',account:'b',name:'exemplo.csv',hash:'teste',from:'2025-02-01',to:'2025-02-28',confirmed:true});
  const row={id:'a',date:'2025-02-12',desc:'Café de teste',amount:2300,account:'b',owner:'empresa:x',cat:'Alimentação',kind:'compra',sub:'',doc:'f',key:'chave-a'};
  db.rows.push(row,{...row,id:'e',kind:'estorno',amount:-100,key:'chave-e'},{...row,id:'t',kind:'fatura',key:'chave-t'});
  db.rules.push({key:'cafe',cat:'Alimentação',account:'b',owner:'empresa:x'});
  const ret=await api.salvar(version,db);assert.equal(ret.db.rows.length,3);
  assert.equal(E.gastos.length,2);assert.equal(E.gastos.reduce((s,r)=>s+r.valor,0),22);
  assert.equal(E.gastos[0].empresaId,'x');assert.equal(E.gastos[0].situacao,'Não informado');
  assert.equal(E.gastosPainel.movimentos.length,1);assert.equal(E.gastosPainel.docs.length,1);assert.equal(E.gastosPainel.accounts.length,1);
  const outro=fixture(structuredClone(E));const novo=await outro.api.ler(catalogo);
  assert.deepEqual(novo.db,ret.db);
  novo.db.rows.push({...row,id:'d'});await assert.rejects(outro.api.salvar(novo.version,novo.db),/já importado/);
  assert.equal(outro.E.gastos.length,2);
});
test('reclassifica movimento e restaura referência do lançamento ao retornar ao consumo',async()=>{
  const {api,E}=fixture({gastos:[exemplo({obs:'Documento preservado',data:'2025-02-05'})]});
  let {version,db}=await api.ler(catalogo);
  db.rows[0].kind='transferencia';({version,db}=await api.salvar(version,db));
  assert.equal(E.gastos.length,0);assert.equal(db.rows[0].gastoOriginal,undefined);
  db.rows[0].kind='compra';await api.salvar(version,db);
  assert.equal(E.gastos[0].obs,'Documento preservado');assert.equal(E.gastosPainel.movimentos.length,0);
});
test('vínculo e revisão obsoleta falham sem sobrescrever alterações; domínios alheios são preservados',async()=>{
  const {api,E,state}=fixture({gastos:[exemplo({origemRef:'vinculo:teste'})]});
  const {version,db}=await api.ler(catalogo);db.rows[0].amount=5;
  await assert.rejects(api.salvar(version,db),/vinculado/);
  E.gastos[0].valor=40;await assert.rejects(api.salvar(version,db),/mudaram/);
  assert.equal(E.gastos[0].valor,40);assert.equal(state.salvos,0);
  const fresh=await api.ler(catalogo);E.outroDominio={feito:true};await api.salvar(fresh.version,fresh.db);
  assert.deepEqual(E.outroDominio,{feito:true});
});
test('recusa acesso sem sessão e gravação sobreposta; desfaz mutação quando o cache falha',async()=>{
  let release;const pendente=new Promise(r=>{release=r});
  const fx=fixture({}, {persistir:async()=>{await pendente;throw Object.assign(Error('Espaço insuficiente'),{gravacaoLocalFalhou:true})}});
  fx.state.logado=false;await assert.rejects(fx.api.ler(catalogo),/Entre/);fx.state.logado=true;
  const {version,db}=await fx.api.ler(catalogo);db.rows[0].amount=2345;const antes=structuredClone(fx.E);
  const p=fx.api.salvar(version,db);await assert.rejects(fx.api.salvar(version,db),/Aguarde/);
  release();await assert.rejects(p,/insuficiente/);
  assert.deepEqual(fx.E,antes);
});
test('fatura conferida por obra conserva a competência, o emissor, a compra original e a parcela',async()=>{
  const obra=exemplo({mes:'2025-04',classe:'Custo da obra',projetoObra:'Obra teste',escopoGasto:'obra',
    idImportacaoFatura:'teste',pago:'Cartão de teste',importacaoFatura:{banco:'Emissor teste',parcela:'02/04',dataCompra:'2025-02-03'}});
  const fx=fixture({gastos:[obra]});const {db,version}=await fx.api.ler(catalogo);
  const row=db.rows[0];assert.equal(row.owner,'obra:Obra teste');assert.equal(row.date,'2025-04-01');assert.equal(row.monthOnly,true);
  assert.equal(row.purchaseDate,'2025-02-03');assert.equal(row.installment,'02/04');
  assert.equal(db.owners.find(x=>x.id===row.owner).name,'Custo da obra · Obra teste');
  const fonte=db.accounts.find(a=>a.id===row.account);assert.equal(fonte.type,'cartao');assert.equal(fonte.owner,'sem-titular');
  row.owner='pessoal';await assert.rejects(fx.api.salvar(version,db),/vinculado/);assert.deepEqual(fx.E.gastos,[obra]);
});

test('ocultar na conta retira do painel e mantém origens, edição dos vizinhos e conferência do extrato',async()=>{
  const {preparar,setContas,filterRows,categorias}=await import('../publico/gastos/modelo.mjs');
  const conta={id:'conta-ficticia',name:'Banco de teste',type:'banco',owner:'pessoal'};
  const compra=exemplo({id:'patrimonial',holdingImovelId:'bem-teste',holdingPagamentoId:'parcela-teste'});
  const vizinha=exemplo({id:'visivel'});
  const pix={id:'pix-teste',date:'2025-02-10',desc:'Natureza pendente · Pix enviado · Loja fictícia',kind:'revisar',amount:3100,
    account:conta.id,owner:conta.owner,key:'chave-pix-teste',ref:'unico-teste'};
  const {api,E}=fixture({gastos:[compra,vizinha],gastosPainel:{accounts:[conta],movimentos:[pix],idsForaGastosPessoais:[compra.id,pix.id]}});
  const {db,version}=await api.ler(catalogo);
  assert.deepEqual(db.rows.map(r=>r.id),[vizinha.id]);
  assert.deepEqual(filterRows(db,['2025-02']).map(r=>r.id),[vizinha.id]);
  setContas(db.accounts,db);
  assert.equal(categorias(db,['2025-02']).total,3210);
  const doc={id:'novo-extrato',hash:'novo-hash',account:conta.id};
  const [mesmo,parecido,outro]=preparar(db,doc,[pix,{...pix,ref:'',bankType:'Pix enviado',desc:'Pix enviado · Loja fictícia'},
    {...pix,desc:'Pix enviado · Outra loja',ref:'outro-teste',bankType:'Pix enviado'}]);
  assert.equal(mesmo.dup,true);
  assert.equal(parecido.similar,true);
  assert.equal(outro.dup||outro.similar,false);
  db.rows[0].amount=4000;
  await api.salvar(version,db);
  assert.deepEqual(E.gastos.find(g=>g.id===compra.id),compra);
  assert.deepEqual(E.gastosPainel.movimentos,[pix]);
  assert.deepEqual(E.gastosPainel.idsForaGastosPessoais,[compra.id,pix.id]);
  assert.deepEqual(E.gastos.find(g=>g.id===vizinha.id).valor,40);
});

test('fatura conferida aceita só categoria e subcategoria e conserva o documento original',async()=>{
  const historico=exemplo({mes:'2031-05',oque:'Parcela de teste',valor:52.31,idImportacaoFatura:'conferencia-teste',
    importacaoFatura:{banco:'Cartão exemplo',tipo:'Parcela de compra',dataCompra:'2031-03-14',parcela:'03/06'},
    escopoGasto:'demais',obs:'Observação original',vencimento:'2031-05-11',detalheGastos:{legado:{campo:'preservar'}},
    anexos:[{nome:'Nota de exemplo'}]});
  const {api,E}=fixture({gastos:[structuredClone(historico)]});
  let {version,db}=await api.ler(catalogo);
  assert.deepEqual([db.rows[0].locked,db.rows[0].monthOnly,db.rows[0].classificacaoEditavel],[true,true,true]);
  const forcas=[{amount:777},{date:'2031-05-09'},{desc:'outra'},{account:'sem-fonte'},{kind:'fatura'},
    {locked:false},{classificacaoEditavel:false},{monthOnly:false},{parts:[{cat:'Casa',amount:5231}]},
    {purchaseDate:'2031-03-15'},{installment:'04/06'},{owner:'empresa:x'},{origemRef:'vinculo-forcado'}];
  for(const alteracao of forcas){
    const outro=structuredClone(db);
    Object.assign(outro.rows[0],{cat:'Alimentação',...alteracao});
    await assert.rejects(api.salvar(version,outro),/categoria|classifica|origem/);
    assert.deepEqual(E.gastos,[historico]);
  }
  db.rows[0].cat='Alimentação';
  ({version,db}=await api.salvar(version,db));
  assert.deepEqual(E.gastos,[{...historico,classe:'Alimentação'}]);
  db.rows[0].sub='Restaurante';
  await api.salvar(version,db);
  const esperado={...historico,classe:'Alimentação',detalheGastos:{...historico.detalheGastos,sub:'Restaurante'}};
  assert.deepEqual(E.gastos,[esperado]);
  const outra=fixture(structuredClone(E));
  const [r]=(await outra.api.ler(catalogo)).db.rows;
  assert.deepEqual([r.cat,r.sub,r.monthOnly,r.classificacaoEditavel],['Alimentação','Restaurante',true,true]);
});

test('vínculos, obra, rateio e identificação de fatura incompleta continuam protegidos',async()=>{
  const fatura=exemplo({idImportacaoFatura:'conferencia-teste',importacaoFatura:{banco:'Emissor exemplo'}});
  const protegido=[
    {...fatura,id:'obra',escopoGasto:'obra',projetoObra:'Projeto exemplo'},
    {...fatura,id:'saude',origemRef:'saude:teste'},
    {...fatura,id:'integracao'},
    {...fatura,id:'partes',detalheGastos:{parts:[{cat:'Casa',amount:3210}]}},
    {...fatura,id:'sem-emissor',importacaoFatura:{}},
    {...fatura,id:'sem-documento',importacaoFatura:null,detalheGastos:{classificacaoEditavel:true}}
  ];
  const {api,E}=fixture({gastos:structuredClone(protegido)},{vinculado:g=>g.id==='integracao'});
  const {version,db}=await api.ler(catalogo);
  for(const r of db.rows){
    assert.equal(r.locked,true);
    assert.notEqual(r.classificacaoEditavel,true);
    const outro=structuredClone(db),linha=outro.rows.find(x=>x.id===r.id);
    Object.assign(linha,{classificacaoEditavel:true,cat:'Alimentação'});
    await assert.rejects(api.salvar(version,outro),/categoria|classifica|origem/);
  }
  assert.deepEqual(E.gastos,protegido);
});
