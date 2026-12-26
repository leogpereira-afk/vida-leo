// Regras compartilhadas entre o navegador e leo-sync. Nenhum efeito externo.
import {catalogo_skus, separar, obterSKU} from './crm-catalogo.mjs';

export const canais = ['Instagram Direct','WhatsApp','Landing Page','Nuvemshop','Mercado Livre','Shopee','Amazon Brasil','Magalu','TikTok Shop','Indicação','Site','Loja física','Feira','E-mail','Outro'];
export const segmentos = [...new Set(catalogo_skus.map(p=>p.segmento))];
export const palavras = ['PISO','MDF','PEDRA','TINTA','CORTINA','ENXOVAL','FACHADA','DECK'];
export const fases = ['Consulta recebida','Em definição','Cotação solicitada','Proposta em análise','Conferência financeira','Produção','Expedição e pós-venda','Fechado','Atendimento humano','Perdido','Cancelado'];
export const aplicacoes = ['Balcão','Showroom','Feira','Loja','Mostruário','Visita externa','Atendimento online','Projeto','Outro'];
export const equipes = ['Comercial','Atendimento','Financeiro','Criação','Produção','Expedição','Pós-venda','Gestão'];
export const passos = ['Responder à consulta','Definir a aplicação','Confirmar medidas','Confirmar quantidade','Conferir os itens','Solicitar CEP em privado','Conferir frete e prazo','Preparar cotação','Enviar proposta','Aguardar retorno','Confirmar aceite','Validar pagamento na origem','Conferir arte e OS','Conferir primeira peça','Conferir embalagem e nota','Acompanhar entrega','Fazer pós-venda','Revisar divergência','Confirmar vínculo de canal','Concluído'];
export const perdas = ['Preço','Prazo','Frete','Sem retorno','Medida incompatível','Desistência','Concorrência','Sem disponibilidade','Outro'];
export const observacoes = ['Conferir embalagem','Conferir custos','Conferir frete','Conferir arte','Em separação','Separado','Em trânsito','Entregue','Avaria','Troca','Devolução parcial','Devolução total','Cancelamento','Revisão financeira','Conferido'];
export const inicial = ()=>({revisao:0,crm_oportunidades:[],itens_por_pedido:[],eventos:[]});
function exigir(ok,mensagem){if(!ok)throw new Error(mensagem)}
function texto(v){exigir(typeof v==='string','Use apenas texto de cadastro.');return v.trim()}
function igual(a,b){return a.toLowerCase()===b.toLowerCase()}
function escolha(v,lista,rotulo,obrigatorio=false){
  v=texto(v??'');
  if(!v&&!obrigatorio)return '';
  const valor=lista.find(s=>igual(s,v));
  exigir(valor,'Escolha uma opção válida para '+rotulo+'. Não use dados pessoais.');
  return valor;
}
function id(v,rotulo,opcional=false){
  const s=texto(v??'').toUpperCase();
  if(!s&&opcional)return '';
  // Uma referência curta, ou UUID. Não aceitar identificadores montados com telefones/documentos.
  const uuid=/^[A-F0-9]{8}-(?:[A-F0-9]{4}-){3}[A-F0-9]{12}$/.test(s);
  exigir(uuid||(/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(s)&&s.length<=48&&!/_X[0-9A-F]{4}_/.test(s)&&/\d/.test(s)&&
    s.replace(/\D/g,'').length<=7&&!/[A-Z]{4,}[-_][A-Z]{3,}/.test(s)),
    'Use um código interno para '+rotulo+' com até 7 dígitos ou um UUID. Não use dados pessoais.');
  return s;
}
function data(v,opcional=false){
  if(opcional&&!v)return '';
  exigir(typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&v>='1900-01-01'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Informe uma data válida.');
  return v;
}
function inteiro(v,min=1){
  exigir((typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v))&&Number.isSafeInteger(+v)&&+v>=min&&+v<=2147483647,'Use unidades e versões inteiras dentro do limite.');
  return +v;
}
function centavos(valor,sinal=false){
  if(valor==null||valor==='')return null;
  exigir(typeof valor==='string'&&/^-?\d{1,13}(?:[.,]\d\d?)?$/.test(valor)&&(sinal||!valor.startsWith('-')),'Confira o valor em reais, sem milhar e com até dois decimais.');
  const [reais,cents='']=valor.replace('-','').split(/[.,]/);
  return (+reais*100+Number(cents.padEnd(2,'0')))*(valor.startsWith('-')?-1:1);
}
export const reais=v=>v==null?'':(v/100).toFixed(2).replace('.',',');
const sim=v=>v?'Sim':'Não';
function booleano(v){
  if(typeof v==='boolean')return v;
  return escolha(v,['Sim','Não','Nao'],'sim ou não')==='Sim';
}
const porSku=(a,b)=>a.sku.localeCompare(b.sku);
const mesmas=(a,b)=>a.length===b.length&&a.every((l,i)=>l.sku===b[i].sku&&l.qtd===b[i].qtd);
function linhasValidas(linhas){
  exigir(Array.isArray(linhas)&&linhas.length<=68,'Confira as linhas comerciais.');
  if(linhas.length)separar(linhas);
  return linhas.map(l=>({sku:l.sku,qtd:inteiro(l.qtd)})).sort(porSku);
}
function financeiro(v,pagas){
  const devolvidas=inteiro(v.devolvidas??0,0);
  exigir(devolvidas<=pagas,'Devoluções não podem exceder as unidades pagas.');
  const receita=centavos(v.receita), custos=centavos(v.custos), taxas=centavos(v.taxas), frete=centavos(v.frete);
  exigir(receita!==0||devolvidas===pagas,'Preço sob consulta. Deixe a receita em branco até confirmá-la.');
  const contribuicao=[receita,custos,taxas,frete].includes(null)?null:receita-custos-taxas-frete;
  if(v.contribuicao!=null&&v.contribuicao!=='')exigir(centavos(v.contribuicao,true)===contribuicao,'A contribuição diverge da receita líquida menos custos, taxas e frete.');
  return {devolvidas,receita,custos,taxas,frete,contribuicao,observacao:escolha(v.observacao,observacoes,'observação operacional')};
}
function vincular(e,o,v,novo,confirmado){
  const canal=escolha(v.canal,canais,'canal atual',true);
  const referenciaCanal=id(v.referenciaCanal,'conversa',!novo&&!o.referenciaCanal&&canal===o.canal);
  const evento=!novo&&v.evento===o.evento?o.evento:id(v.evento,'evento');
  if(!novo&&canal===o.canal&&referenciaCanal===o.referenciaCanal&&evento===o.evento)return false;
  exigir(!e.eventos.some(x=>x.id===evento),'Evento já processado. Consulte a oportunidade existente.');
  const redes=['Instagram Direct','WhatsApp'];
  const anterior=e.eventos.find(x=>referenciaCanal&&x.referenciaCanal===referenciaCanal&&
    (x.canal===canal||redes.includes(canal)&&redes.includes(x.canal)));
  exigir(!anterior||anterior.ref===o.ref,'Conversa já vinculada. Abra o atendimento '+(anterior?.ref||'')+'.');
  if(!novo&&(o.canal!==canal||o.referenciaCanal!==referenciaCanal))
    exigir(confirmado===true,'Confirme em privado se é o mesmo atendimento e use um evento novo.');
  e.eventos.push({id:evento,ref:o.ref,canal,referenciaCanal});
  Object.assign(o,{canal,referenciaCanal,evento});
}
function revisaoHumana(o,causa){
  o.bloqueio=causa;o.fase=fases[8];o.proximo='Revisar divergência';
  if(o.os)o.osAnterior=o.os;
  o.os='';
}
export function mudaVersao(o,linhas,entrega,revisar,pedido,fechamento){
  if(!o)return false;
  return revisar===true||((o.linhas.length>0||o.aceita)&&
    (!mesmas([...linhas].sort(porSku),o.linhas)||entrega!==o.entrega))||
    (o.aceita&&((!!o.pedido&&pedido!==o.pedido)||(!!o.fechamento&&fechamento!==o.fechamento)));
}
function salvar(e,c,importado=false){
  const v=c.dados, ref=id(v.ref,'atendimento');
  let o=e.crm_oportunidades.find(a=>a.ref===ref);
  const novo=!o;
  if(c.ref)exigir(o&&c.ref===ref,'A referência original não pode mudar.');
  else exigir(novo,'Atendimento já existente. Abra a ficha para continuar ou trocar de canal.');
  if(novo)o={ref,origem:escolha(v.origem,canais,'origem',true),entrada:data(v.entrada),versao:importado?inteiro(v.versao||1):1,
    pago:false,os:'',bloqueio:'',linhas:[],pendentes:[]};
  else exigir(v.versao===o.versao&&v.origem===o.origem&&v.entrada===o.entrada,'A origem e a entrada são fixas. Reabra a versão atual.');
  if(importado){
    // O modelo 05 não contém eventos nem referências de conversa. Mantê-los internos.
    o.canal=escolha(v.canal,canais,'canal atual',true);
    o.referenciaCanal='';o.evento='IMPORT-'+ref;
    exigir(!e.eventos.some(x=>x.id===o.evento),'Importação já realizada.');
    e.eventos.push({id:o.evento,ref,canal:o.canal,referenciaCanal:''});
  }else{
    exigir(!v.pago&&!v.os,'Pagamento e OS exigem conferências separadas.');
    vincular(e,o,v,novo,c.confirmarVinculo);
  }
  const pedido=id(v.pedido,'pedido',true),fechamento=escolha(v.fechamento,canais,'canal de fechamento');
  exigir(!pedido||!e.crm_oportunidades.some(a=>a.pedido===pedido&&a.ref!==ref),'Pedido já vinculado a outro atendimento.');
  const retorno=data(v.retorno,true);
  exigir(!retorno||retorno>=o.entrada,'Retorno anterior à entrada.');
  const linhas=linhasValidas(v.linhas??[]);
  const entrega=v.entrega===true,cepDisponivel=entrega&&v.cepDisponivel===true;
  const alterou=!novo&&mudaVersao(o,linhas,entrega,c.revisar,pedido,fechamento);
  if(o.pago||o.pendentes.length)exigir(!alterou&&pedido===o.pedido&&fechamento===o.fechamento,'Pedido vinculado. Confira os itens e registre devoluções em separado.');
  let fase=escolha(v.fase,fases,'fase',true),aceita=booleano(v.aceita);
  if(alterou){
    o.versao=inteiro(o.versao+1);aceita=false;fase=fases[1];
  }
  if(o.pago&&o.fase===fases[10])exigir(fase===o.fase,'Pedido cancelado.');
  if(o.pago)exigir(aceita&&[4,5,6,7,8,10].includes(fases.indexOf(fase)),'Pedido pago. Mantenha o aceite e registre os ajustes nos itens.');
  if(importado&&(booleano(v.pago)||v.os||[5,6,7].includes(fases.indexOf(fase)))){
    fase=fases[8];o.bloqueio='Revalidar na origem';
  }
  if(o.bloqueio&&fase!==fases[10]){
    exigir(![5,6,7].includes(fases.indexOf(fase)),'Resolva a divergência antes de prosseguir.');
    fase=fases[8];
  }
  if(!importado&&aceita&&!o.aceita)exigir(linhas.length,'Inclua os itens antes de confirmar o aceite.');
  if(fase===fases[4])exigir(aceita&&pedido&&fechamento,'Confirme a proposta, o pedido e o canal de fechamento.');
  if([5,6,7].includes(fases.indexOf(fase)))exigir(o.pago&&o.os&&!o.bloqueio,'É preciso validar o pagamento e conferir a OS.');
  if(fase===fases[10]&&o.pago)exigir(e.itens_por_pedido.filter(i=>i.ref===ref).every(i=>i.devolvidas===i.pagas),'Registre o cancelamento de todas as unidades pagas.');
  const perda=escolha(v.perda,perdas,'motivo de perda',fase===fases[9]);
  const alias=['Pisos','Marcenarias','Marmorarias','Tintas','Cortinas','Enxoval','Fachadas','Decks','Lojas de tintas','Cama e mesa','Revestimentos externos','Áreas de piscina'];
  const segmento=escolha(v.segmento,[...segmentos,...alias],'segmento');
  Object.assign(o,{segmento:segmentos[[0,1,2,3,4,5,6,7,3,5,6,7][alias.indexOf(segmento)]]||segmento,
    palavra:escolha(v.palavra,palavras,'palavra'),aplicacao:escolha(v.aplicacao,aplicacoes,'aplicação'),fase,
    responsavel:escolha(v.responsavel,equipes,'responsável',true),proximo:escolha(v.proximo,passos,'próximo passo',true),
    retorno,aceita,pedido,fechamento,perda:fase===fases[9]?perda:'',linhas,entrega,cepDisponivel});
  if(novo)e.crm_oportunidades.push(o);
  return o;
}

