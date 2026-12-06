import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';
function ambiente(){const s=setup();s.run(`E.tratamentos=[{id:'item-demo',oque:'Item fictício',tipo:'Medicamento',status:'Em andamento',unidade:'unidade',estoqueInicial:0}];E.gastos=[];agendaPush=()=>{};var tCompra=E.tratamentos[0];var dadosCompra={valor:42.5,quantidade:10,data:hoje(),marca:'Exemplo',situacao:'Pendente',pagoEm:''};`);return s;}
test('pendente não gera gasto; confirmação repetida e edição preservam um único lançamento',()=>{const {run}=ambiente();run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,false)`);assert.equal(run('E.gastos.length'),0);assert.equal(run('linhasComprasSaude(E.tratamentos)[0].comprado'),false);run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true);salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,valor:51},true)`);assert.equal(run('E.gastos.length'),1);assert.equal(run('tCompra.compras.length'),1);assert.equal(run('E.gastos[0].valor'),51);assert.equal(run('E.gastos[0].situacao'),'Pendente');assert.equal(run('E.gastos[0].id'),'gasto-compra-demo');assert.equal(run('tCompra.pedidoCompra'),undefined);});
test('gasto já lançado é reutilizado e conserva valor, pagamento e metadados',()=>{const {run}=ambiente();run(`E.gastos=[{id:'existente',oque:'Despesa fictícia',valor:80,data:'2026-01-02',mes:'2026-01',situacao:'Pago',pagoEm:'2026-01-02',obs:'Preservar'}];salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,valor:'',existente:'existente'},true)`);assert.equal(run('E.gastos.length'),1);assert.equal(run('E.gastos[0].obs'),'Preservar');assert.equal(run('E.gastos[0].valor'),80);assert.equal(run('E.gastos[0].situacao'),'Pago');assert.equal(run('E.gastos[0].data'),'2026-01-02');run(`E.gastos[0].valor=90`);assert.equal(run(`valorSaude('saude:compra:compra-demo',tCompra.compras[0])`),90);});
test('gasto vinculado a outro registro não pode ser apropriado',()=>{const {run}=ambiente();run(`E.gastos=[{id:'outro',valor:30,origemRef:'saude:consulta:exemplo'}]`);assert.throws(()=>run(`salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,existente:'outro'},true)`),/vinculado/);assert.equal(run('tCompra.compras'),undefined);});
test('desfazer compra própria retira gasto e restaurar mantém ID, sem duplicar',()=>{const {run}=ambiente();run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true);E.gastos[0].obs='Observação preservada';desfazerCompraListaSaude(tCompra,'compra-demo')`);assert.equal(run('E.gastos.length'),0);assert.equal(run('tCompra.compras.length'),0);assert.equal(run('SaudeTratamentos.saldo(tCompra)'),0);run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true)`);assert.equal(run('E.gastos.length'),1);assert.equal(run('E.gastos[0].id'),'gasto-compra-demo');assert.equal(run('E.gastos[0].obs'),'Observação preservada');});
test('desfazer compra com gasto preexistente somente remove vínculo',()=>{const {run}=ambiente();run(`E.gastos=[{id:'existente',valor:80,situacao:'Pago',obs:'Manter'}];salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,existente:'existente'},true);desfazerCompraListaSaude(tCompra,'compra-demo')`);assert.equal(run('E.gastos.length'),1);assert.equal(run('E.gastos[0].origemRef'),undefined);assert.equal(run('E.gastos[0].obs'),'Manter');assert.equal(run('tCompra.pedidoCompra.existente'),'existente');run(`salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,existente:tCompra.pedidoCompra.existente},true)`);assert.equal(run('E.gastos.length'),1);});
test('não desfaz compra já consumida nem reduz abaixo do consumo',()=>{const {run}=ambiente();run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true);tCompra.usos=[{id:'uso-demo',quantidade:8}]`);assert.throws(()=>run(`desfazerCompraListaSaude(tCompra,'compra-demo')`),/consumido/);assert.throws(()=>run(`salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,quantidade:3},true)`),/consumo/);assert.equal(run('tCompra.compras[0].quantidade'),10);assert.equal(run('E.gastos.length'),1);});
test('falha de armazenamento reverte compra, gasto e versão juntos',()=>{const {run,ctx}=ambiente();const antes=run('JSON.stringify({t:tCompra,g:E.gastos,mt:E._mt})');ctx.localStorage.setItem=()=>{throw Error('Armazenamento indisponível')};assert.throws(()=>run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true)`));assert.equal(run('JSON.stringify({t:tCompra,g:E.gastos,mt:E._mt})'),antes);});
test('campos inválidos não alteram compras nem gastos',()=>{const {run}=ambiente();for(const campos of [`valor:-1`,`valor:NaN`,`valor:''`,`quantidade:0`,`data:'2099-01-01'`,`situacao:'Pago',pagoEm:''`])assert.throws(()=>run(`salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,${campos}},true)`));assert.equal(run('E.gastos.length'),0);assert.equal(run('tCompra.compras'),undefined);});
test('compra paga usa data informada; quantidade desconhecida continua desconhecida',()=>{const {run}=ambiente();run(`salvarCompraListaSaude(tCompra,'compra-demo',{...dadosCompra,quantidade:'',situacao:'Pago',pagoEm:hoje()},true)`);assert.equal(run('E.gastos[0].situacao'),'Pago');assert.equal(run('E.gastos[0].pagoEm'),run('hoje()'));assert.equal(run('SaudeTratamentos.saldo(tCompra)'),null);});
test('lista separa pendentes e comprados com totais e filtros',()=>{const {run}=ambiente();run(`E.tratamentos.push({id:'b',oque:'Outro exemplo',tipo:'Suplemento',status:'Em andamento',unidade:'unidade'});salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true);var quadroCompra=quadroComprasSaude(E.tratamentos)`);assert.equal(run(`quadroCompra.querySelectorAll('.compra-saude-linha').length`),2);assert.match(run('quadroCompra.textContent'),/Pendentes · 1/);run(`[...quadroCompra.querySelectorAll('button')].find(b=>b.textContent==='Pendentes · 1').click()`);assert.equal(run(`quadroCompra.querySelectorAll('.compra-saude-linha').length`),1);assert.match(run(`quadroCompra.querySelector('.compra-saude-linha').textContent`),/Outro exemplo/);run(`[...quadroCompra.querySelectorAll('button')].find(b=>b.textContent==='Comprados · 1').click()`);assert.match(run(`quadroCompra.querySelector('.compra-saude-linha').textContent`),/Item fictício/);});
test('pendências ficam restritas aos itens do plano, sem presumir reposição já comprada',()=>{const {run}=ambiente();assert.equal(run(`linhasComprasSaude([tCompra]).length`),1);run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true)`);assert.equal(run(`linhasComprasSaude([tCompra]).filter(l=>!l.comprado).length`),0);run(`tCompra.pedidoCompra={id:'reposicao',valor:50}`);assert.equal(run(`linhasComprasSaude([tCompra]).length`),2);assert.equal(run(`linhasComprasSaude([]).length`),0);});
test('correção no histórico preserva a origem do gasto criado pela lista',()=>{const {run}=ambiente();run(`salvarCompraListaSaude(tCompra,'compra-demo',dadosCompra,true);SaudeTratamentos.registrarCompra(tCompra,{...dadosCompra,quantidade:12},'compra-demo');desfazerCompraListaSaude(tCompra,'compra-demo')`);assert.equal(run('E.gastos.length'),0);assert.equal(run('tCompra.pedidoCompra.quantidade'),12);assert.equal(run('tCompra.pedidoCompra.gastoRetirado.id'),'gasto-compra-demo');});

test('compra por data e valor sem unidade preserva a falta de quantidade e a situação do remédio',()=>{
  const a=ambiente();
  a.run("delete tCompra.unidade; delete tCompra.estoqueInicial; tCompra.status='A confirmar'; comprarTratamento(tCompra)");
  const form=a.document.querySelector('.trat-form');
  form.querySelector('[name=valor]').value='1.234,50';
  form.querySelector('[name=local]').value='Farmácia de exemplo';
  form.onsubmit({preventDefault(){}});
  form.onsubmit({preventDefault(){}});
  const gravado=JSON.parse(a.run('JSON.stringify(tCompra)'));
  assert.equal(gravado.compras.length,1);
  assert.equal(gravado.compras[0].data,a.run('hoje()'));
  assert.equal(gravado.compras[0].valor,1234.5);
  assert.equal(gravado.compras[0].quantidade,null);
  assert.equal(gravado.compras[0].local,'Farmácia de exemplo');
  assert.equal(gravado.status,'A confirmar');
  assert.equal(a.run('E.gastos.length'),0);
});

test('lista de Tratamentos leva o local da compra à ficha e preserva o mesmo gasto ao corrigir a loja',()=>{
  const a=ambiente();
  a.run("tela=()=>{};salvarCompraListaSaude(tCompra,'compra-da-lista',{...dadosCompra,local:'Farmácia do bairro'},false)");
  const abrir=confirmar=>{
    a.run('formularioCompraListaSaude(linhasComprasSaude([tCompra])[0],'+confirmar+')');
    return a.document.querySelector('.compra-saude-form');
  };
  const confirmar=abrir(true);
  assert.equal(confirmar.querySelector('[name=local]').value,'Farmácia do bairro');
  confirmar.onsubmit({preventDefault(){}});
  assert.equal(confirmar.querySelector('[role=alert]').textContent,'');
  const editar=abrir(false);
  editar.querySelector('[name=local]').value='  Farmácia da praça  ';
  editar.onsubmit({preventDefault(){}});
  assert.equal(editar.querySelector('[role=alert]').textContent,'');
  assert.equal(a.run('tCompra.compras.length'),1);
  assert.equal(a.run('E.gastos.length'),1);
  assert.equal(a.run('tCompra.compras[0].local'),'Farmácia da praça');
  assert.equal(a.run('tCompra.compras[0].valor'),42.5);
  assert.equal(a.run('tCompra.compras[0].marca'),'Exemplo');
});

test('completar a quantidade de uma compra sem unidade reaproveita a compra e não redefine uma unidade com movimentos',()=>{
  const a=ambiente();
  a.run("delete tCompra.unidade; delete tCompra.estoqueInicial; tCompra.compras=[{id:'recebido',data:hoje(),valor:20,quantidade:null}]; comprarTratamento(tCompra,tCompra.compras[0]);");
  const form=a.document.querySelector('.trat-form');
  form.querySelector('[name=quantidade]').value='10';
  form.onsubmit({preventDefault(){}});
  assert.match(form.querySelector('[role=alert]').textContent,/unidade/i);
  assert.equal(a.run('tCompra.compras[0].quantidade'),null);
  form.querySelector('[name=unidade]').value='comprimidos';
  form.onsubmit({preventDefault(){}});
  assert.equal(a.run('tCompra.compras.length'),1);
  assert.equal(a.run('tCompra.unidade'),'comprimidos');
  assert.equal(a.run('SaudeTratamentos.saldo(tCompra)'),10);
  assert.equal(a.run('SaudeTratamentos.podeDefinirUnidade(tCompra)'),false);
});

test('corrigir a segunda compra antiga sem ID preserva a primeira e a quantidade de movimentos',()=>{
  const a=ambiente();
  a.run("tCompra.compras=[{data:hoje(),valor:25},{data:hoje(),valor:45}]; comprarTratamento(tCompra,tCompra.compras[1])");
  assert.equal(a.run("tCompra.compras.some(c=>c.id)"),false);
  const form=a.document.querySelector('.trat-form');
  form.querySelector('[name=quantidade]').value='-5';
  form.onsubmit({preventDefault(){}});
  assert.match(form.querySelector('[role=alert]').textContent,/positiva/);
  form.querySelector('[name=quantidade]').value='';
  form.querySelector('[name=valor]').value='48,80';
  form.onsubmit({preventDefault(){}});
  assert.equal(a.run('tCompra.compras.length'),2);
  assert.equal(a.run('tCompra.compras[0].valor'),25);
  assert.equal(a.run('tCompra.compras[0].id'),undefined);
  assert.ok(a.run('tCompra.compras[1].id'));
  assert.equal(a.run('tCompra.compras[1].valor'),48.8);
});
