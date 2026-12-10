import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import '../publico/gastos-conta.js';
import {preparar,setContas,resumoComRecorrentes} from '../publico/gastos/modelo.mjs';
import {setup} from './helpers/dom.mjs';

const catalogo={Casa:[],Alimentação:[],Avião:[]};
const gasto=(patch={})=>({id:'g1',mes:'2030-11',data:'2030-11-09',oque:'Despesa de ensaio',classe:'Casa',valor:12.34,...patch});
function fixture(inicial={},hooks={}){
  const E={gastos:[gasto()],...inicial},estado={logado:true,salvos:0};
  const api=globalThis.GastosConta.criar({estado:()=>E,autorizado:()=>estado.logado,confirmarBase:async()=>{},
    persistir:async()=>{estado.salvos++},...hooks});
  return {E,api,estado};
}
const simples=x=>JSON.parse(JSON.stringify(x));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function central(){
  const a=setup({hostname:'central.test'}),storage=new Map();
  a.ctx.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  for(const file of ['gastos-conta.js','gastos-acoes-central.js'])vm.runInContext(readFileSync(new URL('../publico/'+file,import.meta.url),'utf8'),a.ctx);
  a.run("E=carregar();E.gastos=[];E._mt=100;localStorage.setItem('cl_token','sessao-ficticia');atual='gastos';holdingLocal=()=>true;globalThis.atualizacoes=0");
  const iframe=a.document.createElement('iframe');iframe.dataset.gastosApp='';
  Object.defineProperty(iframe,'contentWindow',{value:{atualizarGastosDaCentral:()=>a.run('atualizacoes++')}});
  a.document.getElementById('main').appendChild(iframe);
  a.document.defaultView.HTMLElement.prototype.focus=function(){a.ctx.foco=this.getAttribute('data-k')||this.getAttribute('name')||this.textContent;};
  a.estado=()=>simples(a.run('E'));a.iframe=iframe;
  return a;
}
const botao=(a,texto)=>[...a.document.querySelectorAll('#modais button')].find(b=>b.textContent===texto);

test('mês sem dia muda de competência sem criar dia 1; data explícita no dia 1 é preservada',async()=>{
  const {api,E}=fixture({gastos:[gasto({data:''})]});
  let {version,db}=await api.ler(catalogo);
  assert.deepEqual(db.rows[0].acoes,{editar:'painel',data:'painel',excluir:'painel'});
  db.rows[0].date='2030-12-01';
  ({version,db}=await api.salvar(version,db));
  assert.equal(E.gastos[0].mes,'2030-12');assert.equal(E.gastos[0].data,'');assert.equal(db.rows[0].monthOnly,true);
  const invalido=structuredClone(db);invalido.rows[0].date='2030-12-15';
  await assert.rejects(api.salvar(version,invalido),/mês de referência/);
  db.rows[0].monthOnly=false;
  ({db}=await api.salvar(version,db));
  assert.equal(E.gastos[0].data,'2030-12-01');assert.equal(db.rows[0].monthOnly,false);
});

test('excluir preserva o registro completo, comprovantes e recorrência e retira somente a cobrança ativa',async()=>{
  const plano={id:'recorrente',desc:'Compromisso',amount:1234,cat:'Casa',cycle:'Mensal',account:'sem-fonte',owner:'pessoal'};
  const original=gasto({obs:'Observação preservada',anexos:[{id:'nota'}],detalheGastos:{recorrenteId:plano.id,recorrenteCompetencia:'2030-11'}});
  const {api,E}=fixture({gastos:[original,gasto({id:'vizinho',valor:10})],gastosPainel:{plans:[plano]},outro:{nome:'preservar'}});
  const {version,db}=await api.ler(catalogo);
  assert.equal(resumoComRecorrentes(db,['2030-11']).previsto,0);
  const mesErrado=structuredClone(db);mesErrado.rows[0].date='2030-12-09';
  await assert.rejects(api.salvar(version,mesErrado),/recorrente|competência/);
  const ret=await api.excluir(version,'g1');
  assert.deepEqual(E.gastos.map(g=>g.id),['vizinho']);assert.deepEqual(E.outro,{nome:'preservar'});
  assert.deepEqual(E.gastosPainel.excluidos[0].registro,original);
  assert.equal(E.gastosPainel.excluidos[0].linha.recorrenteId,plano.id);
  assert.equal(ret.db.rows.some(r=>r.id==='g1'),false);
  assert.equal(ret.db.arquivados.find(r=>r.id==='g1').excluido,true);
  assert.equal(resumoComRecorrentes(ret.db,['2030-11']).previsto,1234);
  assert.deepEqual(E.gastosPainel.plans,[plano]);
  const recarregada=await fixture(structuredClone(E)).api.ler(catalogo);
  assert.deepEqual(recarregada.db,ret.db);
});

