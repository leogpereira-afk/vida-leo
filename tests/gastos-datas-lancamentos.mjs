import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio} from '../publico/gastos/modelo.mjs';

test('Gastos diferencia dias, competências e compras da fatura na lista, pesquisa e ficha', async () => {
  const html = readFileSync(new URL('../publico/gastos/index.html',import.meta.url),'utf8');
  const {document,window} = parseHTML(html);
  const db = bancoDeGastosVazio();
  db.accounts = [{id:'c',type:'cartao',name:'Cartão teste',owner:'e'}];
  db.owners = [{id:'e', name:'Empresa teste'}];
  const comum = {account:'c',owner:'e',kind:'compra',amount:900,cat:'Teste',cycle:'Avulsa'};
  db.rows = [
    {...comum,id:'dia',desc:'Com data',date:'2024-02-01'},
    {...comum,id:'mes',desc:'Só competência',date:'2024-02-01',monthOnly:true},
    {...comum,id:'fatura',desc:'Com fatura',date:'2024-02-01',monthOnly:true,purchaseDate:'2024-01-19',locked:true}
  ];
  const original = structuredClone(db);
  const modal = document.querySelector('#modal');
  modal.showModal = () => { modal.open=true };
  Object.assign(globalThis,{window,document,parent:{CentralGastos:{ler:async()=>({db,version:1})}}});
  try {
    await import('../publico/gastos/app.mjs');
    await window.atualizarGastosDaCentral();
    document.querySelector('[data-a="setRange"][data-id="todo"]').click();
    const celula = id => document.querySelector('#table [data-check="'+id+'"]').closest('tr').querySelector('.data-linha');
    assert.equal(celula('dia').querySelector('time').textContent,'01/02/2024');
    assert.match(celula('mes').textContent,/Mês de referência\s*fevereiro de 2024/);
    assert.equal(celula('mes').querySelector('time').getAttribute('datetime'),'2024-02');
    assert.match(celula('fatura').textContent,/Mês da fatura\s*fevereiro de 2024/);
    assert.equal(celula('fatura').querySelector('.quando-compra time').textContent,'19/01/2024');
    const pesquisar = value => {
      const q = document.querySelector('#q');
      q.value=value;q.dispatchEvent(new window.Event('input',{bubbles:true}));
      return [...document.querySelectorAll('#table [data-check]')].map(i=>i.dataset.check).sort();
    };
    assert.deepEqual(pesquisar('01/02/2024'),['dia']);
    assert.deepEqual(pesquisar('2024-01-19'),['fatura']);
    assert.deepEqual(pesquisar('fevereiro 2024'),['dia','fatura','mes']);
    document.querySelector('#table [data-a="edit"][data-id="fatura"]').click();
    assert.match(modal.textContent,/Compra em 19\/01\/2024/);
    assert.doesNotMatch(modal.textContent,/01\/02\/2024/);
    assert.deepEqual(db, original);
  } finally {
    delete globalThis.window;delete globalThis.document;delete globalThis.parent;
  }
});
