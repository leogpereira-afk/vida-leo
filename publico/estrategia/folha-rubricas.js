const moeda = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})
export const dinheiro = valor => Number.isFinite(valor) ? moeda.format(valor) : 'Não informado'

const grupos = {
  remuneracao:'Remuneração',
  adicional:'Adicionais',
  beneficio:'Benefícios',
  outro:'Outros pagamentos'
}

export function indicador(titulo, valor, legenda) {
  return '<div class="rec-stat"><small>'+titulo+'</small><strong>'+valor+'</strong><span>'+legenda+'</span></div>'
}

function duracao(minutos) {
  if (!Number.isSafeInteger(minutos) || minutos < 0) return 'Sem apuração'
  const horas = Math.floor(minutos / 60)
  return horas+'h '+String(minutos % 60).padStart(2,'0')+'min'
}

export function rubricas(itens, total, esc) {
  const lista = itens.map(r=>'<li><span>'+esc(r.type)+'</span><strong>'+dinheiro(r.amount)+'</strong></li>').join('')
  const subtotal = itens.length>1 && total!==undefined
    ? '<li class="folha-subtotal"><span>Subtotal</span><strong>'+dinheiro(total)+'</strong></li>' : ''
  return '<ul class="folha-rubricas">'+lista+subtotal+'</ul>'
}

export function pessoaLinha(p, esc) {
  const local = [p.role,p.sector,p.rosterStatus==='desligado'?'Vínculo encerrado':null].filter(Boolean).map(esc).join(' · ')
  const aviso = p.rosterStatus==='verificar_datas' ? 'Datas do vínculo a conferir no RH' :
    p.rosterStatus==='pagamento_apos_saida' ? 'Pagamento após o desligamento' : ''
  return '<th scope="row"><strong>'+esc(p.person)+'</strong><small>'+local+'</small>'+
    (aviso?'<small class="folha-datas">'+aviso+'</small>':'')+'</th>'
}

export function quadroPessoas(rows) {
  const total = rows.length
  const pendentes = rows.filter(p=>p.rosterStatus==='verificar_datas').length
  const aposSaida = rows.filter(p=>p.rosterStatus==='pagamento_apos_saida').length
  const confirmados = total-pendentes-aposSaida
  if (!pendentes && !aposSaida) {
    return '<p class="sub">'+total+(total===1?' vínculo identificado':' vínculos identificados')+' nesta competência.</p>'
  }
  const avisos = []
  if(pendentes) avisos.push(pendentes+(pendentes===1?' ficha':' fichas')+' com lançamentos · conferir datas')
  if(aposSaida) avisos.push(aposSaida+(aposSaida===1?' pessoa com pagamento':' pessoas com pagamentos')+' após o desligamento')
  return '<p class="folha-vinculos">'+total+(total===1?' pessoa':' pessoas')+' · '+confirmados+
    (confirmados===1?' vínculo confirmado':' vínculos confirmados')+'<br>'+avisos.join(' · ')+'</p>'
}

export function resumoPagamentos(itens) {
  const totais = Object.entries(grupos).map(([grupo,titulo])=>{
    const grupoPago = itens.filter(r=>r.group===grupo)
    return grupoPago.length ? '<div><dt>'+titulo+'</dt><dd>'+valorGrupo(grupoPago)+'</dd></div>' : ''
  }).join('')
  return totais ? '<div class="folha-nota-pagos"><strong>Pagamentos registrados no mês</strong><dl>'+totais+
    '</dl><p>Uma verba lançada na folha pode aparecer também entre os pagamentos quando for quitada.</p></div>' :
    '<p class="rec-note">Sem pagamentos registrados nas categorias de remuneração, adicionais, benefícios e outros pagamentos deste mês.</p>'
}

export function pagamentosPorGrupo(p, esc) {
  const gruposPresentes = Object.entries(grupos).map(([grupo, titulo])=>{
    const itens = p.paidRubrics.filter(r=>r.group===grupo)
    return itens.length ? '<div><small>'+titulo+'</small>'+rubricas(itens,undefined,esc)+'</div>' : ''
  }).join('')
  return gruposPresentes ? '<div class="folha-pagamentos"><small>Pagamentos registrados</small>'+gruposPresentes+'</div>' :
    '<small>Sem pagamento registrado</small>'
}

function valorHE(itens) {
  const item = itens?.find(r=>r.type?.toLocaleLowerCase('pt-BR')==='horas extras')
  return item ? dinheiro(item.amount) : 'Sem lançamento'
}