test('mover mês de cobrança requer retirar o vínculo e não recria nem cancela o plano recorrente',async()=>{
  const plano={id:'recorrente',desc:'Compromisso',amount:1234,cat:'Casa',cycle:'Mensal',account:'sem-fonte',owner:'pessoal'};
  const original=gasto({detalheGastos:{recorrenteId:plano.id,recorrenteCompetencia:'2030-11'}});
  const {api,E}=fixture({gastos:[original],gastosPainel:{plans:[plano]}});
  const {version,db}=await api.ler(catalogo),antes=structuredClone(E);
  db.rows[0].date='2030-12-09';
  await assert.rejects(api.salvar(version,db),/recorrente|competência/);assert.deepEqual(E,antes);
  delete db.rows[0].recorrenteId;delete db.rows[0].recorrenteCompetencia;
  const ret=await api.salvar(version,db);
  assert.equal(E.gastos.length,1);assert.equal(E.gastos[0].id,original.id);assert.equal(E.gastos[0].mes,'2030-12');
  assert.equal(E.gastos[0].detalheGastos.recorrenteId,undefined);assert.deepEqual(E.gastosPainel.plans,[plano]);
  assert.equal(resumoComRecorrentes(ret.db,['2030-11']).previsto,1234);
});

test('exclusão obsoleta não remove o valor mais recente nem cria histórico de tentativa rejeitada',async()=>{
  const {api,E,estado}=fixture();const {version}=await api.ler(catalogo);
  E.gastos[0].valor=99;
  await assert.rejects(api.excluir(version,'g1'),/mudaram/);
  assert.equal(E.gastos[0].valor,99);assert.equal(E.gastosPainel,undefined);assert.equal(estado.salvos,0);
});

test('exclusão revalida sessão, revisão e autoridade; rascunho não consegue liberar origem protegida',async()=>{
  let aberturas=0;
  const {api,E,estado}=fixture({gastos:[gasto({origemRef:'saude:consulta:ficticia'})]},
    {acoes:()=>({editar:'origem',data:'origem',origem:'Saúde'}),abrirOrigem:()=>{aberturas++}});
  let {version,db}=await api.ler(catalogo);
  await assert.rejects(api.excluir(version,'g1'),/origem/);
  db.rows[0].acoes.excluir='painel';
  await assert.rejects(api.salvar(version,db),/ações.*origem/);
  assert.equal(E.gastos.length,1);
  E.gastos[0].valor=20;
  await assert.rejects(api.abrirOrigem(version,'g1','data'),/mudaram/);assert.equal(aberturas,0);
  ({version}=await api.ler(catalogo));await api.abrirOrigem(version,'g1','data');assert.equal(aberturas,1);
  estado.logado=false;
  await assert.rejects(api.abrirOrigem(version,'g1'),/Entre/);
  await assert.rejects(api.excluir(version,'g1'),/Entre/);
  assert.equal(aberturas,1);
});

