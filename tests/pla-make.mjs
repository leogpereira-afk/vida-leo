import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {criar} from '../supabase/functions/leo-placas-pla/servico.mjs';
import {inicial} from '../publico/placas/crm-dominio.mjs';
const chave=randomBytes(32).toString('hex');
const atestado={conta:'1000000111111',negocio:'2000000222222',coexistencia:true,sem_custo:true,
  impressao:createHash('sha256').update(chave).digest('hex')};
const agora=Date.now();
const base={acao:'entrada',campo:'messages',negocio:atestado.negocio,conta:atestado.conta,linha:'+55 38 9864-7971',
  produto:'whatsapp',origem:'5599999991234',id:'wamid.MENSAGEM_DE_TESTE',instante:String(Math.trunc(agora/1000)-1),tipo:'text',texto:'Quero 2 KIT09-40'};
function preparar({config=atestado,pausado=false,reservar=true}={}){
  const chamadas=[];let estado=inicial();
  const handler=criar({env:k=>k==='PLA_IDENTIDADE'?chave+'teste':'',agora:()=>agora,
    lerPonte:async()=>config,enviar:()=>assert.fail('Não há envio direto no Make'),
    rpc:async(acao,d)=>{
      chamadas.push({acao,d});
      if(acao==='ler')return {estado,pausado,ultimo:0};
      if(acao==='registrar'){estado=d.novo;return {ok:true,enviar:reservar&&d.responder};}
      if(acao==='finalizar')return {ok:true};
      throw Error('Ação não autorizada');
    }});
  const enviar=(body={},cred=chave)=>handler(new Request('https://teste.invalid/leo-placas-pla/make',{
    method:'POST',body:body instanceof URLSearchParams?body:new URLSearchParams({...base,...body}),headers:{'X-Pla-Make':cred}}));
  return {chamadas,enviar};
}
test('Make recusa chave incorreta, configuração incompleta e dados inesperados antes do CRM',async()=>{
  const {chamadas,enviar}=preparar();
  for(const s of ['',atestado.impressao,'x'.repeat(64),'0'.repeat(64)])assert.equal((await enviar({},s)).status,403);
  for(const c of [null,{...atestado,coexistencia:false},{...atestado,sem_custo:false},{...atestado,conta:''}])
    assert.equal((await preparar({config:c}).enviar()).status,403);
  assert.equal((await enviar({contatos:'lista'})).status,400);
  const p=new URLSearchParams(base);p.append('origem',base.origem);
  assert.equal((await enviar(p)).status,400);
  assert.equal((await enviar({texto:'x'.repeat(66000)})).status,413);
  assert.equal(chamadas.length,0);
});
test('Make ignora status, outras contas, grupos, a própria linha, reações e histórico antigo',async()=>{
  const {chamadas,enviar}=preparar();
  for(const parcial of [{origem:'553898647971'},{origem:'5538998647971'},{origem:'12345@g.us'},
    {conta:'1333333'},{negocio:'22222'},{linha:'5538998647439'},{campo:'history'},{campo:'smb_message_echoes'},
    {campo:'statuses'},{tipo:'reaction'},{id:''},{produto:'outro'},{instante:String(Math.floor((agora-86400000)/1000))}]){
    const r=await enviar(parcial); assert.equal(r.status,200);assert.deepEqual(await r.json(),{enviar:'nao'});
  }
  assert.equal(chamadas.length,0);
});
test('A reserva e o CRM vêm antes da resposta. Somente retorno comprovado da Meta confirma o envio',async()=>{
  const {chamadas,enviar}=preparar();
  const r=await enviar();assert.equal(r.status,200);
  const dados=await r.json();
  assert.equal(dados.enviar,'sim');assert.match(dados.texto,/KIT09/);
  assert.deepEqual(chamadas.map(c=>c.acao),['ler','registrar']);
  assert.doesNotMatch(JSON.stringify([chamadas,dados]),/5599999991234|wamid\.|Quero 2/);
  assert.equal(chamadas[1].d.evento,dados.evento);
  assert.deepEqual(await (await enviar()).json(),{enviar:'nao'});
  const confirmar=attrs=>enviar(new URLSearchParams({acao:'confirmar',evento:dados.evento,recibo:dados.recibo,aceite:'wamid.abcdef',...attrs}));
  for(const attrs of [{evento:crypto.randomUUID().toUpperCase()},{recibo:'qualquer'},{aceite:''}])
    assert.ok((await confirmar(attrs)).status>=400);
  assert.ok(!chamadas.some(c=>c.acao==='finalizar'));
  assert.equal((await confirmar()).status,200);
  assert.deepEqual(chamadas.at(-1),{acao:'finalizar',d:{evento:dados.evento,sucesso:true}});
});
test('Pausa e falta de reserva bloqueiam a saída, inclusive no formato de data do Make',async()=>{
  for(const opcao of [{pausado:true},{reservar:false}]){
    const {chamadas,enviar}=preparar(opcao);
    const r=await enviar({instante:new Date(agora-2500).toISOString(),linha:'5538998647971'});
    assert.deepEqual(await r.json(),{enviar:'nao'});assert.equal(chamadas.length,opcao.pausado?1:2);
  }
});
