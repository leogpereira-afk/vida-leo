import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio, shift} from '../publico/gastos/modelo.mjs';

test('filtra por conta e reclassifica uma compra de fatura dentro do detalhe da categoria', async t => {
  const html = readFileSync(new URL('../publico/gastos/index.html', import.meta.url), 'utf8');
  const {window, document} = parseHTML(html);
  const dialog = document.querySelector('dialog');
  dialog.showModal = () => { dialog.open = true };
  dialog.close = () => { dialog.open = false };

  const month = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Sao_Paulo'}).slice(0, 7);
  const db = bancoDeGastosVazio();
  const card = 'fatura:conferida:itau';
  const bank = 'conta-teste';
  db.accounts = [
    {id:card, name:'Cartão de teste', type:'cartao', owner:'pessoal'},
    {id:bank, name:'Conta de teste', type:'banco', owner:'pessoal'}
  ];
  db.owners = [{id:'pessoal', name:'Pessoal'}];
  Object.assign(db.cats, {Outros:[], Alimentação:['Refeição']});
  const purchase = {
    id:'fatura-teste', desc:'Café de teste', owner:'pessoal', account:card, kind:'compra',
    cat:'Outros', sub:'', amount:3210, date:month+'-01', statementMonth:month,
    purchaseDate:shift(month,-1)+'-25', installment:'2/4', cardLast4:'9876',
    statementType:'itau-card', monthOnly:true, locked:true, classificacaoEditavel:true
  };
  const sameAccount = {id:'outra-compra', desc:'Banca de teste', amount:500, account:card};
  const otherAccount = {id:'outro-debito', desc:'Papelaria de teste', amount:945, account:bank};
  db.rows = [purchase, ...[sameAccount,otherAccount].map(row => ({
    ...row, owner:'pessoal', kind:'compra', cat:'Outros', sub:'', date:month+'-02'
  }))];

  let persisted = structuredClone(db);
  let version = 1;
  let saves = 0;
  const snapshot = () => ({db:structuredClone(persisted), version});
  const host = {
    ler:async () => snapshot(),
    salvar:async (expected, next) => {
      assert.equal(expected, version);
      persisted = structuredClone(next);
      version++;
      saves++;
      return snapshot();
    }
  };
  Object.assign(globalThis, {window, document, parent:{CentralGastos:host}});
  // O FormData do Node não recebe formulários HTML do linkedom.
  t.mock.method(globalThis, 'FormData', function(form) {
    return new URLSearchParams([...form.querySelectorAll('[name]')].map(input => [input.name, input.value]));
  });
  const category = name => document.querySelector(`[data-a="monthCategoryDetail"][data-id="${name}"]`);
  const edit = row => [...dialog.querySelectorAll('[data-a="categoryDetailEdit"]')]
    .find(button => button.textContent === row.desc);
  const categoryTotal = name => category(name).querySelector('td.total span').textContent;
  const displayedValue = el => el.textContent.replace(/\s/g, '');
  const seriesValue = () => dialog.querySelector(`aside time[datetime="${month}"]`)
    .closest('li').querySelector('.cd-series-value');

  try {
    await import('../publico/gastos/app.mjs');
    await window.atualizarGastosDaCentral();
    assert.equal(categoryTotal('Outros'), '46,55');
    category('Outros').querySelector('button').click();
    assert.equal(dialog.open, true);
    const sidebar = dialog.querySelector('aside, [role="complementary"]');
    assert.ok(sidebar, 'Painel de composição ao lado dos lançamentos');
    assert.match(sidebar.querySelector('.cd-merchants').textContent, /Café de teste/);
    assert.equal(sidebar.querySelectorAll('time[datetime]').length, 6);
    assert.equal(displayedValue(seriesValue()), 'R$46,55');
    assert.ok(edit(purchase));
    assert.ok(edit(otherAccount));

    const source = dialog.querySelector(`[data-a="categoryDetailSource"][data-id="${card}"]`);
    assert.ok(source, 'Conta da fatura disponível para filtrar');
    assert.match(source.textContent, /Cartão de teste/);
    assert.equal(displayedValue(source.querySelector('strong')), 'R$37,10');
    source.click();
    assert.ok(edit(purchase));
    assert.ok(edit(sameAccount));
    assert.equal(edit(otherAccount), undefined, 'O débito da outra conta sai da lista filtrada');
    assert.equal(displayedValue(seriesValue()), 'R$37,10');
    edit(purchase).click();
    const form = dialog.querySelector('#category-edit-form');
    assert.ok(form, 'Editor dentro do detalhe da categoria');
    const select = form.querySelector('[name="cat"]');
    select.querySelector('option[value="Alimentação"]').selected = true;
    select.dispatchEvent(new window.Event('change', {bubbles:true}));
    form.querySelector('[name="sub"]').value = 'Refeição';
    assert.match(form.querySelector('button[type="submit"]').textContent, /Salvar categoria/i);
    assert.equal(saves, 0);
    form.dispatchEvent(new window.Event('submit', {bubbles:true, cancelable:true}));
    await new Promise(resolve => setImmediate(resolve));

    assert.equal(saves, 1);
    assert.equal(dialog.open, true);
    assert.equal(dialog.querySelector('h2').textContent, 'Outros');
    assert.equal(edit(purchase), undefined);
    assert.equal(categoryTotal('Outros'), '14,45');
    assert.equal(categoryTotal('Alimentação'), '32,10');
    assert.equal(document.querySelector('.monthly-category tfoot td.total span').textContent, '46,55');
    const expectedRows = [{...purchase, cat:'Alimentação', sub:'Refeição'}, ...db.rows.slice(1)];
    assert.deepEqual(persisted.rows, expectedRows);
    dialog.querySelector('[data-a="close"]').click();
    await window.atualizarGastosDaCentral();
    category('Alimentação').querySelector('button').click();
    assert.ok(edit(purchase), 'O lançamento persiste no destino após reler a conta');
    assert.match(dialog.textContent, /Refeição/);
  } finally {
    delete globalThis.parent;
    delete globalThis.document;
    delete globalThis.window;
  }
});