test('referência incompleta continua bloqueada mesmo se a integração não a reconhece como vínculo',async()=>{
  for(const campo of ['origemRef','aviaoTipo','aviaoRegistroId','viagemId','viagemCustoId',
    'holdingImovelId','holdingParcelaId','holdingPagamentoId','holdingDespesaId']){
    const original=gasto({[campo]:'origem-incompleta'});
    const {api,E,estado}=fixture({gastos:[original]},
      {vinculado:()=>false,acoes:()=>({origem:'Cadastro de teste',motivo:'Confira a origem incompleta.'})});
    const {version,db}=await api.ler(catalogo),antes=structuredClone(E);
    assert.equal(db.rows[0].locked,true,campo);
    for(const acao of ['editar','data','excluir'])assert.equal(db.rows[0].acoes[acao],undefined,campo+' '+acao);
    await assert.rejects(api.excluir(version,original.id),/origem incompleta/);
    db.rows[0].amount++;
    await assert.rejects(api.salvar(version,db),/vinculado/);
    assert.deepEqual(E,antes,campo);assert.equal(estado.salvos,0,campo);
  }
});

test('exclusão recusa gravação sobreposta e desfaz todo o histórico quando o armazenamento local falha',async()=>{
  let liberar;
  const aguardar=new Promise(resolve=>{liberar=resolve});
  const {api,E}=fixture({}, {persistir:async()=>{await aguardar;throw Object.assign(Error('Sem espaço'),{gravacaoLocalFalhou:true})}});
  const {version,db}=await api.ler(catalogo),antes=structuredClone(E);
  const excluindo=api.excluir(version,'g1');
  await assert.rejects(api.salvar(version,db),/Aguarde/);
  liberar();await assert.rejects(excluindo,/Sem espaço/);
  assert.deepEqual(E,antes);
  const outra=fixture({}, {persistir:async()=>{throw Error('Sincronização pendente')}});
  const base=await outra.api.ler(catalogo);
  await assert.rejects(outra.api.excluir(base.version,'g1'),/pendente/);
  assert.equal(outra.E.gastos.length,0);assert.equal(outra.E.gastosPainel.excluidos.length,1);
  await assert.rejects(outra.api.excluir(base.version,'g1'),/mudaram/);
  assert.equal(outra.E.gastosPainel.excluidos.length,1);
});

test('reimportar extrato não ressuscita compra nem movimento excluído e mantém a origem guardada',async()=>{
  const conta={id:'banco-teste',name:'Banco de teste',type:'banco',owner:'pessoal'};
  const {api,E}=fixture({gastos:[],gastosPainel:{accounts:[conta]}});
  let {version,db}=await api.ler(catalogo);setContas(db.accounts,db);
  const doc={id:'arquivo',account:conta.id,from:'2030-11-01',to:'2030-11-30',hash:'arquivo-teste'};
  const input=[{desc:'Compra A',date:'2030-11-09',amount:1234,kind:'compra',ref:'ref-a',bankType:'Pix enviado'},
    {desc:'Transferência B',date:'2030-11-10',amount:2000,kind:'transferencia',ref:'ref-b',bankType:'Pix enviado'}];
  const novos=preparar(db,doc,input).map(({dup,similar,include,proposta,...r})=>({...r,cat:'Casa'}));
  db.docs.push(doc);db.rows.push(...novos);
  ({version,db}=await api.salvar(version,db));
  ({version,db}=await api.excluir(version,novos[0].id));
  ({version,db}=await api.excluir(version,novos[1].id));
  assert.equal(E.gastos.length,0);assert.equal(E.gastosPainel.movimentos.length,0);
  assert.deepEqual(E.gastosPainel.excluidos.map(x=>[x.linha.key,x.linha.ref,x.linha.doc]),novos.map(x=>[x.key,x.ref,x.doc]));
  setContas(db.accounts,db);
  const reimportados=preparar(db,doc,input);assert.ok(reimportados.every(r=>r.dup));
  const forjado=structuredClone(db);forjado.rows.push({...novos[0],id:'novo-id'});
  await assert.rejects(api.salvar(version,forjado),/já importado/);
});

