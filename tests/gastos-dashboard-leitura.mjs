import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio, money, ultimo} from '../publico/gastos/modelo.mjs';

test('dashboard distingue saldo conhecido, falta de cobertura e participação líquida com estornos', async () => {
  const html = readFileSync(new URL('../publico/gastos/index.html', import.meta.url), 'utf8');
  const {document, window} = parseHTML(html);
  const month = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Sao_Paulo'}).slice(0,7);
  const db = bancoDeGastosVazio();
  db.accounts = [{id:'conta', name:'Conta de teste', type:'banco', owner:'pessoal'}];
  db.owners = [{id:'pessoal', name:'Pessoal'}];
  const base = {account:'conta', owner:'pessoal', kind:'compra', date:month + '-01', cycle:'Avulsa'};
  db.rows = [
    {...base, id:'compra-a', desc:'Compra A', cat:'Outros', amount:9000},
    {...base, id:'compra-b', desc:'Compra B', cat:'Transporte', amount:1000}
  ];
  Object.assign(globalThis, {window, document, parent:{CentralGastos:{ler:async () => ({db, version:1})}}});
  const find = selector => document.querySelector(selector);
  const value = id => find('.dash-amount[data-id="' + id + '"]').textContent;
  const coverage = () => find('.dash-coverage').textContent;
  try {
    await import('../publico/gastos/app.mjs');
    await window.atualizarGastosDaCentral();
    find('[data-a="tab"][data-id="Dashboards"]').click();
    assert.equal(value('consumo'), money(10000));
    assert.equal(value('assinaturas'), money(0));
    assert.equal(value('media'), 'Sem média');
    assert.equal(coverage(), 'Cobertura parcial');
    assert.equal(find('.dash-ranking [data-id="Outros"] .bar i').getAttribute('style'), 'width:90%');
    assert.match(find('.dash-ranking [data-id="Outros"]').textContent, /90%/);
    find('.dash-ranking [data-id="Outros"]').click();
    assert.ok(find('#table [data-check="compra-a"]'));
    assert.equal(find('#table [data-check="compra-b"]'), null);
    find('[data-a="backDashboard"]').click();
    db.rows.push({...base, id:'estorno', desc:'Estorno', kind:'estorno', cat:'Mercado', amount:-2800});
    await window.atualizarGastosDaCentral();
    assert.equal(value('consumo'), money(7200));
    assert.match(find('.dash-ranking [data-id="Outros"]').textContent, /125%/);
    assert.match(find('.dash-ranking').textContent, /Estornos/);
    db.rows = [];
    await window.atualizarGastosDaCentral();
    assert.equal(value('consumo'), 'Sem dados');
    assert.equal(coverage(), 'Sem fonte');
    const br = iso => iso.split('-').reverse().join('/');
    db.docs.push({account:'conta', from:br(month + '-01'), to:br(ultimo(month)), confirmed:true});
    await window.atualizarGastosDaCentral();
    assert.equal(coverage(), 'Cobertura completa');
    assert.equal(value('consumo'), money(0));
    assert.equal(value('media'), money(0));
    assert.equal(value('assinaturas'), money(0));
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.parent;
  }
});
