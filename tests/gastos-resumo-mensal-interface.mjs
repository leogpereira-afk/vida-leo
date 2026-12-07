import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio} from '../publico/gastos/modelo.mjs';

test('Gastos do mês mostra lançamento, previsão e total por categoria antes da lista', async () => {
  const html = readFileSync(new URL('../publico/gastos/index.html', import.meta.url), 'utf8');
  const {document,window} = parseHTML(html);
  const dialog = document.querySelector('dialog');
  dialog.showModal = () => {dialog.open=true};
  dialog.close = () => {dialog.open=false};
  const db = bancoDeGastosVazio();
  const month = new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7);
  db.accounts = [{id:'cartao',name:'Cartão de teste',type:'cartao',owner:'pessoal'},
    {id:'banco',name:'Banco de teste',type:'banco',owner:'pessoal'}];
  db.docs = [{id:'extrato',account:'banco',from:month+'-01',to:month+'-01'}];
  db.owners = [{id:'pessoal',name:'Pessoal'}];
  db.rows = Array.from({length:6},(_,i)=>({id:'r'+i,desc:'Compra '+i,account:'cartao',owner:'pessoal',
    cat:'Categoria '+i,date:month+'-01',kind:'compra',amount:1001*(i+1)}));
  db.rows[0].situacaoPagamento = 'Pago';
  Object.assign(db.rows[1],{account:'banco',doc:'extrato'});
  db.rows[2].situacaoPagamento = 'Pendente';
  db.rows[3].doc = 'extrato';
  db.plans = [{id:'plano',desc:'Clube de leitura',cat:'Categoria 0',cycle:'Mensal',startMonth:month,
    account:'cartao',owner:'pessoal',amount:1234}];
  Object.assign(globalThis,{window,document,parent:{CentralGastos:{ler:async()=>({version:1,db})}}});
  try {
    await import('../publico/gastos/app.mjs');
    await window.atualizarGastosDaCentral();
    const text = selector=>document.querySelector(selector).textContent.replace(/\s/g,'');
    assert.equal(text('.cards .highlight h3'),'Totaldomês');
    assert.equal(text('.cards .highlight strong'),'R$222,55');
    assert.equal(document.querySelector('.monthly-category').nextElementSibling.querySelector('h2').textContent,'Lançamentos');
    const valores = row=>[...row.querySelectorAll('td')].map(cell=>cell.querySelector('span')?.textContent ?? cell.textContent);
    assert.deepEqual(valores(document.querySelector('.monthly-category tfoot tr')),['210,21','12,34','222,55','100%']);
    const categoria = [...document.querySelectorAll('.monthly-category tbody tr')].find(r=>r.firstElementChild.textContent==='Categoria 0');
    assert.deepEqual(valores(categoria),['10,01','12,34','22,35','10,04%']);
    assert.equal(categoria.querySelector('.lancado .month-payment.payment-pago').textContent,'Pago');
    assert.equal(categoria.querySelector('.previsto.payment-aberto').textContent,'12,34');
    const estado = (indice, situacao)=>document.querySelector('[data-id="Categoria '+indice+'"] .month-payment.payment-'+situacao)?.textContent;
    assert.equal(estado(1,'pago'),'Pago');
    assert.equal(estado(2,'aberto'),'Em aberto');
    assert.equal(estado(3,'confirmar'),'A confirmar');
    assert.equal(document.querySelector('.monthly-category tfoot .month-payment.payment-pago').textContent,'Pago 30,03');
    const botao=document.querySelector('[data-a="monthCategories"]');
    assert.equal(botao.getAttribute('aria-expanded'),'false');
    botao.click();
    assert.equal(botao.getAttribute('aria-expanded'),'true');
    assert.equal(document.querySelector('#mais-categorias').hidden,false);
    categoria.querySelector('td.total').click();
    assert.equal(dialog.open,true);
    assert.equal(dialog.querySelector('h2').textContent,'Categoria 0');
    assert.match(dialog.textContent,/Compra 0/);
    assert.match(dialog.textContent,/Cartão de teste/);
    assert.match(dialog.textContent,/Recorrentes previstos/);
    assert.match(dialog.textContent,/Clube de leitura/);
    assert.equal(dialog.querySelector('.item-amount.payment-pago .month-payment').textContent,'Pago');
    assert.equal(dialog.querySelector('.item-amount.payment-aberto .month-payment').textContent,'Em aberto');
    assert.match(dialog.textContent,/10,04% do total do mês/);
    dialog.querySelector('[data-a="close"]').click();
    assert.equal(dialog.open,false);
    assert.equal(document.querySelector('#mais-categorias').hidden,false);
    document.querySelector('[data-a="next"]').click();
    assert.equal(text('.cards .highlight strong'),'R$12,34');
    assert.equal(text('.monthly-category tfoot .lancado'),'0,00');
    assert.equal(document.querySelector('#table tbody tr'),null);
  } finally {
    delete globalThis.parent;delete globalThis.document;delete globalThis.window;
  }
});