test('fatura excluída continua na conferência CSV e não volta aos totais',async()=>{
  const original=gasto({id:'fatura-ficticia',data:'',idImportacaoFatura:'0000000000000099',pago:'Cartão Itaú',importacaoFatura:{banco:'Itaú',dataCompra:'2030-10-15'}});
  const {api,E}=fixture({gastos:[original]});
  const {version}=await api.ler(catalogo);await api.excluir(version,original.id);
  const a=setup(),mod=a.run('GastosImportacao');
  const plano=mod.planejar([original],globalThis.GastosConta.gastosParaConferencia(E));
  assert.equal(plano.novos.length,0);assert.equal(plano.ignorados.length,1);
  assert.equal(E.gastos.length,0);
});

test('corrigir data da fatura pela origem conserva mês original, compra e identidade sem gravar ao abrir',()=>{
  const a=central();
  a.run("E.gastos=[{id:'fatura-origem',mes:'2030-11',oque:'Compra de ensaio',classe:'Casa',valor:123.45,idImportacaoFatura:'0000000000000099',importacaoFatura:{banco:'Itaú',dataCompra:'2030-10-15',parcela:'02/04'},detalheGastos:{sub:'Teste'}}]");
  const original=a.estado().gastos[0];
  a.run("abrirOrigemGastosCentral('fatura-origem','data')");
  assert.deepEqual(a.estado().gastos[0],original);assert.equal(a.ctx.foco,'mes');
  a.document.querySelector('[name=mes]').value='2030-12';
  a.document.querySelector('.ff-form').onsubmit({preventDefault(){}});
  let atual=a.estado().gastos[0];
  assert.equal(atual.id,original.id);assert.equal(atual.mes,'2030-12');assert.equal(atual.data,undefined);
  assert.equal(atual.detalheGastos.statementMonth,'2030-11');assert.equal(atual.detalheGastos.sub,'Teste');
  assert.deepEqual(atual.importacaoFatura,original.importacaoFatura);
  a.run("abrirOrigemGastosCentral('fatura-origem','data')");
  a.document.querySelector('[name=mes]').value='2031-01';
  a.document.querySelector('[name=data]').value='2031-01-01';
  a.document.querySelector('.ff-form').onsubmit({preventDefault(){}});
  atual=a.estado().gastos[0];
  assert.equal(atual.id,original.id);assert.equal(atual.data,'2031-01-01');assert.equal(atual.mes,'2031-01');
  assert.equal(atual.detalheGastos.statementMonth,'2030-11');assert.deepEqual(atual.importacaoFatura,original.importacaoFatura);
  assert.equal(a.run('atualizacoes'),2);
});

test('origem do avião muda a data do mesmo lançamento e fecha sem recriar o iframe',async()=>{
  const a=central();
  await a.run("aviaoGravarRegistro('mensalidades',{id:'mensal-teste',competencia:'2030-10-01',vencimento:'2030-10-10',minhaCota:125.23,status:'Pago',pagoEm:'2030-11-01'})");
  const antes=a.estado().gastos[0];
  assert.deepEqual(simples(a.run('gastosAcoesCentral(E.gastos[0])')),{origem:'Avião',editar:'origem',data:'origem',excluir:'origem'});
  a.run("abrirOrigemGastosCentral(E.gastos[0].id,'data')");
  assert.equal(a.ctx.foco,'pagoEm');assert.equal(a.estado().gastos[0].data,'2030-11-01');
  a.document.querySelector('[data-k=pagoEm]').value='2030-12-02';
  botao(a,'Salvar registro').click();await tick();
  const depois=a.estado();assert.equal(depois.gastos.length,1);assert.equal(depois.gastos[0].id,antes.id);
  assert.equal(depois.gastos[0].data,'2030-12-02');assert.equal(depois.gastos[0].mes,'2030-12');
  assert.equal(depois.aviao.mensalidades[0].pagoEm,'2030-12-02');
  assert.equal(a.document.querySelector('iframe[data-gastos-app]'),a.iframe);assert.equal(a.run('atualizacoes'),1);
});

