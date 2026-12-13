// Coleta manual e diária usam o mesmo vínculo por empresa. A leitura do
// painel consulta apenas o cache sanitizado, nunca o cadastro de autorização.
import {criarDireto,digest,FalhaDireta,FONTES,MENSAGENS} from './marketing-direto.mjs';
import {gravarCacheMarketing,lerCacheMarketing} from './marketing-cache.mjs';
import {preservarHistoricoGA4} from './marketing-ga4-contatos.mjs';

export const EMPRESAS_CRON=Object.freeze(['fortemais','domo','minaslab']);
const VINCULOS='leo_marketing_vinculos';
const chaveCron=empresa=>'leo_marketing_'+empresa+'_cron';
const falha=codigo=>{throw new FalhaDireta(codigo)};
const texto=new TextEncoder();
const iso=t=>new Date(t).toISOString();

export function autorizadoMarketingCron(recebido,segredo){
 if(typeof recebido!=='string')return false;
 if(typeof segredo!=='string'||segredo.length<32||segredo.length>200||recebido.length!==segredo.length)return false;
 let diferenca=0;
 for(let i=0;i<segredo.length;i++)diferenca|=segredo.charCodeAt(i)^recebido.charCodeAt(i);
 return diferenca===0;
}

// Resolva o material apenas dentro da requisição. Nem a resposta HTTP nem
// as mensagens de erro carregam o objeto devolvido pelo Vault.
/**
 * @param {Request | null} [req]
 * @param {string | null} [marca]
 */
export async function ambienteMarketing(sb,env,req=null,marca=null){
 const recebido=req?.headers.get('x-leo-marketing-cron');
 const instante=req?.headers.get('x-leo-marketing-em');
 if(req&&(!EMPRESAS_CRON.includes(marca)||!/^[a-f0-9]{64}$/.test(recebido||'')||!/^\d{10}$/.test(instante||'')))return null;
 const {data,error}=await sb.rpc('leo_marketing_material',{marca,instante:req?Number(instante):null});
 if(error||!data||!/^[a-f0-9]{64}$/.test(data.chave))falha('configuracao');
 if(req){
  const hash=await digest(recebido);
  if(!autorizadoMarketingCron(hash,data.assinatura))return null;
  // A chave primária rejeita repetições concorrentes. Registrar a ausência
  // original e confirmar o recibo antes de consultar qualquer plataforma.
  const id=[hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20,32)].join('-');
  const chave='uso/'+marca+'/'+instante;
  const ler=()=>sb.from('leo_marketing_resguardos').select('id,chave,anterior').eq('id',id).maybeSingle();
  const antes=await ler();
  if(antes.error||antes.data!==null)return null;
  const escrita=await sb.from('leo_marketing_resguardos').insert({id,chave,anterior:{ausente:true}});
  if(escrita.error)return null;
  const depois=await ler();
  if(depois.error||depois.data?.id!==id||depois.data?.chave!==chave||depois.data?.anterior?.ausente!==true)return null;
 }
 return nome=>nome==='LEO_MKT_CHAVE'?data.chave:env(nome);
}

export function statusMarketing(codigo,em){
 const estado=codigo==='permissao'?'sem_permissao':
   ['sem_autorizacao','renovar','sem_refresh','escopo'].includes(codigo)?'reconectar':
   ['ok','parcial'].includes(codigo)?codigo:codigo==='ativo'?'pendente':'erro';
 return {estado,tentativaEm:em,codigo:Object.hasOwn(MENSAGENS,codigo)||['ok','parcial'].includes(codigo)?codigo:'coleta',
   ...(estado==='reconectar'?{mensagem:'Reconectar na Administração'}:{})};
}

async function registrar(sb,empresa,atualizacoes){
 const chave=chaveCron(empresa);
 for(let n=0;n<3;n++){
  const antes=await lerCacheMarketing(sb,chave);
  const existentes=antes?.valor?.empresa===empresa?antes.valor.fontes:null;
  const fontes={};
  for(const id of FONTES){
   const atual=atualizacoes[id],anterior=existentes?.[id];
   // Um job lento não pode anular uma reconexão ou coleta manual posterior.
   const referencia=anterior?.tentativaEm||anterior?.marcoEm;
   if(anterior&&(!atual||referencia>(atual.tentativaEm||atual.marcoEm)))fontes[id]=anterior;
   else if(atual){
    // Se a conta mudou, nenhuma falha subsequente pode trazer de volta
    // números da outra conta. A primeira leitura válida libera a projeção.
    fontes[id]=anterior?.trocaAtivo&&!['ok','parcial'].includes(atual.estado)?{...atual,trocaAtivo:true}:atual;
   }
  }
  try{return await gravarCacheMarketing(sb,chave,{empresa,fontes},antes)}
  catch(e){if(e.status!==409||n===2)falha('banco')}
 }
}

// O identificador autenticado (AAD) impede reusar o valor em outra empresa.
// A chave é exclusiva da função. A base e seus backups contêm só texto cifrado.
async function proteger(env,chave,valor,abrir=false){
 const hex=env('LEO_MKT_CHAVE');
 if(!/^[a-f0-9]{64}$/i.test(hex||''))falha('configuracao');
 try{
  const material=Uint8Array.from(hex.match(/../g),n=>parseInt(n,16));
  const key=await crypto.subtle.importKey('raw',material,'AES-GCM',false,[abrir?'decrypt':'encrypt']);
  const dados=abrir?Uint8Array.from(atob(valor),s=>s.charCodeAt(0)):texto.encode(JSON.stringify(valor));
  const iv=abrir?dados.slice(0,12):crypto.getRandomValues(new Uint8Array(12));
  const params={name:'AES-GCM',iv,additionalData:texto.encode(chave)};
  if(abrir)return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(params,key,dados.slice(12))));
  const cifrado=new Uint8Array(await crypto.subtle.encrypt(params,key,dados));
  return btoa(String.fromCharCode(...iv,...cifrado));
 }catch{falha('banco')}
}

