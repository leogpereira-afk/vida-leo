import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function iniciar(itens=[]){
  const app=setup();
  app.ctx.itensTeste=itens;
  app.run("E.tratamentos=itensTeste;E.gastos=[];E.peso=[];E.consultas=[];tela=()=>{};atual='saude';abaSaude='medicamentos';var recebido=null");
  return app;
}
const plano=id=>({id,oque:'Plano '+id,tipo:'Plano de tratamento'});
const med=(id,c)=>({id,oque:'Item '+id,tipo:'Medicamento',status:'A confirmar',...c});
const abrir=(a,indice)=>a.run("editarTratamento(E.tratamentos["+indice+"],null,{catalogo:true,tipo:'Suplemento',aoSalvar:item=>{recebido=item}})");
const form=a=>a.document.querySelector('.trat-form');
const campo=(a,k)=>form(a).querySelector('[name='+k+']');
const selecionar=(a,k,v)=>{
  const s=campo(a,k),op=[...s.options].find(o=>o.value===v);
  assert.ok(op,'opção presente: '+k+' = '+v);op.selected=true;
};
const enviar=a=>form(a).onsubmit({preventDefault(){}});

test('novo suplemento permite escolher plano, entrega o item gravado e permanece em Medicamentos',()=>{
  const a=iniciar([plano('p'),med('avulso')]);
  abrir(a,99);
  assert.deepEqual([...campo(a,'tipo').options].map(o=>o.value),['Medicamento','Suplemento']);
  assert.equal(campo(a,'tipo').value,'Suplemento');
  assert.deepEqual([...campo(a,'origemTratamentoId').options].map(o=>o.value),['','p']);
  campo(a,'oque').value='Suplemento fictício';selecionar(a,'origemTratamentoId','p');enviar(a);
  assert.equal(a.run('E.tratamentos.length'),3);
  assert.equal(a.run('recebido===E.tratamentos[2]'),true);
  assert.equal(a.run('recebido.origemTratamentoId'),'p');
  assert.equal(a.run('recebido.historicoSituacao'),undefined);
  assert.equal(a.run('abaSaude'),'medicamentos');
});

test('preserva tipo, situação e origem ausentes no legado, e permite classificar e vincular explicitamente',()=>{
  const a=iniciar([plano('p'),{id:'legado',oque:'Legado',origemTratamentoId:'pai-a-conferir'}]);
  abrir(a,1);assert.equal(campo(a,'tipo').value,'');
  assert.equal(campo(a,'origemTratamentoId').value,'pai-a-conferir');
  campo(a,'oque').value='Fictício';enviar(a);
  assert.equal(a.run('recebido.tipo'),undefined);
  assert.equal(a.run('recebido.status'),undefined);
  assert.equal(a.run('recebido.origemTratamentoId'),'pai-a-conferir');
  abrir(a,1);selecionar(a,'tipo','Medicamento');selecionar(a,'origemTratamentoId','p');selecionar(a,'status','Em andamento');enviar(a);
  assert.equal(a.run('recebido.tipo'),'Medicamento');
  assert.equal(a.run('recebido.origemTratamentoId'),'p');
  assert.equal(a.run('recebido.historicoSituacao[0].de'),'');
  assert.equal(a.run('recebido.historicoSituacao[0].para'),'Em andamento');
  abrir(a,1);selecionar(a,'origemTratamentoId','');enviar(a);
  assert.ok(!a.run('recebido.origemTratamentoId'));
  assert.equal(a.run('recebido.historicoSituacao.length'),1);
});

test('revalida vínculo ao salvar, rejeita filho como pai e conserva o plano anterior',()=>{
  const a=iniciar([plano('p'),plano('alvo'),med('m',{origemTratamentoId:'p'})]);
  abrir(a,2);selecionar(a,'origemTratamentoId','alvo');
  a.run("E.tratamentos[1].origemTratamentoId='m'");
  enviar(a);assert.match(form(a).querySelector('[role=alert]').textContent,/plano/i);
  assert.equal(a.run('E.tratamentos[2].origemTratamentoId'),'p');
  assert.equal(a.run('recebido'),null);
});

