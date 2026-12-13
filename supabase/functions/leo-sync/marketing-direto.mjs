import {marcaMarketing} from './marketing-marcas.mjs';
// Conexões isoladas por empresa. Nunca usa tokens pessoais ou da Impresilk.
import {coletarFonte,descobrirAtivos,validarAtivo} from './marketing-direto-fontes.mjs';
import {preservarHistoricoGA4} from './marketing-ga4-contatos.mjs';
export const CALLBACK='https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync/googleCallback';
const RETORNO='https://leogpereira-afk.github.io/vida-leo/';
const TTL=600000;
// Páginas públicas já selecionadas na autorização do aplicativo da Central.
// A Meta pode omiti-las de /me/accounts. A descoberta só aceita o Instagram
// se a página estiver acessível e o usuário corresponder ao da marca.
const PAGINAS_INSTAGRAM=Object.freeze({
 fortemais:'103816278787949',
 domo:'722269940964544',
 minaslab:'144675838723585'
});
export const FONTES=['ga4','search','perfil','instagram','meta_ads','google_ads'];
export const SCOPES={google_ads:['https://www.googleapis.com/auth/adwords'],google:['analytics.readonly','webmasters.readonly','business.manage'].map(s=>'https://www.googleapis.com/auth/'+s),meta:['pages_show_list','pages_read_engagement','instagram_basic','instagram_manage_insights','ads_read']};
const provedorValido=p=>typeof p==='string'&&Object.hasOwn(SCOPES,p);
const instante=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const ehGoogle=p=>p==='google'||p==='google_ads';
const provedor=f=>f==='google_ads'?'google_ads':['ga4','search','perfil'].includes(f)?'google':'meta';
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const aleatorio=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export class FalhaDireta extends Error{constructor(codigo){super(codigo);this.codigo=codigo}}
export const MENSAGENS={substituida:'A autorização mudou em outra aba. A conexão mais recente foi mantida. Confira a situação atual.',conta_ads_inativa:'A conta Google Ads não está habilitada ou não concluiu o cadastro.',configuracao:'Falta configurar o aplicativo de conexão direta no servidor.',sem_autorizacao:'Autorize esta conexão diretamente no provedor.',state:'A autorização venceu ou não pertence a este navegador. Conecte novamente.',negado:'A autorização foi cancelada ou bloqueada pelo provedor.',troca:'O provedor não confirmou a autorização. Confira o aplicativo e suas permissões.',sem_refresh:'O Google não forneceu autorização renovável. Reconecte a fonte.',banco:'Não foi possível guardar a conexão.',projeto_ads:'O projeto Google Cloud ainda precisa de acesso de produção ao Google Ads.',api_desativada:'A API deste serviço ainda não está ativada no projeto Google da Central.',escopo:'A autorização não inclui a permissão exigida por este serviço. Reconecte a fonte.',permissao:'O provedor recusou a permissão para esta operação.',temporario:'O serviço está indisponível ou atingiu seu limite. Tente novamente mais tarde.',ativo:'Selecione um ativo desta empresa antes de coletar.',vinculo:'Este ativo não corresponde à empresa selecionada.',invalido:'Pedido de conexão inválido.',coleta:'A leitura não foi concluída. Os indicadores anteriores foram preservados.',renovar:'A autorização expirou ou foi revogada. Conecte novamente.'};
const erro=c=>{throw new FalhaDireta(c)};
// Diagnóstico no próprio servidor: nunca registrar URL, mensagens, payloads ou credenciais.
export function diagnosticoProvedor(url,status,d){
 const host=new URL(url).hostname;
 const servico=['googleads.googleapis.com','analyticsadmin.googleapis.com','analyticsdata.googleapis.com','searchconsole.googleapis.com','mybusinessaccountmanagement.googleapis.com','mybusinessbusinessinformation.googleapis.com','businessprofileperformance.googleapis.com','graph.facebook.com','oauth2.googleapis.com'].includes(host)?host:'outro';
 const codigo=v=>typeof v==='string'&&/^[A-Z][A-Z_]{1,95}$/.test(v)?v:'NAO_CLASSIFICADO';
 const detalhes=Array.isArray(d?.error?.details)?d.error.details:[];
 const codigos=detalhes.flatMap(x=>Array.isArray(x?.errors)?x.errors.flatMap(e=>Object.entries(e?.errorCode||{}).filter(([k])=>['authorizationError','authenticationError','headerError','quotaError','requestError'].includes(k)).map(([k,v])=>k+':'+codigo(v))):[]).slice(0,10);
 return {servico,http:Number(status),status:codigo(d?.error?.status),motivos:detalhes.filter(x=>x?.reason).map(x=>codigo(x.reason)).slice(0,10),codigos};
}
// Adaptador histórico. A função implantada usa exclusivamente bancoMarketingPrivado.
// Não permitir que uma importação antiga abra o armazenamento legado no servidor.
export function bancoDireto(sb,empresa='fortemais'){if(typeof Deno!=='undefined')erro('invalido');const marca=marcaMarketing(empresa),PREFIX='marketing_'+marca.id+'_direto_';return {
 async ler(k){const {data,error}=await sb.from('leo_config').select('valor').eq('chave',PREFIX+k).maybeSingle();if(error)erro('banco');return data?.valor||null},
 async gravar(k,v){const {error}=await sb.from('leo_config').upsert({chave:PREFIX+k,valor:v,atualizado_em:new Date().toISOString()},{onConflict:'chave'});if(error)erro('banco')},
 async consumir(k,prova){let q=sb.from('leo_config').delete().eq('chave',PREFIX+k);if(prova)q=q.eq('valor->>prova',prova);const {data,error}=await q.select('valor').maybeSingle();if(error)erro('banco');return data?.valor||null},
 async salvarFonte(f,v){const chave='leo_marketing_'+marca.id+'_direto_'+f;if(f==='ga4'&&v.contatos){const {data,error}=await sb.from('painel_cache').select('valor').eq('chave',chave).maybeSingle();if(error)erro('banco');v=preservarHistoricoGA4(v,data?.valor)}const {error}=await sb.from('painel_cache').upsert({chave,valor:v,atualizado_em:new Date().toISOString()},{onConflict:'chave'});if(error)erro('banco')}
}}
function cred(p,env){if(ehGoogle(p))return {id:env('GOOGLE_CLIENT_ID'),secret:env('GOOGLE_CLIENT_SECRET')};return {id:env('LEO_MKT_META_CLIENT_ID'),secret:env('LEO_MKT_META_CLIENT_SECRET')}}
export function criarDireto({banco,env,fetcher=fetch,agora=()=>Date.now(),empresa='fortemais'}){
 const marca=marcaMarketing(empresa);
 async function json(u,init={}){let r;try{r=await fetcher(u,{...init,redirect:'error',signal:AbortSignal.timeout(20000)})}catch{erro('temporario')}let d;try{d=await r.json()}catch{erro('temporario')}if(!r.ok||d.error){console.warn("marketing_direto_provedor",JSON.stringify(diagnosticoProvedor(u,r.status,d)));if(r.status===401||d.error?.code===190||d.error==='invalid_grant')erro('renovar');if(Array.isArray(d.error?.details)&&d.error.details.some(x=>Array.isArray(x.errors)&&x.errors.some(e=>e.errorCode?.authorizationError==='CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION')))erro('projeto_ads');if(Array.isArray(d.error?.details)&&d.error.details.some(x=>Array.isArray(x.errors)&&x.errors.some(e=>e.errorCode?.authorizationError==='CUSTOMER_NOT_ENABLED')))erro('conta_ads_inativa');const motivos=Array.isArray(d.error?.details)?d.error.details.map(x=>x?.reason):[];if(r.status===403&&motivos.includes('SERVICE_DISABLED'))erro('api_desativada');if(r.status===403&&motivos.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT'))erro('escopo');if(r.status===403||[10,200].includes(d.error?.code))erro('permissao');if(r.status===429||r.status>=500)erro('temporario');erro(u.includes('/token')||u.includes('/oauth/access_token')?'troca':'coleta')}return d}
 async function status(){
  const provedores=Object.fromEntries(await Promise.all(['google','google_ads','meta'].map(async p=>{
   const c=cred(p,env),t=await banco.ler('token_'+p);
   // O acesso à API Ads é definido pelo projeto Cloud do cliente OAuth.
   // A consulta real distingue acesso de produção de autorização do usuário.
   const configurado=banco.configurado!==false&&!!(c.id&&c.secret);
   const autorizado=!!(t?.access_token&&(t.exp>agora()+60000||(ehGoogle(p)&&t.refresh_token)));
   return [p,{configurado,autorizado,conectadoEm:instante(t?.conectadoEm)}];
  })));
  const fontes=await Promise.all(FONTES.map(async f=>{
   const [a,r]=await Promise.all([banco.ler('ativo_'+f),banco.ler('ultima_'+f)]);
   // A última tentativa só vale para o vínculo e a autorização vigentes.
   const conectadoEm=provedores[provedor(f)].conectadoEm,vinculadoEm=instante(a?.vinculadoEm);
   const em=instante(r?.em);
   const atual=em&&(!conectadoEm||em>=conectadoEm)&&(!vinculadoEm||em>=vinculadoEm)&&Date.parse(em)<=agora()+300000;
   const resultado=atual&&(Object.hasOwn(MENSAGENS,r.codigo)||['ok','parcial'].includes(r.codigo))?r.codigo:null;
   return [f,{ativo:a?{id:a.id,nome:a.nome}:null,vinculadoEm,resultado,tentativaEm:resultado?em:null}];
  }));
  return {ok:true,modo:'direto',provedores,fontes:Object.fromEntries(fontes)};
 }
 async function inicio(p,prova,quem){if(!provedorValido(p)||!/^\w{64}$/.test(prova||''))erro('invalido');const c=cred(p,env);if(!c.id||!c.secret)erro('configuracao');const n=aleatorio(),verificador=aleatorio(),revisaoAnterior=await banco.revisaoAutorizacao?.(p);await banco.gravar('pedido_'+await digest(n),{p,quem,revisaoAnterior,prova:await digest(prova),exp:agora()+TTL,verificador});const u=new URL(ehGoogle(p)?'https://accounts.google.com/o/oauth2/v2/auth':'https://www.facebook.com/v26.0/dialog/oauth');const params={client_id:c.id,redirect_uri:CALLBACK,response_type:'code',state:marca.state+'.'+n,scope:SCOPES[p].join(ehGoogle(p)?' ':',')};if(ehGoogle(p))Object.assign(params,{access_type:'offline',prompt:'consent',code_challenge_method:'S256',code_challenge:b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verificador)))});for(const [k,v]of Object.entries(params))u.searchParams.set(k,v);return {ok:true,url:u.href}}
 async function callback(url){const state=url.searchParams.get('state')||'';if(!new RegExp('^'+marca.state+'\\.[a-f0-9]{64}$').test(state))erro('state');const n=state.slice(3),key=await digest(n),pedido=await banco.consumir('pedido_'+key);if(!pedido||!provedorValido(pedido.p)||pedido.exp<agora())erro('state');let resultado='ok';try{if(url.searchParams.has('error'))erro('negado');const code=url.searchParams.get('code');if(!code||code.length>4096)erro('state');const c=cred(pedido.p,env);const params={client_id:c.id,client_secret:c.secret,code,redirect_uri:CALLBACK};if(ehGoogle(pedido.p))Object.assign(params,{grant_type:'authorization_code',code_verifier:pedido.verificador});let t=await json(ehGoogle(pedido.p)?'https://oauth2.googleapis.com/token':'https://graph.facebook.com/v26.0/oauth/access_token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});if(!t.access_token)erro('troca');if(pedido.p==='meta'){t=await json('https://graph.facebook.com/v26.0/oauth/access_token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'fb_exchange_token',client_id:c.id,client_secret:c.secret,fb_exchange_token:t.access_token})});if(!t.access_token)erro('troca')}if(ehGoogle(pedido.p)&&!t.refresh_token)erro('sem_refresh');const expires=Number(t.expires_in);if(!Number.isFinite(expires)||expires<=0)erro('troca');await banco.gravar('pendente_'+key,{p:pedido.p,quem:pedido.quem,revisaoAnterior:pedido.revisaoAnterior,prova:pedido.prova,exp:agora()+TTL,token:{access_token:t.access_token,refresh_token:t.refresh_token||null,scope:t.scope||'',exp:agora()+expires*1000,conectadoEm:new Date(agora()).toISOString()}})}catch(e){resultado=e instanceof FalhaDireta?e.codigo:'troca'}return RETORNO+'?fm='+n+'&resultado='+resultado+'&mkt='+empresa+'#marketing'}
 // A autorização ou o vínculo já passou pela gravação e conferência independentes.
 // Se falhar apenas a sinalização no resumo, não solicitar novo consentimento.
 async function aguardarColeta(fontes,em,trocou=false){
  try{await banco.aguardarColeta?.(fontes,em,trocou);return {}}
  catch{return {aviso:'status_pendente'}}
 }
 async function confirmar(n,prova,quem){
  if(!/^[a-f0-9]{64}$/.test(n||'')||!/^\w{64}$/.test(prova||''))erro('state');
  const key=await digest(n),hash=await digest(prova),p=await banco.ler('pendente_'+key);
  if(!p||!provedorValido(p.p)||p.exp<agora()||p.quem!==quem||p.prova!==hash)erro('state');
  const uma=await banco.consumir('pendente_'+key,hash);
  if(!uma||uma.p!==p.p||uma.quem!==quem||uma.exp<agora())erro('state');
  // O consentimento no provedor precede a instalação da nova autorização.
  const conectadoEm=new Date(agora()).toISOString();
  await banco.gravar('token_'+uma.p,{...uma.token,conectadoEm},uma.revisaoAnterior);
  autorizacoes.delete(uma.p);
  const resumo=await aguardarColeta(FONTES.filter(f=>provedor(f)===uma.p),conectadoEm);
  return {ok:true,provedor:uma.p,...resumo};
 }
 async function token(p){const t=await banco.ler('token_'+p);if(!t?.access_token)erro('sem_autorizacao');if(t.exp>agora()+60000)return t.access_token;if(!ehGoogle(p)||!t.refresh_token)erro('renovar');const c=cred(p,env),novo=await json('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.id,client_secret:c.secret,refresh_token:t.refresh_token,grant_type:'refresh_token'})});if(!novo.access_token||!(Number(novo.expires_in)>0))erro('renovar');return novo.access_token}
 // Reutiliza a autorização em memória apenas na mesma requisição. Uma
 // renovação do acesso de leitura nunca reescreve o segredo persistido.
 const autorizacoes=new Map();
 async function cliente(f){
  if(!FONTES.includes(f))erro('invalido');
  const p=provedor(f);
  if(!autorizacoes.has(p))autorizacoes.set(p,token(p));
  const t=await autorizacoes.get(p);
  return (u,body)=>{
   const headers={Authorization:'Bearer '+t,...(body?{'Content-Type':'application/json'}:{})};
   return json(u,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  };
 }
 async function descoberta(f,api){
  if(f!=='instagram')return descobrirAtivos(f,api,{empresa});
  const pagina=await banco.ler('pagina_instagram');
  return descobrirAtivos(f,api,{paginaInstagram:pagina?.id??PAGINAS_INSTAGRAM[empresa],empresa});
 }
 async function listar(f){const api=await cliente(f);return {ok:true,...await descoberta(f,api)}}
 async function vincular(f,id){
  const api=await cliente(f),{ativos}=await descoberta(f,api);
  const a=ativos.find(a=>a.id===id);
  if(!a)erro('vinculo');
  await validarAtivo(f,a,api,empresa);
  const anterior=await banco.ler('ativo_'+f);
  if(f==='ga4'&&anterior?.id===a.id&&anterior.medicaoContatos)a.medicaoContatos=anterior.medicaoContatos;
  const vinculadoEm=new Date(agora()).toISOString();
  await banco.gravar('ativo_'+f,{...a,vinculadoEm});
  const resumo=await aguardarColeta([f],vinculadoEm,anterior?.id!==a.id);
  return {ok:true,ativo:{id:a.id,nome:a.nome},...resumo};
 }
 async function coletar(f){
  if(!FONTES.includes(f))erro('invalido');
  const inicio=agora(),em=new Date(inicio).toISOString();
  let leitura;
  try{
   const api=await cliente(f),ativo=await banco.ler('ativo_'+f);
   if(!ativo)erro('ativo');
   await validarAtivo(f,ativo,api,empresa);
   // Visitantes únicos e alcance precisam do total do próprio intervalo.
   // Não somar dias nem dividir o resultado mensal para estimar a semana.
   const [semana,mes]=await Promise.all([7,28].map(dias=>coletarFonte(f,ativo,api,inicio,empresa,dias)));
   if(semana.moeda!==mes.moeda)erro('coleta');
   const qualidade={...mes.qualidade};
   for(const [k,v] of Object.entries(semana.qualidade))if(v)qualidade[k]=v;
   leitura={...mes,qualidade,periodos:[...semana.periodos,...mes.periodos],
    estado:semana.estado==='parcial'||mes.estado==='parcial'?'parcial':'ok'};
   await banco.salvarFonte(f,leitura);
  }catch(e){
   const codigo=e instanceof FalhaDireta?e.codigo:'coleta';
   await banco.gravar('ultima_'+f,{codigo,em});
   throw new FalhaDireta(codigo);
  }
  await banco.gravar('ultima_'+f,{codigo:leitura.estado,em});
  return {ok:true,estado:leitura.estado};
 }
 return {status,inicio,callback,confirmar,listar,vincular,coletar};
}
