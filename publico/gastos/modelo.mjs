import {sugerirCategoriaBtg} from './sugestoes-btg.mjs?v=98df593bedb6';
export const PEND='A classificar';
export const catalogo={
  'Alimentação':['Supermercado','Restaurante','Delivery','Café'],
  'Inteligência artificial':['Assistentes','Imagem e vídeo','Transcrição','API e créditos'],
  'Software e tecnologia':['Sistemas de gestão','Produtividade','Armazenamento','Domínios'],
  'Casa e moradia':['Condomínio','Energia','Internet','Manutenção'],
  'Transporte e veículos':['Combustível','Aplicativo','Estacionamento','Manutenção'],
  'Saúde e bem-estar':['Farmácia','Consultas','Exames','Suplementos'],
  'Esporte e performance':['Academia','Treinamento','Inscrições','Equipamento'],
  'Educação e desenvolvimento':['Livros','Cursos','Mentorias','Congressos'],
  'Viagens':['Passagens','Hospedagem','Deslocamentos'],
  'Lazer e entretenimento':['Streaming','Cinema','Eventos'],
  'Compras e uso pessoal':['Vestuário','Eletrônicos','Acessórios'],
  'Marketing e comercial':['Anúncios','Conteúdo','Eventos'],
  'Operação da empresa':['Insumos','Fornecedores','Fretes','Serviços'],
  'Pessoas e equipe':['Folha','Benefícios','Diárias','Empreitas'],
  'Impostos e despesas financeiras':['Tributos','Tarifas','Juros','Anuidade']
};
export const naturezas={compra:'Compra ou despesa',estorno:'Estorno de compra',fatura:'Pagamento de fatura',transferencia:'Transferência própria',reembolso:'Reembolso',entrada:'Outra entrada',revisar:'Natureza a conferir'};

const real = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});
const percentual = new Intl.NumberFormat('pt-BR', {style: 'percent', maximumFractionDigits: 1});
const mesesLongos = new Intl.DateTimeFormat('pt-BR', {month:'long', year:'numeric', timeZone:'UTC'});
const mesesCurtos = new Intl.DateTimeFormat('pt-BR', {month:'short', timeZone:'UTC'});

export const money = cents => Number.isSafeInteger(cents) ? real.format(cents / 100) : '—';
export const pct = value => Number.isFinite(value) ? percentual.format(value) : '—';
export const soma = (items, value) => items.reduce((total, item) => total + value(item), 0);
export const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const consumo = row => row.kind === 'compra' || row.kind === 'estorno';
export const assinatura = row => row.subscription ?? (['Mensal','Anual'].includes(row.cycle) && /chatgpt|claude pro|netflix/.test(norm(row.desc)));
export const parcelas = row => row.parts?.length ? row.parts : [{cat:row.cat || PEND, sub:row.sub || '', amount:row.amount}];
export const uuid = () => globalThis.crypto.randomUUID();

export function dataISO(value) {
  if (typeof value !== 'string') return '';
  const input = value.trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input);
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T[\d:.+\-Z]+)?$/.exec(input);
  const text = br ? [br[3], br[2].padStart(2,'0'), br[1].padStart(2,'0')].join('-') : iso?.[1];
  if (!text) return '';
  const date = new Date(text + 'T12:00:00Z');
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0,10) !== text) return '';
  return text;
}

export function mes(value) {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value;
  return dataISO(value).slice(0,7);
}

export function shift(month, delta) {
  if (!mes(month) || !Number.isInteger(delta)) return '';
  const date = new Date(month.slice(0,7) + '-01T12:00Z');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0,7);
}

export function ultimo(month) {
  const next = shift(month,1);
  return next ? new Date(Date.parse(next + '-01T12:00Z') - 86400000).toISOString().slice(0,10) : '';
}

export function nomeMes(month, curto=false) {
  const key = mes(month);
  if (!key) return '';
  return (curto ? mesesCurtos : mesesLongos).format(new Date(key + '-15T12:00Z')).replace('.', '');
}

export function meses(month, range) {
  const key = mes(month);
  if (!key) return [];
  if (range === 'mes') return [key];
  const start = range === 'ano' ? key.slice(0,4) + '-01' : shift(key,-11);
  return Array.from({length:12}, (_, i) => shift(start,i));
}

export const FONTE_DESCONHECIDA = 'sem-fonte';
export let contas = [];
let contasPorId = new Map();
const sourceId = value => String(value ?? '').trim() || FONTE_DESCONHECIDA;
const unknown = id => ({id, name:'Fonte sem cadastro', type:'desconhecido', owner:''});

