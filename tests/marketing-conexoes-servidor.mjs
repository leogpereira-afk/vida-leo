import test from 'node:test';
import assert from 'node:assert/strict';
import {criarDireto,CALLBACK} from '../supabase/functions/leo-sync/marketing-direto.mjs';
import {descobrirAtivos,validarAtivo} from '../supabase/functions/leo-sync/marketing-direto-fontes.mjs';
import {statusMarketing} from '../supabase/functions/leo-sync/marketing-cron.mjs';
import {resumirMarketing} from '../supabase/functions/leo-sync/marketing.mjs';

const agora=Date.parse('2026-12-10T18:00:00Z'),iso=(n=0)=>new Date(agora+n).toISOString();
function preparar(empresa='fortemais',fetcher=async()=>Response.json({access_token:'INTERNO',refresh_token:'INTERNO',expires_in:3600})){
 const linhas=new Map();
 const banco={ler:async k=>linhas.get(k),gravar:async(k,v)=>linhas.set(k,v),consumir:async k=>{
  const v=linhas.get(k);linhas.delete(k);return v;
 }};
 return {linhas,direto:criarDireto({empresa,banco,env:()=> 'INTERNO',agora:()=>agora,fetcher})};
}
test('Cada retorno traz a marca explícita e a confirmação devolve só o provedor da tentativa',async()=>{
 for(const empresa of ['fortemais','domo','minaslab']){
  const {direto}=preparar(empresa),prova='a'.repeat(64);
  await assert.rejects(direto.inicio('constructor',prova,'dono'),/invalido/);
  const u=new URL((await direto.inicio('google_ads',prova,'dono')).url);
  const state=u.searchParams.get('state');
  const destino=new URL(await direto.callback(new URL(CALLBACK+'?state='+state+'&code=x')));
  assert.equal(destino.searchParams.get('mkt'),empresa);
  assert.deepEqual(await direto.confirmar(state.slice(3),prova,'dono'),{ok:true,provedor:'google_ads'});
 }
});
test('O resultado anterior perde validade após reautorizar ou vincular uma conta diferente',async()=>{
 const {linhas,direto}=preparar('domo',async()=>Response.json({siteEntry:[{siteUrl:'sc-domain:domoconstrutora.com.br'}]}));
 linhas.set('token_google',{access_token:'INTERNO',exp:agora+300000,conectadoEm:iso(-5000)});
 linhas.set('ativo_search',{id:'sc-domain:domoconstrutora.com.br',nome:'Busca',desconhecido:'INTERNO'});
 linhas.set('ultima_search',{em:iso(-6000),codigo:'renovar'});
 let status=await direto.status();
 assert.equal(status.provedores.google.conectadoEm,iso(-5000));
 assert.equal(status.fontes.search.resultado,null);
 assert.equal(status.fontes.search.tentativaEm,null);
 linhas.set('ultima_search',{em:iso(-1000),codigo:'ok'});
 assert.equal((await direto.status()).fontes.search.resultado,'ok');
 await direto.vincular('search','sc-domain:domoconstrutora.com.br');
 status=await direto.status();
 assert.equal(status.fontes.search.vinculadoEm,iso());
 assert.equal(status.fontes.search.resultado,null);
 linhas.set('ultima_search',{em:iso(),codigo:'parcial'});
 assert.equal((await direto.status()).fontes.search.resultado,'parcial');
 linhas.set('ultima_search',{em:iso(),codigo:'INTERNO'});
 assert.doesNotMatch(JSON.stringify(await direto.status()),/INTERNO/);
});
test('A lista e a validação de anúncios bloqueiam nomes de outra empresa sem excluir nomes neutros',async()=>{
 const contas=['Impresilk','IMPRESSILK Comunicação','Minas Lab','Forte Mais','Domo Construtora','Campanha regional','Condomínio'];
 const lista=contas.map((name,i)=>({id:'act_'+i,name}));
 const meta=async()=>({data:lista});
 const r=await descobrirAtivos('meta_ads',meta,{empresa:'fortemais'});
 assert.deepEqual(r.ativos.map(a=>a.nome),[contas[3],...contas.slice(5)]);
 await assert.rejects(validarAtivo('meta_ads',{id:'act_1'},async()=>({id:'act_1',name:'Impresilk'}),'domo'),/vinculo/);
 await assert.rejects(validarAtivo('meta_ads',{id:'act_1'},async()=>({id:'act_2',name:'Domo'}),'domo'),/vinculo/);
 const google=async u=>u.includes('listAccessibleCustomers')?{resourceNames:['customers/0000000001']}:
  {results:[{customer:{id:'0000000001',descriptiveName:'Fortemais Construtora'}}]};
 assert.equal((await descobrirAtivos('google_ads',google,{empresa:'minaslab'})).ativos.length,0);
 await assert.rejects(validarAtivo('google_ads',{id:'customers/0000000001'},google,'minaslab'),/vinculo/);
 await validarAtivo('google_ads',{id:'customers/0000000001'},google,'fortemais');
});
test('A troca de conta é recusada se o nome mudar entre descoberta e validação, preservando o vínculo',async()=>{
 const {linhas,direto}=preparar('domo',async u=>Response.json(u.includes('adaccounts')?{data:[{id:'act_1',name:'Domo'}]}:{id:'act_1',name:'ForteMais'}));
 linhas.set('token_meta',{access_token:'INTERNO',exp:agora+300000});
 linhas.set('ativo_meta_ads',{id:'act_2',nome:'Domo'});
 await assert.rejects(direto.vincular('meta_ads','act_1'),/vinculo/);
 assert.equal(linhas.get('ativo_meta_ads').id,'act_2');
});
test('Uma permissão recusada pelo provedor não invalida o login, inclusive em cache antigo',()=>{
 assert.equal(statusMarketing('permissao',iso()).estado,'sem_permissao');
 for(const estado of ['sem_permissao','reconectar']){
  const fontes={ga4:{estado,codigo:'permissao',tentativaEm:iso()}};
  const painel=resumirMarketing('domo',[{chave:'leo_marketing_domo_cron',valor:{empresa:'domo',fontes}}],agora);
  const c=painel.detalhe.fontes.find(f=>f.id==='ga4').coleta;
  assert.equal(c.estado,'sem_permissao');
  assert.doesNotMatch(c.mensagem||'',/reconectar/i);
 }
});
const fonteImp=(id,nome,valor)=>resumirMarketing('impresilk',[{chave:'mkt_fonte_'+nome,valor}],agora).detalhe.fontes.find(f=>f.id===id);
test('Impresilk distingue a falta de administração, o consentimento e o acesso ao formulário sem expor mensagens',()=>{
 const li=fonteImp('linkedin','linkedin',{estado:'reconectar',coletado_em:iso(),avisos:['A conta conectada não é administradora de nenhuma Página no LinkedIn. PRIVADO']});
 assert.equal(li.estado,'sem_permissao');
 assert.deepEqual(li.coleta,{estado:'sem_permissao',motivo:'admin_pagina',tentativaEm:iso()});
 assert.equal(li.identidade,'');
 const pendente=fonteImp('linkedin','linkedin',{estado:'aguardando_aprovacao',coletado_em:iso()});
 assert.equal(pendente.estado,'aguardando_provedor');
 const ads=fonteImp('google_ads','google_ads',{estado:'parcial',coletado_em:iso(),partes:{resumo:{estado:'ok',coletado_em:iso()},leads:{estado:'erro',codigo:'sem_permissao',motivo:'PRIVADO'}},dados:{conta:{id:'123456',tagConfere:true}}});
 assert.equal(ads.coleta.motivo,'acesso_padrao');
 assert.equal(ads.coleta.estado,'parcial');
 assert.doesNotMatch(JSON.stringify([li,pendente,ads]),/PRIVADO|leads.*motivo/);
});
test('Impresilk não usa uma leitura antiga como prova de acesso atual ou uma parcial como falha de todos os canais',()=>{
 const valor={estado:'parcial',coletado_em:iso(),partes:{pagina:{estado:'ok',coletado_em:iso()},instagram:{estado:'parcial',coletado_em:iso(),codigo:'falha_provedor'}},dados:{pagina:{nome:'Página',escolhida_por:'link'},instagram:{usuario:'impresilk'}}};
 assert.equal(fonteImp('facebook','meta',valor).coleta.estado,'ok');
 assert.equal(fonteImp('instagram','meta',valor).coleta.motivo,'parcial');
 const v={...valor,estado:'reconectar',coletado_em:iso(1000)};
 assert.equal(fonteImp('facebook','meta',v).coleta.estado,'reconectar');
 const falha=fonteImp('instagram','meta',{estado:'parcial',coletado_em:iso(),partes:{instagram:{estado:'erro',codigo:'sem_permissao',tentado_em:iso(),motivo:'PRIVADO'}}});
 assert.equal(falha.estado,'sem_permissao');
 assert.equal(falha.coleta.motivo,'permissao');
 assert.doesNotMatch(JSON.stringify(falha),/PRIVADO/);
});
