import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {parseHTML} from 'linkedom';
import {bancoDeGastosVazio} from '../publico/gastos/modelo.mjs';

test('prévia da fatura identifica encargos, crédito pendente e pagamento anterior antes de gravar',async()=>{
 const html=readFileSync(new URL('../publico/gastos/index.html',import.meta.url),'utf8');
 const {window,document}=parseHTML(html);
 const dialog=document.querySelector('dialog');
 dialog.showModal=()=>{dialog.open=true};dialog.close=()=>{dialog.open=false};
 const db=bancoDeGastosVazio();
 db.accounts=[
   {id:'cartao-demo',name:'Itaú de teste',owner:'pessoal',type:'cartao'},
   {id:'fatura:conferida:itau',name:'Itaú conferido',owner:'sem-titular',type:'cartao'},
   {id:'fatura:conferida:btg',name:'Outro cartão',owner:'pessoal',type:'cartao'},
   {id:'banco-demo',name:'Banco exemplo',owner:'pessoal',type:'banco'}
 ];
 db.owners=[{id:'pessoal',name:'Pessoal'},{id:'sem-titular',name:'Titular não informado'}];
 db.plans=[{id:'plano-demo',owner:'pessoal',account:'sem-fonte',desc:'Mercadoria de teste',
   amount:5000,cat:'Outros',startMonth:'2030-01',cycle:'Mensal'}];
 let gravacoes=0,gravado;
 Object.assign(globalThis,{window,document,parent:{CentralGastos:{
   ler:async()=>({db,version:1}),salvar:async(v,novo)=>{gravacoes++;gravado=novo;return {db:novo,version:v+1}}
 }}});
 // O leitor do PDF tem testes próprios. Aqui o arquivo entrega o contrato do leitor ao formulário real.
 const leitor='data:text/javascript,'+encodeURIComponent('export async function lerArquivo(file){return JSON.parse(await file.text())}');
 const hook=registerHooks({resolve(id,context,resolve){
   return id.startsWith('./leitor.mjs?') ? {url:leitor,shortCircuit:true} : resolve(id,context);
 }});
 try{
   await import('../publico/gastos/app.mjs');
   await window.atualizarGastosDaCentral();
   const dueDate='2030-06-07',statementMonth='2030-06';
   function linha(desc,amount,kind,extra={}){
     return {desc,amount,kind,date:dueDate,statementMonth,statementType:'itau-card',cardLast4:'9876',...extra};
   }
   const dados={statement:{type:'itau-card',month:statementMonth,dueDate,periodEnd:'2030-05-30',
     purchases:5300,credits:-1000,priorBalance:7000,priorPayment:-7000,financed:0,current:4300,total:4300},
     rows:[linha('Mercadoria de teste',5000,'compra'),linha('Tarifa exemplo',200,'compra',{statementCharge:'fee'}),
     linha('IOF de teste',100,'compra',{statementCharge:'iof'}),linha('Crédito da loja',-300,'revisar'),linha('Estorno',-700,'estorno')]};
   const fatura=new File([JSON.stringify(dados)],'exemplo.pdf');
   const extrato=new File([JSON.stringify({rows:[{date:dueDate,desc:'Pagamento de fatura',kind:'fatura',amount:4300}]})],'banco.csv');
   async function abrir(id,comExtrato=false,arquivo=fatura,responsavel=''){
     document.querySelector('[data-a=import]').click();
     const form=document.querySelector('#upload');
     for(const [selector,value] of [['#source',id],['#source2',comExtrato?'banco-demo':'']])
       Object.defineProperty(document.querySelector(selector),'value',{value});
     document.querySelector('#source').onchange();
     if(id==='fatura:conferida:itau'){
       assert.equal(document.querySelector('#titular-legado').hidden,false);
       Object.defineProperty(document.querySelector('#titular-fatura'),'value',{value:responsavel});
     }
     for(const [selector,value] of [['#files',[arquivo]],['#files2',comExtrato?[extrato]:[]]])
       Object.defineProperty(document.querySelector(selector),'files',{value});
     await form.onsubmit({target:form,preventDefault(){}});
   }
   const texto=el=>el.textContent.replace(/\s+/g,' ');
   await abrir('fatura:conferida:btg');
   assert.match(texto(dialog),/Selecione o cartão Itaú/);
   assert.equal(dialog.querySelector('#commit'),null);
   dialog.querySelector('[data-a=close]').click();
   await abrir('fatura:conferida:itau');
   assert.equal(dialog.querySelector('[data-vinculo]'),null);
   dialog.querySelector('[data-a=close]').click();
   await abrir('fatura:conferida:itau',false,fatura,'pessoal');
   assert.ok(dialog.querySelector('[data-vinculo]'));
   assert.match(texto(dialog),/Itaú conferido · Pessoal/);
   dialog.querySelector('[data-a=close]').click();
   await abrir('cartao-demo');
   const resumo=texto(dialog.querySelector('[aria-label="Resumo da fatura Itaú"]'));
   for(const dado of ['Emissão em 30/05/2030','Vencimento em 07/06/2030','ComprasR$ 50,00','TarifasR$ 2,00',
     'IOFR$ 1,00','Créditos e estornos-R$ 10,00','Total da faturaR$ 43,00','Pagamento da fatura anteriorR$ 70,00'])
     assert.ok(resumo.includes(dado),dado);
   assert.match(texto(dialog),/inclua também o extrato/);
   assert.match(texto(dialog),/Cartão final 9876/);
   assert.equal(dialog.querySelectorAll('[data-inc]').length,5);
   assert.match(texto(dialog.querySelector('#review-totals')),/1 crédito aguarda revisão \(-R\$ 3,00\)/);
   assert.match(texto(dialog.querySelector('#review-totals')),/Consumo líquido classificado R\$ 46,00/);
   dialog.querySelector('[data-a=close]').click();
   await abrir('cartao-demo',true);
   assert.match(texto(dialog),/Possível pagamento no extrato em 07\/06\/2030/);
   assert.match(texto(dialog),/Pagamentos de fatura fora do consumo R\$ 43,00/);
   assert.equal(gravacoes,0);
   assert.equal(db.rows.length,0);
   dialog.querySelector('[data-a=close]').click();
   const repetida={statement:{...dados.statement,purchases:10300,current:9300,total:9300},
     rows:[...dados.rows,{...dados.rows[0]}]};
   await abrir('cartao-demo',false,new File([JSON.stringify(repetida)],'duas-cobrancas.pdf'));
   const controles=[...dialog.querySelectorAll('[data-vinculo]')];
   assert.equal(controles.length,2);
   assert.ok(controles.every(c=>!c.checked&&!c.disabled));
   const alterar=(el,estado)=>{el.checked=estado;el.dispatchEvent(new window.Event('change',{bubbles:true}))};
   alterar(controles[0],true);
   assert.equal(controles[1].disabled,true);
   alterar(dialog.querySelector('[data-inc="0-0"]'),false);
   assert.equal(controles[0].checked,false);
   assert.equal(controles[1].disabled,false);
   alterar(dialog.querySelector('[data-inc="0-0"]'),true);
   alterar(controles[1],true);
   assert.equal(controles[0].disabled,true);
   assert.equal(gravacoes,0);
   dialog.querySelector('#commit').onsubmit({preventDefault(){}});
   await new Promise(done=>setImmediate(done));
   assert.equal(gravacoes,1);
   const ligadas=gravado.rows.filter(r=>r.recorrenteId);
   assert.equal(ligadas.length,1);
   assert.equal(ligadas[0].recorrenteId,'plano-demo');
   assert.equal(ligadas[0].recorrenteCompetencia,statementMonth);
   assert.ok(gravado.rows.every(r=>!Object.hasOwn(r,'recorrentePossivel')));
   await abrir('cartao-demo');
   assert.equal(dialog.querySelector('[data-vinculo]').disabled,true);
   assert.match(texto(dialog),/Outra cobrança já está vinculada neste mês/);
   assert.equal(gravacoes,1);
   dialog.querySelector('[data-a=close]').click();
   const lancamento=ligadas[0],selector='[data-a="edit"][data-id="'+lancamento.id+'"]';
   if(!document.querySelector(selector))document.querySelector('#tabs [data-id="Conferências"]').click();
   assert.ok(document.querySelector(selector),'Lançamento acessível na lista');
   document.querySelector(selector).click();
   const form=dialog.querySelector('#editform'),limpar=form.querySelector('[name="removerVinculo"]');
   assert.ok(limpar&&!limpar.checked);
   assert.match(texto(limpar.parentNode),/Remover vínculo com o recorrente · Mercadoria de teste/);
   limpar.checked=true;
   const FormDataOriginal=globalThis.FormData;
   try{
     globalThis.FormData=class{
       constructor(el){
         assert.equal(el,form);
         this.campos=[...el.querySelectorAll('[name]')].filter(input=>input.type!=='checkbox'||input.checked).map(input=>{
           const value=input.tagName==='SELECT'?(input.querySelector('option[selected]')||input.querySelector('option')).value:input.value;
           return [input.name,input.type==='checkbox'?'on':value];
         });
       }
       [Symbol.iterator](){return this.campos[Symbol.iterator]()}
     };
     form.onsubmit({target:form,preventDefault(){}});
     await new Promise(done=>setImmediate(done));
   }finally{globalThis.FormData=FormDataOriginal}
   const alterado=gravado.rows.find(r=>r.id===lancamento.id);
   assert.equal(gravacoes,2);
   assert.equal(alterado.amount,lancamento.amount);
   for(const campo of ['recorrenteId','recorrenteCompetencia','removerVinculo'])
     assert.ok(!Object.hasOwn(alterado,campo),campo);
 }finally{
   hook.deregister();delete globalThis.parent;delete globalThis.document;delete globalThis.window;
 }
});
