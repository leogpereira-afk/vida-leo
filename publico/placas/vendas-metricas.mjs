// Somente leitura. As datas são dias civis de pagamento, inclusive nas
// devoluções. A receita do CRM já é líquida e está em centavos por linha.
import {catalogo_skus} from './crm-catalogo.mjs';

const produtos = new Map(catalogo_skus.map(p => [p.sku, p]));
const dataBR = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo'});
const DIA = 86_400_000;
const data = dia => new Date(dia * DIA).toISOString().slice(0,10);
function diaISO(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return NaN;
  const dia = Date.parse(valor) / DIA;
  return Number.isInteger(dia) && data(dia) === valor ? dia : NaN;
}

function chave(grupo, produto, canal) {
  const {codigo, nome, sku, segmento, lado} = produto;
  const tamanho = lado + ' × ' + lado + ' cm';
  switch (grupo) {
    case 'modelo': return [codigo, nome];
    case 'canal': return [canal, canal];
    case 'segmento': return [segmento, segmento];
    case 'lado': return [String(lado), tamanho];
    case 'sku': return [sku, nome + ' · ' + tamanho];
  }
}

function acumulador(id, nome, nSemanas) {
  return {id, nome, pedidos:new Set(), pagas:0, devolvidas:0, placas:0,
    receita:0, contribuicao:0, pendencias:0, ritmos:Array(nSemanas).fill(0)};
}

function somar(a, b) {
  return a !== null && Number.isSafeInteger(b) && Number.isSafeInteger(a+b) ? a+b : null;
}

function incluir(a, item, saldo, placas, indice) {
  if (saldo > 0) a.pedidos.add(item.pedido);
  a.pagas += item.pagas;
  a.devolvidas += item.devolvidas;
  a.placas += placas;
  if (indice >= 0) a.ritmos[indice] += saldo;
  // O CRM calcula a contribuição somente após informar todos os custos.
  // Uma devolução integral pode ter receita zero e ainda gerar despesas.
  const receita = item.receita === 0 && saldo > 0 ? null : item.receita;
  const completa = Number.isSafeInteger(receita) && Number.isSafeInteger(item.contribuicao);
  a.receita = somar(a.receita, receita);
  a.contribuicao = somar(a.contribuicao, completa ? item.contribuicao : null);
  if (!completa) a.pendencias++;
}

function fechar(a) {
  const {id,nome,pagas,devolvidas,placas,pendencias} = a;
  const receita = pagas ? a.receita : null;
  const contribuicao = pagas ? a.contribuicao : null;
  const margem = receita > 0 && contribuicao !== null ? contribuicao / receita : null;
  return {id,nome,pedidos:a.pedidos.size,unidades:pagas-devolvidas,pagas,devolvidas,
    placas,receita,contribuicao,margem,pendencias};
}

// Base mínima aplicada separadamente a cada grupo, depois dos filtros.
// A faixa mostra os extremos do ritmo observado e não é intervalo de confiança.
function projetar(total, ritmos, horizonte) {
  const ativas = ritmos.filter(n => n > 0).length;
  if (total.pedidos < 5 || ativas < 3) {
    return {unidades:null,placas:null,pedidos:null,receita:null,contribuicao:null,min:null,max:null,
      motivo:'A previsão exige pelo menos 5 pedidos com saldo positivo em 3 semanas diferentes.'};
  }
  const estimar = (n, dias = ritmos.length * 7) => {
    if (n === null) return null;
    const valor = Math.round(n * horizonte / dias);
    return Number.isSafeInteger(valor) ? valor || 0 : null;
  };
  return {unidades:estimar(total.unidades),placas:estimar(total.placas),pedidos:estimar(total.pedidos),
    receita:estimar(total.receita),contribuicao:estimar(total.contribuicao),
    min:estimar(Math.min(...ritmos),7),max:estimar(Math.max(...ritmos),7),motivo:''};
}

export function analisar(estado, {hoje=dataBR.format(), dias=28, canal='', segmento='', lado=0,
  grupo='sku', tipo='', horizonte=30}={}) {
  const fim = diaISO(hoje);
  dias = Number(dias);
  horizonte = Number(horizonte);
  lado = Number(lado);
  if (!Number.isInteger(fim) || ![28,56,84].includes(dias) || ![30,60,90].includes(horizonte) ||
      ![0,30,40].includes(lado) || !['sku','modelo','canal','segmento','lado'].includes(grupo) ||
      !['','kit','avulsa'].includes(tipo)) throw Error('Confira o período e os filtros das vendas.');

  const inicio = fim - dias + 1;
  const atual = acumulador('total','Período atual',dias/7);
  const anterior = acumulador('anterior','Período anterior',0);
  const grupos = new Map();
  const semanas = Array.from({length:dias/7}, (_,i) => ({
    inicio:data(inicio + 7*i), fim:data(inicio + 7*i + 6), pedidos:new Set(), unidades:0, placas:0
  }));
  const pagos = new Map(estado.crm_oportunidades.filter(o => o.pago === true).map(o => [o.ref, o]));
  for (const item of estado.itens_por_pedido) {
    const o = pagos.get(item.ref);
    if (!o || !item.pedido || o.pedido !== item.pedido || o.versao !== item.versao ||
        !item.fechamento || item.fechamento !== o.fechamento || (canal && item.fechamento !== canal)) continue;
    const dia = diaISO(item.dataPagamento);
    if (!Number.isInteger(dia) || dia < inicio-dias || dia > fim) continue;
    const p = produtos.get(item.sku);
    if (!p || (segmento && p.segmento !== segmento) || (lado && p.lado !== lado) ||
        (tipo && tipo !== (p.componentes.length > 1 ? 'kit' : 'avulsa'))) continue;
    if (!Number.isSafeInteger(item.pagas) || item.pagas < 1 || !Number.isSafeInteger(item.devolvidas) ||
        item.devolvidas < 0 || item.devolvidas > item.pagas) continue;
    const saldo = item.pagas - item.devolvidas;
    const placas = saldo * p.componentes.length;
    const indice = Math.floor((dia-inicio)/7);
    if (indice < 0) {
      incluir(anterior,item,saldo,placas,indice);
      continue;
    }
    incluir(atual,item,saldo,placas,indice);
    const s = semanas[indice];
    if (saldo > 0) s.pedidos.add(item.pedido);
    s.unidades += saldo;
    s.placas += placas;
    const [id,nome] = chave(grupo,p,item.fechamento);
    if (!grupos.has(id)) grupos.set(id,acumulador(id,nome,dias/7));
    incluir(grupos.get(id),item,saldo,placas,indice);
  }

  const total = fechar(atual);
  const ranking = Array.from(grupos.values(), a => {
    const linha = fechar(a);
    return {...linha, previsao:projetar(linha,a.ritmos,horizonte)};
  }).sort((a,b) => b.unidades-a.unidades || b.pedidos-a.pedidos || a.id.localeCompare(b.id,'pt-BR',{numeric:true}));
  return {inicio:data(inicio),fim:hoje,total,anterior:fechar(anterior),ranking,
    semanas:semanas.map(s => ({...s,pedidos:s.pedidos.size})),
    previsao:projetar(total,atual.ritmos,horizonte)};
}