export function setContas(accounts = [], db = {}) {
  const index = new Map();
  for (const item of accounts || []) {
    if (item?.id == null || !String(item.id).trim()) continue;
    const id = sourceId(item.id);
    const normalizedType = norm(item.type);
    const type = ['cartao', 'banco'].includes(normalizedType) ? normalizedType : 'desconhecido';
    index.set(id, {...item, id, name:String(item.name || 'Fonte sem nome'), owner:String(item.owner ?? ''), type});
  }
  for (const list of [db.rows, db.docs, db.plans]) {
    for (const record of list || []) {
      const id = sourceId(record.account);
      if (!index.has(id)) index.set(id, unknown(id));
    }
  }
  contasPorId = index;
  contas = Array.from(index.values());
  return contas;
}
export const conta = id => contasPorId.get(sourceId(id)) || unknown(sourceId(id));

export function bancoDeGastosVazio(today) {
  return {v:1, today:dataISO(today), accounts:[], owners:[], rows:[], docs:[], rules:[], plans:[], cats:structuredClone(catalogo)};
}

export function fontes(db, owner='', account='') {
  const shared = new Set();
  if (owner) for (const row of db.rows || []) {
    if (row.owner === owner) shared.add(sourceId(row.account));
  }
  return contas.filter(a => (!account || a.id === sourceId(account)) &&
    (!owner || a.owner === owner || shared.has(a.id)));
}

export function mesesHistorico(db, owner='', account='') {
  const sources = new Set(fontes(db, owner, account).map(source => source.id));
  let first = '', last = '';
  function include(value) {
    const key = mes(value);
    if (!key) return;
    if (!first || key < first) first = key;
    if (!last || key > last) last = key;
  }
  for (const row of db.rows || []) {
    if ((!owner || row.owner === owner) && (!account || sourceId(row.account) === sourceId(account))) include(row.date);
  }
  for (const doc of db.docs || []) {
    if (!sources.has(sourceId(doc.account))) continue;
    include(doc.from);
    include(doc.to);
  }
  if (!first) return [];
  const startIndex = Number(first.slice(0,4)) * 12 + Number(first.slice(5));
  const endIndex = Number(last.slice(0,4)) * 12 + Number(last.slice(5));
  return Array.from({length:endIndex-startIndex+1}, (_,i) => shift(first,i));
}

export function coverage(db, month, owner='', account='') {
  const start = month + '-01', end = ultimo(month);
  const fontesComLancamento = new Set(filterRows(db,[month],owner,account).map(r=>sourceId(r.account)));
  const statuses = [];
  for (const a of fontes(db, owner, account)) {
    const docs = (db.docs || []).filter(d => sourceId(d.account) === a.id)
      .map(doc => ({...doc, from:dataISO(doc.from), to:dataISO(doc.to)}))
      .filter(doc => doc.from && doc.to && doc.from <= end && doc.to >= start && doc.to >= doc.from)
      .sort((x,y) => x.from.localeCompare(y.from));
    // Recorrências sem conta são previsões; uma fonte desconhecida só deixa
    // o fechamento parcial no mês em que há documento ou lançamento dela.
    if (a.type === 'desconhecido' && a.id !== account && !docs.length && !fontesComLancamento.has(a.id)) continue;
    let next = start, last = null;
    for (const doc of docs) {
      if (doc.confirmed !== true || a.type === 'desconhecido') continue;
      if (doc.from > next) break;
      if (doc.to < next) continue;
      last = doc.to;
      next = new Date(Date.parse(last + 'T12:00Z') + 86400000).toISOString().slice(0,10);
    }
    statuses.push({account:a, docs, last, ok:Boolean(last && end && last >= end)});
  }
  const count = statuses.filter(s => s.ok).length;
  return {statuses, count, ok:count > 0 && count === statuses.length};
}

export function filterRows(db, months, owner='', account='') {
  const keys = new Set(months);
  return (db.rows || []).filter(r => keys.has(mes(r.date)) && (!owner || r.owner === owner) &&
    (!account || sourceId(r.account) === sourceId(account)));
}

