import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {criar} from '../supabase/functions/leo-placas-pla/servico.mjs';
import {config,responder} from '../supabase/functions/leo-placas-pla/meta.mjs';

const segredo=crypto.randomUUID();
const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
function credencial(extra={}){
  const dados=b64({alg:'HS256'})+'.'+b64({papel:'dono',sis:'central',sub:'dono-teste',exp:Math.floor(Date.now()/1000)+300,...extra});
  return 'Bearer '+dados+'.'+createHmac('sha256',segredo).update(dados).digest('base64url');
}
function montar(opcoes={}){
  const chamadas=[],config={EQUIPE_JWT_SECRET:segredo,LEO_USUARIO:'dono-teste',...opcoes};
  const atender=criar({env:k=>config[k]||'',rpc:async(acao,dados)=>{
    chamadas.push({acao,dados});
    return {canais:['wa','ig'].map(id=>({id,pausado:true,recebidas:0,enviadas:0,pendentes:0,ultima:null}))};
  }});
  const post=(b,p)=>atender(new Request('https://teste.invalid/leo-placas-pla/admin',{
    method:'POST',body:JSON.stringify(b),headers:{Authorization:credencial(p)}}));
  return {chamadas,post};
}
test('Apenas o dono da Central com sessão válida administra os canais',async()=>{
  const {post,chamadas}=montar();
  for(const p of [{papel:'gestor'},{uso:'recuperar'},{sis:'outro'},{sub:'outra'},{exp:0}]){
    assert.equal((await post({acao:'status'},p)).status,401);
  }
  for(const d of [{acao:'registrar'},{acao:'status',canal:'wa'},{acao:'simular',canal:'ig',exemplo:'livre'},
    {acao:'simular',canal:'ig',exemplo:'pisos',texto:'livre'},{acao:'pausar',canal:'todos'}]){
    assert.equal((await post(d)).status,400);
  }
  assert.equal((await post({acao:'retomar',canal:'wa'})).status,409);
  assert.deepEqual(chamadas,[]);
  const r=await post({acao:'pausar',canal:'ig'});
  assert.equal(r.status,200);
  assert.equal(r.headers.get('access-control-allow-origin'),'https://leogpereira-afk.github.io');
  const s=await r.json();
  assert.ok(s.canais.every(c=>c.pausado&&!c.habilitado&&c.pendencias.length));
  assert.ok(!JSON.stringify(s).includes(segredo));
  assert.deepEqual(chamadas,[{acao:'pausar',dados:{canal:'ig'}}]);
});
test('As oito simulações montam só prévias e não tocam no banco',async()=>{
  const {post,chamadas}=montar();
  for(const canal of ['wa','ig'])for(const exemplo of ['kit','pisos','financeiro','espessura']){
    const r=await post({acao:'simular',canal,exemplo});
    assert.equal(r.status,200);
    const {ficha,humano,turnos}=await r.json();
    assert.ok(humano&&turnos.every(x=>x.resposta));
    assert.equal(ficha.canal,canal==='wa'?'WhatsApp':'Instagram Direct');
    if(['kit','pisos'].includes(exemplo)){
      assert.deepEqual(ficha.linhas,[{sku:exemplo==='kit'?'KIT09-40':'PDP12-30',qtd:2}]);
      assert.equal(ficha.fase,'Cotação solicitada');
    }else{
      assert.equal(ficha.fase,'Atendimento humano');
      assert.equal(ficha.responsavel,exemplo==='financeiro'?'Financeiro':'Atendimento');
    }
  }
  assert.deepEqual(chamadas,[]);
});
test('Saída privada só de texto, sem campanha e sem credenciais na URL',async()=>{
  for(const id of ['wa','ig']){
    const conta='10000000000000',destino='20000000000000',cfg={id,conta,habilitado:true,token:segredo};
    const ok=await responder(cfg,destino,'Olá!',async(url,opts)=>{
      assert.equal(opts.redirect,'error');
      assert.equal(opts.method,'POST');
      assert.equal(new URL(url).hostname,id==='wa'?'graph.facebook.com':'graph.instagram.com');
      assert.ok(url.endsWith('/'+conta+'/messages'));
      assert.equal(opts.headers.Authorization,'Bearer '+segredo);
      const b=JSON.parse(opts.body);
      assert.equal(b.to||b.recipient.id,destino);
      assert.equal(b.text?.body||b.message.text,'Olá!');
      assert.ok(!b.template&&!b.tag);
      return Response.json(id==='wa'?{messages:[{id:'abc'}]}:{message_id:'abc'});
    });
    assert.equal(ok,true);
  }
});

