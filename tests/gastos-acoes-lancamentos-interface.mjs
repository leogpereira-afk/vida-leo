import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio, nomeMes, shift} from '../publico/gastos/modelo.mjs';

const month = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Sao_Paulo'}).slice(0, 7);
const nextMonth = shift(month, 1);
const tick = () => new Promise(resolve => setImmediate(resolve));
const compact = value => value.replace(/\s/g, '');
let session = 0;
const row = (id, extras = {}) => ({
  id, desc:'Pagamento de teste '+id, date:month+'-10', amount:12000,
  account:'banco-teste', owner:'pessoal', kind:'compra', cat:'Casa', sub:'',
  cycle:'Avulsa', ...extras
});

async function fixture(t, rows, {plans = []} = {}) {
  const html = readFileSync(new URL('../publico/gastos/index.html', import.meta.url), 'utf8');
  const {document, window} = parseHTML(html);
  window.HTMLElement.prototype.scrollIntoView = function() {};
  const dialog = document.querySelector('#modal');
  dialog.showModal = () => {dialog.open = true};
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(new window.Event('close'));
  };
  const initial = bancoDeGastosVazio();
  initial.accounts = [{id:'banco-teste', name:'Banco de teste', type:'banco', owner:'pessoal'}];
  initial.owners = [{id:'pessoal', name:'Pessoal'}];
  initial.cats = {Casa:[], Alimentação:[]};
  initial.rows = rows;
  initial.plans = plans;
  let persisted = structuredClone(initial);
  let version = 1;
  let deleteError = null;
  const calls = {saves:[], deletes:[], origins:[]};
  const snapshot = () => ({version, db:structuredClone(persisted)});
  const host = {
    ler:async () => snapshot(),
    salvar:async (revision, next) => {
      assert.equal(revision, version, 'A edição usa a revisão mais recente da conta');
      calls.saves.push(structuredClone(next));
      persisted = structuredClone(next);
      version++;
      return snapshot();
    },
    excluir:async (revision, id) => {
      assert.equal(revision, version, 'A exclusão usa a revisão mais recente da conta');
      calls.deletes.push({revision, id});
      if (deleteError) throw deleteError;
      assert.ok(persisted.rows.some(record => record.id === id));
      persisted.rows = persisted.rows.filter(record => record.id !== id);
      version++;
      return snapshot();
    },
    abrirOrigem:async (revision, id, action) => {
      assert.equal(revision, version);
      calls.origins.push({revision, id, action});
    }
  };
  const previous = Object.fromEntries(['window', 'document', 'parent'].map(name => [name, {
    present:Object.hasOwn(globalThis, name), value:globalThis[name]
  }]));
  const timers = new Set();
  const nativeSetTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (...args) => {
    const handle = nativeSetTimeout(...args);
    timers.add(handle);
    return handle;
  });
  Object.assign(globalThis, {window, document, parent:{CentralGastos:host}});
  // O FormData nativo do Node não recebe o formulário DOM do linkedom.
  t.mock.method(globalThis, 'FormData', function(form) {
    return new URLSearchParams([...form.querySelectorAll('[name]')]
      .filter(input => !input.disabled && !(['checkbox', 'radio'].includes(input.type) && !input.checked))
      .map(input => [input.name, input.value]));
  });
  t.after(() => {
    // Avisos de sucesso somem após alguns segundos; não devem atravessar um DOM descartado.
    for (const handle of timers) clearTimeout(handle);
    for (const [name, prior] of Object.entries(previous)) {
      if (prior.present) globalThis[name] = prior.value;
      else delete globalThis[name];
    }
  });
  await import('../publico/gastos/app.mjs?acoes-teste='+session++);
  await window.atualizarGastosDaCentral();
  const select = selector => document.querySelector(selector);
  const button = (action, id, root = document) => root.querySelector('[data-a="'+action+'"]'+(id ? '[data-id="'+id+'"]' : ''));
  const submit = async form => {
    assert.ok(form, 'O formulário da ação está disponível');
    form.dispatchEvent(new window.Event('submit', {bubbles:true, cancelable:true}));
    await tick();
  };
  const menu = id => {
    const action = button('rowActions', id);
    assert.ok(action, 'Cada lançamento apresenta um botão de ações');
    action.click();
    assert.equal(dialog.open, true);
  };
  const current = () => button('currentMonth').click();
  return {
    document, window, dialog, select, button, submit, menu, current, calls,
    state:() => structuredClone(persisted),
    total:() => compact(select('.cards .highlight strong').textContent),
    listed:() => [...document.querySelectorAll('#table [data-a="rowActions"]')].map(item => item.dataset.id),
    failDelete:error => {deleteError = error}
  };
}