function quadroHoras(dados, esc) {
  const {rows, totals} = dados
  const cobertura = (totals.withOvertimeMinutes ?? 0)+' de '+rows.length+' pessoas com apuração'
  const totalLancado = totalDaRubrica(rows,'additions','horas extras')
  const totalPago = valorHE(totals.paidRubrics)
  const resumo = indicador('Horas extras no ponto',duracao(totals.overtimeMinutes),cobertura)+
    indicador('Horas extras lançadas',totalLancado,'Folha variável do RH')+
    indicador('Horas extras pagas',totalPago,'Pagamentos da competência')
  const linhas = rows.map(p=>{
    const ponto = p.transferMonth ? 'Sem atribuição' : p.overtimeStatus==='conferir' ? 'Conferir no RH' : duracao(p.overtimeMinutes)
    const lancado = p.transferMonth ? 'Sem atribuição' : valorHE(p.additions)
    const pago = p.transferMonth ? 'Sem atribuição' : valorHE(p.paidRubrics)
    return [pessoaLinha(p,esc),'<strong>'+ponto+'</strong>',lancado,pago]
  })
  return painel(resumo,'Horas extras por funcionário',
    'O tempo vem dos espelhos de ponto disponíveis. Compare com o valor lançado na folha variável e o pagamento registrado para o mês.',
    rows,['Funcionário','Tempo no ponto','Valor lançado','Valor pago'],linhas)
}

function totalDaRubrica(rows, campo, tipo) {
  const itens = rows.flatMap(p=>(p[campo] || []).filter(r=>r.type?.toLocaleLowerCase('pt-BR')===tipo))
  return valorGrupo(itens)
}

function valorGrupo(itens) {
  if (!itens.length) return 'Sem lançamento'
  if (itens.some(r=>!Number.isFinite(r.amount))) return 'Não informado'
  return dinheiro(itens.reduce((s,r)=>s+Math.round(r.amount*100),0)/100)
}

function provisoes(valores,esc) {
  if (!valores) return '<span class="folha-nenhum">Sem base de cálculo</span>'
  return rubricas([
    {type:'FGTS',amount:valores.fgts},
    {type:'13º salário',amount:valores.decimoTerceiro},
    {type:'Férias + ⅓',amount:valores.ferias}
  ],undefined,esc)
}

function quadroEncargos(dados, esc) {
  const {rows,totals} = dados
  const encargos = (totals.paidRubrics || []).filter(r=>r.group==='encargo')
  const provisao = totals.provisions
  const resumo = indicador('Encargos registrados',valorGrupo(encargos),'Valores vinculados a pessoas pelo RH')+
    indicador('Base das provisões',provisao?dinheiro(provisao.base):'Sem base','Salários e adiantamentos registrados')+
    indicador('Provisões estimadas',provisao?valorGrupo([{amount:provisao.fgts},{amount:provisao.decimoTerceiro},{amount:provisao.ferias}]):'Sem base','FGTS, 13º e férias')
  const linhas = rows.map(p=>{
    const encargosPessoa = (p.paidRubrics || []).filter(r=>r.group==='encargo')
    const pago = p.transferMonth ? 'Sem atribuição' : encargosPessoa.length ? rubricas(encargosPessoa,undefined,esc) : 'Sem lançamento'
    const base = p.provisions ? dinheiro(p.provisions.base) : 'Sem base de cálculo'
    return [pessoaLinha(p,esc),pago,base,provisoes(p.provisions,esc)]
  })
  return painel(resumo,'Impostos e encargos por funcionário',
    'FGTS e INSS registrados nesta consulta são encargos da empresa. Para mostrar descontos de INSS e IRRF por pessoa, é preciso que o holerite informe as retenções. As guias sem empresa identificada ficam no plano de contas do RH. <a href="https://leogpereira-afk.github.io/impresilkrh/custos" target="_blank" rel="noopener noreferrer">Consultar custos no RH ↗</a>',
    rows,['Funcionário','Encargos registrados','Base das provisões','Provisões estimadas'],linhas)
}

function painel(resumo,titulo,nota,rows,colunas,linhas) {
  const cabecalho = colunas.map(t=>'<th scope="col">'+t+'</th>').join('')
  const corpo = linhas.map(([pessoa,...valores])=>'<tr>'+pessoa+valores.map((v,i)=>'<td data-label="'+colunas[i+1]+'"><div>'+v+'</div></td>').join('')+'</tr>').join('')
  return '<div class="rec-stats folha-stats">'+resumo+'</div><section class="panel folha-equipe"><h3>'+titulo+'</h3>'+quadroPessoas(rows)+
    '<p class="rec-note">'+nota+'</p><table class="folha-tabela folha-tabela-verbas" aria-label="'+titulo+'"><thead><tr>'+
    cabecalho+'</tr></thead><tbody>'+corpo+'</tbody></table></section>'
}

export function consultaRubricas(vista,dados,esc) {
  if (!dados.rows.length) return '<p class="empty">Nenhum vínculo com a Impresilk foi identificado nesta competência.</p>'
  if (!Array.isArray(dados.totals.paidRubrics)) {
    return '<p class="panel">O detalhamento de rubricas desta competência está indisponível.</p>'
  }
  return vista==='horas' ? quadroHoras(dados,esc) : quadroEncargos(dados,esc)
}
