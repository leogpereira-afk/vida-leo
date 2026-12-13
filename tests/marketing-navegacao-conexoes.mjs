import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {resumirMarketing} from '../supabase/functions/leo-sync/marketing.mjs';

const aguardar=()=>new Promise(resolve=>setImmediate(resolve));
const quando='2026-12-08T13:47:00.000Z';

function ambiente(busca,preparar=()=>{}){
 const {document}=parseHTML('<html><body><main></main></body></html>');
 const location=new URL('/vida-leo/'+busca+'#marketing','https://exemplo.invalid');
 const history={replaceState(_,titulo,url){location.href=new URL(url,location).href}};
 const memoria=new Map([['fm-direto-prova','a'.repeat(64)]]);
 const sessionStorage={getItem:k=>memoria.get(k)??null,removeItem:k=>memoria.delete(k),setItem:(k,v)=>memoria.set(k,v)};
 const ctx=vm.createContext({document,console,Date,URL,URLSearchParams,location,history,sessionStorage});
 for(const f of ['marketing-direto','marketing-conteudo','marketing-fortemais','marketing']){
  vm.runInContext(readFileSync(new URL('../publico/'+f+'.js',import.meta.url),'utf8'),ctx);
 }
 const el=document.querySelector('main'),chamadas=[];
 const api=async(_,b)=>{
  chamadas.push([b.acao,b.empresa]);
  switch(b.acao){
   case 'marketingPainel':{
    const r=resumirMarketing(b.empresa,[],Date.parse(quando));
    preparar(r.detalhe.fontes);
    return r;
   }
   case 'marketingCadastros':return {ok:true,versao:0,dados:{}};
   case 'marketingConteudo':return {ok:true,versao:0,dados:{posts:[],campanhas:[],metas:{}}};
   case 'marketingDiretoStatus':return {ok:true,provedores:{google:{},google_ads:{configurado:true},meta:{}},fontes:{}};
   case 'marketingDiretoConfirmar':return {ok:true,provedor:'google_ads'};
   default:throw Error('Ação inesperada no teste de navegação');
  }
 };
 const montar=async filtro=>{ctx.LeoMarketing.montar(el,{filtro,api});await aguardar()};
 return {el,location,chamadas,montar,q:s=>el.querySelector(s)};
}

for(const [empresa,alvo] of [['domo','google_ads'],['impresilk','1']]){
 test('Link de conexões da '+empresa+' abre Administração em leitura e sair remove o atalho',async()=>{
  const {q,location,montar,chamadas}=ambiente('?mkt='+empresa+'&conexoes='+alvo+'&manter=1');
  await montar({marketingEmpresa:'minaslab'});
  assert.ok(q('.fmkt-tabs [data-aba="admin"][aria-pressed="true"]'));
  assert.ok(q(empresa==='impresilk'?'.mkt-acessos':'[data-direto]'));
  assert.equal(chamadas.filter(([a])=>a==='marketingDiretoStatus').length,empresa==='impresilk'?0:1);
  assert.ok(chamadas.every(([acao])=>['marketingPainel','marketingCadastros','marketingConteudo','marketingDiretoStatus'].includes(acao)));
  q('.fmkt-tabs [data-aba="visao"]').click();
  assert.equal(location.searchParams.has('conexoes'),false);
  assert.equal(location.searchParams.get('manter'),'1');
  assert.equal(location.searchParams.get('mkt'),empresa);
  await montar({});
  assert.ok(q('.fmkt-tabs [data-aba="visao"][aria-pressed="true"]'));
 });
}

test('Retorno antigo sem marca pertence à Fortemais e não repete a confirmação ao remontar',async()=>{
 const {montar,location,chamadas,q}=ambiente('?fm='+'b'.repeat(64)+'&resultado=ok');
 await montar({marketingEmpresa:'minaslab'});
 assert.equal(location.searchParams.get('mkt'),'fortemais');
 assert.equal(location.searchParams.has('fm'),false);
 assert.equal(location.searchParams.has('resultado'),false);
 await montar({marketingEmpresa:'domo'});
 assert.ok(q('.fmkt-tabs [data-aba="admin"][aria-pressed="true"]'));
 assert.deepEqual(chamadas.filter(([a])=>a==='marketingDiretoConfirmar'),[['marketingDiretoConfirmar','fortemais']]);
 assert.deepEqual(chamadas.filter(([a])=>a==='marketingPainel').map(([,m])=>m),['fortemais','fortemais']);
});

async function acessosImpresilk(alterar=()=>{}){
 const {q,montar}=ambiente('?mkt=impresilk',fontes=>{
  for(const f of fontes)Object.assign(f,{estado:'ok',coletadoEm:quando,atrasado:false,avisos:[],
   identidade:'Conta de teste '+f.id,coleta:{estado:'ok',tentativaEm:quando,motivo:null}});
  alterar(id=>fontes.find(f=>f.id===id));
 });
 await montar({});
 q('.fmkt-tabs [data-aba="admin"]').click();
 return q('.mkt-acessos').textContent;
}

test('Impresilk com leitura confirmada mostra origem e horário de São Paulo sem pendências fixas',async()=>{
 const texto=await acessosImpresilk();
 assert.match(texto,/LinkedIn/);
 assert.match(texto,/Google Ads/);
 assert.match(texto,/08\/12/);
 assert.match(texto,/10:47/);
 assert.doesNotMatch(texto,/META_TOKEN|renovar|reconectar|liberar acesso|conceder acesso/i);
});

test('Meta parcial distingue dados incompletos de credencial expirada',async()=>{
 const texto=await acessosImpresilk(f=>{
  Object.assign(f('instagram'),{estado:'parcial',coleta:{estado:'parcial',motivo:'parcial',tentativaEm:quando}});
 });
 assert.match(texto,/parcial|parciais|incomplet/i);
 assert.doesNotMatch(texto,/META_TOKEN|renovar|expirad|reconectar/i);
});

test('LinkedIn sem acesso à página orienta verificar o administrador sem exigir renovação',async()=>{
 const texto=await acessosImpresilk(f=>{
  Object.assign(f('linkedin'),{estado:'sem_permissao',identidade:'',coletadoEm:null,
   coleta:{estado:'sem_permissao',motivo:'admin_pagina',tentativaEm:quando}});
 });
 assert.match(texto,/administrador/i);
 assert.doesNotMatch(texto,/META_TOKEN|renovar|reconectar/i);
});
