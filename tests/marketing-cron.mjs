import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ambienteMarketing,bancoMarketingPrivado,coletarMarcaCron,EMPRESAS_CRON,statusMarketing} from '../supabase/functions/leo-sync/marketing-cron.mjs';
import {criarDireto,digest,FONTES} from '../supabase/functions/leo-sync/marketing-direto.mjs';
import {janela} from '../supabase/functions/leo-sync/marketing-direto-fontes.mjs';
import {detalharFortemais} from '../supabase/functions/leo-sync/marketing-fortemais.mjs';

const dir=new URL('../supabase/',import.meta.url);
const origem=nome=>readFileSync(new URL(nome,dir),'utf8');
const dia=Date.parse('2026-12-13T09:00:00Z');
const env=n=>n==='LEO_MKT_CHAVE'?'ab'.repeat(32):undefined;

// Adaptador em memória restrito às duas tabelas do módulo. Sem rede ou banco.
function contexto(){
 const registros=new Map(),eventos=[];
 const sb={from(tabela){
  assert.ok(['painel_cache','leo_marketing_vinculos'].includes(tabela));
  const filtros={};let op='select',campos,linha;
  const executar=()=>{
   const chave=filtros.chave||linha?.chave,atual=registros.get(chave);
   eventos.push({tabela,op,chave});
   if(op==='insert'){
    if(atual)return {error:{code:'23505'}};
    registros.set(chave,structuredClone(linha));
    return {error:null};
   }
   if(!atual||!Object.keys(filtros).every(k=>filtros[k]===atual[k]))return {data:null};
   if(op==='delete')registros.delete(chave);
   if(op==='update')registros.set(chave,{...atual,...linha});
   if(!campos)return {data:null,error:null};
   return {data:structuredClone(campos==='*'?atual:Object.fromEntries(campos.split(',').map(k=>[k,atual[k]])))};
  };
  return {select(c){campos=c;return this},eq(k,v){filtros[k]=v;return this},
   insert(v){op='insert';linha=v;return this},update(v){op='update';linha=v;return this},delete(){op='delete';return this},
   maybeSingle:async()=>executar(),then(ok,err){return Promise.resolve().then(executar).then(ok,err)}};
 }};
 return {sb,registros,eventos};
}

