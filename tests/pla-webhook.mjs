import {beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {inicial} from '../publico/placas/crm-dominio.mjs';
import {criar} from '../supabase/functions/leo-placas-pla/servico.mjs';

// Dados fictícios, sem contas, rede ou banco externo.
const base='https://teste.invalid/functions/v1/leo-placas-pla/';
const agora=Date.parse('2026-12-26T14:00:00Z');
const env={
  PLA_WA_ID:'100010001000100',PLA_WA_WABA:'200020002000200',PLA_IG_ID:'17841000001000100',
  PLA_WA_COEXISTENCIA:'sim',PLA_WA_SEM_CUSTO:'sim',PLA_IG_SEM_CUSTO:'sim'
};
for(const k of ['IDENTIDADE','WA_SECRET','IG_SECRET','WA_VERIFY','IG_VERIFY','WA_TOKEN','IG_TOKEN'])
  env['PLA_'+k]=k+'_fixture_0123456789abcdef0123456789abcdef';
const destino={wa:'5599999991234',ig:'17849999991234567'};
const privado=/5599999991234|17849999991234567|Cliente Fictício|111\.222\.333-44|teste@exemplo\.invalid|12345-678|Rua Teste|wamid\.|mid\.exemplo|_fixture_/i;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
beforeEach(t=>{
  const rede=t.mock.method(globalThis,'fetch',async()=>{throw Error('Rede bloqueada nos testes.')});
  t.after(()=>assert.equal(rede.mock.callCount(),0));
});
function mensagem(canal,texto='Quero 2 KIT09-40',n=1,instante=agora-5000){
  if(canal==='wa')return {object:'whatsapp_business_account',entry:[{id:env.PLA_WA_WABA,changes:[{
    field:'messages',value:{messaging_product:'whatsapp',
      metadata:{display_phone_number:'5538998647971',phone_number_id:env.PLA_WA_ID},
      contacts:[{profile:{name:'Cliente Fictício'},wa_id:destino.wa}],
      messages:[{from:destino.wa,id:'wamid.exemplo.'+n,timestamp:String(Math.floor(instante/1000)),type:'text',text:{body:texto}}]}
  }]}]};
  return {object:'instagram',entry:[{id:env.PLA_IG_ID,time:instante,messaging:[{
    sender:{id:destino.ig},recipient:{id:env.PLA_IG_ID},timestamp:instante,message:{mid:'mid.exemplo.'+n,text:texto}
  }]}]};
}
function preparar({pausado=false,sucesso=true,variaveis={}}={}){
  let estado=inicial();
  const eventos=new Set(),memoria=new Map(),ofertas=new Map(),chamadas=[],envios=[];
  const config={...env,...variaveis};
  const handle=criar({
    env:k=>config[k]||'',agora:()=>agora,
    enviar:async(canal,para,texto)=>{
      envios.push({canal,para,texto});
      return sucesso;
    },
    rpc:async(acao,dados)=>{
      chamadas.push({acao,...structuredClone(dados)});
      if(acao==='status')return {canais:['wa','ig'].map(id=>({id,pausado}))};
      const vinculo=ofertas.get(dados.troca);
      if(acao==='ler')return {vinculo:vinculo?.ref,pendenciaOrigem:vinculo?.pendencia,estado:structuredClone(estado),pausado,duplicado:eventos.has(dados.evento),
        pendencia:memoria.get(dados.conversa)??null,ultimo:0};
      if(acao==='registrar'){
        if(eventos.has(dados.evento))return {ok:true,enviar:false};
        eventos.add(dados.evento);
        if(dados.oferta)ofertas.set(dados.oferta,dados);
        if(dados.troca)ofertas.delete(dados.troca);
        estado=structuredClone(dados.novo);
        memoria.set(dados.conversa,structuredClone(dados.pendencia));
        return {ok:true,enviar:dados.responder};
      }
      if(acao==='finalizar')return {ok:true};
      throw Error('Operação inesperada '+acao);
    }
  });
  function post(canal,payload,{chave=env['PLA_'+canal.toUpperCase()+'_SECRET'],alterar=false}={}){
    // Assinar exatamente os bytes originais, inclusive espaços e acentos.
    const raw=JSON.stringify(payload,null,2)+'\n';
    const headers={'Content-Type':'application/json'};
    if(chave)headers['X-Hub-Signature-256']='sha256='+createHmac('sha256',chave).update(raw).digest('hex');
    return handle(new Request(base+canal,{method:'POST',headers,body:alterar?raw+' ':raw}));
  }
  const registros=()=>chamadas.filter(c=>c.acao==='registrar');
  return {handle,post,chamadas,envios,registros,estado:()=>estado};
}

for(const canal of ['wa','ig']){
  const outro=canal==='wa'?'ig':'wa';
  test(canal+' · verificação aceita apenas o token do próprio canal',async()=>{
    const t=preparar();
    const verificar=id=>t.handle(new Request(base+canal+'?'+new URLSearchParams({
      'hub.mode':'subscribe','hub.verify_token':env['PLA_'+id.toUpperCase()+'_VERIFY'],'hub.challenge':'8499177'
    })));
    const r=await verificar(canal);
    assert.equal(r.status,200);
    assert.equal(await r.text(),'8499177');
    assert.equal((await verificar(outro)).ok,false);
    assert.deepEqual(t.chamadas,[]);
    assert.deepEqual(t.envios,[]);
  });
  test(canal+' · rejeita assinatura ausente, de outro canal ou corpo alterado',async()=>{
    const t=preparar();
    for(const op of [{chave:''},{chave:env['PLA_'+outro.toUpperCase()+'_SECRET']},{alterar:true}]){
      const r=await t.post(canal,mensagem(canal),op);
      assert.ok(r.status>=400&&r.status<500);
    }
    assert.deepEqual(t.chamadas,[]);
    assert.deepEqual(t.envios,[]);
  });
  test(canal+' · uma mensagem repetida gera uma cotação e uma única resposta',async()=>{
    const t=preparar(),m=mensagem(canal,'Quero 2 KIT09-40 com entrega. Meu CEP é 12345-678.');
    for(let i=0;i<2;i++)assert.ok((await t.post(canal,m)).ok);
    assert.equal(t.registros().length,1);
    const [gravado]=t.registros();
    assert.equal(gravado.canal,canal);
    assert.match(gravado.evento,uuid);
    assert.match(gravado.conversa,uuid);
    assert.notEqual(gravado.evento,gravado.conversa);
    assert.equal(t.estado().crm_oportunidades.length,1);
    const [o]=t.estado().crm_oportunidades;
    assert.equal(o.canal,canal==='wa'?'WhatsApp':'Instagram Direct');
    assert.deepEqual(o.linhas,[{sku:'KIT09-40',qtd:2}]);
    assert.equal(o.cepDisponivel,true);
    assert.equal(t.envios.length,1);
    assert.equal(t.envios[0].canal,canal);
    assert.equal(t.envios[0].para,destino[canal]);
    assert.match(t.envios[0].texto,/KIT09/);
    assert.doesNotMatch(t.envios[0].texto,privado);
    assert.doesNotMatch(JSON.stringify(t.chamadas),privado);
    const fim=t.chamadas.filter(c=>c.acao==='finalizar');
    assert.equal(fim.length,1);
    assert.equal(fim[0].evento,gravado.evento);
    assert.equal(fim[0].sucesso,true);
  });
  test(canal+' · pausa e mensagem anterior a 24 horas impedem resposta automática',async()=>{
    for(const pausado of [true,false]){
      const t=preparar({pausado});
      await t.post(canal,mensagem(canal,'Oi',1,agora-(pausado?6000:86401000)));
      assert.equal(t.envios.length,0);
      assert.ok(t.registros().every(d=>!d.responder));
    }
  });
  test(canal+' · falha no envio é registrada e a reentrega não tenta enviar de novo',async()=>{
    const t=preparar({sucesso:false}),m=mensagem(canal);
    await t.post(canal,m);
    await t.post(canal,m);
    assert.equal(t.envios.length,1);
    assert.equal(t.registros().length,1);
    const fim=t.chamadas.filter(c=>c.acao==='finalizar');
    assert.equal(fim.length,1);
    assert.equal(fim[0].sucesso,false);
    assert.equal(fim[0].evento,t.registros()[0].evento);
  });
}

test('Entrega de teste assinada sem destino da marca não dispara atendimento nem reentrega',async()=>{
  for(const canal of ['ig','wa']){
    const t=preparar({variaveis:{PLA_IG_TOKEN:'',PLA_WA_TOKEN:''}});
    const outro=mensagem(canal);
    outro.entry[0].id='0';
    const amostra=await t.post(canal,outro);
    assert.equal(amostra.status,200);
    assert.deepEqual(await amostra.json(),{ok:true,ignorado:true});
    assert.equal((await t.post(canal,outro,{alterar:true})).status,403);
    assert.equal((await t.post(canal,mensagem(canal))).status,409);
    assert.deepEqual(t.chamadas,[]);
    assert.deepEqual(t.envios,[]);
  }
});

test('Contas divergentes e ecos de saída não criam leads nem disparam respostas',async()=>{
  for(const [canal,mudar] of [
    ['wa',e=>e.id='88888888888888'],
    ['wa',e=>e.changes[0].value.metadata.phone_number_id='88888888888888'],
    ['wa',e=>e.changes[0].value.metadata.display_phone_number='5538999999999'],
    ['wa',e=>e.changes[0].field='smb_message_echoes'],
    ['ig',e=>e.id='17849999000000'],
    ['ig',e=>e.messaging[0].recipient.id='17849999000000'],
    ['ig',e=>e.messaging[0].message.is_echo=true]
  ]){
    const t=preparar(),m=mensagem(canal);
    mudar(m.entry[0]);
    await t.post(canal,m);
    assert.equal(t.registros().length,0,String(mudar));
    assert.equal(t.envios.length,0,String(mudar));
  }
});

test('Alegação de pagamento mantém a oportunidade, preserva dados pessoais e chama o financeiro',async()=>{
  const t=preparar();
  await t.post('wa',mensagem('wa'));
  await t.post('wa',mensagem('wa','Já paguei! Cliente Fictício, CPF 111.222.333-44, teste@exemplo.invalid, Rua Teste 12',2,agora-1000));
  const e=t.estado();
  assert.equal(e.crm_oportunidades.length,1);
  assert.equal(e.eventos.length,2);
  const [o]=e.crm_oportunidades;
  assert.equal(o.pago,false);
  assert.equal(o.aceita,false);
  assert.equal(o.os,'');
  assert.equal(o.responsavel,'Financeiro');
  assert.deepEqual(e.itens_por_pedido,[]);
  assert.equal(t.registros().at(-1).humano,true);
  assert.doesNotMatch(JSON.stringify(t.chamadas),privado);
  for(const envio of t.envios)assert.doesNotMatch(envio.texto,privado);
});

test('Administração sem sessão não lê a operação nem altera a pausa',async()=>{
  const t=preparar();
  for(const dados of [{acao:'status'},{acao:'retomar',canal:'wa'}]){
    const r=await t.handle(new Request(base+'admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}));
    assert.ok([401,403].includes(r.status));
    assert.doesNotMatch(await r.text(),privado);
  }
  assert.deepEqual(t.chamadas,[]);
  assert.deepEqual(t.envios,[]);
});

test('Uma pendência de coexistência, custo ou acesso impede respostas ao cliente',async()=>{
  for(const ausente of ['PLA_WA_COEXISTENCIA','PLA_WA_SEM_CUSTO','PLA_IG_SEM_CUSTO','PLA_WA_TOKEN','PLA_IG_TOKEN','PLA_IDENTIDADE']){
    const t=preparar({variaveis:{[ausente]:''}}),canal=ausente.startsWith('PLA_IG_')?'ig':'wa';
    await t.post(canal,mensagem(canal));
    assert.equal(t.envios.length,0,ausente);
    assert.ok(t.registros().every(d=>!d.responder),ausente);
  }
});

test('Direct · login inválido impede validação e processamento, sem interferir no WhatsApp',async()=>{
  const t=preparar({variaveis:{PLA_IG_LOGIN:'unificado '}});
  const verificacao=await t.handle(new Request(base+'ig?'+new URLSearchParams({
    'hub.mode':'subscribe','hub.verify_token':env.PLA_IG_VERIFY,'hub.challenge':'123'
  })));
  assert.equal(verificacao.status,403);
  assert.equal((await t.post('ig',mensagem('ig'))).status,409);
  assert.deepEqual(t.chamadas,[]);
  assert.deepEqual(t.envios,[]);
  assert.equal((await t.post('wa',mensagem('wa'))).status,200);
  assert.equal(t.envios.length,1);
  assert.equal(t.envios[0].canal,'wa');
});

test('Direct · login unificado preserva o vínculo e a deduplicação das mensagens da marca',async()=>{
  const m=mensagem('ig'),outro=structuredClone(m);
  outro.entry[0].id='17841000001000109';
  const padrao=preparar(),unificado=preparar({variaveis:{PLA_IG_LOGIN:'unificado'}});
  assert.equal((await unificado.post('ig',outro)).status,200);
  assert.deepEqual(unificado.chamadas,[]);
  for(const t of [padrao,unificado]){
    for(let i=0;i<2;i++)assert.equal((await t.post('ig',m)).status,200);
    assert.equal(t.registros().length,1);
    assert.equal(t.envios.length,1);
  }
  const [original]=padrao.registros(),[novo]=unificado.registros();
  assert.equal(novo.conversa,original.conversa);
  assert.equal(novo.evento,original.evento);
  assert.doesNotMatch(JSON.stringify(unificado.chamadas),privado);
});

for(const [de,para,comando] of [['ig','wa','Quero continuar no WhatsApp'],['wa','ig','Continuar pelo Direct']]){
  test(de+' → '+para+' · troca de canal sem perder o modelo, expor o código no banco ou criar outra ficha',async()=>{
    const t=preparar();
    const enviar=async(c,texto,n)=>assert.equal((await t.post(c,mensagem(c,texto,n))).status,200);
    await enviar(de,'Oi',1);
    await enviar(de,'KIT09',2);
    await enviar(de,comando,3);
    const codigo=t.envios.at(-1).texto.match(/PLA-[A-F0-9]{32}/)?.[0];
    assert.ok(codigo);
    await enviar(para,codigo,4);
    const total=t.envios.length;
    await enviar(para,codigo,5);
    assert.equal(t.envios.length,total);
    await enviar(para,'40 cm',6);
    await enviar(para,'2 kits',7);
    await enviar(para,'Sim',8);
    assert.equal(t.estado().crm_oportunidades.length,1);
    const [o]=t.estado().crm_oportunidades;
    assert.equal(o.origem,de==='ig'?'Instagram Direct':'WhatsApp');
    assert.notEqual(o.canal,o.origem);
    assert.equal(o.fase,'Cotação solicitada');
    assert.deepEqual(o.linhas,[{sku:'KIT09-40',qtd:2}]);
    assert.ok(!JSON.stringify(t.chamadas).includes(codigo));
    assert.doesNotMatch(JSON.stringify(t.chamadas),privado);
  });
}

const numeroPublico='5538998647971';
const numeroMetaTeste=numeroPublico.slice(0,4)+numeroPublico.slice(5);
test('WhatsApp · não tratar o próprio número como cliente, mesmo com formatos diferentes',async()=>{
  for(const origem of [numeroPublico,numeroMetaTeste]){
    const t=preparar(),m=mensagem('wa');
    m.entry[0].changes[0].value.messages[0].from=origem;
    assert.ok((await t.post('wa',m)).ok);
    assert.deepEqual(t.chamadas,[]);
    assert.deepEqual(t.envios,[]);
  }
});

test('WhatsApp · formato alternativo só com linha, conta e autorização explícita do número correspondentes',async()=>{
  const legado=numeroMetaTeste;
  const setNumero=(m,n)=>{m.entry[0].changes[0].value.metadata.display_phone_number=n;return m};
  for(const variaveis of [{},{PLA_WA_NUMERO_META:'sim'},{PLA_WA_NUMERO_META:numeroPublico},{PLA_WA_NUMERO_META:'5500000000000'}]){
    const t=preparar({variaveis});
    assert.ok((await t.post('wa',setNumero(mensagem('wa'),legado))).ok);
    assert.deepEqual(t.chamadas,[]);
  }
  const t=preparar({variaveis:{PLA_WA_NUMERO_META:legado}});
  for(const mudar of [e=>e.id='123456',e=>e.changes[0].value.metadata.phone_number_id='111111',
    e=>e.changes[0].value.metadata.display_phone_number=numeroMetaTeste.slice(0,-1)+'2',
    e=>e.changes[0].value.metadata.display_phone_number='outro'+legado,
    e=>e.changes[0].value.messages[0].from=legado,
    e=>e.changes[0].field='smb_message_echoes',e=>e.changes[0].field='history']){
    const m=setNumero(mensagem('wa'),legado);
    mudar(m.entry[0]);
    assert.ok((await t.post('wa',m)).ok);
    assert.deepEqual(t.chamadas,[]);
  }
  assert.ok((await t.post('wa',setNumero(mensagem('wa'),'+'+numeroMetaTeste.slice(0,2)+' ('+numeroMetaTeste.slice(2,4)+') '+numeroMetaTeste.slice(4,8)+'-'+numeroMetaTeste.slice(8)))).ok);
  assert.equal(t.envios.length,1);
  for(const formato of [numeroPublico,legado])
    assert.ok((await t.post('wa',setNumero(mensagem('wa'),formato))).ok);
  assert.equal(t.envios.length,1);
  assert.equal(t.registros().length,1);
  assert.deepEqual(t.estado().crm_oportunidades[0].linhas,[{sku:'KIT09-40',qtd:2}]);
  for(const linha of [numeroMetaTeste,numeroPublico])assert.ok(!JSON.stringify(t.chamadas).includes(linha));
});