export function categorias(db, months, owner='', account='') {
  const complete = months.filter(m => coverage(db,m,owner,account).ok);
  const closedMonths = new Set(complete);
  const rows = filterRows(db,months,owner,account).filter(consumo);
  const groups = new Map();
  for (const row of rows) {
    const month = mes(row.date);
    for (const part of parcelas(row)) {
      const name = part.cat || PEND;
      if (!groups.has(name)) groups.set(name, {name,total:0,closed:0,months:{},rows:new Set()});
      const group = groups.get(name);
      group.total += part.amount;
      group.months[month] = (group.months[month] || 0) + part.amount;
      group.rows.add(row.id);
      if (closedMonths.has(month)) group.closed += part.amount;
    }
  }
  const total = soma(rows, r => r.amount);
  const ranked = Array.from(groups.values()).sort((a,b) => b.total - a.total);
  for (const group of ranked) {
    group.share = total > 0 ? group.total / total : null;
    group.average = complete.length ? Math.round(group.closed / complete.length) : null;
    group.peak = Object.entries(group.months).sort((a,b) => b[1]-a[1])[0]?.[0];
  }
  return {total, complete, groups:ranked};
}

// A frequência dos cadastros históricos pode estar em minúsculas.
function recorrenciaAnual(plano) {
  return norm(plano.cycle) === 'anual';
}

function previsaoNoMes(plano, competencia) {
  const inicio = mes(plano.startMonth) || mes(plano.date);
  if (inicio && competencia < inicio) return null;
  if (!recorrenciaAnual(plano)) return plano.amount;
  const aniversario = mes(plano.renewalMonth) || mes(plano.date);
  if (aniversario) return aniversario.slice(5) === competencia.slice(5) ? plano.amount : null;
  // Distribui também os centavos: os 12 meses juntos fecham o valor anual.
  const numero = Number(competencia.slice(5));
  return Math.round(plano.amount * numero / 12) - Math.round(plano.amount * (numero - 1) / 12);
}

function periodoDaCobranca(plano, competencia) {
  return recorrenciaAnual(plano) ? competencia.slice(0,4) : competencia;
}

function identificarCobrancas(planos, lancamentos, anosSelecionados) {
  const periodosPagos = new Map(planos.map(plano => [plano, new Set()]));
  const porNome = new Map();
  for (const plano of planos) {
    const nome = norm(plano.desc);
    if (!porNome.has(nome)) porNome.set(nome, []);
    porNome.get(nome).push(plano);
  }
  for (const linha of lancamentos) {
    if (linha.kind !== 'compra' || linha.amount <= 0) continue;
    const quando = mes(linha.date);
    if (!quando || !anosSelecionados.has(quando.slice(0,4))) continue;
    const nome = norm(linha.desc).replace(/^compra no debito autorizada /,'');
    const frequencia = norm(linha.cycle);
    const candidatos = (porNome.get(nome) || []).filter(plano => {
      const inicio = mes(plano.startMonth) || mes(plano.date);
      if (inicio && quando < inicio || plano.owner !== linha.owner) return false;
      if (sourceId(plano.account) !== FONTE_DESCONHECIDA && sourceId(plano.account) !== sourceId(linha.account)) return false;
      if (periodosPagos.get(plano).has(periodoDaCobranca(plano,quando))) return false;
      // Valor igual ou frequência explícita, junto de nome e titular. Só a
      // categoria, o valor ou um Pix para revisar não identificam um contrato.
      return frequencia === 'mensal' || frequencia === 'anual'
        ? frequencia === norm(plano.cycle)
        : linha.amount === plano.amount;
    });
    if (!candidatos.length) continue;
    const mesmaFonte = candidatos.filter(p => sourceId(p.account) === sourceId(linha.account));
    const porFonte = mesmaFonte.length ? mesmaFonte : candidatos;
    const mesmoValor = porFonte.filter(p => p.amount === linha.amount);
    const finais = mesmoValor.length ? mesmoValor : porFonte;
    const plano = finais[0];
    // Dois contratos idênticos e uma cobrança liquidam uma única previsão.
    // Contratos diferentes exigem vínculo para decidir qual foi cobrado.
    if (finais.some(p => p.cat !== plano.cat || p.amount !== plano.amount ||
      norm(p.cycle) !== norm(plano.cycle) || (recorrenciaAnual(plano) &&
        mes(p.renewalMonth || p.date).slice(5) !== mes(plano.renewalMonth || plano.date).slice(5)))) continue;
    periodosPagos.get(plano).add(periodoDaCobranca(plano,quando));
  }
  return periodosPagos;
}

