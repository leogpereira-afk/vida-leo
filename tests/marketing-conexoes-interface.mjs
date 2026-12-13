import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';

const script=readFileSync(new URL('../publico/marketing-direto.js',import.meta.url),'utf8');
const aguardar=()=>new Promise(r=>setImmediate(r));
const data=atras=>new Date(Date.now()-atras).toISOString();
const provedor=()=>({configurado:true,autorizado:true,conectadoEm:data(120000)});
const canal=()=>({ativo:{id:'customers/001',nome:'Conta de teste'},resultado:'ok',tentativaEm:data(10000)});
async function montar(resolver,{busca='?mkt=domo',provedorAds=provedor(),ads=canal()}={}){
 const {document}=parseHTML('<main></main>'),chamadas=[],abertos=[],eventos={};
 const q=s=>document.querySelector(s);
 const location=new URL('https://exemplo.invalid/'+busca+'#marketing');
 location.assign=u=>abertos.push(u);
 const memoria=new Map([['dm-direto-prova','a'.repeat(64)]]);
 const ctx=vm.createContext({document,Date,URL,URLSearchParams,crypto,location,
  history:{replaceState(a,b,u){location.href=new URL(u,location).href}},
  addEventListener:(k,f)=>eventos[k]=f,
  sessionStorage:{getItem:k=>memoria.get(k),setItem:(k,v)=>memoria.set(k,v),removeItem:k=>memoria.delete(k)}});
 vm.runInContext(script,ctx);
 const status={ok:true,provedores:{google_ads:provedorAds},fontes:{google_ads:ads}};
 const api=async(m,b)=>{
  assert.equal(m,'POST');assert.equal(b.empresa,'domo');chamadas.push(b.acao);
  if(b.acao==='marketingDiretoStatus')return status;
  return resolver(b,status);
 };
 const remontar=()=>ctx.LeoMarketingDireto.montar(q('main'),{empresa:'domo',api});
 const controle=remontar();
 await aguardar();
 return {q,chamadas,controle,remontar,ctx,abertos,eventos,status,memoria};
}
test('Apenas leitura da conta atual, após autorização e vínculo, recebe sinal de confirmação',async()=>{
 const {ctx}=await montar(assert.fail);
 const avaliar=(a,p={})=>ctx.LeoMarketingDireto.situacao({...provedor(),...p},{...canal(),...a});
 assert.equal(avaliar({}).tom,'ok');
 for(const resultado of ['ok','renovar','permissao','parcial']){
  assert.equal(avaliar({resultado,vinculadoEm:data(1000)}).titulo,'Leitura pendente');
  assert.equal(avaliar({resultado},{conectadoEm:data(1000)}).titulo,'Leitura pendente');
 }
 assert.equal(avaliar({ativo:null}).titulo,'Escolher conta');
 assert.equal(avaliar({tentativaEm:data(49*3600000)},{conectadoEm:data(60*3600000)}).titulo,'Leitura antiga');
 assert.equal(avaliar({resultado:'parcial'}).titulo,'Leitura parcial');
 assert.equal(avaliar({resultado:'permissao'}).titulo,'Sem permissão');
 assert.equal(avaliar({resultado:'renovar'}).titulo,'Autorização vencida');
 assert.equal(avaliar({tentativaEm:'não é data'}).tom,'pendente');
});
test('Ads exige escolha e confirmação explícita da conta e desfaz a confirmação se a escolha muda',async()=>{
 const {q,chamadas}=await montar((b,status)=>{
  if(b.acao==='marketingDiretoListar')return {ok:true,ativos:[{id:'1',nome:'A'},{id:'2',nome:'B'}]};
  assert.equal(b.acao,'marketingDiretoVincular');assert.equal(b.ativo,'2');
  status.fontes.google_ads={ativo:{id:b.ativo,nome:'B'},vinculadoEm:data(0)};
  return {ok:true};
 });
 q('[data-listar=google_ads]').click();await aguardar();
 const s=q('form select'),check=q('form input'),enviar=()=>q('form').onsubmit({preventDefault(){}});
 const escolher=id=>{s.querySelectorAll('option').forEach(o=>o.removeAttribute('selected'));s.querySelector('[value="'+id+'"]').setAttribute('selected','');s.onchange()};
 enviar();escolher('1');check.checked=true;escolher('2');assert.equal(check.checked,false);enviar();
 assert.equal(chamadas.includes('marketingDiretoVincular'),false);
 assert.match(q('[data-resumo-conta]').textContent,/B \(2\).*Domo/);
 check.checked=true;enviar();await aguardar();
 assert.equal(chamadas.filter(x=>x==='marketingDiretoVincular').length,1);
 assert.match(q('[data-fonte-direta=google_ads]').textContent,/Leitura pendente/);
});
test('Tentativa única por clique, indicação local de progresso e releitura real após falha',async()=>{
 let terminar;
 const {q,chamadas,controle}=await montar(async(b,status)=>{
  assert.equal(b.acao,'marketingDiretoColetar');
  await new Promise(r=>terminar=r);
  status.fontes.google_ads.resultado='permissao';
  throw Error('Bearer dado-que-deve-ficar-oculto');
 });
 const botao=q('[data-coletar=google_ads]');
 botao.click();botao.click();
 assert.equal(controle.ocupado(),true);
 assert.match(q('[data-fonte-direta=google_ads]').textContent,/Testando o acesso/);
 terminar();await aguardar();
 assert.deepEqual(chamadas,['marketingDiretoStatus','marketingDiretoColetar','marketingDiretoStatus']);
 assert.equal(controle.ocupado(),false);assert.match(q('main').textContent,/Sem permissão/);
 assert.doesNotMatch(q('main').textContent,/Bearer|deve-ficar-oculto|Leitura confirmada/);
});
test('Gerenciar acesso permite cancelar e rejeita destino do provedor errado antes de redirecionar',async()=>{
 const {q,chamadas,abertos,memoria}=await montar(()=>({ok:true,url:'https://www.facebook.com/v26.0/dialog/oauth'}));
 q('[data-conectar=google_ads]').click();
 assert.match(q('.mkt-confirmar').textContent,/Google Ads da Domo/);
 q('[data-cancelar]').click();
 assert.deepEqual(chamadas,['marketingDiretoStatus']);
 q('[data-conectar=google_ads]').click();q('[data-renovar=google_ads]').click();await aguardar();
 assert.equal(abertos.length,0);assert.equal(memoria.has('dm-direto-prova'),false);
 assert.match(q('[role=alert]').textContent,/inválido/);
});
test('Voltar pelo navegador após abrir OAuth libera os botões e não afirma sucesso',async()=>{
 const url='https://accounts.google.com/o/oauth2/v2/auth?redirect_uri='+encodeURIComponent('https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync/googleCallback');
 const {q,controle,abertos,eventos}=await montar(()=>({ok:true,url}));
 q('[data-conectar=google_ads]').click();q('[data-renovar=google_ads]').click();await aguardar();
 assert.equal(abertos.length,1);assert.equal(controle.ocupado(),true);
 eventos.pageshow({persisted:true});await aguardar();
 assert.equal(controle.ocupado(),false);
 assert.match(q('main').textContent,/Retorno sem confirmação/);
});
test('Confirmação transitória não reaparece ao recarregar nem reenvia o pedido',async()=>{
 const {q,remontar,chamadas,ctx,memoria}=await montar(()=>({ok:true,provedor:'google_ads'}),{
  busca:'?mkt=domo&resultado=ok&fm='+'1'.repeat(64),ads:{ativo:null}
 });
 assert.match(q('main').textContent,/Autorização direta concluída.*Google Ads.*Domo/);
 assert.equal(ctx.location.search,'?mkt=domo&conexoes=google_ads');
 assert.equal(memoria.size,0);
 remontar();await aguardar();
 assert.doesNotMatch(q('main').textContent,/Autorização direta concluída/);
 assert.match(q('main').textContent,/Escolher conta/);
 assert.equal(chamadas.filter(x=>x==='marketingDiretoConfirmar').length,1);
});