test('o menu da linha oferece as três ações e editar atualiza os valores da mesma conta', async t => {
  const original = row('principal', {desc:'Condomínio de teste', amount:12000});
  const fx = await fixture(t, [original, row('vizinho', {amount:3000})]);
  assert.equal(fx.total(), 'R$150,00');
  fx.menu(original.id);
  for (const [action, label] of [['edit', /Editar/], ['changeDate', /Mudar data/], ['deleteRow', /Excluir/]]) {
    const command = fx.button(action, original.id, fx.dialog);
    assert.ok(command, 'Comando '+action+' disponível no menu');
    assert.match(command.textContent, label);
  }
  fx.button('edit', original.id, fx.dialog).click();
  const form = fx.select('#editform');
  assert.ok(form);
  form.querySelector('[name="desc"]').value = 'Condomínio ajustado';
  form.querySelector('[name="amount"]').value = '145.50';
  await fx.submit(form);
  assert.equal(fx.dialog.open, false);
  assert.equal(fx.calls.saves.length, 1);
  assert.equal(fx.calls.deletes.length, 0);
  assert.equal(fx.total(), 'R$175,50');
  const saved = fx.state().rows.find(record => record.id === original.id);
  assert.equal(saved.desc, 'Condomínio ajustado');
  assert.equal(saved.amount, 14550);
  assert.equal(saved.date, original.date);
  assert.equal(fx.state().rows.filter(record => record.id === original.id).length, 1);
  await fx.window.atualizarGastosDaCentral();
  assert.match(fx.button('edit', original.id).textContent, /Condomínio ajustado/);
  assert.equal(fx.total(), 'R$175,50');
});

test('mudar a data desloca o lançamento entre os meses e mantém valor, identidade e classificação', async t => {
  const payment = row('a-mover', {amount:12000, sub:'Condomínio', ref:'referencia-original'});
  const fx = await fixture(t, [payment, row('fica', {amount:3000})]);
  fx.menu(payment.id);
  fx.button('changeDate', payment.id, fx.dialog).click();
  const form = fx.select('#dateform');
  assert.equal(form.querySelector('[name="date"]').value, payment.date);
  form.querySelector('[name="date"]').value = nextMonth+'-08';
  await fx.submit(form);
  assert.equal(fx.dialog.open, false);
  const saved = fx.state().rows.find(record => record.id === payment.id);
  assert.equal(saved.date, nextMonth+'-08');
  assert.equal(saved.amount, payment.amount);
  assert.equal(saved.cat, payment.cat);
  assert.equal(saved.sub, payment.sub);
  assert.equal(saved.ref, payment.ref);
  assert.notEqual(saved.monthOnly, true);
  fx.current();
  assert.deepEqual(fx.listed(), ['fica']);
  assert.equal(fx.total(), 'R$30,00');
  fx.button('next').click();
  assert.deepEqual(fx.listed(), [payment.id]);
  assert.equal(fx.total(), 'R$120,00');
  await fx.window.atualizarGastosDaCentral();
  assert.deepEqual(fx.listed(), [payment.id]);
  assert.equal(fx.button('edit', payment.id).closest('tr').querySelector('.data-linha time').textContent,
    '08/'+nextMonth.slice(5)+'/'+nextMonth.slice(0,4));
});