export function bancoMarketingPrivado(sb,empresa,env,acumulador=null){
 if(!EMPRESAS_CRON.includes(empresa))falha('invalido');
 const chave=k=>empresa+'/'+k;
 let consultaStatus;
 async function obter(k){
  const {data,error}=await sb.from(VINCULOS).select('chave,valor,revisao').eq('chave',chave(k)).maybeSingle();
  if(error||data===undefined||(data&&data.chave!==chave(k)))falha('banco');
  return data;
 }
 return {
  configurado:/^[a-f0-9]{64}$/i.test(env('LEO_MKT_CHAVE')||''),
  async ler(k){
   if(k.startsWith('ultima_')){
    consultaStatus??=lerCacheMarketing(sb,chaveCron(empresa));
    const estado=(await consultaStatus)?.valor;
    const item=estado?.empresa===empresa?estado.fontes?.[k.slice(7)]:null;
    return item?{codigo:item.codigo,em:item.tentativaEm}:null;
   }
   const linha=await obter(k);
   return linha?proteger(env,linha.chave,linha.valor,true):null;
  },
  async revisaoAutorizacao(p){
   if(acumulador||!['google','google_ads','meta'].includes(p))falha('invalido');
   const {data,error}=await sb.from(VINCULOS).select('revisao').eq('chave',chave('token_'+p)).maybeSingle();
   if(error||data===undefined||(data&&!data.revisao))falha('banco');
   return data?.revisao??null;
  },
  async aguardarColeta(ids,marcoEm,trocaAtivo){
   if(acumulador||!ids.every(id=>FONTES.includes(id)))falha('invalido');
   // Este marco não é uma tentativa de coleta. Não apagar outras fontes
   // e não persistir no cache o nome ou o ID da conta selecionada.
   const pendente={estado:'pendente',codigo:'aguardando_coleta',marcoEm,...(trocaAtivo?{trocaAtivo:true}:{})};
   await registrar(sb,empresa,Object.fromEntries(ids.map(id=>[id,pendente])));
   consultaStatus=null;
  },
  async gravar(k,v,revisaoAnterior){
   if(k.startsWith('ultima_')){
    const id=k.slice(7);
    if(!FONTES.includes(id))falha('invalido');
    const estado=statusMarketing(v.codigo,v.em);
    if(acumulador)acumulador[id]=estado;
    else {await registrar(sb,empresa,{[id]:estado});consultaStatus=null}
    return;
   }
   // O cron pode ler uma autorização, mas não alterar vínculos ou segredos.
   if(acumulador)falha('invalido');
   const antes=await obter(k);
   // Se outra aba concluiu antes, este consentimento não pode substituí-la.
   // A atualização condicionada à revisão protege também o intervalo até a escrita.
   if(k.startsWith('token_')&&revisaoAnterior!==undefined&&revisaoAnterior!==(antes?.revisao??null))falha('substituida');
   const revisao=crypto.randomUUID(),valor=await proteger(env,chave(k),v);
   // A trigger fotografa o registro completo antes da alteração na mesma transação.
   const {error}=antes?await sb.from(VINCULOS).update({valor,revisao}).eq('chave',chave(k)).eq('revisao',antes.revisao):
     await sb.from(VINCULOS).insert({chave:chave(k),valor,revisao});
   if(error)falha('banco');
   const depois=await obter(k);
   if(depois?.revisao!==revisao||depois.valor!==valor)falha('banco');
  },
  async consumir(k,prova){
   if(acumulador||!/^(pedido|pendente)_[a-f0-9]{64}$/.test(k))falha('invalido');
   const antes=await obter(k);
   if(!antes)return null;
   const v=await proteger(env,antes.chave,antes.valor,true);
   if(prova&&v.prova!==prova)return null;
   const {data,error}=await sb.from(VINCULOS).delete().eq('chave',antes.chave)
    .eq('revisao',antes.revisao).select('revisao').maybeSingle();
   if(error||await obter(k))falha('banco');
   return data?.revisao===antes.revisao?v:null;
  },
  async salvarFonte(id,v){
   if(!FONTES.includes(id)||v.empresa!==empresa)falha('vinculo');
   const cache='leo_marketing_'+empresa+'_direto_'+id;
   const antes=await lerCacheMarketing(sb,cache);
   if(Date.parse(antes?.valor?.coletadoEm)>Date.parse(v.coletadoEm))return;
   if(id==='ga4')v=preservarHistoricoGA4(v,antes?.valor);
   await gravarCacheMarketing(sb,cache,v,antes);
  }
 };
}

export async function coletarMarcaCron(sb,empresa,env,{agora=Date.now,fetcher=fetch}={}){
 const fontes={},banco=bancoMarketingPrivado(sb,empresa,env,fontes);
 const inicio=agora(),prazo=AbortSignal.timeout(85000);
 const direto=criarDireto({empresa,banco,env,agora:()=>inicio,fetcher:(url,init)=>
    fetcher(url,{...init,signal:AbortSignal.any([prazo,init.signal])})});
 // Cada fonte decide seu próprio estado. Uma recusa do provedor não derruba as demais.
 await Promise.all(FONTES.map(async id=>{
  try{await direto.coletar(id)}
  catch(e){fontes[id]=statusMarketing(e instanceof FalhaDireta?e.codigo:'coleta',iso(inicio))}
 }));
 await registrar(sb,empresa,fontes);
 return {ok:true,empresa,fontes};
}
