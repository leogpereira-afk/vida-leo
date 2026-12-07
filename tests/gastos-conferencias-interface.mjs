import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio,shift} from '../publico/gastos/modelo.mjs';

test('Conferências mostra só as partes pendentes do período e permite resolver o rateio no lançamento original',async()=>{
  const html=readFileSync(new URL('../publico/gastos/index.html',import.meta.url),'utf8');
  const {window,document}=parseHTML(html);
  const select=selector=>document.querySelector(selector);
  const dialog=select('dialog');
  dialog.showModal=()=>{dialog.open=true};
  dialog.close=()=>{dialog.open=false};
  const month=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7);
  let db=bancoDeGastosVazio(),version=1;
  const row=(id,cat,amount,extras={})=>({id,desc:'Teste '+id,owner:'pessoal',account:'cartao',kind:'compra',
    date:month+'-01',cat,amount,cycle:'Avulsa',sub:'',...extras});
  db.accounts=[{id:'cartao',name:'Cartão de teste',type:'cartao',owner:'pessoal'},
    {id:'banco',name:'Banco de teste',type:'banco',owner:'pessoal'}];
  db.owners=[{id:'pessoal',name:'Pessoal'}];
  Object.assign(db.cats,{'Outros':[],'A conferir':[],'Obra a conferir':[]});
  db.rows=[
    row('confirmado','Outros',1400),
    row('dividido','Outros',1800,{parts:[{cat:'Outros',amount:1300},{cat:'A classificar',amount:500}]}),
    row('historico','A classificar',1234,{locked:true,monthOnly:true,classificacaoEditavel:true}),
    row('compra','A conferir',700),row('obra','Obra a conferir',350,{account:'banco'}),
    row('recebido','A classificar',-900,{account:'banco',kind:'revisar'}),
    row('pagamento','A classificar',12500,{account:'banco',kind:'fatura'}),
    row('transferencia','A conferir',2100,{account:'banco',kind:'transferencia'}),
    row('anterior','A classificar',300,{date:shift(month,-1)+'-08'})
  ];
  const host={ler:async()=>({version,db:structuredClone(db)}),salvar:async(v,novo)=>{
    assert.equal(v,version);db=structuredClone(novo);return {version:++version,db:structuredClone(db)};
  }};
  Object.assign(globalThis,{window,document,parent:{CentralGastos:host}});
  const botao=(acao,id)=>select('[data-a="'+acao+'"]'+(id?'[data-id="'+id+'"]':''));
  const idsListados=()=>Array.from(document.querySelectorAll('#table [data-a=edit]'),el=>el.dataset.id).sort();
  const valorLinha=id=>botao('edit',id).closest('tr').querySelector('td.num').firstChild.textContent.replace(/\s/g,'');
  const valorCategoria=cat=>document.querySelector('.monthly-category tbody [data-id="'+cat+'"] td.total span')?.textContent;
  try{
    await import('../publico/gastos/app.mjs');
    await window.atualizarGastosDaCentral();
    assert.equal(valorCategoria('Outros'),'27,00');
    for(const nome of ['A classificar','A conferir','Obra a conferir'])assert.equal(valorCategoria(nome),undefined);
    assert.equal(valorLinha('dividido'),'R$13,00');
    botao('tab','Conferências').click();
    assert.deepEqual(idsListados(),['compra','dividido','historico','obra','recebido']);
    assert.equal(valorLinha('dividido'),'R$5,00');
    botao('prev').click();
    assert.deepEqual(idsListados(),['anterior']);
    botao('next').click();
    botao('filters').click();
    select('#account option[value="banco"]').selected=true;
    select('#account').dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.deepEqual(idsListados(),['obra','recebido']);
    botao('clearFilters').click();
    botao('edit','historico').click();
    const historico=select('#classificar-historico');
    assert.deepEqual([...historico.querySelectorAll('[name]')].map(el=>el.name),['cat','sub']);
    historico.querySelector('[name="cat"] option[value="Alimentação"]').selected=true;
    historico.querySelector('[name="sub"]').value='Refeição';
    historico.onsubmit({target:historico,preventDefault(){}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(dialog.open,false);
    assert.deepEqual(idsListados(),['compra','dividido','obra','recebido']);
    const corrigido=db.rows.find(r=>r.id==='historico');
    assert.deepEqual([corrigido.cat,corrigido.sub,corrigido.amount,corrigido.monthOnly],['Alimentação','Refeição',1234,true]);
    botao('edit','dividido').click();
    assert.equal(dialog.open,true);
    assert.equal(select('#editform input[name=amount]').value,'18');
    botao('split','dividido').click();
    const parte=select('#slices .slice:nth-child(2) select');
    parte.querySelector('option[value="Outros"]').selected=true;
    const form=select('#splitform');
    form.onsubmit({target:form,preventDefault(){}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(dialog.open,false);
    assert.deepEqual(idsListados(),['compra','obra','recebido']);
    botao('tab','Gastos do mês').click();
    assert.equal(valorCategoria('Outros'),'32,00');
    assert.equal(valorLinha('dividido'),'R$18,00');
    assert.equal(db.rows.filter(r=>r.id==='dividido').length,1);
  } finally{
    delete globalThis.parent;delete globalThis.document;delete globalThis.window;
  }
});