export function resumoComRecorrentes(db, months, owner='', account='') {
  const competencias = [...new Set(months.map(mes).filter(Boolean))];
  const anos = new Set(competencias.map(mm => mm.slice(0,4)));
  const planos = (db.plans || []).filter(p => Number.isSafeInteger(p.amount) && p.amount > 0 &&
    ['mensal','anual'].includes(norm(p.cycle)) && (!owner || p.owner === owner) && (!account || sourceId(p.account) === sourceId(account)));
  const cobrancas = identificarCobrancas(planos, db.rows || [], anos);
  const porCategoria = new Map();
  function incluir(nome, tipo, registro, competencia, valor, sub, rateioAnual=false) {
    if (!porCategoria.has(nome)) porCategoria.set(nome,{nome,lancado:0,previsto:0,total:0,itens:[]});
    const grupo = porCategoria.get(nome);
    grupo.itens.push({tipo,registro,competencia,valor,sub:sub || '',rateioAnual});
    grupo[tipo] += valor;
  }
  for (const linha of filterRows(db,competencias,owner,account).filter(consumo)) {
    const competencia = mes(linha.date);
    for (const parte of parcelas(linha)) {
      incluir(parte.cat || PEND,'lancado',linha,competencia,parte.amount,parte.sub);
    }
  }
  let conciliados = 0, semMesAnual = 0, temPrevisao = false;
  for (const plano of planos) {
    const pagosNoRecorte = new Set();
    let anualRateado = false;
    for (const mm of competencias) {
      const previsto = previsaoNoMes(plano,mm);
      if (previsto === null) continue;
      temPrevisao = true;
      const periodo = periodoDaCobranca(plano,mm);
      if (cobrancas.get(plano).has(periodo)) {
        pagosNoRecorte.add(periodo);
        continue;
      }
      anualRateado = recorrenciaAnual(plano) && !mes(plano.renewalMonth) && !mes(plano.date);
      incluir(plano.cat || PEND,'previsto',plano,mm,previsto,plano.sub,anualRateado);
    }
    conciliados += pagosNoRecorte.size;
    if (anualRateado) semMesAnual++;
  }
  const grupos = [...porCategoria.values()];
  for (const g of grupos) g.total = g.lancado + g.previsto;
  grupos.sort((a,b) => b.total - a.total || a.nome.localeCompare(b.nome,'pt-BR'));
  const lancado = soma(grupos,g=>g.lancado), previsto = soma(grupos,g=>g.previsto);
  const total = lancado + previsto;
  for (const g of grupos) g.participacao = total === 0 ? null : g.total / total;
  return {lancado,previsto,total,grupos,conciliados,semMesAnual,temPrevisao};
}

const sugestoes = [
  [/chatgpt|claude pro/,'Inteligência artificial','Assistentes','Mensal',true],
  [/openai api|creditos de api/,'Inteligência artificial','API e créditos','Avulsa',false],
  [/netflix/,'Lazer e entretenimento','Streaming','Mensal',true],
  [/supermercado/,'Alimentação','Supermercado','Avulsa',false],
  [/restaurante/,'Alimentação','Restaurante','Avulsa',false]
];

export function sugestao(db, row) {
  const desc = norm(row.desc);
  const rule = (db.rules || []).find(x => x.key === desc && x.owner === row.owner && x.account === row.account);
  if (rule && db.cats?.[rule.cat]) return {cat:rule.cat,sub:rule.sub,cycle:rule.cycle,subscription:rule.subscription};
  const match = sugestoes.find(([regex,cat]) => regex.test(desc) && db.cats?.[cat]);
  if (match && row.kind==='compra')return {cat:match[1],sub:match[2],cycle:match[3],subscription:match[4]};
  if (row.bankType && row.kind === 'compra' && row.bankCategory) {
    const categoria = Object.keys(db.cats || {}).find(cat => norm(cat) === norm(row.bankCategory));
    if (categoria && categoria !== PEND) return {cat:PEND, sub:'', cycle:'Avulsa',
      proposta:{cat:categoria, confianca:'media', motivo:'Categoria informada no extrato do BTG. Confira a finalidade.'}};
  }
  if (row.statementMonth) {
    const proposta = sugerirCategoriaBtg(row);
    if (proposta && (proposta.cat === PEND || Object.hasOwn(db.cats || {}, proposta.cat))) {
      const auto = proposta.confianca === 'alta';
      return {cat:auto ? proposta.cat : PEND,sub:auto ? proposta.sub || '' : '',
        cycle:proposta.cycle || 'Avulsa',subscription:proposta.subscription,proposta};
    }
  }
  return {cat:PEND,sub:'',cycle:'Avulsa'};
}