test('O WhatsApp só pode retomar com a mesma linha, app ativo no celular e Cloud API',async t=>{
  const cfg={PLA_WA_COEXISTENCIA:'sim',PLA_WA_SEM_CUSTO:'sim',PLA_WA_ID:'100010001000100',PLA_WA_WABA:'200020002000200'};
  for(const campo of ['IDENTIDADE','WA_SECRET','WA_TOKEN','WA_VERIFY'])cfg['PLA_'+campo]=crypto.randomUUID();
  const {chamadas,post}=montar(cfg);
  const conta={id:cfg.PLA_WA_ID,display_phone_number:'+55 (38) 99864-7971',is_on_biz_app:true,platform_type:'CLOUD_API'};
  let retorno;
  const urls=[];
  t.mock.method(globalThis,'fetch',async(url,op)=>{
    urls.push(new URL(url));
    assert.equal(op.headers.Authorization,'Bearer '+cfg.PLA_WA_TOKEN);
    assert.equal(op.redirect,'error');
    return Response.json(retorno);
  });
  const retomar=()=>post({acao:'retomar',canal:'wa'});
  for(const alteracao of [{id:'900001'},{display_phone_number:'5500000000000'},
    {is_on_biz_app:undefined},{is_on_biz_app:false},{is_on_biz_app:'true'},{platform_type:'ON_PREMISE'},{platform_type:null}]){
    retorno={...conta,...alteracao};
    assert.equal((await retomar()).status,409,JSON.stringify(alteracao));
  }
  assert.deepEqual(chamadas,[]);
  retorno=conta;
  assert.equal((await retomar()).status,200);
  assert.deepEqual(chamadas,[{acao:'retomar',dados:{canal:'wa'}}]);
  for(const url of urls){
    assert.equal(url.hostname,'graph.facebook.com');
    assert.ok(url.searchParams.get('fields').includes('is_on_biz_app,platform_type'));
    assert.ok(!url.href.includes(cfg.PLA_WA_TOKEN));
  }
});

test('O Direct só pode retomar com o perfil da marca e o ID correspondente',async t=>{
  const cfg={PLA_IG_SEM_CUSTO:'sim',PLA_IG_ID:'17841000001000100'};
  for(const campo of ['IDENTIDADE','IG_TOKEN','IG_VERIFY','IG_SECRET'])cfg['PLA_'+campo]=crypto.randomUUID();
  const {chamadas,post}=montar(cfg);
  let conta={user_id:cfg.PLA_IG_ID,username:'outro.perfil'};
  t.mock.method(globalThis,'fetch',async(url,op)=>{
    assert.equal(new URL(url).hostname,'graph.instagram.com');
    assert.equal(op.headers.Authorization,'Bearer '+cfg.PLA_IG_TOKEN);
    return Response.json(conta);
  });
  const retomar=()=>post({acao:'retomar',canal:'ig'});
  assert.equal((await retomar()).status,409);
  conta={user_id:'17841000001000109',username:'placasdemonstrativas.shop'};
  assert.equal((await retomar()).status,409);
  assert.deepEqual(chamadas,[]);
  conta.user_id=cfg.PLA_IG_ID;
  assert.equal((await retomar()).status,200);
  conta={data:[conta,conta]};
  assert.equal((await retomar()).status,409);
  conta.data.pop();
  assert.equal((await retomar()).status,200);
  assert.deepEqual(chamadas,Array(2).fill({acao:'retomar',dados:{canal:'ig'}}));
});

test('Login unificado confere o ID profissional e o usuário antes de retomar e usa a mesma conta para responder',async t=>{
  const cfg={PLA_IG_LOGIN:'unificado',PLA_IG_SEM_CUSTO:'sim',PLA_IG_ID:'17841000001000100'};
  for(const campo of ['IDENTIDADE','IG_TOKEN','IG_VERIFY','IG_SECRET'])cfg['PLA_'+campo]=crypto.randomUUID();
  const {chamadas,post}=montar(cfg);
  const perfil={id:cfg.PLA_IG_ID,username:'placasdemonstrativas.shop'};
  const base='https://graph.facebook.com/v27.0/'+perfil.id;
  let retorno;
  const consultas=[];
  t.mock.method(globalThis,'fetch',async(url,op)=>{
    consultas.push(url);
    assert.equal(op.headers.Authorization,'Bearer '+cfg.PLA_IG_TOKEN);
    assert.equal(op.redirect,'error');
    return Response.json(retorno);
  });
  const retomar=()=>post({acao:'retomar',canal:'ig'});
  for(const dados of [{...perfil,id:'17841000001000109'},{...perfil,username:'outra.conta'},
    {user_id:perfil.id,username:perfil.username},{data:[perfil]},null]){
    retorno=dados;
    assert.equal((await retomar()).status,409);
  }
  assert.deepEqual(chamadas,[]);
  retorno=perfil;
  assert.equal((await retomar()).status,200);
  assert.deepEqual(chamadas,[{acao:'retomar',dados:{canal:'ig'}}]);
  assert.deepEqual(consultas,Array(6).fill(base+'?fields=id,username'));
  const destino='17849999991234567';
  const ok=await responder(config(k=>cfg[k],'ig'),destino,'Olá!',async(url,op)=>{
    assert.equal(url,base+'/messages');
    assert.equal(op.method,'POST');
    assert.equal(op.headers.Authorization,'Bearer '+cfg.PLA_IG_TOKEN);
    assert.equal(op.redirect,'error');
    assert.deepEqual(JSON.parse(op.body),{recipient:{id:destino},message:{text:'Olá!'}});
    return Response.json({message_id:'teste'});
  });
  assert.equal(ok,true);
});

