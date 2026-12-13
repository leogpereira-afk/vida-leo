import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memoria} from './helpers/marketing-cache.mjs';
import {marketingConteudo,validarConteudoMarketing} from '../supabase/functions/leo-sync/marketing-conteudo.mjs';
import {gravarCacheMarketing,lerCacheMarketing} from '../supabase/functions/leo-sync/marketing-cache.mjs';

const chave = 'leo_marketing_conteudo_v1';
const ler = sb=>marketingConteudo(sb,{acao:'marketingConteudo'});
const salvar = (sb,dados,versao=0)=>marketingConteudo(sb,{acao:'marketingConteudoSalvar',dados,versao});
const vazio = ()=>({posts:[],campanhas:[],metas:{}});
const post = ()=>({id:crypto.randomUUID(),empresa:'leo',canal:'LinkedIn',titulo:'Teste',responsavel:'Teste',status:'Ideia',data:'2028-02-29'});
const campanha = ()=>({id:crypto.randomUUID(),empresa:'domo',canal:'Site',nome:'Teste',previsto:null,real:0,meta:'',status:'Planejada'});

test('Marketing · Conteúdo e metas exigem sessão normal do dono para ler e salvar',async()=>{
  const src=readFileSync(new URL('../supabase/functions/leo-sync/index.ts',import.meta.url),'utf8');
  const trecho=src.slice(src.indexOf('    if (acao === "marketingConteudo"'),src.indexOf('    if (acao === "marketingAdministracao")'));
  const rota=new Function('req','crachaPayload','DONO','json','marketingConteudo','sb','corpo','acao','return (async()=>{'+trecho+'})()');
  const json=(valor,status=200)=>new Response(JSON.stringify(valor),{status});
  const sb=memoria(),req=new Request('https://example.test',{method:'POST'});
  for(const acao of ['marketingConteudo','marketingConteudoSalvar']) {
    const corpo=acao==='marketingConteudo'?{acao}:{acao,versao:0,dados:vazio()};
    const executar=p=>rota(req,async()=>p,'dono',json,marketingConteudo,sb,corpo,acao);
    const n=sb.log.length;
    for(const p of [null,{uso:'oauth',sub:'dono',papel:'dono'},{uso:'',sub:'outra',papel:'dono'},{uso:'',sub:'dono',papel:'equipe'}]) {
      assert.equal((await executar(p)).status,401);
    }
    assert.equal(sb.log.length,n);
    const resposta=await executar({uso:'',sub:'dono',papel:'dono'});
    assert.equal(resposta.status,200);
    assert.equal(resposta.headers.get('Cache-Control'),'no-store');
    assert.equal((await resposta.json()).ok,true);
  }
});

test('Marketing · leitura vazia não grava nem define metas',async()=>{
  const sb=memoria();
  assert.deepEqual(await ler(sb),{status:200,corpo:{ok:true,versao:0,dados:vazio()}});
  assert.deepEqual(sb.log,[['select',chave]]);
  assert.equal(sb.linhas.size,0);
});

test('Marketing · primeira gravação e edição conferem snapshot integral antes, e registro relido depois',async()=>{
  const sb=memoria();
  const dados={posts:[post()],campanhas:[campanha()],metas:{impresilk:{visitantes:null,investimento:0}}};
  assert.deepEqual(await salvar(sb,dados),{status:200,corpo:{ok:true,versao:1,dados}});
  const copia1=sb.log[1][1];
  assert.match(copia1,/^leo_marketing_backup_/);
  assert.deepEqual(sb.log,[['select',chave],['insert',copia1],['select',copia1],['insert',chave],['select',chave]]);
  assert.deepEqual(sb.linhas.get(copia1).valor,{chave,antes:null});
  sb.linhas.get(chave).campo_adicional='preservar';
  const antes=structuredClone(sb.linhas.get(chave));
  sb.log.length=0;
  dados.posts[0].status='Produção';
  dados.campanhas[0].status='Ativa';
  dados.metas.impresilk.custo=0.29;
  const salvo=await salvar(sb,dados,1);
  assert.deepEqual(salvo,{status:200,corpo:{ok:true,versao:2,dados}});
  const copia2=sb.log[1][1];
  assert.notEqual(copia1,copia2);
  assert.deepEqual(sb.linhas.get(copia2).valor,{chave,antes});
  assert.deepEqual(sb.log,[['select',chave],['insert',copia2],['select',copia2],['update',chave],['select',chave]]);
  assert.deepEqual(await ler(sb),salvo);
});

