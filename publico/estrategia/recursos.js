const money = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'})
const companyIds = ['impresilk', 'fortemais', 'minaslab', 'domo']
const personSeed = [
  ['impresilk', 'Alice Nobre', 'Produção', 'Supervisora de produção', 4800, 'Ativa', 'Organiza capacidade e prazos da equipe.', [3, 120, '2026-12-04']],
  ['impresilk', 'Breno Lira', 'Comercial', 'Consultor comercial', 3300, 'Ativa', 'Acompanha propostas e carteira de clientes.', [2, 80, '2026-12-03']],
  ['impresilk', 'Cora Leite', 'Produção', 'Técnica de acabamento', null, 'Ativa', 'Confere qualidade antes da expedição.'],
  ['impresilk', 'Davi Prado', 'Comercial', 'Assistente comercial', 2600, 'Inativa', 'Cadastro histórico da equipe.'],
  ['fortemais', 'Elisa Paiva', 'Engenharia', 'Coordenadora de obras', 6200, 'Ativa', 'Valida marcos de execução e medições.'],
  ['fortemais', 'Felipe Sena', 'Suprimentos', 'Analista de compras', 3600, 'Ativa', 'Acompanha cotações e entregas de insumos.'],
  ['minaslab', 'Gael Vieira', 'Operações', 'Coordenador operacional', null, 'Ativa', 'Organiza a escala e os indicadores da operação.'],
  ['minaslab', 'Heloísa Melo', 'Operações', 'Analista de qualidade', 3900, 'Ativa', 'Acompanha o registro de não conformidades.'],
  ['domo', 'Iris Duarte', 'Comercial', 'Coordenadora de vendas', 5100, 'Ativa', 'Coordena a agenda de vendas e parceiros.'],
  ['domo', 'Jonas Luz', 'Direção', 'Sócio sem retirada', 0, 'Ativa', 'Representa a direção nos encontros de planejamento.']
]
const commitments = {
  'p-demo-0': {done:['Conduziu três alinhamentos de início de turno.', 'Registrou as prioridades semanais no diário.'], next:['Revisar com a equipe os prazos combinados na sexta-feira.']},
  'p-demo-1': {done:['Registrou o próximo passo das propostas acompanhadas.'], next:['Revisar com a área de produção as entregas prometidas.', 'Trazer um exemplo de devolutiva no próximo encontro.']}
}
const bankSeed = [
  ['impresilk', 'Banco Horizonte', '0101', '1001-1', 83200, '2026-12-04'],
  ['impresilk', 'Cooperativa Vale', '0102', '1002-2', null, ''],
  ['fortemais', 'Cooperativa Vale', '0201', '2001-1', 62800, '2026-12-02'],
  ['minaslab', 'Banco Horizonte', '0301', '3001-1', 0, '2026-12-03'],
  ['domo', 'Banco Vereda', '0401', '4001-1', 27450, '2026-11-24'],
  ['', 'Banco Vereda', '0501', '5001-1', null, ''],
  ['pf', 'Banco Horizonte', '0901', '9001-1', 5200, '2026-12-01']
]
const map = [
  ['empresas','Empresas','Empresas & Estratégia','Cadastro PJ','Módulo de empresas','A ficha da empresa reúne identificação, contatos e sistemas. Na proposta, o identificador da ficha define o escopo dos painéis.'],
  ['bancos','Bancos empresariais','Financeiro','Bancos por empresa','Bancos e ficha de empresa','A conta mantém um cadastro único e ganha vínculo com a empresa. Saldos e extratos na prévia usam exemplos locais.','financeiro'],
  ['contabilidade','Contabilidade','Acervo','Contabilidade da empresa','Área de Gestão e contato na ficha PJ','Concentrar contatos do escritório, competências e documentos contábeis por empresa.'],
  ['seguros-pj','Seguros empresariais','Acervo','Apólices PJ','Área de Seguros','Classificar pelo titular da apólice antes de incluir vigências e responsáveis no acervo da empresa.'],
  ['documentos-pj','Documentos PJ','Acervo','Documentos da empresa','Área de Documentos PF e PJ','Vincular cada documento ao identificador da empresa, com categoria, validade e referência à origem.'],
  ['drive','Drive corporativo','Acervo','Pastas da empresa','Área de Drive','Guardar a referência à pasta corporativa e preservar as permissões da origem.'],
  ['planilhas','Planilhas de gestão','Acervo','Planilhas por empresa','Área de Planilhas','Manter a planilha na origem e organizar o acesso por empresa e finalidade.'],
  ['organograma','Organograma','Pessoas','Estrutura e responsabilidades','Organograma de Empresas','Relacionar cargos, setores e lideranças ao cadastro da empresa.','pessoas'],
  ['lideranca','A Virada','Pessoas','Liderança e evolução','Liderança & Palestras · placar','Relacionar o participante por identificador e resumir frequência, pontuação e evolução. O painel de origem mantém a ficha completa.','pessoas'],
  ['demandas','Demandas','Ações','Demandas da empresa','Módulo de Demandas','Usar o vínculo da demanda com a empresa para apresentar responsável, prazo e andamento.','acoes'],
  ['rh','RH','Pessoas','Quadro, salários e setores','Origem a validar','Validar identificadores, permissões e competência com o RH de cada empresa. Os exemplos de salário da prévia são fictícios.','pessoas','validar'],
  ['diarios','Diários de liderança','Execução','Acompanhamento','Origem a validar','Verificar a referência ao registro e a autorização de leitura antes de exibir acompanhamentos por responsável.','','validar'],
  ['documentos-pf','Documentos PF','Área pessoal','Documentos pessoais','Área de Documentos PF e PJ','Os documentos pessoais pertencem à área individual, com acesso próprio.','','pf'],
  ['bancos-pf','Bancos pessoais','Área pessoal','Bancos PF','Área de Bancos','Contas de titularidade pessoal têm consulta própria. A soma empresarial considera somente contas PJ vinculadas.','','pf'],
  ['seguros-pf','Seguros pessoais','Área pessoal','Apólices pessoais','Área de Seguros','Apólices pessoais e familiares ficam no acervo do titular. A classificação considera quem está segurado.','','pf'],
  ['arquivos-pf','Drive e planilhas pessoais','Área pessoal','Arquivos pessoais','Áreas de Drive e Planilhas','Referências pessoais permanecem na biblioteca individual, separadas dos arquivos de cada empresa.','','pf']
]
const asMoney = value => Number.isFinite(value) ? money.format(value) : 'Sem valor informado'
const fmtDate = iso => iso ? iso.split('-').reverse().join('/') : 'Sem data'
const normalize = text => String(text ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const keyPart = text => normalize(text).replace(/[^a-z0-9]/g, '')
const bankKey = b => [b.bank, b.branch, b.account].map(keyPart).join('|')
const knownTotal = values => values.some(Number.isFinite) ? Math.round(values.reduce((sum,v) => sum + (Number.isFinite(v) ? v : 0),0) * 100) / 100 : null
function readAmount(value) {
  let raw = String(value ?? '').trim().replace(/^R\$\s*/i, '')
  if (!raw) return null
  if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(raw)) raw = raw.replace(/\./g, '')
  if (!/^-?\d+([.,]\d{1,2})?$/.test(raw)) throw Error('Informe o valor com até duas casas decimais.')
  const n = Number(raw.replace(',', '.'))
  if (!Number.isFinite(n) || !Number.isSafeInteger(Math.round(n * 100))) throw Error('Valor fora da faixa aceita.')
  return n
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T12:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value
}
function csvRows(text) {
  const content = text.trim().replace(/^\uFEFF/,'')
  const first = content.split(/\r?\n/,1)[0]
  const sep = first.includes(';') ? ';' : ','
  const rows = []
  let row = [], cell = '', quoted = false
  for (let i = 0; i < content.length; i++) {
    const ch = content[i]
    if (ch === '"') {
      if (quoted && content[i+1] === '"') { cell += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && ch === sep) { row.push(cell.trim()); cell = '' }
    else if (!quoted && ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (quoted) throw Error('Feche as aspas da célula antes de importar.')
  row.push(cell.trim())
  rows.push(row)
  return rows.filter(r => r.some(item => item !== ''))
}

export function recursos(ctx) {
  const {state, esc, name, inScope, go, render, save, modal, close, notify, today, uid} = ctx
  if (!Array.isArray(state.people)) state.people = personSeed.map(([company, person, sector, role, salary, status, responsibility, journey], i) => ({id:'p-demo-'+i, company, person, sector, role, salary, status, responsibility, journey, source:'Retrato fictício de RH · 06/12/2026'}))
  if (!Array.isArray(state.banks)) state.banks = bankSeed.map(([company, bank, branch, account, balance, date], i) => ({id:'b-demo-'+i, company, bank, branch, account, balance, date, source:company ? 'Saldo registrado na prévia' : 'Cadastro PJ da prévia'}))
  let showSalary = false, personnel = 'ativas', sectorFilter = '', mapFilter = 'pj', importPlan = []
  const scopePeople = () => state.people.filter(p => inScope(p))
  const scopeBanks = () => state.banks.filter(b => companyIds.includes(b.company) && inScope(b))
  const selectedCompany = () => companyIds.includes(state.company) ? state.company : ''
  const allowedCompanies = () => selectedCompany() ? [selectedCompany()] : companyIds
  const companyName = id => id === 'pf' ? 'Pessoa física' : id ? name(id) : 'Sem vínculo'
  const cmd = (action, label, id = '', classes = 'btn') => '<button type="button" class="'+classes+'" data-cmd="'+action+'" data-id="'+esc(id)+'">'+label+'</button>'
  const chip = (action,id,label,active) => '<button type="button" class="rec-filter" aria-pressed="'+active+'" data-cmd="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>'
  const options = (values,sel,label = x=>x) => values.map(v=>'<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(label(v))+'</option>').join('')
  const field = (label,html,wide=false) => '<label class="field'+(wide?' rec-wide':'')+'"><span>'+label+'</span>'+html+'</label>'
  const inp = (key,val='',props='') => '<input name="'+key+'" value="'+esc(val??'')+'" '+props+'>'
  const empty = msg => '<p class="empty">'+esc(msg)+'</p>'
  const header = (title,desc='',actions='') => '<div class="section-head rec-head"><div><h3>'+title+'</h3>'+(desc?'<p class="sub">'+desc+'</p>':'')+'</div>'+(actions?'<div class="actions">'+actions+'</div>':'')+'</div>'
  const stat = (label,value,sub) => '<div class="rec-stat"><span>'+esc(label)+'</span><strong>'+esc(String(value))+'</strong><small>'+esc(sub)+'</small></div>'
  const details = (items) => '<dl class="rec-details">'+items.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'
  const datedBalance = b => Number.isFinite(b.balance) ? asMoney(b.balance) : 'Sem saldo informado'
  const scopePerson = id => scopePeople().find(p => p.id===id)
  const findBank = id => scopeBanks().find(b => b.id===id)
  function sectorPeople() {
    const list=scopePeople()
    return sectorFilter && list.some(p=>p.sector===sectorFilter) ? list.filter(p=>p.sector===sectorFilter) : list
  }
  function metrics(people=scopePeople()) {
    const active = people.filter(p=>p.status==='Ativa')
    const banks = scopeBanks()
    return {ativos:active.length, salarios:knownTotal(active.map(p=>p.salary)), saldos:knownTotal(banks.map(b=>b.balance)), contas:banks.length, salariosConhecidos:active.filter(p=>Number.isFinite(p.salary)).length, saldosConhecidos:banks.filter(b=>Number.isFinite(b.balance)).length}
  }
  function sectors(active) {
    if (!active.length) return empty('Nenhum vínculo ativo neste escopo.')
    const groups = [...new Set(active.map(p=>p.sector))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
    const payroll = knownTotal(active.map(p=>p.salary))
    return '<div class="rec-sectors">'+groups.map(sec=>{
      const people = active.filter(p=>p.sector===sec), total = knownTotal(people.map(p=>p.salary)), count = people.filter(p=>Number.isFinite(p.salary)).length
      const amount = showSalary ? (total===null?'Sem valor':asMoney(total)) : 'Restrito'
      const bar=showSalary && total!==null ? '<div class="rec-bar" aria-hidden="true"><i style="width:'+(payroll?100*total/payroll:0)+'%"></i></div>' : ''
      return '<div class="rec-sector"><div><strong>'+esc(sec)+'</strong><small>'+people.length+' '+(people.length===1?'pessoa ativa':'pessoas ativas')+'</small></div>'+bar+'<div class="rec-end"><strong>'+esc(amount)+'</strong><small>'+count+'/'+people.length+' informados</small></div></div>'
    }).join('')+'</div>'
  }
  function companyPayroll(active) {
    if (selectedCompany()) return ''
    return '<section class="panel">'+header('Folha por empresa','Total mensal dos salários-base informados para os vínculos ativos.')+'<div class="rec-list">'+companyIds.map(id=>{
      const list=active.filter(p=>p.company===id), n=list.filter(p=>Number.isFinite(p.salary)).length
      const total=knownTotal(list.map(p=>p.salary))
      return '<div class="rec-item"><span class="rec-copy"><strong>'+esc(companyName(id))+'</strong><small>'+list.length+' vínculos ativos</small></span><span class="rec-end"><strong>'+esc(showSalary?(total===null?'Sem valor':asMoney(total)):'Restrito')+'</strong><small>'+n+'/'+list.length+' salários informados</small></span></div>'
    }).join('')+'</div></section>'
  }
  function composition() {
    const active=sectorPeople().filter(p=>p.status==='Ativa')
    const groups=[...new Set(active.map(p=>p.sector))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
    const known=active.filter(p=>Number.isFinite(p.salary))
    const sections=groups.map(sector=>{
      const team=active.filter(p=>p.sector===sector).sort((a,b)=>a.person.localeCompare(b.person,'pt-BR'))
      const count=team.filter(p=>Number.isFinite(p.salary)).length
      return '<section class="rec-pay-group"><h4>'+esc(sector)+'</h4>'+team.map(p=>'<div class="rec-pay-row"><span>'+esc(p.person)+'<small>'+esc(companyName(p.company))+' · '+esc(p.role)+'</small></span><b>'+esc(asMoney(p.salary))+'</b></div>').join('')+'<div class="rec-pay-total"><span>Subtotal · '+count+'/'+team.length+' informados</span><b>'+esc(asMoney(knownTotal(team.map(p=>p.salary))))+'</b></div></section>'
    }).join('')
    modal('Composição salarial','<p class="rec-note">Consulta privada · '+esc(selectedCompany()?companyName(selectedCompany()):'Grupo inteiro')+' · '+esc(groups.length===1?groups[0]:'Todos os setores')+' · Competência Dez/2026.</p>'+sections+'<div class="rec-pay-total rec-pay-final"><span>Total conhecido · '+known.length+'/'+active.length+' informados</span><strong>'+esc(asMoney(knownTotal(active.map(p=>p.salary))))+'</strong></div>')
  }
  function journeyBlock(people) {
    const list = people.filter(p=>p.status==='Ativa' && p.journey).sort((a,b)=>b.journey[1]-a.journey[1])
    const labels = ['Início','Fundamentos','Aplicação','Prática de liderança']
    return '<section class="panel">'+header('A Virada','Participação e evolução no programa de lideranças.')+
      (list.length?'<div class="rec-list">'+list.map(p=>'<button class="rec-item rec-click" data-cmd="rec-journey" data-id="'+esc(p.id)+'"><span class="rec-avatar">'+esc(p.person.split(' ').map(s=>s[0]).slice(0,2).join(''))+'</span><span class="rec-copy"><strong>'+esc(p.person)+'</strong><small>'+esc(companyName(p.company))+' · '+esc(labels[p.journey[0]]||'Em formação')+'</small></span><span class="rec-end"><strong>'+p.journey[1]+' XP</strong><small>'+(commitments[p.id]?.done.length||0)+' cumpridos · '+(commitments[p.id]?.next.length||0)+' a desenvolver</small></span></button>').join('')+'</div>':empty('Nenhuma participação vinculada neste escopo.'))+'</section>'
  }
  function pessoas() {
    const all=scopePeople(), filtered=sectorPeople(), active=filtered.filter(p=>p.status==='Ativa'), m=metrics(filtered)
    const sectorList=[...new Set(all.map(p=>p.sector))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
    const sector = sectorList.includes(sectorFilter)?sectorFilter:''
    const rows=filtered.filter(p=>personnel==='todas'||p.status===(personnel==='ativas'?'Ativa':'Inativa')).sort((a,b)=>a.person.localeCompare(b.person,'pt-BR'))
    return '<div class="rec-page"><div class="rec-stats">'+stat('Pessoas ativas',m.ativos,sector||sectorList.length+' setores no cadastro')+stat('Salários-base mensais',showSalary?(m.salarios===null?'Sem valor':asMoney(m.salarios)):'Acesso privado','Dez/2026 · '+m.salariosConhecidos+' de '+m.ativos+' valores informados')+stat('A Virada',active.filter(p=>p.journey).length,'participantes ativos')+'</div>'+
      '<section class="panel">'+header('Equipe','Consulta demonstrativa dos vínculos e responsabilidades do RH.')+
      '<div class="rec-controls"><div role="group" aria-label="Situação das pessoas" class="rec-filters">'+[['ativas','Ativas'],['inativas','Inativas'],['todas','Todas']].map(([v,l])=>chip('rec-people-filter',v,l,personnel===v)).join('')+'</div><label class="rec-select-label">Setor <select data-rec-sector><option value="">Todos</option>'+options(sectorList,sector)+'</select></label>'+cmd('rec-sector-apply','Filtrar setor','','btn')+'</div>'+
      (rows.length?'<div class="rec-list">'+rows.map(p=>'<button class="rec-item rec-click" data-cmd="rec-person" data-id="'+esc(p.id)+'"><span class="rec-avatar">'+esc(p.person.split(' ').map(s=>s[0]).slice(0,2).join(''))+'</span><span class="rec-copy"><strong>'+esc(p.person)+'</strong><small>'+esc(p.role)+' · '+esc(p.sector)+'</small></span><span class="rec-end"><strong>'+esc(companyName(p.company))+'</strong><small>'+esc(p.status)+'</small></span></button>').join('')+'</div>':empty('Nenhuma pessoa com esses filtros.'))+'</section>'+
      '<section class="panel">'+header('Folha por setor','Competência Dez/2026 · Soma dos salários-base conhecidos dos vínculos ativos.',cmd('rec-salaries',showSalary?'Ocultar totais':'Ver totais')+cmd('rec-composition','Ver composição salarial','','btn primary'))+sectors(active)+'</section>'+companyPayroll(active)+journeyBlock(filtered)+'</div>'
  }
  function personDetail(p) {
    modal(p.person,details([['Empresa',companyName(p.company)],['Vínculo',p.status],['Setor',p.sector],['Cargo',p.role],['Responsabilidade',p.responsibility||'Sem registro'],['Salário-base · Dez/2026',showSalary?asMoney(p.salary):'Restrito à visão privada'],['Fonte',p.source]])+'<div class="actions">'+cmd('rec-composition','Ver composição salarial')+'</div>')
  }
  function financeiro() {
    const banks=scopeBanks(), m=metrics(), dates=banks.filter(b=>Number.isFinite(b.balance)&&b.date).map(b=>b.date).sort()
    const count=m.saldosConhecidos, missing=m.contas-count
    const sum=m.saldos===null?'Sem valor':asMoney(m.saldos)
    const accountRows=banks.slice().sort((a,b)=>companyName(a.company).localeCompare(companyName(b.company),'pt-BR')||a.bank.localeCompare(b.bank,'pt-BR'))
    return '<div class="rec-page"><div class="rec-stats">'+stat(missing?'Saldo conhecido · parcial':'Últimos saldos conhecidos',sum,count+' de '+m.contas+' contas com saldo')+stat('Contas empresariais',m.contas,'cadastros PJ vinculados')+stat('Referência mais recente',dates.length?fmtDate(dates.at(-1)):'Sem data','datas individuais por conta')+'</div>'+
      '<section class="panel">'+header('Contas bancárias','Consulte o último saldo informado e a data de cada conta.',cmd('rec-bank-link','Vincular existente')+cmd('rec-bank-import','Importar CSV')+cmd('rec-bank-new','Cadastrar conta','','btn primary'))+
      (accountRows.length?'<div class="rec-list">'+accountRows.map(b=>'<button class="rec-item rec-click" data-cmd="rec-bank" data-id="'+esc(b.id)+'"><span class="rec-mark" aria-hidden="true">'+ctx.icon('financeiro')+'</span><span class="rec-copy"><strong>'+esc(b.bank)+'</strong><small>'+esc(companyName(b.company))+' · Ag. '+esc(b.branch)+' · Cc. '+esc(b.account)+'</small></span><span class="rec-end"><strong>'+esc(datedBalance(b))+'</strong><small>'+fmtDate(b.date)+'</small></span></button>').join('')+'</div>':empty('Cadastre, importe ou vincule a primeira conta desta empresa.'))+'</section>'+
      '<section class="panel">'+header('Cobertura por empresa','Soma dos últimos saldos informados, que podem ter datas diferentes.')+
      '<div class="rec-list">'+allowedCompanies().map(id=>{
        const items=banks.filter(b=>b.company===id), n=items.filter(b=>Number.isFinite(b.balance)).length, total=knownTotal(items.map(b=>b.balance))
        return '<div class="rec-item"><span class="rec-copy"><strong>'+esc(companyName(id))+'</strong><small>'+n+' de '+items.length+' contas com saldo</small></span><span class="rec-end"><strong>'+esc(total===null?'Sem saldo informado':asMoney(total))+'</strong><small>'+(items.length===0?'Sem conta vinculada':!n?'Cobertura pendente':n<items.length?'Cobertura parcial':'Cobertura completa')+'</small></span></div>'
      }).join('')+'</div><p class="rec-note">Contas pessoais ficam em Bancos PF. A prévia usa saldos registrados localmente.</p></section></div>'
  }
  const companySelect = () => '<select name="company" required><option value="">Selecionar empresa</option>'+options(allowedCompanies(),selectedCompany(),companyName)+'</select>'
  function bankForm(b) {
    modal(b?'Atualizar saldo':'Cadastrar conta PJ','<div data-rec-form class="form-grid">'+(b?'<p class="rec-note rec-wide">'+esc(b.bank)+' · '+esc(companyName(b.company))+' · Ag. '+esc(b.branch)+' · Cc. '+esc(b.account)+'</p>':
      field('Empresa',companySelect())+field('Instituição',inp('bank','','required maxlength="90"'))+field('Agência',inp('branch','','required maxlength="20"'))+field('Conta com dígito',inp('account','','required maxlength="30"')))+
      field('Saldo (R$)',inp('balance',b?.balance,'inputmode="decimal" '+(b?'required ':'')+'placeholder="Sem saldo informado"'))+
      field('Data de referência',inp('date',b?today:'','type="date" max="'+today+'" '+(b?'required':'')))+
      '<div class="rec-form-foot rec-wide"><small>Para informar saldo zero, digite 0.</small>'+cmd('rec-bank-save',b?'Salvar saldo':'Cadastrar conta',b?.id||'','btn primary')+'</div></div>')
  }
  function bankDetail(b) {
    modal(b.bank,details([['Empresa',companyName(b.company)],['Agência',b.branch],['Conta',b.account],['Último saldo',datedBalance(b)],['Referência',fmtDate(b.date)],['Fonte',b.source]])+'<div class="actions">'+cmd('rec-bank-edit','Atualizar saldo',b.id,'btn primary')+'</div>')
  }
  function linkForm() {
    const pool=state.banks.filter(b=>b.company==='')
    modal('Vincular conta PJ',pool.length?'<div data-rec-form class="form-grid">'+field('Cadastro existente','<select name="bankId">'+options(pool.map(b=>b.id),'',id=>{const b=pool.find(x=>x.id===id);return b.bank+' · '+b.branch+' / '+b.account})+'</select>',true)+field('Empresa de destino',companySelect(),true)+'<div class="rec-form-foot rec-wide">'+cmd('rec-bank-link-save','Confirmar vínculo','','btn primary')+'</div></div>':empty('Todas as contas PJ disponíveis já têm vínculo.'))
  }
  const exampleCsv = () => 'empresa;banco;agencia;conta;saldo;data\n'+(selectedCompany()||'impresilk')+';Banco Modelo;0701;7002-2;1850,00;'+today
  function importForm() {
    importPlan=[]
    modal('Importar contas e saldos','<div data-rec-form class="form-grid"><p class="rec-note rec-wide">Cole os dados ou escolha um arquivo CSV. Confira as alterações antes de aplicar. Use a data no formato AAAA-MM-DD.</p>'+
      field('Arquivo CSV','<input name="file" type="file" accept=".csv,text/csv">',true)+
      field('Dados CSV','<textarea name="csv" rows="5" spellcheck="false" placeholder="'+esc(exampleCsv())+'"></textarea>',true)+
      '<div class="rec-form-foot rec-wide">'+cmd('rec-bank-example','Usar exemplo')+cmd('rec-bank-preview','Conferir importação','','btn primary')+'</div></div>')
  }
  function checkBalance(b,existing) {
    if (b.balance!==null && (!validDate(b.date) || b.date>today)) throw Error('Informe uma data de saldo válida até '+fmtDate(today)+'.')
    if (b.balance===null && b.date) throw Error('Uma data de saldo precisa ter um valor.')
    if (existing?.date && b.balance!==null && b.date<existing.date) throw Error('A referência é anterior ao último saldo.')
  }
  function parseImport(text) {
    if (text.length>300000) throw Error('Importe até 300 KB de cada vez.')
    const [header,...rows]=csvRows(text), fields=['empresa','banco','agencia','conta','saldo','data']
    if (!header||fields.some(k=>!header.map(normalize).includes(k))||new Set(header.map(normalize)).size!==header.length) throw Error('Use o cabeçalho empresa;banco;agencia;conta;saldo;data.')
    if (!rows.length || rows.length>500) throw Error('Inclua entre 1 e 500 linhas de dados.')
    const index=fields.map(k=>header.map(normalize).indexOf(k))
    const seen=new Set()
    return rows.map((row,i)=>{
      const [org,bank,branch,account,rawBalance,date]=index.map(j=>row[j]??'')
      const company=companyIds.find(id=>keyPart(org)===keyPart(id)||keyPart(org)===keyPart(companyName(id)))
      const label=[bank,branch,account].filter(Boolean).join(' · ')||'Linha '+(i+2)
      try {
        if (row.length!==header.length) throw Error('Quantidade de colunas diferente do cabeçalho.')
        if (!company||!allowedCompanies().includes(company)) throw Error('Empresa fora do escopo ou não reconhecida.')
        if (![bank,branch,account].every(v=>keyPart(v))) throw Error('Instituição, agência e conta são obrigatórias.')
        const b={company,bank,branch,account,balance:readAmount(rawBalance),date}
        const key=bankKey(b), existing=state.banks.find(x=>bankKey(x)===key)
        if (seen.has(key)) throw Error('Conta repetida neste arquivo.')
        if (existing?.company&&existing.company!==company) throw Error('Conta já vinculada a outro titular.')
        checkBalance(b,existing)
        seen.add(key)
        const changesBalance=b.balance!==null&&(b.balance!==existing?.balance||b.date!==existing?.date)
        if (existing?.company&&!changesBalance) return {label,status:'Sem alteração'}
        return {label,status:existing?(existing.company?'Atualizar saldo':'Vincular conta'):'Cadastrar',b,changesBalance,existing:existing?.id}
      } catch(error) { return {label,status:'Ignorar',reason:error.message} }
    })
  }
  function renderPlan() {
    const n=importPlan.filter(p=>p.b).length
    modal('Conferir importação','<p class="rec-note">'+n+' de '+importPlan.length+' linhas com alteração. Somente as linhas válidas serão aplicadas.</p><div class="rec-import-list">'+importPlan.map(p=>'<div class="rec-import-line"><div><strong>'+esc(p.label)+'</strong><small>'+esc(p.reason||(p.b?companyName(p.b.company)+' · '+datedBalance(p.b)+(p.b.date?' · '+fmtDate(p.b.date):''):''))+'</small></div><b>'+esc(p.status)+'</b></div>').join('')+'</div><div class="actions">'+cmd('rec-bank-import','Voltar')+(n?cmd('rec-bank-apply','Aplicar '+n+(n===1?' alteração':' alterações'),'','btn primary'):'')+'</div>')
  }
  function acervo() {
    const selected=map.filter(m=>mapFilter==='todas'||(mapFilter==='pf'?m[7]==='pf':mapFilter==='validar'?m[7]==='validar':m[7]!=='pf'))
    return '<div class="rec-page"><section class="panel">'+header('Mapa da Gestão','Veja a origem de cada área e o destino proposto na reorganização.')+
      '<div class="rec-controls"><div class="rec-filters" role="group" aria-label="Filtrar origem">'+[['pj','Empresarial'],['pf','Pessoal'],['validar','A validar'],['todas','Todas']].map(([v,l])=>chip('rec-map-filter',v,l,mapFilter===v)).join('')+'</div></div>'+
      '<div class="rec-map">'+selected.map(m=>'<button type="button" class="rec-map-item" data-cmd="rec-source" data-id="'+esc(m[0])+'"><span class="rec-map-tag '+(m[7]==='validar'?'rec-pending':'')+'">'+(m[7]==='validar'?'Origem a validar':'Origem identificada')+'</span><strong>'+esc(m[1])+'</strong><small>Destino proposto</small><span>'+esc(m[2])+' › '+esc(m[3])+'</span></button>').join('')+'</div></section></div>'
  }
  function sourceDetail(m) {
    modal(m[1],details([['Origem',m[4]],['Situação da origem',m[7]==='validar'?'Integração e autorização a validar':'Módulo identificado na Central'],['Destino proposto',m[2]+' › '+m[3]],['Escopo',m[7]==='pf'?'Pessoal':selectedCompany()?companyName(selectedCompany()):'Empresarial']])+'<p class="rec-note">'+esc(m[5])+'</p>'+(m[6]?'<div class="actions">'+cmd('rec-open-tab','Abrir '+esc(m[2])+' na prévia',m[6])+'</div>':''))
  }
  function formValues(el) {
    const form=el?.closest('[data-rec-form]')
    if (!form) return null
    const values={}
    for (const input of form.querySelectorAll('[name]')) {
      if (!input.reportValidity()) return null
      values[input.name]=input.value.trim()
    }
    return values
  }
  function done(message) { save(); close(); render(); notify(message) }
  function error(message) { notify(String(message)) }
  async function previewImport(el) {
    try {
      const form=el.closest('[data-rec-form]'), file=form.querySelector('[name="file"]').files[0]
      if (file?.size>300000) throw Error('Importe até 300 KB de cada vez.')
      const text=file?await file.text():form.querySelector('[name="csv"]').value
      if (!form.isConnected) return
      importPlan=parseImport(text)
      renderPlan()
    } catch(err) { error(err.message) }
  }
  function handle(action,id,el) {
    if (typeof action!=='string'||!action.startsWith('rec-')) return false
    try {
      switch(action) {
        case 'rec-person': {const p=scopePerson(id); if(p)personDetail(p);break}
        case 'rec-composition': composition();break
        case 'rec-people-filter': personnel=id;render();break
        case 'rec-sector-apply': sectorFilter=el.closest('.rec-controls').querySelector('[data-rec-sector]').value;render();break
        case 'rec-salaries': showSalary=!showSalary;render();break
        case 'rec-journey': {
          const p=scopePerson(id)
          const c=commitments[p?.id]||{done:[],next:[]}
          const records=(title,list)=>'<section class="rec-commitments"><h4>'+title+'</h4>'+(list.length?'<ul>'+list.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':empty('Nenhum combinado registrado.'))+'</section>'
          if (p?.journey) modal('A Virada · '+p.person,details([['Empresa',companyName(p.company)],['Participante',p.person],['Etapas concluídas',String(p.journey[0])],['Pontuação',p.journey[1]+' XP'],['Última atividade',fmtDate(p.journey[2])],['Origem','Placar demonstrativo de Liderança & Palestras']])+records('Combinados cumpridos',c.done)+records('A desenvolver',c.next))
          break
        }
        case 'rec-bank-new': bankForm();break
        case 'rec-bank': {const b=findBank(id);if(b)bankDetail(b);break}
        case 'rec-bank-edit': {const b=findBank(id);if(b)bankForm(b);break}
        case 'rec-bank-save': {
          const data=formValues(el);if(!data)break
          const exist=id?findBank(id):null
          if(id&&!exist)throw Error('Conta fora do escopo selecionado.')
          const change={balance:readAmount(data.balance),date:data.date,source:'Registro manual da prévia'}
          checkBalance(change,exist)
          if(exist)Object.assign(exist,change)
          else {
            if(!allowedCompanies().includes(data.company)||![data.bank,data.branch,data.account].every(v=>keyPart(v)))throw Error('Preencha empresa, instituição, agência e conta.')
            if(state.banks.some(b=>bankKey(b)===bankKey(data)))throw Error('Essa conta já está cadastrada. Consulte a conta ou vincule o cadastro existente.')
            state.banks.push({id:uid(),...data,...change})
          }
          done('Conta salva.');break
        }
        case 'rec-bank-link': linkForm();break
        case 'rec-bank-link-save': {
          const data=formValues(el);if(!data)break
          const b=state.banks.find(x=>x.id===data.bankId&&x.company==='')
          if(!b||!allowedCompanies().includes(data.company))throw Error('Escolha uma conta PJ disponível e uma empresa do escopo.')
          b.company=data.company
          done('Conta vinculada à empresa.');break
        }
        case 'rec-bank-import': importForm();break
        case 'rec-bank-example': {
          const f=el.closest('[data-rec-form]')
          f.querySelector('[name="file"]').value=''
          f.querySelector('[name="csv"]').value=exampleCsv();break
        }
        case 'rec-bank-preview': previewImport(el);break
        case 'rec-bank-apply': {
          const changes=importPlan.filter(p=>p.b)
          if(!changes.length)break
          if(changes.some(p=>!allowedCompanies().includes(p.b.company)))throw Error('O escopo mudou. Confira a importação novamente.')
          for(const p of changes) {
            const existing=state.banks.find(b=>bankKey(b)===bankKey(p.b))
            if(existing && existing.id!==p.existing)throw Error('Cadastro alterado. Confira a importação novamente.')
            if(existing && existing.company && existing.company!==p.b.company)throw Error('Titular alterado. Confira a importação novamente.')
            checkBalance(p.b,existing)
          }
          for(const p of changes) {
            const b=state.banks.find(x=>x.id===p.existing)
            if(b) {
              b.company=p.b.company
              if(p.changesBalance) Object.assign(b,{balance:p.b.balance,date:p.b.date,source:'Importação CSV da prévia'})
            } else state.banks.push({id:uid(),...p.b,source:'Importação CSV da prévia'})
          }
          importPlan=[];done('Importação aplicada.');break
        }
        case 'rec-map-filter': mapFilter=id;render();break
        case 'rec-source': {const m=map.find(v=>v[0]===id);if(m)sourceDetail(m);break}
        case 'rec-open-tab': close();go(id);break
        default: return false
      }
    } catch(err) { error(err.message) }
    return true
  }
  return {pessoas,financeiro,acervo,handle,metrics}
}