test('Marketing cron utiliza somente o cabeçalho dedicado e falha fechado',async()=>{
 const segredo=await digest(crypto.randomUUID());
 const req=headers=>new Request('https://example.invalid',{headers});
 const assinatura=await digest(segredo);
 let consultas=0;
 let recibo=null;
 const sb={from(tabela){
  assert.equal(tabela,'leo_marketing_resguardos');
  return {select(){return this},eq(){return this},maybeSingle:async()=>({data:recibo}),insert:async r=>{recibo=r;return {}}};
 },rpc:async (nome,{marca,instante})=>{
  assert.equal(nome,'leo_marketing_material');
  consultas++;
  return {data:{chave:env('LEO_MKT_CHAVE'),assinatura:marca==='domo'&&instante===1800000000?assinatura:null}};
 }};
 const aprovar=(h,m='domo')=>ambienteMarketing(sb,()=>undefined,req({'x-leo-marketing-em':'1800000000',...h}),m);
 assert.equal(await aprovar({authorization:segredo,'x-leo-cron':segredo}),null);
 assert.equal(await aprovar({}),null);
 assert.equal(await aprovar({'x-leo-marketing-cron':'curto'}),null);
 assert.equal(consultas,0);
 assert.equal(await aprovar({'x-leo-marketing-cron':assinatura}),null);
 assert.equal(await aprovar({'x-leo-marketing-cron':await digest(crypto.randomUUID())}),null);
 assert.equal(await aprovar({'x-leo-marketing-cron':segredo},'minaslab'),null);
 assert.equal(await aprovar({'x-leo-marketing-cron':segredo,'x-leo-marketing-em':'1700000000'}),null);
 const servidor=await aprovar({'x-leo-marketing-cron':segredo});
 assert.equal(servidor('LEO_MKT_CHAVE'),env('LEO_MKT_CHAVE'));
 assert.equal(servidor('LEO_MKT_CRON'),undefined);
 assert.equal(await aprovar({'x-leo-marketing-cron':segredo}),null);
 await assert.rejects(ambienteMarketing({rpc:async()=>({error:true})},env,req({'x-leo-marketing-cron':segredo,'x-leo-marketing-em':'1800000000'}),'domo'));
 const edge=origem('functions/leo-sync/index.ts');
 const bloco=edge.slice(edge.indexOf('if (acao === "marketingColetaCron")'),edge.indexOf('if (["marketingDiretoStatus"'));
 assert.match(bloco,/await ambienteMarketing\(sb,.*req,corpo\.empresa\).*[\s\S]*if\(!envMarketing\).*401/);
 assert.match(bloco,/EMPRESAS_CRON\.includes\(corpo\.empresa\)/);
 assert.doesNotMatch(bloco,/corpo\.(?:ativo|fonte|token|provedor)|crachaPayload|cronOk\(/);
 assert.doesNotMatch(edge,/\bbancoDireto\b/);
 assert.equal((edge.match(/bancoMarketingPrivado\(sb,/g)||[]).length,2);
});

test('Marketing agendamento separado com fuso local, backup, verificação e acesso restrito',()=>{
 const sql=origem('migrations/20261213172331_marketing_coleta_diaria.sql');
 assert.match(sql,/time zone 'America\/Sao_Paulo'\)=6/);
 assert.match(sql,/\('fortemais','0'\),\('domo','3'\),\('minaslab','6'\)/);
 assert.match(sql,/vault\.decrypted_secrets where name='LEO_MKT_CRON'/);
 assert.match(sql,/select coalesce\(jsonb_agg\(to_jsonb\(j\)\)[\s\S]*insert into public\.leo_marketing_resguardos[\s\S]*cron\.schedule[\s\S]*select 1 from cron\.job/);
 assert.match(sql,/'x-leo-marketing-cron', encode\(extensions\.hmac/);
 assert.match(sql,/instante between .*bigint-120/);
 assert.match(sql,/stable security invoker set search_path='' as \$material\$/);
 assert.match(sql,/revoke all on function public\.leo_marketing_material\(text,bigint\) from public, anon, authenticated/);
 assert.match(sql,/grant execute on function public\.leo_marketing_material\(text,bigint\) to service_role/);
 assert.match(sql,/current_user='service_role'/);
 assert.equal((sql.match(/enable row level security/g)||[]).length,2);
 assert.match(sql,/to_regclass\('public\.painel_cache'\) and relrowsecurity/);
 assert.match(sql,/create policy leo_marketing_privado_v1 on public\.painel_cache\s+as restrictive for all to anon, authenticated/);
 assert.match(sql,/conteudo_v1\$\|cadastros_v1\$\|backup_/);
 assert.match(sql,/before insert or update or delete on public\.leo_marketing_vinculos/);
 assert.doesNotMatch(sql,/security definer|grant .+ to (?:public|anon|authenticated)|bearer /i);
});

test('Marketing cifra os vínculos por empresa e consome a prova uma única vez',async()=>{
 const {sb,registros,eventos}=contexto();
 const banco=bancoMarketingPrivado(sb,'domo',env);
 const id='pendente_'+'a'.repeat(64),prova=crypto.randomUUID();
 await banco.gravar(id,{prova});
 assert.ok(!registros.get('domo/'+id).valor.includes(prova));
 assert.equal(eventos.at(-1).op,'select');
 assert.equal(await banco.consumir(id,'incorreta'),null);
 registros.set('minaslab/'+id,{...registros.get('domo/'+id),chave:'minaslab/'+id});
 await assert.rejects(bancoMarketingPrivado(sb,'minaslab',env).ler(id),/banco/);
 const duplo=await Promise.all([banco.consumir(id,prova),banco.consumir(id,prova)]);
 assert.equal(duplo.filter(Boolean).length,1);
 assert.deepEqual(duplo.find(Boolean),{prova});
 await assert.rejects(bancoMarketingPrivado(sb,'domo',env,{}).gravar('token_meta',{}),/invalido/);
});

test('Marketing cron isola as três marcas, registra reconexão sem credencial e preserva a última coleta',async()=>{
 const {sb,registros,eventos}=contexto();
 assert.deepEqual(EMPRESAS_CRON,['fortemais','domo','minaslab']);
 for(const marca of ['impresilk','bosques','diamond','constructor','']){
  await assert.rejects(coletarMarcaCron(sb,marca,env),/invalido/);
 }
 assert.equal(eventos.length,0);
 for(const marca of EMPRESAS_CRON){
  const r=await coletarMarcaCron(sb,marca,env,{agora:()=>dia,fetcher:()=>assert.fail()});
  assert.deepEqual(Object.keys(r.fontes).sort(),[...FONTES].sort());
  const status=registros.get('leo_marketing_'+marca+'_cron');
  assert.ok(Object.values(status.valor.fontes).every(s=>s.estado==='reconectar'&&s.mensagem==='Reconectar na Administração'));
  assert.ok(detalharFortemais([status],dia,marca).fontes.every(f=>f.coleta?.estado==='reconectar'&&!f.coletadoEm));
 }
 assert.ok(eventos.filter(e=>e.tabela!=='painel_cache').every(e=>e.op==='select'));
 assert.equal(eventos.filter(e=>e.op==='insert'&&e.chave.includes('backup_')).length,3);
});

test('Marketing cron conserva o cache em caso de autorização vencida e coleta normalmente as outras fontes',async()=>{
 const {sb,registros,eventos}=contexto(),banco=bancoMarketingPrivado(sb,'fortemais',env);
 const segredo=crypto.randomUUID();
 await banco.gravar('token_meta',{access_token:segredo,exp:dia-1});
 await banco.gravar('token_google',{access_token:segredo,exp:dia+3600000});
 await banco.gravar('ativo_search',{id:'sc-domain:fortemais.net'});
 const cache='leo_marketing_fortemais_direto_instagram',antes={chave:cache,valor:{empresa:'fortemais',periodos:[]},atualizado_em:new Date(dia-86400000).toISOString()};
 registros.set(cache,structuredClone(antes));
 const chamadas=new Set(),fetcher=async(u,{body})=>{
  assert.ok(u.startsWith('https://www.googleapis.com/webmasters/'));
  const {startDate,endDate}=JSON.parse(body);chamadas.add(startDate+'/'+endDate);
  return Response.json({rows:[]});
 };
 const r=await coletarMarcaCron(sb,'fortemais',env,{agora:()=>dia,fetcher});
 assert.equal(r.fontes.instagram.mensagem,'Reconectar na Administração');
 assert.equal(r.fontes.search.estado,'ok');
 assert.equal(r.fontes.ga4.estado,'pendente');
 assert.deepEqual(registros.get(cache),antes);
 assert.deepEqual([...chamadas].sort(),['2026-11-13/2026-12-10','2026-12-04/2026-12-10']);
 const salvos=registros.get('leo_marketing_fortemais_direto_search').valor.periodos;
 assert.deepEqual(salvos.map(({inicio,fim})=>({inicio,fim})),[janela(dia,7),janela(dia)]);
 assert.ok(salvos.every(p=>!Object.keys(p.metricas).length));
 assert.ok(!JSON.stringify([r,...registros.values()]).includes(segredo));
 assert.ok(eventos.some(e=>e.chave==='leo_marketing_fortemais_direto_search'&&e.op==='select'));
});

test('Coleta manual posterior atualiza o estado sem deixar um cron antigo anulá-la',async()=>{
 const {sb,registros}=contexto(),banco=bancoMarketingPrivado(sb,'minaslab',env);
 await banco.gravar('token_google',{access_token:crypto.randomUUID(),exp:dia+3600000});
 await banco.gravar('ativo_search',{id:'sc-domain:minaslab.net'});
 const criar=(t,status)=>criarDireto({banco,env,empresa:'minaslab',agora:()=>t,fetcher:async()=>Response.json(status===401?{error:'invalid_grant'}:{rows:[]},{status})});
 await assert.rejects(criar(dia,401).coletar('search'),/renovar/);
 const chave='leo_marketing_minaslab_cron';
 const anterior=structuredClone(registros.get(chave));
 assert.equal(anterior.valor.fontes.search.estado,'reconectar');
 await criar(dia+5000,200).coletar('search');
 assert.equal(registros.get(chave).valor.fontes.search.estado,'ok');
 assert.ok([...registros.values()].some(r=>r.valor?.antes?.atualizado_em===anterior.atualizado_em&&r.valor.antes.chave===chave));
 await banco.gravar('ultima_search',{codigo:'renovar',em:new Date(dia).toISOString()});
 assert.equal(registros.get(chave).valor.fontes.search.estado,'ok');
 assert.deepEqual(statusMarketing('conteúdo desconhecido',anterior.atualizado_em),{estado:'erro',codigo:'coleta',tentativaEm:anterior.atualizado_em});
});

test('Google Ads direto usa o acesso do projeto Cloud sem enviar developer-token legado',async()=>{
 const sigilo=crypto.randomUUID(),headers=[];
 const banco={ler:async k=>k.startsWith('token_')?{access_token:crypto.randomUUID(),exp:dia+3600000}:null};
 const direto=criarDireto({banco,agora:()=>dia,env:k=>k==='LEO_MKT_GOOGLE_ADS_DEVELOPER_TOKEN'?sigilo:undefined,
  fetcher:async(url,init)=>{assert.match(init.headers.Authorization,/^Bearer .+/);headers.push([new URL(url).hostname,init.headers['developer-token']]);return Response.json({})}});
 const ads=await direto.listar('google_ads'),busca=await direto.listar('search');
 assert.deepEqual(headers,[['googleads.googleapis.com',undefined],['www.googleapis.com',undefined]]);
 assert.ok(!JSON.stringify([ads,busca]).includes(sigilo));
});

test('Administração lê o estado da marca uma vez, sem apresentar uma autorização vencida como conectada',async()=>{
 const {sb,eventos}=contexto();
 const configuracao=k=>k==='LEO_MKT_CHAVE'?env(k):k.endsWith('_DEVELOPER_TOKEN')?undefined:'configurado';
 const banco=bancoMarketingPrivado(sb,'minaslab',configuracao);
 await banco.gravar('token_meta',{access_token:crypto.randomUUID(),exp:dia-1});
 const direto=criarDireto({banco,empresa:'minaslab',env:configuracao,agora:()=>dia});
 const {provedores}=await direto.status();
 assert.equal(eventos.filter(e=>e.chave==='leo_marketing_minaslab_cron').length,1);
 assert.equal(provedores.meta.autorizado,false);
 assert.equal(provedores.google_ads.configurado,true);
 assert.equal(provedores.google_ads.autorizado,false);
 const semCliente=criarDireto({banco,empresa:'minaslab',env:()=>undefined,agora:()=>dia});
 assert.equal((await semCliente.status()).provedores.google_ads.configurado,false);
 assert.equal(provedores.google.configurado,true);
});

test('A confirmação invalida só a leitura do provedor afetado e um cron anterior não a restabelece',async()=>{
 const {sb,registros}=contexto(),banco=bancoMarketingPrivado(sb,'domo',env);
 const chave='leo_marketing_domo_cron',em=new Date(dia).toISOString();
 await banco.gravar('ultima_instagram',{codigo:'ok',em});
 await banco.gravar('ultima_google_ads',{codigo:'parcial',em});
 await banco.gravar('ultima_ga4',{codigo:'renovar',em});
 const antes=structuredClone(registros.get(chave));
 const direto=criarDireto({banco,empresa:'domo',env:()=> 'teste',agora:()=>dia+60000,fetcher:async()=>Response.json({access_token:'INTERNO',refresh_token:'INTERNO',expires_in:3600})});
 const prova='b'.repeat(64);
 const inicio=new URL((await direto.inicio('google',prova,'dono')).url);
 const state=inicio.searchParams.get('state');
 await direto.callback(new URL('https://example.invalid/?state='+state+'&code=x'));
 assert.deepEqual(await direto.confirmar(state.slice(3),prova,'dono'),{ok:true,provedor:'google'});
 await banco.gravar('ultima_ga4',{codigo:'renovar',em:new Date(dia+30000).toISOString()});
 const atual=registros.get(chave);
 assert.ok([...registros.values()].some(r=>r.valor?.antes?.chave===chave&&r.valor.antes.atualizado_em===antes.atualizado_em));
 const fontes=detalharFortemais([atual],dia+60000,'domo').fontes;
 for(const id of ['ga4','search','perfil']){
  assert.deepEqual(fontes.find(f=>f.id===id).coleta,{estado:'pendente',tentativaEm:null,motivo:'aguardando_coleta'});
  assert.equal((await direto.status()).fontes[id].tentativaEm,null);
 }
 for(const id of ['instagram','google_ads'])assert.deepEqual(atual.valor.fontes[id],antes.valor.fontes[id]);
 assert.doesNotMatch(JSON.stringify(atual),/INTERNO/);
});

test('Na troca de conta, só a nova coleta pode substituir o vínculo na projeção',async()=>{
 const {sb,registros}=contexto(),banco=bancoMarketingPrivado(sb,'domo',env);
 await banco.gravar('token_meta',{access_token:'INTERNO',exp:dia+3600000});
 await banco.gravar('ativo_meta_ads',{id:'act_100',nome:'Conta velha'});
 const url='leo_marketing_domo_direto_meta_ads',cron='leo_marketing_domo_cron';
 const antigo={chave:url,valor:{empresa:'domo',identidade:{conta:'100',vinculo_confirmado:true},estado:'ok',coletadoEm:new Date(dia-1000).toISOString()}};
 const conta={id:'act_200',name:'Conta nova'};
 const direto=criarDireto({banco,empresa:'domo',env,agora:()=>dia,fetcher:async u=>Response.json(u.includes('adaccounts')?{data:[conta]}:conta)});
 const ler=(cache=antigo)=>detalharFortemais([cache,registros.get(cron)].filter(Boolean),dia+3000,'domo').fontes.find(f=>f.id==='meta_ads');
 assert.equal(ler().identidade,'Conta 100');
 await direto.vincular('meta_ads',conta.id);
 assert.equal(ler().identidade,'');
 assert.doesNotMatch(JSON.stringify(registros.get(cron)),/act_200|Conta nova/);
 await banco.gravar('ultima_meta_ads',{codigo:'permissao',em:new Date(dia+1000).toISOString()});
 assert.equal(ler().identidade,'');
 assert.equal(ler().coleta.estado,'sem_permissao');
 const em=new Date(dia+2000).toISOString();
 const novo={chave:url,valor:{...antigo.valor,coletadoEm:em,identidade:{conta:'200',vinculo_confirmado:true}}};
 await banco.gravar('ultima_meta_ads',{codigo:'ok',em});
 assert.equal(ler(novo).identidade,'Conta 200');
});

test('A confirmação de outra aba não troca uma autorização que acabou de ser renovada',async()=>{
 const {sb}=contexto(),banco=bancoMarketingPrivado(sb,'domo',env);
 let agora=dia;
 const direto=criarDireto({banco,empresa:'domo',env:()=> 'teste',agora:()=>agora,fetcher:async()=>Response.json({access_token:'INTERNO',refresh_token:'INTERNO',expires_in:3600})});
 async function abrir(prova){
  const inicio=new URL((await direto.inicio('google_ads',prova,'dono')).url);
  const state=inicio.searchParams.get('state');
  await direto.callback(new URL('https://example.invalid/?state='+state+'&code=x'));
  return ()=>direto.confirmar(state.slice(3),prova,'dono');
 }
 const primeira=await abrir('c'.repeat(64));
 agora+=1000;
 const segunda=await abrir('d'.repeat(64));
 agora+=1000;
 await segunda();
 const vigente=(await direto.status()).provedores.google_ads.conectadoEm;
 agora+=1000;
 await assert.rejects(primeira(),/substituida/);
 assert.equal((await direto.status()).provedores.google_ads.conectadoEm,vigente);
 const seguinte=await abrir('e'.repeat(64));
 agora+=1000;
 await seguinte();
 assert.equal((await direto.status()).provedores.google_ads.conectadoEm,new Date(agora).toISOString());
});

test('Uma falha isolada no resumo não desfaz um vínculo confirmado nem exige repetir a autorização',async()=>{
 const {sb}=contexto(),banco=bancoMarketingPrivado(sb,'domo',env);
 await banco.gravar('token_google',{access_token:'INTERNO',exp:dia+3600000});
 await banco.gravar('ultima_search',{codigo:'renovar',em:new Date(dia-5000).toISOString()});
 banco.aguardarColeta=async()=>{throw Error('PRIVADO')};
 const id='sc-domain:domoconstrutora.com.br';
 const direto=criarDireto({banco,empresa:'domo',env,agora:()=>dia,fetcher:async()=>Response.json({siteEntry:[{siteUrl:id}]})});
 assert.deepEqual(await direto.vincular('search',id),{ok:true,ativo:{id,nome:id},aviso:'status_pendente'});
 const atual=(await direto.status()).fontes.search;
 assert.equal(atual.ativo.id,id);
 assert.equal(atual.resultado,null);
});
