// Uma conta por canal. A mensagem e o destinatário permanecem só em memória.
const enc=new TextEncoder();
const numeros=s=>typeof s==='string'&&/^\d{5,32}$/.test(s);
const lista=v=>Array.isArray(v)?v:[];
const longo=v=>typeof v==='string'&&v.trim().length>=24;
// O token do login unificado pertence à integração empresarial. Não testar
// a credencial em outro host se o modo configurado falhar.
const loginValido=login=>login==='instagram'||login==='unificado';
export function contaGraph({id,conta,login='instagram'}){
  if(!numeros(conta)||!(id==='wa'||id==='ig'&&loginValido(login)))return null;
  const host=id==='wa'||login==='unificado'?'graph.facebook.com':'graph.instagram.com';
  return 'https://'+host+'/v27.0/'+conta;
}
export function config(env,id){
  const ler=nome=>env('PLA_'+id.toUpperCase()+'_'+nome)||'';
  const segredo=ler('SECRET'),verificacao=ler('VERIFY'),conta=ler('ID'),token=ler('TOKEN'),identidade=env('PLA_IDENTIDADE');
  const wa=id==='wa', negocio=ler('WABA'),pendencias=[];
  const login=wa?'':ler('LOGIN')||'instagram';
  if(!wa&&!loginValido(login))pendencias.push('Conferir o tipo de login do Instagram.');
  if(!numeros(conta)||wa&&!numeros(negocio))pendencias.push(wa?'Vincular a conta comercial e a linha dedicada.':'Vincular o perfil profissional ao aplicativo do Plá.');
  if(wa&&ler('COEXISTENCIA')!=='sim')pendencias.push('Confirmar a coexistência para manter o aplicativo no celular.');
  if(!longo(segredo)||!longo(verificacao)||!longo(identidade)||new Set([segredo,verificacao,identidade]).size<3)
    pendencias.push('Concluir a validação das notificações no servidor.');
  if(!longo(token)||[segredo,verificacao,identidade].includes(token))pendencias.push('Conceder acesso às mensagens da marca.');
  // No WhatsApp só sinalizar após verificar a conta da linha e as condições do provedor.
  if(ler('SEM_CUSTO')!=='sim')pendencias.push(wa?'Confirmar operação sem cobrança, sem forma de pagamento nem crédito na conta de mensagens.':
    'Conferir se o atendimento pode operar sem cobranças adicionais.');
  return {id,conta,login,negocio,segredo,verificacao,token,identidade,pendencias,habilitado:!pendencias.length};
}
const chave=(s,usos)=>crypto.subtle.importKey('raw',enc.encode(s),{name:'HMAC',hash:'SHA-256'},false,usos);
export async function assinado(cfg,bytes,cabecalho){
  if(!longo(cfg.segredo)||!/^sha256=[0-9a-f]{64}$/.test(cabecalho||''))return false;
  const sig=Uint8Array.from(cabecalho.slice(7).match(/../g),p=>parseInt(p,16));
  return crypto.subtle.verify('HMAC',await chave(cfg.segredo,['verify']),sig,bytes);
}
export function verificar(cfg,params){
  if(cfg.id==='ig'&&!loginValido(cfg.login))return null;
  const desafio=params.get('hub.challenge');
  if(params.get('hub.mode')!=='subscribe'||!longo(cfg.verificacao)||cfg.verificacao===cfg.segredo||
    cfg.verificacao===cfg.identidade||cfg.verificacao===cfg.token||params.get('hub.verify_token')!==cfg.verificacao||
    !desafio||!/^[0-9A-Za-z_.-]{1,256}$/.test(desafio))return null;
  return desafio;
}
export async function pseudonimo(cfg,tipo,valor){
  const material=JSON.stringify(['pla-v1',cfg.id,cfg.conta,tipo,valor]);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',await chave(cfg.identidade,['sign']),enc.encode(material))).slice(0,16);
  bytes[6]=(bytes[6]&15)|128;
  bytes[8]=(bytes[8]&63)|128;
  const id=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  return [id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join('-');
}
export function entradas(cfg,pacote){
  const wa=cfg.id==='wa',resultado=[];
  if(pacote?.object!==(wa?'whatsapp_business_account':'instagram'))return resultado;
  function guardar(origem,id,ts,texto){
    const instante=Number(ts)*(wa?1000:1);
    if(!numeros(origem)||origem===cfg.conta||typeof id!=='string'||!id.trim()||id.length>1024||
       !Number.isSafeInteger(instante)||instante<=0)return;
    resultado.push({origem,id,instante,texto:typeof texto==='string'?texto:''});
  }
  for(const entry of lista(pacote.entry)){
    if(!entry||entry.id!==(wa?cfg.negocio:cfg.conta))continue;
    if(wa){
      for(const mudanca of lista(entry.changes)){
        const v=mudanca?.value,m=v?.metadata;
        if(mudanca?.field!=='messages'||v?.messaging_product!=='whatsapp'||m?.phone_number_id!==cfg.conta||
          String(m.display_phone_number||'').replace(/\D/g,'')!=='5538998647971')continue;
        for(const msg of lista(v.messages)){
          if(!msg||['system','reaction','unsupported','request_welcome','order_status'].includes(msg.type)||msg.errors||msg.from==='5538998647971')continue;
          guardar(msg.from,msg.id,msg.timestamp,msg.type==='text'?msg.text?.body:'');
        }
      }
    }else{
      for(const evento of lista(entry.messaging)){
        const m=evento?.message;
        if(!m||evento.recipient?.id!==cfg.conta||m.is_echo||m.is_deleted||m.is_self||evento.is_self||evento.is_echo||evento.read||evento.delivery||evento.reaction)continue;
        guardar(evento.sender?.id,m.mid,evento.timestamp,m.attachments?.length||m.is_unsupported?'':m.text);
      }
    }
  }
  return resultado.sort((a,b)=>a.instante-b.instante);
}
// Somente respostas privadas de texto. Sem modelos pagos, anexos, listas ou campanhas.
export async function responder(cfg,destino,texto,requisitar=fetch){
  if(!cfg.habilitado||!numeros(destino)||!texto?.trim()||texto.length>950)return false;
  const wa=cfg.id==='wa';
  const base=contaGraph(cfg);
  if(!base)return false;
  const body=wa?{messaging_product:'whatsapp',recipient_type:'individual',to:destino,type:'text',text:{preview_url:false,body:texto}}:
    {recipient:{id:destino},message:{text:texto}};
  const r=await requisitar(base+'/messages',{method:'POST',credentials:'omit',redirect:'error',
    headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(6500)});
  if(!r.ok)return false;
  const dados=await r.json();
  return Boolean(wa?dados?.messages?.[0]?.id:dados?.message_id);
}