test('Marketing · valida o contrato inteiro antes de acessar o cache',async()=>{
  const sb=memoria();
  const p=post(), c=campanha();
  for (const item of [
    {id:''},{empresa:'outra'},{canal:'outro'},{status:'outro'},{titulo:' '},{titulo:'x'.repeat(161)},
    {data:'2026-02-29'},{data:'2026-02-30'},{data:'2026-01'},{responsavel:''},{responsavel:'x'.repeat(101)},{extra:true}
  ]) assert.equal((await salvar(sb,{...vazio(),posts:[{...p,...item}]})).status,400);
  for (const item of [
    {meta:null},{meta:'x'.repeat(161)},{real:-1},{previsto:0.001},{previsto:'0'},{real:Infinity},{nome:''},{status:'Publicado'}
  ]) assert.equal((await salvar(sb,{...vazio(),campanhas:[{...c,...item}]})).status,400);
  for (const metas of [
    null,[],{leo:{cliques:-1}},{domo:{custo:'10'}},{impresilk:{leads:0}},{marca:{}},JSON.parse('{"__proto__":{}}')
  ]) assert.equal((await salvar(sb,{...vazio(),metas})).status,400);
  assert.equal((await salvar(sb,{...vazio(),posts:[p,p]})).status,400);
  assert.equal((await salvar(sb,{...vazio(),posts:[p],campanhas:[{...c,id:p.id}]})).status,400);
  assert.equal((await salvar(sb,vazio(),-1)).status,400);
  assert.equal((await marketingConteudo(sb,{acao:'marketingConteudo',chave:'outra'})).status,400);
  assert.deepEqual(sb.log,[]);
  const posts=['leo','domo','impresilk','fortemais','minaslab'].map((empresa,i)=>({...post(),empresa,canal:['Site','YouTube','LinkedIn','Instagram'][i%4]}));
  assert.deepEqual(validarConteudoMarketing({...vazio(),posts}).posts,posts);
});

test('Marketing · rejeita versões antigas e concorrência durante criação e edição',async()=>{
  const sb=memoria();
  await salvar(sb,vazio());
  const n=sb.log.length;
  assert.equal((await salvar(sb,vazio(),0)).status,409);
  assert.deepEqual(sb.log.slice(n),[['select',chave]]);
  for(const campo of ['versao','atualizado_em']) {
    const banco=memoria();
    await salvar(banco,vazio());
    banco.antes=(metodo,k)=>{
      if (metodo!=='update') return;
      if (campo==='versao') banco.linhas.get(k).valor.versao++;
      else banco.linhas.get(k).atualizado_em='2026-01-01T00:00:00Z';
    };
    assert.equal((await salvar(banco,{...vazio(),posts:[post()]},1)).status,409);
    assert.deepEqual(banco.linhas.get(chave).valor.dados,vazio());
  }
  const novo=memoria();
  novo.antes=(metodo,k)=>{if (metodo==='insert'&&k===chave) novo.linhas.set(k,sb.linhas.get(k))};
  assert.equal((await salvar(novo,{...vazio(),posts:[post()]})).status,409);
  assert.deepEqual(novo.linhas.get(chave),sb.linhas.get(chave));
});

test('Marketing · falha na cópia interrompe a escrita, falha na conferência bloqueia sucesso',async()=>{
  for (const falha of ['escrever backup','reler backup','reler final']) {
    const sb=memoria();
    sb.antes=(metodo,k)=>{
      if (metodo==='insert'&&k!==chave&&falha==='escrever backup') throw Error('interno');
      if (metodo==='select'&&k!==chave&&falha==='reler backup') sb.linhas.get(k).valor.antes={};
      if (metodo==='select'&&k===chave&&sb.linhas.has(k)&&falha==='reler final') sb.linhas.get(k).valor.versao++;
    };
    const r=await salvar(sb,vazio());
    assert.equal(r.status,503);
    assert.doesNotMatch(r.corpo.erro,/interno/);
    assert.equal(sb.linhas.has(chave),falha==='reler final');
  }
});

test('Marketing · dado inválido persistido bloqueia leitura e substituição',async()=>{
  const sb=memoria();
  sb.linhas.set(chave,{chave,valor:{versao:1,dados:{}}});
  assert.equal((await ler(sb)).status,503);
  assert.equal((await salvar(sb,vazio(),1)).status,503);
  assert.deepEqual(sb.log,[['select',chave],['select',chave]]);
});

test('Marketing · cache interno restringe chaves e nunca atualiza backups nem chaves de outra empresa',async()=>{
  const sb=memoria();
  for(const k of ['recebiveis','leo_marketing_backup_x','leo_marketing_fortemais_direto_outra']) {
    await assert.rejects(lerCacheMarketing(sb,k));
    await assert.rejects(gravarCacheMarketing(sb,k,{}));
  }
  assert.deepEqual(sb.log,[]);
  const admin=await gravarCacheMarketing(sb,'leo_marketing_fortemais_admin',{});
  await assert.rejects(gravarCacheMarketing(sb,'leo_marketing_domo_admin',{},admin));
  assert.equal(sb.linhas.has('leo_marketing_domo_admin'),false);
});
