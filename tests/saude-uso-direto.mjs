import {test} from 'node:test';import assert from 'node:assert/strict';import {setup} from './helpers/dom.mjs';
function app(extra=''){const a=setup();a.run(`tela=()=>{};atual='saude';E.tratamentos=[];var t={id:'item-exemplo',oque:'Medicamento fictício',tipo:'Medicamento',status:'Em andamento',unidade:'unidade',estoqueInicial:5,consumoPorCiclo:1};E.tratamentos=[t];${extra};document.body.append(quadroItensTratamento([t],{}))`);return a}
function enviar(a){const f=a.document.querySelector('[data-uso-direto]');assert.ok(f,'formulário visível na ficha');f.onsubmit({preventDefault(){}});return f}
test('registra quantidade na própria ficha sem abrir janela e atualiza aviso',()=>{const a=app(),f=a.document.querySelector('[data-uso-direto]');assert.ok(f);f.querySelector('[name=quantidade]').value='2';enviar(a);assert.equal(a.document.querySelector('[role=dialog]'),null);assert.equal(a.run('t.usos[0].quantidade'),2);assert.equal(a.run('SaudeTratamentos.saldo(t)'),3);assert.match(a.document.querySelector('[data-alerta-reposicao]').textContent,/3.*und/);assert.equal(a.document.querySelector('[data-alerta-reposicao]').dataset.nivel,'atencao')});
test('registro direto requer confirmação de início sem perder os valores preenchidos',()=>{const a=app("t.status='A confirmar'"),f=a.document.querySelector('[data-uso-direto]');assert.ok(f);f.querySelector('[name=quantidade]').value='1';enviar(a);assert.equal(a.run('(t.usos||[]).length'),0);assert.equal(f.querySelector('[name=quantidade]').value,'1');f.querySelector('[name=confirmarEmUso]').checked=true;enviar(a);assert.equal(a.run('t.status'),'Em andamento');assert.equal(a.run('t.usos.length'),1)});
test('alerta diferencia quantidade desconhecida, estoque baixo, falta e limite cadastrado',()=>{const a=app();assert.equal(a.run('SaudeTratamentos.alertaReposicao({...t,estoqueInicial:""}).nivel'),'pendente');assert.equal(a.run('SaudeTratamentos.alertaReposicao({...t,estoqueInicial:0}).nivel'),'critico');assert.equal(a.run('SaudeTratamentos.alertaReposicao({...t,estoqueInicial:2}).usosRestantes'),2);assert.equal(a.run('SaudeTratamentos.alertaReposicao({...t,estoqueInicial:10,alertaEstoque:12}).nivel'),'atencao');assert.equal(a.run('SaudeTratamentos.alertaReposicao({...t,estoqueInicial:4,alertaEstoque:1}).nivel'),'ok')});
test('saldo desconhecido oferece completar a compra existente sem inventar estoque',()=>{
  const a=app("t.estoqueInicial='';t.compras=[{id:'compra',data:'2020-01-01',marca:'Marca fictícia',quantidade:null}]");
  a.document.querySelector('[data-completar-compra]').click();
  const modal=a.document.querySelector('[role=dialog]');
  assert.match(modal.textContent,/Corrigir compra/);
  assert.equal(modal.querySelector('[name=marca]').value,'Marca fictícia');
  assert.equal(a.run('SaudeTratamentos.saldo(t)'),null);
  modal.querySelector('[name=quantidade]').value='5';
  modal.querySelector('form').onsubmit({preventDefault(){}});
  assert.equal(a.run('t.compras.length'),1);
  assert.equal(a.run('t.compras[0].id'),'compra');
  assert.equal(a.run('SaudeTratamentos.saldo(t)'),5);
});
test('falha de gravação mantém o formulário direto e reverte o lançamento',()=>{const a=app();a.ctx.localStorage.setItem=()=>{throw Error('Sem espaço')};const f=enviar(a);assert.equal(a.run('(t.usos||[]).length'),0);assert.equal(a.run('SaudeTratamentos.saldo(t)'),5);assert.match(f.querySelector('[role=alert]').textContent,/Sem espaço/)});
