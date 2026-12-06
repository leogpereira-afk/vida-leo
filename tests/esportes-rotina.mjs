import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function abrirApp() {
  const app=setup();
  const {document,run}=app;
  // O DOM de teste não implementa seleção nem validação nativas de formulários.
  Object.defineProperty(Object.getPrototypeOf(document.createElement('select')),'value',{
    configurable:true, get(){return [...this.options].find(o=>o.hasAttribute('selected'))?.value ?? this.options[0]?.value ?? ''},
    set(v){for(const o of this.options)o.removeAttribute('selected');[...this.options].find(o=>o.value===String(v))?.setAttribute('selected','')}
  });
  run('var destinoEsporte=document.createElement("div");document.body.appendChild(destinoEsporte);var modalidadeTeste="corrida";tela=()=>{destinoEsporte.replaceChildren();EsportesRotina.render(destinoEsporte,modalidadeTeste)};tela()');
  const botao=nome=>{
    const item=[...document.querySelectorAll('button')].find(b=>b.textContent===nome);
    assert.ok(item,nome);item.onclick();
  };
  const f=()=>document.querySelector('.esr-form');
  const input=nome=>f().querySelector('[name="'+nome+'"]');
  const salvar=()=>{f().reportValidity=()=>true;f().onsubmit({preventDefault(){}});assert.equal(f(),null,document.querySelector('.esr-erro')?.textContent)};
  return {document,run,botao,f,input,salvar};
}

test('um local compartilhado tem uma só mensalidade, data completa em Gastos e horários por modalidade',()=>{
  const {document,run,botao,f,input,salvar}=abrirApp();
  botao('Novo local');
  input('nome').value='Espaço exemplo';
  input('professor').value='Instrutor exemplo';
  input('contato').value='Recepção';
  f().querySelector('input[value=hyrox]').checked=true;
  input('assinatura').value='nova';input('assinatura').onchange();
  input('valor').value='128,45';input('vencimento').value='2096-01-31';salvar();
  assert.equal(run('E.assinaturas.length'),1);
  assert.equal(run('fixoMensal("2095-12")'),0);
  assert.equal(run('fixoMensal("2096-01")'),128.45);
  assert.equal(run('E.gastos.length'),0);
  assert.equal(run('EsportesRotina.vencimento(E.assinaturas[0],"2096-02-01")'),'2096-02-29');
  botao('Novo horário');
  input('dia').value='2';input('hora').value='07:30';salvar();
  assert.match(document.querySelector('.esr').textContent,/Terça-feira às 07:30/);
  run('modalidadeTeste="hyrox";tela()');
  assert.match(document.querySelector('.esr').textContent,/Espaço exemplo/);
  assert.doesNotMatch(document.querySelector('.esr').textContent,/Terça-feira às 07:30/);
  botao('Editar local');input('valor').value='129,80';salvar();
  assert.equal(run('E.assinaturas.length'),1);
  assert.equal(run('E.assinaturas[0].valor'),129.8);
  run('var painelTeste=document.createElement("div");vGastos(painelTeste);document.body.appendChild(painelTeste)');
  assert.equal(document.querySelector('.esr-vencimento').textContent,'31/01/2096');
  const diaGastos=document.querySelector('[data-bid=gt-assin] [data-k="dia"]');
  diaGastos.value='15';diaGastos.dispatchEvent(new document.defaultView.Event('change',{bubbles:true}));
  assert.equal(run('EsportesRotina.vencimento(E.assinaturas[0], "2096-02-01")'),'2096-02-15');
});

test('vincular e desvincular uma assinatura existente conserva o registro financeiro',()=>{
  const {run,botao,input,salvar}=abrirApp();
  run('E.assinaturas=[{id:"assinatura-a",nome:"Academia teste",ciclo:"Mensal",valor:120,dia:12,status:"Ativa"}]');
  botao('Novo local');input('nome').value='Academia teste';
  input('assinatura').value='assinatura-a';input('assinatura').onchange();salvar();
  assert.equal(run('E.esportesLocais[0].assinaturaId'),'assinatura-a');
  botao('Editar local');input('assinatura').value='';input('assinatura').onchange();salvar();
  assert.equal(run('E.esportesLocais[0].assinaturaId'),'');
  assert.equal(run('E.assinaturas.length'),1);
  assert.equal(run('E.assinaturas[0].valor'),120);
  botao('Editar local');input('assinatura').value='assinatura-a';input('assinatura').onchange();salvar();
  run('E.assinaturas=[];tela()');
  botao('Editar local');input('nome').value='Local sem mensalidade';salvar();
  assert.equal(run('E.esportesLocais[0].assinaturaId'),'');
});

test('falha na persistência conserva local, assinatura e horário e permite tentar de novo',()=>{
  const {run,document,botao,f,input,salvar}=abrirApp();
  run('var gravarOriginal=guardarEstadoLocal;var listaOriginal=E.assinaturas;var mtOriginal=E._mt;guardarEstadoLocal=()=>{throw Error("Armazenamento cheio")}');
  botao('Novo local');input('nome').value='Local de exemplo';
  input('assinatura').value='nova';input('assinatura').onchange();input('valor').value='45';input('vencimento').value='2099-05-10';
  f().reportValidity=()=>true;f().onsubmit({preventDefault(){}});
  assert.match(f().querySelector('[role=alert]').textContent,/Armazenamento cheio/);
  assert.equal(run('E.assinaturas === listaOriginal && E.assinaturas.length===0 && E.esportesLocais.length===0 && E._mt===mtOriginal'),true);

  // Uma atualização em outra área durante o rascunho não pode ser desfeita pela nova tentativa.
  run('E.agenda.push({id:"outra-area"});guardarEstadoLocal=gravarOriginal');salvar();
  assert.equal(run('E.assinaturas.length === 1 && E.esportesLocais.length === 1 && E.agenda.some(a=>a.id==="outra-area")'),true);
  botao('Editar local');input('professor').value='Professor de exemplo';input('valor').value='50';
  run('guardarEstadoLocal=()=>{throw Error("Armazenamento cheio")}');
  f().reportValidity=()=>true;f().onsubmit({preventDefault(){}});
  assert.equal(run('E.assinaturas[0].valor'),45);assert.equal(run('E.esportesLocais[0].professor'),'');
  run('guardarEstadoLocal=gravarOriginal');salvar();
  assert.equal(run('E.assinaturas[0].valor'),50);assert.equal(run('E.esportesLocais[0].professor'),'Professor de exemplo');

  botao('Novo horário');input('dia').value='4';input('hora').value='08:00';salvar();
  run('confirm=()=>true;guardarEstadoLocal=()=>{throw Error("Armazenamento cheio")}');
  botao('Remover horário');
  assert.equal(run('E.esportesHorarios.length'),1);assert.match(document.querySelector('.esr-horario [role=alert]').textContent,/Armazenamento cheio/);
  run('guardarEstadoLocal=gravarOriginal');botao('Remover horário');assert.equal(run('E.esportesHorarios.length'),0);
});
