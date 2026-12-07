import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio} from '../publico/gastos/modelo.mjs';

test('o dashboard exibe centavos, diferencia zero e falta de fonte e abre os lançamentos que formam o mês', async () => {
  const {window, document} = parseHTML(readFileSync(new URL('../publico/gastos/index.html', import.meta.url), 'utf8'));
  const db = bancoDeGastosVazio();
  const year = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Sao_Paulo'}).slice(0,4);
  db.accounts = [{id:'b', name:'Conta de teste', type:'banco', owner:'p'}];
  db.owners = [{id:'p', name:'Pessoa teste'}];
  const common = {account:'b', owner:'p', cycle:'Avulsa', cat:'Categoria de teste'};
  db.rows = [
    {...common, id:'compra', desc:'Compra', date:year+'-01-10', kind:'compra', amount:10555},
    {...common, id:'estorno', desc:'Estorno', date:year+'-01-15', kind:'estorno', amount:-1111},
    {...common, id:'fatura', desc:'Pagamento do cartão', date:year+'-01-16', kind:'fatura', amount:9999},
    {...common, id:'credito', desc:'Estorno líquido', date:year+'-04-01', kind:'estorno', amount:-555}
  ];
  db.docs = [{id:'fevereiro', account:'b', from:year+'-02-01', to:year+'-03-01', confirmed:true}];
  const before = structuredClone(db);
  const modal = document.querySelector('#modal');
  modal.showModal = () => {modal.open=true};
  modal.close = () => {modal.open=false};
  Object.assign(globalThis,{window, document, parent:{CentralGastos:{ler:async()=>({db,version:1})}}});
  try {
    await import('../publico/gastos/app.mjs');
    await window.atualizarGastosDaCentral();
    const click = selector => document.querySelector(selector).click();
    const row = mm => document.querySelector('[data-a="drillMonth"][data-id="'+year+'-'+mm+'"]');
    const visible = element => element.textContent.replace(/\s/g,'');
    click('[data-a="tab"][data-id="Dashboards"]');
    click('[data-a="pick"][data-id="'+year+'-01"]');
    assert.match(visible(row('01')),/R\$94,44/);
    assert.match(row('01').textContent,/Parcial/i);
    assert.equal(row('01').getAttribute('aria-current'),'true');
    assert.match(visible(row('02')),/R\$0,00/);
    assert.match(row('02').textContent,/Completo/i);
    assert.match(row('05').textContent,/Sem fonte/i);
    assert.doesNotMatch(visible(row('05')),/R\$0,00/);
    assert.match(visible(row('04')),/-R\$5,55/);
    assert.match(visible(document.querySelector('[data-a="dashDetail"][data-id="consumo"]')),/R\$94,44/);
    row('01').click();
    assert.deepEqual([...document.querySelectorAll('#table [data-check]')].map(b=>b.dataset.check).sort(),['compra','estorno']);
    click('[data-a="scope"][data-id="todos"]');
    assert.equal(document.querySelectorAll('#table [data-check]').length,3);
    click('[data-a="backDashboard"]');
    assert.equal(row('01').getAttribute('aria-current'),'true');
    click('.dash-trend [data-a="coverage"]');
    assert.equal(modal.querySelectorAll('tbody tr').length,12);
    assert.deepEqual(db,before);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.parent;
  }
});
