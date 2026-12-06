import {test} from 'node:test';
import assert from 'node:assert/strict';
import {garantirAssinaturaStrava, receberWebhookStrava} from '../supabase/functions/leo-sync/strava-webhook.mjs';

const cfg = {rota:'a'.repeat(48), verificador:'b'.repeat(48)};
const baseUrl = 'https://exemplo.test';
const callback = baseUrl + '/functions/v1/leo-sync/stravaWebhook/' + cfg.rota;
const credenciais = {baseUrl, clientId:'teste', clientSecret:'segredo-de-teste'};

function banco() {
  const tabelas = {leo_config:new Map([
    ['strava_webhook_config',{valor:cfg}], ['strava_refresh',{atleta:'543'}]
  ]),leo_strava_cache:new Map()};
  return {tabelas, falhaFila:false, from(tabela) {
    const dados = tabelas[tabela];
    return {
      select() { return {eq(_campo, chave) { return {maybeSingle: async () => ({data:dados.get(chave)})}; }}; },
      upsert:async linha => {
        if (this.falhaFila && linha.cache_key.startsWith('evento:')) return {error:{message:'falhou'}};
        dados.set(linha.cache_key, linha);
        return {};
      }
    };
  }};
}
function strava(respostas) {
  const chamadas = [];
  return {chamadas, fetchImpl:async (url, opcoes) => {
    chamadas.push({url,opcoes});
    assert.ok(respostas.length);
    const [status, data] = respostas.shift();
    return Response.json(data,{status});
  }};
}
const criar = {object_type:'activity',aspect_type:'create',object_id:123,owner_id:543,subscription_id:789};
const request = data => new Request(callback,{method:'POST',body:JSON.stringify(data)});

test('cria a única inscrição, reutiliza confirmação, valida TTL e mantém inscrição em interrupção', async () => {
  const sb=banco(), remoto=strava([[200,[]],[201,{id:789}],[429,{}]]);
  const opts={...credenciais,fetchImpl:remoto.fetchImpl};
  assert.deepEqual(await garantirAssinaturaStrava(sb,opts),{status:'ativa',ativa:true});
  const cadastro=remoto.chamadas[1].opcoes.body;
  assert.equal(cadastro.get('callback_url'),callback);
  assert.equal(cadastro.get('verify_token'),cfg.verificador);
  assert.equal(cadastro.get('client_secret'),credenciais.clientSecret);
  assert.deepEqual(await garantirAssinaturaStrava(sb,opts),{status:'ativa',ativa:true});
  assert.equal(remoto.chamadas.length,2);
  assert.deepEqual(await garantirAssinaturaStrava(sb,{...opts,forcar:true}),{status:'adiada',ativa:true});
  assert.deepEqual(await garantirAssinaturaStrava(sb,opts),{status:'adiada',ativa:true});
  assert.equal(remoto.chamadas.length,3);
  assert.equal(sb.tabelas.leo_strava_cache.get('webhook:assinatura').data.id,'789');
  const cache=JSON.stringify([...sb.tabelas.leo_strava_cache.values()]);
  for(const segredo of [cfg.rota,cfg.verificador,credenciais.clientSecret]) assert.ok(!cache.includes(segredo));
});

test('preserva callback de terceiros e adota a assinatura própria após criação concorrente', async () => {
  const sb=banco(), remoto=strava([[200,[{id:567,callback_url:'https://outro.test/rota'}]]]);
  assert.deepEqual(await garantirAssinaturaStrava(sb,{...credenciais,fetchImpl:remoto.fetchImpl}),{status:'outro_callback',ativa:false});
  assert.equal(remoto.chamadas.length,1);
  const concorrente=strava([[200,[]],[400,{}],[200,[{id:789,callback_url:callback}]]]);
  assert.deepEqual(await garantirAssinaturaStrava(sb,{...credenciais,forcar:true,fetchImpl:concorrente.fetchImpl}),{status:'ativa',ativa:true});
  assert.deepEqual(concorrente.chamadas.map(x=>x.opcoes.method),['GET','POST','GET']);
});

test('confirma o challenge apenas com a rota, verificador e modo corretos', async () => {
  const sb=banco(), url=new URL(callback);
  url.search=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':cfg.verificador,'hub.challenge':'abc!'});
  const receber=() => receberWebhookStrava(new Request(url),sb,cfg.rota);
  assert.deepEqual(await (await receber()).json(),{'hub.challenge':'abc!'});
  assert.equal((await receberWebhookStrava(new Request(url),sb,'c'.repeat(48))).status,404);
  url.searchParams.set('hub.verify_token','errado');
  assert.equal((await receber()).status,403);
  url.searchParams.set('hub.verify_token',cfg.verificador);url.searchParams.set('hub.mode','outro');
  assert.equal((await receber()).status,403);
});

test('confere inscrição e atleta, e guarda somente uma intenção de reler por ID mesmo se título for alterado', async () => {
  const sb=banco(), cache=sb.tabelas.leo_strava_cache;
  let acordou=0;
  const receber=(data)=>receberWebhookStrava(request(data),sb,cfg.rota,{despertar:()=>{acordou++;}});
  assert.equal((await receber(criar)).status,503);
  cache.set('webhook:assinatura',{data:{id:'789'}});
  assert.equal((await receber({...criar,subscription_id:123})).status,403);
  assert.equal((await receber({...criar,owner_id:321})).status,200);
  assert.equal((await receber({...criar,aspect_type:'delete'})).status,200);
  assert.equal((await receber({...criar,object_type:'athlete'})).status,200);
  assert.equal((await receber({...criar,object_id:-1})).status,400);
  const enorme=request({...criar,irrelevante:'x'.repeat(8192)});
  assert.equal((await receberWebhookStrava(enorme,sb,cfg.rota)).status,400);
  assert.equal(cache.size,1);assert.equal(acordou,0);
  sb.falhaFila=true;
  assert.equal((await receber(criar)).status,503);assert.equal(acordou,0);
  sb.falhaFila=false;
  for (const data of [criar,{...criar,aspect_type:'update',updates:{title:'HYROX'}},criar]) {
    assert.equal((await receber(data)).status,200);
  }
  assert.equal(cache.size,2);
  assert.deepEqual(cache.get('evento:123').data,{atleta:'543'});
  assert.ok(Number.isFinite(Date.parse(cache.get('evento:123').fetched_at)));
  assert.equal(cache.get('evento:123').expires_at,null);
  assert.equal(acordou,3);
});
