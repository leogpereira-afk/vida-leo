import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {resumirMarketing} from '../supabase/functions/leo-sync/marketing.mjs';

const pintar=()=>new Promise(resolve=>setImmediate(resolve));
const post={id:'2ffe5ab7-52b5-4da0-bad1-c062f69cc418',empresa:'fortemais',canal:'Instagram',
  titulo:'Tour da fachada',status:'Produção',data:'2027-01-22',responsavel:'Produção'};
const outro={...post,id:'aece9e76-52dd-4557-ac43-472ac557ab6f',empresa:'domo',titulo:'Post de outra marca'};
const campanha={id:'f31d4b8a-b0c4-48f6-b6f7-de2e81061bb8',empresa:'fortemais',canal:'Site',
  nome:'Campanha do site',previsto:100,real:null,status:'Ativa',meta:''};
async function abrir({marcaRetornada='fortemais'}={}){
  const {document}=parseHTML('<html><body><main></main></body></html>');
  const location=new URL('https://teste.invalid/vida-leo/?mkt=domo&conexoes=meta&fm=outra#fortemais');
  const history={replaceState(_,titulo,url){location.href=new URL(url,location).href}};
  const chamadas=[],dados={posts:[post,outro],campanhas:[campanha],metas:{domo:{visitantes:120}}};
  const apiSync=async(_,b)=>{
    chamadas.push(b);
    if(b.acao==='marketingPainel')return resumirMarketing(marcaRetornada,[]);
    if(b.acao==='marketingConteudo')return {ok:true,versao:4,dados:structuredClone(dados)};
    if(b.acao==='marketingConteudoSalvar')return {ok:true,versao:5,dados:b.dados};
    if(b.acao==='marketingDiretoStatus')return {ok:true,provedores:{},fontes:{}};
    throw Error('Serviço indevido');
  };
  const E={obras:[{id:'casa',nome:'Casa A'}],empreend:[{id:'lote',nome:'Lote B'}]};
  const ctx=vm.createContext({document,Date,URL,URLSearchParams,location,history,apiSync,E,
    structuredClone,console,salvar:()=>{}});
  for(const script of ['marketing-direto','marketing-conteudo','marketing-fortemais','marketing',
    'fortemais-executivo-modelo','fortemais-executivo','fortemais-portfolio-marketing']){
    vm.runInContext(readFileSync(new URL('../publico/'+script+'.js',import.meta.url),'utf8'),ctx);
  }
  const host=document.querySelector('main'),q=s=>host.querySelector(s);
  const montar=async()=>{ctx.fmPortfolioMarketing(host);await pintar()};
  await montar();
  return {ctx,montar,q,host,chamadas,location};
}

test('Marketing no portfólio mantém a rota, a marca e o cadastro de contas separados do Marketing geral',async()=>{
  const {q,location,chamadas}=await abrir();
  assert.ok(q('[data-aba="visao"][aria-pressed="true"]'));
  assert.equal(q('[data-empresa]'),null);
  q('[data-aba="admin"]').click();await pintar();
  assert.ok(q('[data-direto]'));
  assert.equal(q('.mkt-cadastro'),null);
  q('[data-aba="instagram"]').click();
  q('[data-atualizar]').click();await pintar();
  assert.ok(q('[data-aba="instagram"][aria-pressed=true]'));
  assert.deepEqual(chamadas.map(x=>x.acao),['marketingPainel','marketingConteudo','marketingDiretoStatus','marketingPainel','marketingConteudo']);
  assert.ok(chamadas.every(x=>!x.empresa||x.empresa==='fortemais'));
  assert.equal(location.href,'https://teste.invalid/vida-leo/?mkt=domo&conexoes=meta&fm=outra#fortemais');
});

test('Marca divergente falha sem mostrar painel de outra empresa',async()=>{
  const {q}=await abrir({marcaRetornada:'domo'});
  assert.match(q('[role=alert]').textContent,/Não foi possível/);
  assert.equal(q('.fmkt-tabs'),null);
});

test('Editor restrito à Fortemais bloqueia a saída e preserva posts e metas das demais marcas',async()=>{
  const {q,host,chamadas}=await abrir();
  const pagina=q('[data-fm-pagina="marketing"]');
  q('[data-metas]').click();assert.equal(pagina._fmDirty,true);
  q('[data-fechar-metas]').click();assert.equal(pagina._fmDirty,false);
  q('[data-aba="conteudo"]').click();
  assert.doesNotMatch(host.textContent,/outra marca|Todas as marcas/);
  q('.mc-posts .mc-editar').click();
  assert.equal(pagina._fmDirty,true);
  assert.equal(q('[name=empresa]'),null);
  q('[name=titulo]').value='Tour atualizado';
  await q('.mc-form').onsubmit({preventDefault(){}});
  const gravado=chamadas.find(x=>x.acao==='marketingConteudoSalvar');
  assert.equal(gravado.versao,4);
  assert.deepEqual(gravado.dados.posts[1],outro);
  assert.deepEqual(gravado.dados.metas.domo,{visitantes:120});
  assert.equal(gravado.dados.posts[0].empresa,'fortemais');
  assert.equal(gravado.dados.posts[0].titulo,'Tour atualizado');
  assert.equal(pagina._fmDirty,false);
});

test('Vínculo de posts e campanhas persiste na obra sem editar a campanha nem sobrescrever uma mudança concorrente',async()=>{
  const {ctx,q,chamadas,montar}=await abrir();
  const trocar=(el,v)=>{[...el.options].find(o=>o.value===v).selected=true;el.onchange()};
  q('[data-aba="conteudo"]').click();
  trocar(q('.mc-posts .fm-mkt-obra select'),'obra:casa');
  trocar(q('.mc-campanhas .fm-mkt-obra select'),'emp:lote');
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.E.fortemaisExecutivo.marketingObras)),{
    ['posts:'+post.id]:'obra:casa',['campanhas:'+campanha.id]:'emp:lote'
  });
  await montar();q('[data-aba="conteudo"]').click();
  assert.equal(q('.mc-posts .fm-mkt-obra select').value,'obra:casa');
  ctx.E.fortemaisExecutivo.marketingObras['posts:'+post.id]='emp:lote';
  trocar(q('.mc-posts .fm-mkt-obra select'),'');
  assert.equal(ctx.E.fortemaisExecutivo.marketingObras['posts:'+post.id],'emp:lote');
  assert.match(q('.mc-posts .fm-mkt-obra [role=status]').textContent,/alterado|atualizado/i);
  ctx.salvar=()=>{throw Error('falha')};
  trocar(q('.mc-campanhas .fm-mkt-obra select'),'');
  assert.equal(ctx.E.fortemaisExecutivo.marketingObras['campanhas:'+campanha.id],'emp:lote');
  assert.match(q('.mc-campanhas .fm-mkt-obra [role=status]').textContent,/Não foi possível/);
  assert.ok(chamadas.every(x=>!x.acao.includes('Salvar')));
});
