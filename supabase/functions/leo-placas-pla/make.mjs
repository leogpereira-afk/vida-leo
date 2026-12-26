import {entradas,pseudonimo} from './meta.mjs';

const hash=/^[a-f0-9]{64}$/;
const uuid=/^[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}$/;
const encoder=new TextEncoder();
const nao={enviar:'nao'};

// O Make guarda a chave aleatória e o acesso à Meta. Aqui só chega a
// impressão da chave, conferida separadamente da assinatura do Direct.
export async function ponte(env,lerPonte){
  if(!lerPonte||env('PLA_WA_TOKEN'))return null;
  const c=await lerPonte(),identidade=env('PLA_IDENTIDADE');
  if(!c||c.coexistencia!==true||c.sem_custo!==true||!hash.test(c.impressao)||
    ![c.conta,c.negocio].every(v=>typeof v==='string'&&/^\d{5,32}$/.test(v))||
    typeof identidade!=='string'||identidade.trim().length<24)return null;
  return {id:'wa',make:true,negocio:c.negocio,conta:c.conta,curtoConfirmado:true,identidade,
    impressao:c.impressao,pendencias:[],habilitado:true};
}
async function conferir(chave,cfg){
  const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(chave));
  const valor=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  let erro=0;
  for(let i=0;i<64;i++)erro|=valor.charCodeAt(i)^cfg.impressao.charCodeAt(i);
  return erro===0;
}
const recibo=(cfg,evento)=>pseudonimo(cfg,'recibo-make-v1',evento);
const exato=(p,lista)=>p.size===lista.length&&lista.every(k=>p.has(k));
const campos=['acao','campo','negocio','conta','linha','produto','origem','id','instante','tipo','texto'];

function mensagem(cfg,d){
  // O conector pode representar a hora como segundos Unix ou como ISO 8601.
  const timestamp=/^\d{10}$/.test(d.instante)?Number(d.instante):
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(d.instante)?Date.parse(d.instante)/1000:NaN;
  if(!/^\d{6,15}$/.test(d.origem)||!/^wamid\.\S{1,1000}$/.test(d.id)||
    !['text','audio','image','video','document','voice','sticker','location','contacts','button','interactive','order'].includes(d.tipo))return;
  const value={messaging_product:d.produto,metadata:{phone_number_id:d.conta,display_phone_number:d.linha},
    messages:[{from:d.origem,id:d.id,timestamp,type:d.tipo,text:{body:d.texto}}]};
  return entradas(cfg,{object:'whatsapp_business_account',entry:[{id:d.negocio,changes:[{field:d.campo,value}]}]})[0];
}
export async function receberMake(req,{env,lerPonte,rpc,processar,json,erro}){
  if(req.method!=='POST')return erro(405);
  const chave=req.headers.get('x-pla-make');
  if(!chave||!hash.test(chave))return erro(403);
  const cfg=await ponte(env,lerPonte);
  if(!cfg||!await conferir(chave,cfg))return erro(403);
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return erro(415);
  if(Number(req.headers.get('content-length'))>65536)return erro(413);
  const bytes=await req.arrayBuffer();
  if(bytes.byteLength>65536)return erro(413);
  const params=new URLSearchParams(new TextDecoder().decode(bytes));
  const d=Object.fromEntries(params);
  if(d.acao==='confirmar'){
    if(!exato(params,['acao','evento','recibo','aceite'])||!uuid.test(d.evento)||
      !/^wamid\.\S{1,1000}$/.test(d.aceite)||d.recibo!==await recibo(cfg,d.evento))return erro(400);
    // Aceitação pela API, sem afirmar que a mensagem foi lida pelo cliente.
    const saida=await rpc('finalizar',{evento:d.evento,sucesso:true});
    return json({ok:saida.ok===true});
  }
  if(d.acao!=='entrada'||!exato(params,campos))return erro(400);
  const m=mensagem(cfg,d);
  if(!m)return json(nao);
  const envio=await processar(cfg,m);
  if(!envio)return json(nao);
  return json({enviar:'sim',texto:envio.texto,evento:envio.evento,recibo:await recibo(cfg,envio.evento)});
}
