import {lerCacheMarketing, gravarCacheMarketing} from './marketing-cache.mjs';

const CHAVE = 'leo_marketing_conteudo_v1';
const EMPRESAS = ['leo','impresilk','fortemais','domo','minaslab'];
const CANAIS = ['Instagram','LinkedIn','YouTube','Site'];
const METAS = ['visitantes','cliques','investimento','custo'];
const POST = ['id','empresa','canal','titulo','data','responsavel','status'];
const CAMPANHA = ['id','empresa','canal','nome','previsto','real','meta','status'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function exigir(ok) {
  if (!ok) throw new Error('Conteúdo inválido');
}

function campos(objeto, aceitos, opcionais = false) {
  exigir(!!objeto && typeof objeto === 'object' && !Array.isArray(objeto));
  const nomes = Object.keys(objeto);
  exigir((opcionais || nomes.length === aceitos.length) && nomes.every(k=>aceitos.includes(k)));
}

function texto(valor, maximo, obrigatorio = true) {
  exigir(typeof valor === 'string' && valor.length <= maximo && !/[\u0000-\u001f\u007f]/.test(valor));
  exigir(!obrigatorio || valor.trim().length > 0);
  return valor.trim();
}

function quantia(valor) {
  if (valor === null) return null;
  exigir(Number.isFinite(valor) && valor >= 0 && Number.isSafeInteger(Math.round(valor*100)) && Math.round(valor*100)/100 === valor);
  return valor;
}

// Mesma validação na leitura e na escrita. Dados inválidos já persistidos
// interrompem a operação em vez de virar um plano vazio e serem sobrescritos.
export function validarConteudoMarketing(dados) {
  campos(dados,['posts','campanhas','metas']);
  exigir(Array.isArray(dados.posts) && dados.posts.length <= 2000);
  exigir(Array.isArray(dados.campanhas) && dados.campanhas.length <= 500);
  const ids = new Set();
  function comum(item, esquema) {
    campos(item,esquema);
    exigir(typeof item.id === 'string' && UUID.test(item.id) && !ids.has(item.id.toLowerCase()));
    ids.add(item.id.toLowerCase());
    exigir(EMPRESAS.includes(item.empresa) && CANAIS.includes(item.canal));
    return {id:item.id,empresa:item.empresa,canal:item.canal,status:item.status};
  }
  const posts = dados.posts.map(item=>{
    const base = comum(item,POST);
    exigir(['Ideia','Produção','Publicado'].includes(item.status));
    exigir(typeof item.data === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(item.data));
    const dia = new Date(item.data+'T00:00:00Z');
    exigir(Number.isFinite(dia.getTime()) && dia.toISOString().slice(0,10) === item.data);
    return {...base,titulo:texto(item.titulo,160),data:item.data,responsavel:texto(item.responsavel,100)};
  });
  const campanhas = dados.campanhas.map(item=>{
    const base = comum(item,CAMPANHA);
    exigir(['Planejada','Ativa','Pausada','Encerrada'].includes(item.status));
    return {...base,nome:texto(item.nome,160),previsto:quantia(item.previsto),real:quantia(item.real),meta:texto(item.meta,160,false)};
  });
  campos(dados.metas,EMPRESAS,true);
  const metas = {};
  for (const [empresa,indicadores] of Object.entries(dados.metas)) {
    campos(indicadores,METAS,true);
    metas[empresa] = {};
    for (const [k,v] of Object.entries(indicadores)) metas[empresa][k] = quantia(v);
  }
  return {posts,campanhas,metas};
}

function abrir(registro) {
  if (registro === null) return {versao:0,dados:{posts:[],campanhas:[],metas:{}}};
  const valor = registro.valor;
  campos(valor,['versao','dados']);
  exigir(Number.isSafeInteger(valor.versao) && valor.versao > 0);
  return {versao:valor.versao,dados:validarConteudoMarketing(valor.dados)};
}

const falha = (status,erro)=>({status,corpo:{ok:false,erro}});
const sucesso = valor=>({status:200,corpo:{ok:true,...valor}});
const conflito = ()=>falha(409,'Outra edição foi salva. Releia os dados e confira as alterações antes de salvar novamente.');

// Somente após a autorização do dono em index.ts.
export async function marketingConteudo(sb, pedido) {
  const salvar = pedido?.acao === 'marketingConteudoSalvar';
  let dados;
  try {
    exigir(salvar || pedido?.acao === 'marketingConteudo');
    campos(pedido,salvar ? ['acao','versao','dados'] : ['acao']);
    if (salvar) {
      exigir(Number.isSafeInteger(pedido.versao) && pedido.versao >= 0 && pedido.versao < Number.MAX_SAFE_INTEGER);
      dados = validarConteudoMarketing(pedido.dados);
    }
  } catch {
    return falha(400,'Revise os campos de Conteúdo & Marca, as datas e os valores informados.');
  }
  try {
    const antes = await lerCacheMarketing(sb,CHAVE);
    const atual = abrir(antes);
    if (!salvar) return sucesso(atual);
    if (pedido.versao !== atual.versao) return conflito();
    const salvo = await gravarCacheMarketing(sb,CHAVE,{versao:atual.versao+1,dados},antes);
    return sucesso(abrir(salvo));
  } catch (erro) {
    if (erro?.status === 409) return conflito();
    return falha(503,'Não foi possível confirmar o conteúdo. Releia os dados antes de tentar novamente.');
  }
}