test('origem só abre exclusão; cancelar preserva dados e confirmar usa histórico do avião',async()=>{
  const a=central();
  await a.run("aviaoGravarRegistro('despesas',{id:'custo-teste',data:'2030-10-10',descricao:'Custo de ensaio',natureza:'avulso',minhaCota:125.23,valorTotal:null,status:'Pago',pagoEm:'2030-11-01'})");
  const antes=a.estado(),id=antes.gastos[0].id;
  a.run("abrirOrigemGastosCentral(E.gastos[0].id,'excluir')");
  assert.equal(a.ctx.foco,'Apagar registro');assert.deepEqual(a.estado(),antes);
  botao(a,'Apagar registro').click();await tick();assert.deepEqual(a.estado(),antes);
  a.ctx.confirm=()=>true;botao(a,'Apagar registro').click();await tick();
  assert.equal(a.estado().gastos.length,0);assert.equal(a.estado().aviao.despesas.length,0);
  assert.equal(a.estado().aviao.registrosExcluidos[0].gasto.id,id);assert.equal(a.run('atualizacoes'),1);
});

test('viagem abre o custo exato, mantém confirmação e exclui origem e gasto juntos',async()=>{
  const a=central();a.run("E.viagens=[{id:'viagem-teste',evento:'Viagem de ensaio',custos:[]}]");
  await a.run("viagemGravarCusto('viagem-teste',{id:'hotel-teste',descricao:'Hotel',categoria:'Hotel',valor:80,situacao:'Pago',pagoEm:'2030-11-05',data:'2030-11-04'})");
  const id=a.estado().gastos[0].id;
  a.run("abrirOrigemGastosCentral(E.gastos[0].id,'excluir')");
  assert.equal(a.ctx.foco,'Apagar registro');assert.equal(a.estado().gastos.length,1);
  a.ctx.confirm=()=>true;botao(a,'Apagar registro').click();await tick();
  const depois=a.estado();assert.equal(depois.viagens[0].custos.length,0);assert.equal(depois.gastos.length,0);
  assert.equal(depois.viagens[0].custosExcluidos[0].gasto.id,id);assert.equal(a.run('atualizacoes'),1);
});

test('ações de imóvel e Saúde refletem operações reais e não habilitam exclusão genérica',async()=>{
  const a=central();
  a.run("E.holdingImoveis=[{id:'imovel-teste',nome:'Imóvel de ensaio',totalCentavos:100000,pagamentos:[{id:'entrada',data:'2030-11-01',valorCentavos:10000,descricao:'Entrada'}]}];E.gastos=[{id:'g-patrimonial',mes:'2030-11',data:'2030-11-01',oque:'Entrada',valor:100,holdingImovelId:'imovel-teste',holdingPagamentoId:'entrada'}]");
  let acoes=simples(a.run('gastosAcoesCentral(E.gastos[0])'));
  assert.equal(acoes.data,'origem');assert.equal(acoes.excluir,undefined);assert.match(acoes.motivo,/saldo.*aquisição/);
  a.run("abrirOrigemGastosCentral('g-patrimonial','data')");assert.equal(a.ctx.foco,'data');
  a.document.querySelector('[data-k=data]').value='2030-12-01';botao(a,'Salvar pagamento').click();await tick();
  assert.equal(a.estado().gastos[0].id,'g-patrimonial');assert.equal(a.estado().gastos[0].data,'2030-12-01');
  assert.equal(a.estado().holdingImoveis[0].pagamentos[0].historico[0].data,'2030-11-01');
  a.run("E.gastos=[{id:'g-saude',mes:'2030-11',data:'2030-11-01',oque:'Consulta de ensaio',valor:100,origemRef:'saude:consulta:teste'}]");
  acoes=simples(a.run('gastosAcoesCentral(E.gastos[0])'));
  assert.equal(acoes.editar,'origem');assert.equal(acoes.excluir,undefined);assert.ok(acoes.motivo);
  assert.throws(()=>a.run("abrirOrigemGastosCentral('g-saude','excluir')"),/consulta/);
});
