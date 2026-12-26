import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {criar} from '../supabase/functions/leo-placas-pla/servico.mjs';
import {responder} from '../supabase/functions/leo-placas-pla/meta.mjs';

const segredo=crypto.randomUUID();
const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
function credencial(extra={}){
  const dados=b64({alg:'HS256'})+'.'+b64({papel:'dono',sis:'central',sub:'dono-teste',exp:Math.floor(Date.now()/1000)+300,...extra});
  return 'Bearer '+dados+'.'+createHmac('sha256',segredo).update(dados).digest('base64url');
}
function montar(){
  const chamadas=[],config={EQUIPE_JWT_SECRET:segredo,LEO_USUARIO:'dono-teste'};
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