export function preparar(db, doc, input) {
  const account = conta(doc.account);
  if (!['banco','cartao'].includes(account.type)) throw Error('Selecione uma conta bancária ou um cartão para importar.');
  const counts = new Map();
  const keys = new Set();
  const refs = new Map();
  const matches = new Map();
  const fingerprint = row => JSON.stringify([dataISO(row.date),row.amount,norm(row.desc)]);
  const monthFingerprint = row => JSON.stringify([mes(row.date),row.amount,norm(row.desc)]);
  const naoVinculados = new Set(), naoVinculadosPorMes = new Set();
  const faturasConferidasBtg = new Set();
  const arquivados = db.arquivados || [];
  for (const existing of [...(db.rows || []), ...arquivados]) {
    if (existing.account==='fatura:conferida:btg' && existing.purchaseDate) {
      faturasConferidasBtg.add(fingerprint({...existing,date:existing.purchaseDate}));
    }
    if (sourceId(existing.account) !== account.id) {
      // A origem de muitos lançamentos antigos nunca foi informada. Ofereça
      // conferência, sem impedir que duas compras legítimas sejam importadas.
      if (conta(existing.account).type === 'desconhecido' && existing.owner === account.owner) {
        if (existing.monthOnly) naoVinculadosPorMes.add(monthFingerprint(existing));
        else naoVinculados.add(fingerprint(existing));
      }
      continue;
    }
    if (existing.key) keys.add(existing.key);
    const ref = String(existing.ref ?? '').trim();
    if (ref) {
      if (!refs.has(ref)) refs.set(ref,[]);
      refs.get(ref).push(existing);
    }
    const fp = fingerprint(existing);
    if (!matches.has(fp)) matches.set(fp, new Set());
    matches.get(fp).add(ref);
    if (existing.purchaseDate && dataISO(existing.purchaseDate) !== dataISO(existing.date)) {
      const purchaseFp = fingerprint({...existing,date:existing.purchaseDate});
      if (!matches.has(purchaseFp)) matches.set(purchaseFp,new Set());
      matches.get(purchaseFp).add('');
    }
  }
  return input.map((x,index) => {
    const date = dataISO(x.date);
    if (!date || !Number.isSafeInteger(x.amount) || !String(x.desc ?? '').trim()) {
      throw Error('Confira data, descrição e valor do movimento ' + (index+1) + '.');
    }
    const row = {...x, date, ref:String(x.ref ?? '').trim(), id:uuid(), doc:doc.id, account:account.id, owner:account.owner};
    const fp = fingerprint(row);
    const count = (counts.get(fp) || 0) + 1;
    counts.set(fp,count);
    const priorRefs = refs.get(row.ref) || [];
    // A corrected amount with the same bank identifier needs review.
    const sameRef = row.ref && priorRefs.some(v => dataISO(v.date) === row.date && v.amount === row.amount);
    const key = JSON.stringify(row.ref ? [account.id,'ref',row.ref,row.date,row.amount] : [account.id,'doc',doc.hash,fp,count]);
    // O leitor XLS informa a transação sem os prefixos descritivos de importações anteriores.
    const mesmoArquivado = row.bankType && arquivados.some(anterior =>
      anterior.account === row.account && anterior.date === date && anterior.amount === row.amount &&
      (!row.ref || !anterior.ref || row.ref === anterior.ref) &&
      (norm(anterior.desc) === norm(row.desc) || norm(anterior.desc).endsWith(' ' + norm(row.desc))));
    const dup = Boolean(sameRef || keys.has(key));
    const compraOriginal = row.purchaseDate ? fingerprint({...row,date:row.purchaseDate}) : fp;
    const refsAtFingerprint = matches.get(fp) || matches.get(compraOriginal);
    const similar = !dup && Boolean(mesmoArquivado || (row.statementMonth && faturasConferidasBtg.has(compraOriginal)) || priorRefs.length || naoVinculados.has(fp) || naoVinculados.has(compraOriginal) || naoVinculadosPorMes.has(monthFingerprint(row)) ||
      (refsAtFingerprint && (!row.ref || refsAtFingerprint.has('') || refsAtFingerprint.has(row.ref))));
    keys.add(key);
    // Identical lines without IDs may be separate purchases in this file.
    if (row.ref) {
      if (!refs.has(row.ref)) refs.set(row.ref,[]);
      refs.get(row.ref).push(row);
    }
    return {...row, ...sugestao(db,row), key, dup, similar};
  });
}