test('alterar só a competência não inventa dia; informar o dia 01 passa a registrar uma data real', async t => {
  const payment = row('competencia', {date:month+'-01', monthOnly:true, statementMonth:month,
    purchaseDate:shift(month,-1)+'-22'});
  const fx = await fixture(t, [payment]);
  fx.menu(payment.id);
  fx.button('changeDate', payment.id, fx.dialog).click();
  let form = fx.select('#dateform');
  assert.equal(form.querySelector('[name="month"]').value, month);
  assert.equal(form.querySelector('[name="date"]').value, '', 'Um dia desconhecido permanece em branco');
  form.querySelector('[name="month"]').value = nextMonth;
  await fx.submit(form);
  let saved = fx.state().rows[0];
  assert.equal(saved.date, nextMonth+'-01');
  assert.equal(saved.monthOnly, true);
  assert.equal(saved.purchaseDate, payment.purchaseDate);
  assert.equal(saved.statementMonth, payment.statementMonth, 'A competência original da fatura é preservada');
  fx.current();
  fx.button('next').click();
  let cell = fx.button('edit', payment.id).closest('tr').querySelector('.data-linha');
  assert.equal(cell.querySelector('time').getAttribute('datetime'), nextMonth);
  assert.notEqual(cell.querySelector('time').textContent, '01/'+nextMonth.slice(5)+'/'+nextMonth.slice(0,4));
  assert.match(cell.textContent, /Mês de referência/);
  assert.doesNotMatch(cell.textContent, /Mês da fatura/);
  assert.ok(cell.textContent.includes('Fatura original de '+nomeMes(month)));
  assert.equal(cell.querySelector('time[datetime="'+month+'"]').textContent, nomeMes(month));
  fx.button('monthCategoryDetail', 'Casa').click();
  const detail = [...fx.dialog.querySelectorAll('.category-detail-items li')]
    .find(item => item.textContent.includes(payment.desc));
  assert.ok(detail, 'O detalhe da categoria contém o pagamento transferido');
  assert.ok(detail.textContent.includes('Fatura de '+nomeMes(month)));
  assert.ok(detail.textContent.includes('Referência em '+nomeMes(nextMonth)));
  assert.equal(detail.textContent.includes('Fatura de '+nomeMes(nextMonth)), false);
  fx.button('close', undefined, fx.dialog).click();
  fx.menu(payment.id);
  fx.button('changeDate', payment.id, fx.dialog).click();
  form = fx.select('#dateform');
  form.querySelector('[name="date"]').value = nextMonth+'-01';
  await fx.submit(form);
  saved = fx.state().rows[0];
  assert.equal(saved.date, nextMonth+'-01');
  assert.equal(saved.monthOnly, false);
  assert.equal(saved.purchaseDate, payment.purchaseDate);
  assert.equal(saved.statementMonth, payment.statementMonth);
  await fx.window.atualizarGastosDaCentral();
  cell = fx.button('edit', payment.id).closest('tr').querySelector('.data-linha');
  assert.equal(cell.querySelector('time').getAttribute('datetime'), nextMonth+'-01');
  assert.ok(cell.textContent.includes('Fatura original de '+nomeMes(month)));
});

test('uma data que não pertence à competência não é salva silenciosamente', async t => {
  const payment = row('competencia', {date:month+'-01', monthOnly:true});
  const fx = await fixture(t, [payment]);
  fx.menu(payment.id);
  fx.button('changeDate', payment.id, fx.dialog).click();
  const form = fx.select('#dateform');
  form.querySelector('[name="month"]').value = nextMonth;
  form.querySelector('[name="date"]').value = month+'-20';
  await fx.submit(form);
  assert.equal(fx.calls.saves.length, 0);
  assert.equal(fx.dialog.open, true);
  assert.ok(fx.select('#dialogstatus')?.textContent, 'A inconsistência é explicada junto ao formulário');
  assert.deepEqual(fx.state().rows, [payment]);
});

test('mudar o mês de um pagamento recorrente exige remover explicitamente o vínculo das competências', async t => {
  const plan = {id:'plano-recorrente', desc:'Mensalidade de teste', account:'banco-teste', owner:'pessoal',
    amount:6000, cat:'Casa', sub:'', cycle:'Mensal', startMonth:shift(month,-1)};
  const payment = row('recorrente', {cycle:'Mensal', recorrenteId:plan.id, recorrenteCompetencia:month,
    recorrenteCompetenciasAdicionais:[shift(month,-1)]});
  const fx = await fixture(t, [payment], {plans:[plan]});
  fx.menu(payment.id);
  fx.button('changeDate', payment.id, fx.dialog).click();
  let form = fx.select('#dateform');
  form.querySelector('[name="date"]').value = month+'-20';
  await fx.submit(form);
  assert.equal(fx.calls.saves.length, 1);
  let saved = fx.state().rows[0];
  assert.equal(saved.date, month+'-20');
  for (const key of ['recorrenteId', 'recorrenteCompetencia', 'recorrenteCompetenciasAdicionais']) {
    assert.deepEqual(saved[key], payment[key], 'Alterar o dia dentro do mês preserva '+key);
  }
  fx.menu(payment.id);
  fx.button('changeDate', payment.id, fx.dialog).click();
  form = fx.select('#dateform');
  form.querySelector('[name="date"]').value = nextMonth+'-20';
  const unlink = form.querySelector('[name="removerVinculo"]');
  assert.ok(unlink, 'A remoção do vínculo é uma escolha explícita');
  assert.notEqual(unlink.checked, true);
  await fx.submit(form);
  assert.equal(fx.calls.saves.length, 1, 'Mudar o mês não desfaz a competência silenciosamente');
  assert.equal(fx.dialog.open, true);
  assert.match(fx.select('#dialogstatus').textContent, /vínculo|recorrente/i);
  assert.equal(fx.state().rows[0].date, month+'-20');
  unlink.checked = true;
  await fx.submit(form);
  assert.equal(fx.calls.saves.length, 2);
  assert.equal(fx.dialog.open, false);
  saved = fx.state().rows[0];
  assert.equal(saved.date, nextMonth+'-20');
  for (const key of ['recorrenteId', 'recorrenteCompetencia', 'recorrenteCompetenciasAdicionais']) {
    assert.equal(Object.hasOwn(saved, key), false, 'Remover vínculo apaga '+key);
  }
  assert.deepEqual(fx.state().plans, [plan], 'O cadastro do recorrente permanece ativo');
  assert.equal(saved.amount, payment.amount);
});

