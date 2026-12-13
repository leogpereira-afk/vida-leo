import {gravarCacheMarketing,lerCacheMarketing} from './marketing-cache.mjs';
import {limparAdmin} from './marketing-fortemais.mjs';
import {marcaMarketing} from './marketing-marcas.mjs';

const chave='leo_marketing_cadastros_v1';
const dominios={instagram:'instagram.com',linkedin:'linkedin.com',youtube:'youtube.com',facebook:'facebook.com',site:''};
const falhar=(status)=>{throw Object.assign(new Error('Cadastro não confirmado.'),{status})};
const validar=(empresa,canal,item)=>{
 if(!['diamond','bosques'].includes(empresa)||typeof canal!=='string'||!Object.hasOwn(dominios,canal)||typeof item?.ativo!=='boolean'||typeof item?.url!=='string'||item.url.length>240)falhar(400);
 let url;
 try{url=new URL(item.url)}catch{falhar(400)}
 const host=url.hostname.replace(/^www\./,''),dominio=dominios[canal];
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||!host.includes('.')||
    (dominio&&(host!==dominio||url.pathname==='/'))||url.href.length>240)falhar(400);
 return {ativo:item.ativo,url:url.href};
};
function projetar(linha){
 if(!linha)return {versao:0,dados:{}};
 const {versao,dados}=linha.valor||{};
 if(!Number.isSafeInteger(versao)||versao<1||!dados||typeof dados!=='object'||Array.isArray(dados))falhar(503);
 const marcas={};
 for(const [empresa,canais] of Object.entries(dados)){
  if(!['diamond','bosques'].includes(empresa)||!canais||typeof canais!=='object'||Array.isArray(canais))falhar(503);
  marcas[empresa]=Object.fromEntries(Object.entries(canais).map(([k,v])=>[k,validar(empresa,k,v)]));
 }
 return {versao,dados:marcas};
}
export async function cadastrosMarketing(sb,entrada){
 const anterior=await lerCacheMarketing(sb,chave);
 const atual=projetar(anterior);
 if(!entrada)return {ok:true,...atual};
 const {empresa,canal,versao}=entrada;
 if(versao!==atual.versao||versao>=Number.MAX_SAFE_INTEGER)falhar(409);
 const conta=validar(empresa,canal,entrada);
 const dados={...atual.dados,[empresa]:{...atual.dados[empresa],[canal]:conta}};
 const salvo=await gravarCacheMarketing(sb,chave,{versao:versao+1,dados},anterior);
 return {ok:true,...projetar(salvo)};
}
export async function salvarAdminSeguro(sb,entrada,empresa){
 marcaMarketing(empresa);
 const admin=limparAdmin(entrada,empresa);
 const salvo=await gravarCacheMarketing(sb,'leo_marketing_'+empresa+'_admin',admin);
 return {ok:true,administracao:limparAdmin(salvo.valor,empresa)};
}
