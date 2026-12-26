import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {parseHTML} from 'linkedom';
import {catalogo_skus} from '../publico/placas/crm-catalogo.mjs';
import {inicial} from '../publico/placas/crm-dominio.mjs';
import {placasFixture} from './helpers/placas-fixture.mjs';

test('vitrine de avulsas e kits pesquisa por palavra e peça e transfere cada tamanho ao CRM sem gravar',async t=>{
  const {document,HTMLElement}=parseHTML('<html><body></body></html>');
  for(const [nome,fn] of Object.entries({showModal(){this.open=true},close(){this.open=false},scrollIntoView(){},focus(){}})){
    const anterior=Object.getOwnPropertyDescriptor(HTMLElement.prototype,nome);
    t.after(()=>anterior?Object.defineProperty(HTMLElement.prototype,nome,anterior):delete HTMLElement.prototype[nome]);
    Object.defineProperty(HTMLElement.prototype,nome,{value:fn,configurable:true});
  }
  const chamadas=[],gravacoes=[];
  const ctx=createContext({document,URL,structuredClone,clearTimeout,clearInterval,
    carregarCRM:async()=>({montar:(el,op)=>chamadas.push(op.codigo)})});
  for(const nome of ['modelo','operacao','app']){
    const fonte=readFileSync(new URL('../publico/placas/'+nome+'.js',import.meta.url),'utf8');
    runInContext(fonte.replace(/import\('\.\/crm-ui\.mjs[^']*'\)/,'carregarCRM()'),ctx);
  }
  const conteudo=ctx.PDOperacao.catalogo(placasFixture(ctx.PDModelo),catalogo_skus);
  const sair=ctx.PDApp.abrir({conteudo,local:true,autorizado:()=>true,salvar:v=>gravacoes.push(v),
    transacao:async c=>{if(c)gravacoes.push(c);return inicial()}});
  const root=document.querySelector('#pd-painel').shadowRoot,q=s=>root.querySelector(s);
  const aba=n=>q('nav [data-valor="'+n+'"]').click();
  const buscar=texto=>{const b=q('[name=busca]');b.value=texto;b.oninput()};
  const codigos=()=>[...root.querySelectorAll('.pd-oferta .produto')].map(p=>p.dataset.valor);
  const skus=()=>[...root.querySelectorAll('.pd-oferta .pd-cotar [data-acao=novo]')].map(b=>b.dataset.valor).filter(c=>c.includes('-'));
  aba(1);
  const avulsas=skus();
  assert.equal(avulsas.length,44);
  buscar('MDF CoZINHA');
  assert.deepEqual(codigos(),['PDA01','PDA02','PDA03']);
  buscar('sofa');
  assert.deepEqual(codigos(),['PDP12']);
  aba(6);
  assert.deepEqual(codigos(),['KIT01','KIT09']);
  buscar('PDP12-40');
  assert.deepEqual(codigos(),['KIT01','KIT09']);
  buscar('KIT09-15');
  assert.equal(codigos().length,0);
  q('.pd-limpar').click();
  assert.equal(codigos().length,12);
  assert.deepEqual(new Set([...avulsas,...skus()]),new Set(catalogo_skus.map(p=>p.sku)));
  q('.pd-cotar [data-valor="KIT09-40"]').click();
  await new Promise(resolve=>setImmediate(resolve));
  aba(1);
  q('.produto[data-valor=PDP12]').click();
  q('.editor .pd-cotar [data-valor="PDP12-30"]').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(chamadas,['KIT09-40','PDP12-30']);
  assert.deepEqual(gravacoes,[]);
  sair();
});
