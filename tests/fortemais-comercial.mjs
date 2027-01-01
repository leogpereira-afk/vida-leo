import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function app(){
  const a=setup();
  if(a.run('typeof fmComercialLeads')==='undefined')vm.runInContext(readFileSync(new URL('../publico/fortemais-comercial.js',import.meta.url),'utf8'),a.ctx);
  a.run(`
    E=structuredClone(SEED);
    E.obras=[{id:'a',nome:'Obra A (interno)'},{id:'b',nome:'Obra B'}];
    E.empreend=[{id:'c',nome:'Cadastro C',vgv:99999}];
    E.fortemaisExecutivo={schema:1,fichas:{},demandas:[],vinculos:{a:'c'}};
    var host=document.getElementById('main');
    host.replaceChildren();
    var anexos=[];
    arqPor=async ref=>anexos;
    tela=()=>{};
  `);
  const query=sel=>a.document.querySelector('#main .fmco '+sel);
  const botao=nome=>[...a.document.querySelectorAll('#main .fmco button')].find(x=>x.textContent===nome);
  const campo=k=>query('[name='+k+']');
  const enviar=()=>query('form').onsubmit({preventDefault(){}});
  return {...a,query,botao,campo,enviar};
}
const lead={id:'l',nome:'Cliente <svg>',telefone:'(38) 99999-1234',projeto:'emp:c',etapa:'Proposta',observacoes:'Privado',proposta:9800};
const arq={ref:'fmkit:emp:c',id:'pdf',nome:'Fachada.pdf',tipo:'application/pdf',tam:1781};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('CRM cria e edita um contato por imóvel, interpreta moeda brasileira e preserva dados antigos',()=>{
  const a=app();
  a.run("var antes=JSON.stringify(E.obras);fmComercialLeads(host,'obra:b')");
  a.botao('+ Novo lead').click();
  a.campo('nome').value='Maria';
  a.campo('telefone').value='(38) 99999-1234';
  a.campo('proposta').value='1.234.567,89';
  a.campo('retorno').value='2025-09-12';
  a.query('form').oninput();
  assert.equal(a.run('fmPodeNavegar()'),false);
  a.enviar();
  assert.equal(a.run('E.fortemaisExecutivo.leads[0].projeto'),'obra:b');
  assert.equal(a.run('E.fortemaisExecutivo.leads[0].proposta'),1234567.89);
  assert.equal(a.run('fmPodeNavegar()'),true);
  assert.equal(a.query('a').href,'https://wa.me/5538999991234');
  a.botao('Editar lead').click();
  a.campo('nome').value='Maria Silva';
  a.campo('etapa').querySelectorAll('option')[2].selected=true;
  a.enviar();
  assert.equal(a.run('E.fortemaisExecutivo.leads.length'),1);
  assert.equal(a.run('E.fortemaisExecutivo.leads[0].nome'),'Maria Silva');
  assert.equal(a.run('E.fortemaisExecutivo.leads[0].etapa'),'Visita');
  assert.equal(a.run('JSON.stringify(E.obras)===antes'),true);
});
test('CRM inclui o vínculo de cadastro, escapa texto e preserva o rascunho em conflito',()=>{
  const a=app();a.ctx.l=lead;
  a.run("E.fortemaisExecutivo.leads=[l,{...l,id:'outro',projeto:'obra:b',nome:'Outro'}];fmComercialLeads(host,'obra:a')");
  assert.equal(a.query('svg'),null);assert.equal(a.query('article h3').textContent,lead.nome);
  assert.equal(a.document.querySelectorAll('.fmco-grade article').length,1);
  a.botao('Editar lead').click();a.campo('nome').value='Rascunho';
  a.run("E.obras[1].nome='Mudou'");
  a.enviar();assert.match(a.query('[role=alert]').textContent,/atualizados/);
  assert.equal(a.campo('nome').value,'Rascunho');
  assert.equal(a.run('fmPodeNavegar()'),false);
  assert.equal(a.run('E.fortemaisExecutivo.leads[0].nome'),lead.nome);
});
test('CRM mantém cadastro e edição quando falha a gravação',()=>{
  const a=app();a.run("fmComercialLeads(host,'obra:a')");a.botao('+ Novo lead').click();a.campo('nome').value='Ana';
  a.campo('telefone').value='123';a.enviar();assert.match(a.query('[role=alert]').textContent,/DDD/);
  a.campo('telefone').value='';a.ctx.localStorage.setItem=()=>{throw Error('quota')};
  a.enviar();assert.match(a.query('[role=alert]').textContent,/preservados/);
  assert.equal(a.campo('nome').value,'Ana');assert.equal(a.run('E.fortemaisExecutivo.leads'),undefined);
});
test('Kit somente libera PDFs do imóvel autorizados e nunca inclui notas, URLs privadas ou valores na mensagem',async()=>{
  const a=app();a.ctx.l=lead;a.ctx.pdf=arq;
  await a.run(`
    E.fortemaisExecutivo.leads=[l];
    anexos=[pdf,{...pdf,id:'outro',ref:'fmkit:obra:b'},{...pdf,id:'doc',ref:'obra:a'},{...pdf,id:'svg',tipo:'image/svg+xml'}];
    fmComercialKit(host,'obra:a');
  `);
  assert.equal(a.document.querySelectorAll('.fmco-arquivos article').length,1);
  assert.equal(a.query('input[type=checkbox]'),null);
  a.botao('Autorizar PDF').click();assert.equal(a.run('E.fortemaisExecutivo.kits'),undefined);
  a.ctx.confirm=()=>true;
  a.botao('Autorizar PDF').click();await tick();
  assert.equal(a.run("E.fortemaisExecutivo.kits['emp:c'].length"),1);
  a.campo('contatoKit').querySelectorAll('option')[1].selected=true;
  const check=a.query('input[type=checkbox]');check.checked=true;check.onchange({target:check});
  const link=new URL(a.query('.fmco-mensagem a').href);assert.equal(link.pathname,'/5538999991234');
  assert.match(link.searchParams.get('text'),/Fachada.pdf/);
  assert.doesNotMatch(link.searchParams.get('text'),/Privado|9800|99999|interno|https?\/\/|Cliente/);
  a.botao('Retirar do kit').click();await tick();assert.equal(a.query('input[type=checkbox]'),null);
  assert.equal(a.run('anexos.length'),4);
});
test('Kit guarda o arquivo em referência privada e exige autorização posterior',async()=>{
  const a=app();a.ctx.pdf=arq;
  await a.run("var refRecebida;arqAdd=async(ref,file)=>{refRecebida=ref;return {...pdf,ref}};fmComercialKit(host,'obra:a')");
  const input=a.campo('pdfKit'),file={name:arq.nome,type:arq.tipo,size:arq.tam,slice:()=>({text:async()=>'HTML'})};
  Object.defineProperty(input,'files',{value:[file]});await input.onchange();
  assert.equal(a.run('refRecebida'),undefined);
  file.slice=()=>({text:async()=>'%PDF-'});await input.onchange();
  assert.equal(a.run('refRecebida'),'fmkit:obra:a');assert.equal(a.query('input[type=checkbox]'),null);
  assert.ok(a.botao('Autorizar PDF'));assert.equal(a.run('fmPodeNavegar()'),true);
});
test('Validação aceita base antiga e rejeita referências e etapas inválidas',()=>{
  const a=app();a.ctx.l=lead;a.ctx.pdf=arq;
  a.run('fmComercialValidar({})');
  assert.throws(()=>a.run("fmComercialValidar({kits:{'obra:a':[{...pdf,tipo:'text/html'}]}})"));
  assert.throws(()=>a.run("fmComercialValidar({leads:[{...l,etapa:'faltando'}]})"));
  assert.throws(()=>a.run("fmComercialValidar({leads:[{...l,projeto:'__proto__'}]})"));
});
test('Compartilhamento nativo exige seleção e novo gesto, com bytes apenas do PDF liberado',async()=>{
  const a=app(),blob=new Blob(['%PDF-1.7 demo'],{type:arq.tipo}),partilhas=[];
  a.ctx.File=File;a.ctx.navigator={share:async dados=>partilhas.push(dados),canShare:()=>true};
  a.ctx.pdf={...arq,tam:blob.size,blob};
  await a.run(`
    anexos=[pdf,{...pdf,id:'x',nome:'Interno.pdf'}];
    E.fortemaisExecutivo.kits={'emp:c':[{id:pdf.id,nome:pdf.nome,tipo:pdf.tipo,tam:pdf.tam}]};
    fmComercialKit(host,'obra:a');
  `);
  assert.equal(a.botao('Preparar PDFs para compartilhar'),undefined);
  const check=a.query('input[type=checkbox]');check.checked=true;check.onchange({target:check});
  await a.botao('Preparar PDFs para compartilhar').onclick();
  assert.equal(partilhas.length,0);
  await a.botao('Compartilhar PDFs…').onclick();
  assert.equal(partilhas.length,1);
  assert.deepEqual(Object.keys(partilhas[0]),['files']);
  assert.equal(partilhas[0].files.length,1);
  assert.equal(partilhas[0].files[0].name,arq.nome);
  assert.equal(await partilhas[0].files[0].text(),await blob.text());
  check.checked=false;check.onchange({target:check});
  assert.equal(a.botao('Compartilhar PDFs…'),undefined);
});