test('Login do Direct desconhecido bloqueia ativação e envio sem tentar outra API',async t=>{
  const cfg={PLA_IG_LOGIN:'desconhecido',PLA_IG_SEM_CUSTO:'sim',PLA_IG_ID:'17841000001000100'};
  for(const campo of ['IDENTIDADE','IG_TOKEN','IG_VERIFY','IG_SECRET'])cfg['PLA_'+campo]=crypto.randomUUID();
  const rede=t.mock.method(globalThis,'fetch',async()=>Response.json({message_id:'teste'}));
  const {post,chamadas}=montar(cfg);
  assert.equal((await post({acao:'retomar',canal:'ig'})).status,409);
  const canal=config(k=>cfg[k],'ig');
  assert.equal(canal.habilitado,false);
  assert.equal(await responder(canal,'17849999991234567','Olá!'),false);
  assert.equal(rede.mock.callCount(),0);
  assert.deepEqual(chamadas,[]);
});

const numeroPublico='5538998647971';
const numeroMetaTeste=numeroPublico.slice(0,4)+numeroPublico.slice(5);
test('Linha do Plá no formato mostrado pela Meta exige autorização específica e coexistência',async t=>{
  const cfg={PLA_WA_COEXISTENCIA:'sim',PLA_WA_SEM_CUSTO:'sim',PLA_WA_ID:'100010001000100',PLA_WA_WABA:'200020002000200'};
  for(const campo of ['IDENTIDADE','WA_SECRET','WA_TOKEN','WA_VERIFY'])cfg['PLA_'+campo]=crypto.randomUUID();
  const conta={id:cfg.PLA_WA_ID,display_phone_number:'+'+numeroMetaTeste.slice(0,2)+' ('+numeroMetaTeste.slice(2,4)+') '+numeroMetaTeste.slice(4,8)+'-'+numeroMetaTeste.slice(8),is_on_biz_app:true,platform_type:'CLOUD_API'};
  let retorno=conta;
  t.mock.method(globalThis,'fetch',async()=>Response.json(retorno));
  const retomar=op=>op.post({acao:'retomar',canal:'wa'});
  assert.equal((await retomar(montar(cfg))).status,409);
  const op=montar({...cfg,PLA_WA_NUMERO_META:numeroMetaTeste});
  for(const mudanca of [{is_on_biz_app:false},{platform_type:'ON_PREMISE'},{id:'999999'},{display_phone_number:numeroMetaTeste.slice(0,-1)+'2'}]){
    retorno={...conta,...mudanca};
    assert.equal((await retomar(op)).status,409);
  }
  assert.deepEqual(op.chamadas,[]);
  retorno=conta;
  assert.equal((await retomar(op)).status,200);
});

test('Bloqueio de envio à própria linha do WhatsApp nos dois formatos',async()=>{
  const cfg={id:'wa',conta:'10000000000000',habilitado:true,token:segredo};
  for(const numero of [numeroMetaTeste,numeroPublico]){
    let enviado=false;
    const resultado=await responder(cfg,numero,'Oi',async()=>{enviado=true;return Response.json({messages:[{id:'abc'}]})});
    assert.equal(enviado,false);
    assert.equal(resultado,false);
  }
});

test('Novas ações exigem o dono e as 36 simulações não consultam o banco',async()=>{
  const {post,chamadas}=montar();
  const assumir={acao:'assumir',ref:'AT-7',versao:1,fase:'Atendimento humano',evento:'EV-1',revisao:1};
  for(const acao of ['painel','assumir','versoes','regressao']){
    assert.equal((await post({acao},{papel:'equipe'})).status,401);
    assert.equal((await post({acao,texto:'texto livre'})).status,400);
  }
  const r=await post({acao:'regressao'});
  assert.equal(r.status,200);assert.equal((await r.json()).aprovados,36);
  assert.equal((await post({...assumir,versao:1.1})).status,400);
  assert.equal((await post({...assumir,ref:'nome completo'})).status,400);
  assert.equal((await post({...assumir,revisao:null})).status,400);
  assert.deepEqual(chamadas,[]);
  for(const corpo of [assumir,{acao:'versoes',ref:assumir.ref},{acao:'painel'}])assert.equal((await post(corpo)).status,200);
  assert.deepEqual(chamadas.map(c=>c.acao),['assumir','versoes','painel']);
});