test('confirmar uso grava uma transição; erro de registro ou de persistência reverte movimento e histórico',()=>{
  const a=iniciar([med('m',{unidade:'un',estoqueInicial:2})]);
  a.run("var t=E.tratamentos[0], dados={data:'2020-01-01',hora:'09:00',quantidade:1,confirmarEmUso:true}");
  assert.throws(()=>a.run('registrarUsoTratamento(t,{...dados,quantidade:5})'),/estoque/);
  assert.equal(a.run('t.historicoSituacao'),undefined);
  a.run('registrarUsoTratamento(t,dados);registrarUsoTratamento(t,{...dados,hora:"11:00"})');
  assert.equal(a.run('t.usos.length'),2);
  assert.equal(a.run('t.historicoSituacao.length'),1);
  assert.equal(a.run('t.historicoSituacao[0].de'),'A confirmar');
  assert.ok(Number.isFinite(Date.parse(a.run('t.historicoSituacao[0].em'))));
  const antes=a.run('JSON.stringify(t)');
  abrir(a,0);selecionar(a,'status','Pausado');
  a.ctx.localStorage.setItem=()=>{throw Error('Falha fictícia')};
  enviar(a);
  assert.match(form(a).querySelector('[role=alert]').textContent,/Falha fictícia/);
  assert.equal(a.run('JSON.stringify(t)'),antes);
});

test('prever programação não toca no histórico; confirmar suplemento grava somente mudança real',()=>{
  const a=iniciar([med('s',{tipo:'Suplemento',historicoSituacao:[{de:'Em andamento',para:'A confirmar',em:'2020-01-01T00:00:00Z'}]})]);
  a.run("var t=E.tratamentos[0], conf={programacaoTipo:'diario',inicio:'2020-01-01',consumoPorCiclo:1,unidade:'un',horariosUso:['08:00'],confirmarEmUso:true}");
  const antes=a.run('JSON.stringify(t)');
  a.run("configurarProgramacaoTratamento({...t},conf)");
  assert.equal(a.run('JSON.stringify(t)'),antes);
  a.run('tratamentoCommit(t,()=>configurarProgramacaoTratamento(t,conf));tratamentoCommit(t,()=>configurarProgramacaoTratamento(t,conf))');
  assert.equal(a.run('t.historicoSituacao.length'),2);
  assert.equal(a.run('t.historicoSituacao[1].para'),'Em andamento');
});

test('trocar plano conserva movimentos e permite a primeira unidade em compra sem quantidade',()=>{
  const a=iniciar([plano('a'),plano('b'),med('m',{origemTratamentoId:'a',compras:[{id:'c',data:'2020-01-01',valor:4.50,quantidade:null}]})]);
  const antes=a.run('JSON.stringify(E.tratamentos[2].compras)');
  abrir(a,2);selecionar(a,'origemTratamentoId','b');campo(a,'unidade').value='un';enviar(a);
  assert.equal(a.run('recebido.unidade'),'un');
  assert.equal(a.run('recebido.origemTratamentoId'),'b');
  assert.equal(a.run('JSON.stringify(recebido.compras)'),antes);
  assert.equal(a.run('recebido.usos'),undefined);
  assert.equal(a.run('recebido.historicoSituacao'),undefined);
});

test('edição de item que foi substituído não sobrescreve dados mais recentes',()=>{
  const a=iniciar([med('m')]);
  abrir(a,0);a.run("E.tratamentos[0]={...E.tratamentos[0],oque:'Mais recente'}");
  campo(a,'oque').value='Rascunho';enviar(a);
  assert.match(form(a).querySelector('[role=alert]').textContent,/Reabra/);
  assert.equal(a.run('E.tratamentos[0].oque'),'Mais recente');
  assert.equal(a.run('recebido'),null);
});

test('atalho da ficha abre a categoria pelo ID certo só para remédios e suplementos',()=>{
  for(const tipo of ['Medicamento','Suplemento','Procedimento']){
    const a=iniciar([med('alvo',{tipo,status:'Em andamento'})]);
    a.run("var abriu='';function saudeAbrirMedicamento(id){abriu=id};document.body.append(quadroItensTratamento(E.tratamentos,null))");
    const atalho=[...a.document.querySelectorAll('button')].find(b=>b.textContent==='Ver em Medicamentos');
    if(tipo==='Procedimento')assert.equal(atalho,undefined);
    else {assert.ok(atalho);atalho.click();assert.equal(a.run('abriu'),'alvo')}
  }
});