test('excluir exige confirmação, cancela sem gravar e recalcula os totais após a remoção confirmada', async t => {
  const payment = row('remover', {desc:'Conta a excluir', amount:12345});
  const neighbor = row('preservar', {amount:3000});
  const fx = await fixture(t, [payment, neighbor]);
  fx.menu(payment.id);
  fx.button('deleteRow', payment.id, fx.dialog).click();
  assert.ok(fx.select('#deleteform'));
  assert.match(fx.dialog.textContent, /Conta a excluir/);
  assert.match(compact(fx.dialog.textContent), /R\$123,45/);
  assert.match(fx.dialog.textContent, new RegExp('10/'+month.slice(5)+'/'+month.slice(0,4)));
  assert.equal(fx.calls.deletes.length, 0, 'Abrir a confirmação não apaga o pagamento');
  fx.button('close', undefined, fx.dialog).click();
  await tick();
  assert.deepEqual(fx.state().rows, [payment, neighbor]);
  assert.equal(fx.calls.deletes.length, 0);
  fx.menu(payment.id);
  fx.button('deleteRow', payment.id, fx.dialog).click();
  await fx.submit(fx.select('#deleteform'));
  assert.equal(fx.dialog.open, false);
  assert.equal(fx.calls.deletes.length, 1);
  assert.equal(fx.calls.deletes[0].id, payment.id);
  assert.equal(fx.calls.saves.length, 0, 'A exclusão usa a operação explícita, sem substituir o banco completo');
  assert.deepEqual(fx.state().rows, [neighbor]);
  assert.deepEqual(fx.listed(), [neighbor.id]);
  assert.equal(fx.total(), 'R$30,00');
  await fx.window.atualizarGastosDaCentral();
  assert.deepEqual(fx.listed(), [neighbor.id]);
});

test('falha na exclusão mantém a confirmação aberta, o lançamento e os totais', async t => {
  const payment = row('conflito');
  const fx = await fixture(t, [payment]);
  fx.failDelete(Error('Os gastos mudaram em outro acesso. Reabra a tela.'));
  fx.menu(payment.id);
  fx.button('deleteRow', payment.id, fx.dialog).click();
  await fx.submit(fx.select('#deleteform'));
  assert.equal(fx.dialog.open, true);
  assert.match(fx.select('#dialogstatus').textContent, /mudaram em outro acesso/);
  assert.doesNotMatch(fx.select('#sync-status').textContent, /Salvo|excluído/i);
  assert.deepEqual(fx.state().rows, [payment]);
  assert.deepEqual(fx.listed(), [payment.id]);
  assert.equal(fx.total(), 'R$120,00');
});

test('ações de pagamentos vinculados chegam ao cadastro de origem sem salvar uma cópia no painel', async t => {
  const payment = row('aviao', {desc:'Parcela de teste do avião', locked:true,
    classificacaoEditavel:true, acoes:{editar:'origem', data:'origem', excluir:'origem', origem:'Avião'}});
  const fx = await fixture(t, [payment]);
  for (const [command, action] of [['edit', 'editar'], ['changeDate', 'data'], ['deleteRow', 'excluir']]) {
    fx.menu(payment.id);
    fx.button(command, payment.id, fx.dialog).click();
    await tick();
    assert.deepEqual(fx.calls.origins.at(-1), {revision:1, id:payment.id, action});
    assert.equal(fx.dialog.open, false);
  }
  assert.equal(fx.calls.origins.length, 3);
  assert.equal(fx.calls.saves.length, 0);
  assert.equal(fx.calls.deletes.length, 0);
  assert.deepEqual(fx.state().rows, [payment]);
});

test('abrir e fechar as ações preserva a página atual da lista', async t => {
  const fx = await fixture(t, Array.from({length:17}, (_, index) => row('p'+String(index).padStart(2, '0'))));
  fx.button('pageNext').click();
  const before = fx.listed();
  assert.equal(before.length, 2);
  fx.menu(before[0]);
  fx.button('edit', before[0], fx.dialog).click();
  fx.button('close', undefined, fx.dialog).click();
  assert.deepEqual(fx.listed(), before);
  assert.equal(fx.calls.saves.length, 0);
});