function importarLinha(e,tabela,l,grupos){
  exigir(Array.isArray(l)&&l.length===(tabela==='crm'?18:14)&&l.every(x=>typeof x==='string'),'Confira o modelo e as colunas.');
  if(tabela==='crm'){
    const [ref,entrada,origem,canal,segmento,palavra,aplicacao,fase,responsavel,proximo,retorno,versao,aceita,pago,pedido,fechamento,os,perda]=l;
    if(os)exigir(/^[1-9]\d{0,6}$/.test(os)&&os!=='24195','Confira a OS. O piloto não é uma venda.');
    return salvar(e,{dados:{ref,entrada,origem,canal,segmento,palavra,aplicacao,fase,responsavel,proximo,retorno,versao,aceita,pago,pedido,fechamento,os,perda}},true);
  }
  const [pedido,ref,versao,dia,canal,sku,qtd,devolvidas,receita,custos,taxas,frete,contribuicao,observacao]=l;
  const o=e.crm_oportunidades.find(a=>a.ref===id(ref,'atendimento'));
  exigir(o&&o.pedido===id(pedido,'pedido')&&o.versao===inteiro(versao)&&o.fechamento===escolha(canal,canais,'canal',true),
    'Importe primeiro a oportunidade com o mesmo pedido, versão e canal de fechamento.');
  exigir(!o.pago&&![fases[9],fases[10]].includes(o.fase),'Não é possível substituir uma venda confirmada ou encerrada.');
  exigir(data(dia)>=o.entrada,'Pagamento anterior à consulta.');
  const pagas=inteiro(qtd);
  obterSKU(sku);
  if(!grupos.has(o)){
    exigir(!o.pendentes.length,'O pedido já possui itens em conferência.');
    grupos.set(o,[]);
  }
  const itens=grupos.get(o);
  exigir(!itens.some(i=>i.sku===sku),'Reúna o SKU em uma única linha por versão.');
  exigir(!itens.length||dia===itens[0].dataPagamento,'Datas diferentes no mesmo pedido.');
  itens.push({pedido:o.pedido,ref:o.ref,versao:o.versao,fechamento:o.fechamento,sku,pagas,dataPagamento:dia,
    ...financeiro({devolvidas:devolvidas||'0',receita,custos,taxas,frete,contribuicao,observacao},pagas)});
}
function importar(e,{linhas,tabela}){
  exigir(['crm','itens'].includes(tabela)&&Array.isArray(linhas)&&linhas.length&&linhas.length<=10000,'Escolha um modelo com linhas preenchidas.');
  const grupos=new Map();
  linhas.forEach((l,i)=>{
    try{importarLinha(e,tabela,l,grupos)}
    catch(erro){throw new Error('Linha '+(i+2)+' — '+erro.message)}
  });
  for(const [o,itens] of grupos){
    const linhas=linhasValidas(itens.map(i=>({sku:i.sku,qtd:i.pagas})));
    exigir(!o.linhas.length||mesmas(o.linhas,linhas),'Importação divergente da versão da cotação. Revise o pedido antes de importar.');
    o.pendentes=itens;o.linhas=linhas;
    o.fase=fases[8];o.proximo='Validar pagamento na origem';
  }
}
export function exportarLinhas(e,tabela){
  if(tabela==='crm')return e.crm_oportunidades.map(o=>[o.ref,o.entrada,o.origem,o.canal,o.segmento,o.palavra,o.aplicacao,o.fase,o.responsavel,o.proximo,o.retorno,String(o.versao),sim(o.aceita),sim(o.pago),o.pedido,o.fechamento,o.os,o.perda]);
  exigir(tabela==='itens','Escolha um modelo.');
  return e.itens_por_pedido.map(i=>[i.pedido,i.ref,String(i.versao),i.dataPagamento,i.fechamento,i.sku,String(i.pagas),String(i.devolvidas),reais(i.receita),reais(i.custos),reais(i.taxas),reais(i.frete),reais(i.contribuicao),i.observacao]);
}
function pagar(e,o,c){
  exigir(c.confirmar===true,'O financeiro deve confirmar a transação na origem.');
  exigir(!o.pago&&!e.itens_por_pedido.some(i=>i.ref===o.ref),'Pagamento já validado.');
  exigir(o.aceita&&o.pedido&&o.fechamento&&o.linhas.length&&![fases[9],fases[10]].includes(o.fase),'Faltam proposta aceita, itens, pedido ativo ou canal de fechamento.');
  exigir(!o.bloqueio||o.bloqueio==='Revalidar na origem','Resolva a divergência em atendimento humano.');
  const dia=data(c.dataPagamento);
  exigir(dia>=o.entrada&&dia<=new Date().toISOString().slice(0,10),'Confira a data do pagamento na origem.');
  for(const {sku,qtd} of linhasValidas(o.linhas)){
    const item=o.pendentes.find(i=>i.sku===sku);
    exigir(!item||item.dataPagamento===dia&&item.pagas===qtd,'Dados divergentes do arquivo de itens. Confira o pagamento.');
    e.itens_por_pedido.push(item??{ref:o.ref,pedido:o.pedido,versao:o.versao,fechamento:o.fechamento,dataPagamento:dia,sku,pagas:qtd,...financeiro({},qtd)});
  }
  Object.assign(o,{pago:true,pendentes:[],fase:fases[4],bloqueio:'',responsavel:'Produção',proximo:'Conferir arte e OS'});
  if(e.itens_por_pedido.some(i=>i.ref===o.ref&&i.devolvidas))revisaoHumana(o,'Pedido com devolução ou cancelamento');
}
function produzir(e,o,c){
  exigir(o.pago&&o.aceita&&![fases[9],fases[10]].includes(o.fase),'Exige pedido ativo, pago e aceito.');
  if(c.espessura!==3||['espessura_mm','espessuraMm'].some(k=>Object.hasOwn(c,k)&&c[k]!==3)){
    revisaoHumana(o,'Espessura divergente. Exigir acrílico de 3 mm');return;
  }
  exigir(!o.os,'Este pedido já possui uma OS ativa.');
  exigir(!o.bloqueio||c.revisado===true,'Confirme a correção da divergência em revisão humana.');
  exigir(c.arte===true&&c.itens===true&&c.condicoes===true&&c.releitura===true&&c.autorizado===true,'Confirme a arte, os itens, as condições e a releitura da OS real com liberação humana.');
  const pagos=e.itens_por_pedido.filter(i=>i.ref===o.ref);
  exigir(pagos.length&&pagos.every(i=>!i.devolvidas&&i.versao===o.versao&&i.pedido===o.pedido)&&
    mesmas(o.linhas,linhasValidas(pagos.map(i=>({sku:i.sku,qtd:i.pagas})))),'Divergência entre a versão aceita e os itens pagos. Revise o pedido.');
  const os=id(c.os,'OS');
  exigir(/^[1-9]\d{0,6}$/.test(os)&&os!=='24195','Confira o número real da OS. O piloto não é uma venda.');
  exigir(!e.crm_oportunidades.some(a=>a.ref!==o.ref&&(a.os===os||a.osAnterior===os)),'OS vinculada a outro pedido.');
  Object.assign(o,{os,bloqueio:'',fase:fases[5],responsavel:'Produção',proximo:'Conferir primeira peça'});
}
// Comandos são reconstruídos campo a campo. Nem o estado nem as colunas de arquivo
// são aceitos como substituição direta das tabelas.
export function aplicar(estado,c){
  exigir(c&&typeof c==='object','Comando inválido.');
  const e=structuredClone(estado);
  if(c.tipo==='salvar')salvar(e,c);
  else if(c.tipo==='importar')importar(e,c);
  else{
    const o=e.crm_oportunidades.find(a=>a.ref===c.ref);
    exigir(o&&c.versao===o.versao,'Atendimento ou versão divergente. Reabra a ficha.');
    switch(c.tipo){
      case 'canal': exigir(vincular(e,o,c,false,c.confirmarVinculo)!==false,'Evento já processado.');break;
      case 'financeiro': pagar(e,o,c);break;
      case 'producao': produzir(e,o,c);break;
      case 'descartar':
        exigir(!o.pago&&o.pendentes.length&&c.confirmar===true,'Confirme a retirada das linhas em conferência.');
        o.pendentes=[];o.aceita=false;o.versao=inteiro(o.versao+1);o.proximo='Conferir os itens';break;
      case 'item': {
        const i=e.itens_por_pedido.find(i=>i.ref===o.ref&&i.sku===c.sku&&i.versao===o.versao);
        exigir(o.pago&&i&&c.dados,'Selecione uma linha paga.');
        const novos=financeiro(c.dados,i.pagas);
        exigir(novos.devolvidas>=i.devolvidas,'Confira as unidades já devolvidas.');
        if(novos.devolvidas>i.devolvidas)revisaoHumana(o,'Pedido com devolução ou cancelamento');
        Object.assign(i,novos);break;
      }
      default: throw new Error('Ação indisponível no CRM.');
    }
  }
  e.revisao++;
  return e;
}
