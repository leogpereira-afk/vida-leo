// Leitura privada sob autorização do dono ou do agendador do servidor.
// O RH compartilha tabelas com outras empresas. A projeção salarial busca apenas
// fichas confirmadas da Impresilk, depois de consultar o catálogo vivo de status.
const SOURCE_RH = 'RH Impresilk'
const SOURCE_BANK = 'Gestão Impresilk e cadastro da Central'
const PAGE = 400
const text = value => typeof value === 'string' ? value.trim() : ''
const key = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
const digits = value => text(value).replace(/\D/g,'')
const ids = rows => new Map(rows.map(row => [row.id, row]))
const fields = names => ['id',...names.map(k => k + ':registro->' + k)].join(',')
const names = fields(['nome'])
const HEAD = ['empresa','statusId','dataDesligamento','ehDirecao']

async function pages(query) {
  const rows = []
  for (let start=0; start<100000; start+=PAGE) {
    const {data, error} = await query().order('id').range(start, start+PAGE-1)
    if (error || !Array.isArray(data)) throw new Error('fonte indisponível')
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
  throw new Error('leitura incompleta')
}
function rh(sb, collection, selection) {
  return sb.from('registros').select(selection).eq('colecao',collection).eq('apagado',false)
}
function countsInRH(row, statuses) {
  return !row.dataDesligamento && !row.ehDirecao && statuses.get(row.statusId)?.contaComoAtivo === true
}
export async function lerEquipeEstrategia(sb) {
  const [members, catalog, areas, roles] = await Promise.all([
    pages(() => rh(sb,'colaboradores',fields(HEAD))),
    pages(() => rh(sb,'status',fields(['contaComoAtivo']))),
    pages(() => rh(sb,'areas',names)),
    pages(() => rh(sb,'cargos',names))
  ])
  if (!catalog.length) throw new Error('catálogo de status indisponível')
  const statuses=ids(catalog), sector=ids(areas), role=ids(roles)
  const active=members.filter(row => countsInRH(row,statuses))
  const confirmed=active.filter(row => key(row.empresa)==='impresilk')
  const unassignedCompanyCount=active.filter(row=>!text(row.empresa)).length
  const rows=[]
  const selection=fields([...HEAD,'nome','salario','areaId','cargoId','funcao'])
  for (let i=0; i<confirmed.length; i+=50) {
    const batch=confirmed.slice(i,i+50).map(row=>row.id)
    const {data,error}=await rh(sb,'colaboradores',selection).in('id',batch)
    if (error || !Array.isArray(data) || data.length !== batch.length) throw new Error('alteração durante a leitura')
    for (const row of data) {
      if (!countsInRH(row,statuses) || key(row.empresa)!=='impresilk') throw new Error('alteração durante a leitura')
      const validSalary=typeof row.salario==='number' && Number.isFinite(row.salario) && row.salario>=0
      rows.push({id:row.id, company:'impresilk', person:text(row.nome) || 'Nome não informado', sector:text(sector.get(row.areaId)?.nome), role:text(role.get(row.cargoId)?.nome)||text(row.funcao), salary:validSalary?row.salario:null, status:'ativo'})
    }
  }
  rows.sort((a,b)=>a.person.localeCompare(b.person,'pt-BR') || String(a.id).localeCompare(String(b.id)))
  const missingSalaryCount=rows.filter(row=>row.salary===null).length
  const knownSalaryTotal=rows.reduce((sum,row)=>sum+(row.salary===null?0:Math.round(row.salary*100)),0)/100
  return {status:missingSalaryCount?'partial':'ok', rows, count:rows.length, missingSalaryCount, unassignedCompanyCount, knownSalaryTotal, salaryTotal:missingSalaryCount?null:knownSalaryTotal, source:SOURCE_RH}
}

function linkedBank(row,company,holders,companies) {
  if (row.empresaId && row.empresaId!==company.id) return false
  if (['pf','pessoafisica','pessoal'].includes(key(row.grupo))) return false
  const doc=digits(row.doc), official=digits(company.cnpj)
  if (doc && (doc.length!==14 || (official && doc!==official))) return false
  const holder=key(row.titular)
  const otherHolder=holder && companies.some(e=>e.id!==company.id && [key(e.nome),key(e.razaoSocial)].includes(holder))
  if (otherHolder) return false
  return row.empresaId===company.id || (doc.length===14 && doc===official) || (holder && holders.has(holder))
}
const bankName = row => text(row.banco) || text(row.codigoBanco)
const bankKey = row => key(bankName(row))==='bb' ? 'bancodobrasil' : key(bankName(row))
function sameAccount(a,b) {
  if (a.origemGestao && a.origemGestao===b.id) return true
  const account=key(a.conta), branch=key(a.agencia)
  if (!account || !branch || account!==key(b.conta) || branch!==key(b.agencia)) return false
  return a.codigoBanco && b.codigoBanco ? a.codigoBanco===b.codigoBanco : bankKey(a)===bankKey(b) && Boolean(bankKey(a))
}
export async function lerBancosEstrategia(sb) {
  const [cad,source]=await Promise.all([
    sb.from('leo_estado').select('empresas:dados->empresasPJ,bancos:dados->bancos').eq('id',true).maybeSingle(),
    pages(()=>sb.from('painel_registros').select(fields(['banco','codigoBanco','grupo','titular','doc','agencia','conta'])).eq('colecao','bancos'))
  ])
  if (cad.error || !Array.isArray(cad.data?.empresas)) throw new Error('cadastro indisponível')
  const companies=cad.data.empresas.filter(row=>row && text(row.id))
  const matches=companies.filter(row=>key(row.nome)==='impresilk')
  if (matches.length!==1) throw new Error('vínculo empresarial indisponível')
  const company=matches[0], holders=new Set([key(company.nome),key(company.razaoSocial)].filter(Boolean))
  const eligible = row => row && text(row.id) && linkedBank(row,company,holders,companies)
  const central = cad.data.bancos
  if (central!=null && !Array.isArray(central)) throw new Error('cadastro inválido')
  const local=(central || []).filter(eligible)
  const combined=local.map(row=>({row, id:'central:'+row.id, source:'Central do Léo'}))
  for (const row of source.filter(eligible)) {
    const account=combined.find(entry=>sameAccount(entry.row,row))
    if (account) {
      // Cadastro local pode ter uma correção intencional em um campo.
      const localRow=account.row, corrected=new Set(localRow.camposEditadosCentral||[])
      const filled={...localRow}
      for (const name of ['banco','codigoBanco','agencia','conta']) {
        if (!text(filled[name]) && !corrected.has(name)) filled[name]=row[name]
      }
      account.row=filled; account.source='Central e Gestão Impresilk'
    } else combined.push({row,id:'gestao:'+row.id,source:'Gestão Impresilk'})
  }
  const rows=combined.map(({row,id,source})=>({id,company:'impresilk',bank:bankName(row)||'Banco não informado',branch:text(row.agencia),account:text(row.conta),balance:null,date:null,source}))
  rows.sort((a,b)=>a.bank.localeCompare(b.bank,'pt-BR')||a.id.localeCompare(b.id))
  return {status:'ok',rows,source:SOURCE_BANK}
}
export async function lerFontesEstrategia(sb) {
  const [rh,banks]=await Promise.allSettled([lerEquipeEstrategia(sb),lerBancosEstrategia(sb)])
  return {company:'impresilk',readAt:new Date().toISOString(),
    people:rh.status==='fulfilled'?rh.value:{status:'unavailable',rows:[],count:null,salaryTotal:null,knownSalaryTotal:null,missingSalaryCount:null,unassignedCompanyCount:null,source:SOURCE_RH,reason:'O RH não confirmou a leitura do quadro e dos salários.'},
    banks:banks.status==='fulfilled'?banks.value:{status:'unavailable',rows:[],source:SOURCE_BANK,reason:'O cadastro bancário e seu vínculo com a Impresilk não puderam ser confirmados.'}}
}
