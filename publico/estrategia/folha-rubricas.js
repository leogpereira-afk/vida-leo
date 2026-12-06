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
    p.rosterStatus==='pagamento_apos_saida' ? 'Título após o desligamento' : ''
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
  if(aposSaida) avisos.push(aposSaida+(aposSaida===1?' pessoa com título':' pessoas com títulos')+' após o desligamento')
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

export function totalDaFolha(dados, esc) {
  const {rows, totals} = dados
  if (!Array.isArray(totals.paidRubrics) || rows.some(p=>!Array.isArray(p.pendingPayments) || !Array.isArray(p.paidRubrics))) {
    return '<p class="panel">Detalhamento incompleto. Atualize a consulta da folha.</p>'
  }
  const pagos = rows.flatMap(p=>p.paidRubrics)
  const pendentes = rows.flatMap(p=>p.pendingPayments)
  const resumo = indicador('Total pago',valorGrupo(pagos),'Pagamentos e encargos vinculados à equipe')+
    indicador('Pendente',valorGrupo(pendentes),'Títulos individuais em aberto')+
    indicador('Pago + pendente',valorGrupo([...pagos,...pendentes]),'Total dos títulos identificados no mês')
  const composicao = totals.paidRubrics.map(r=>
    '<li><span>'+esc(r.type)+'</span><strong>'+dinheiro(r.amount)+'</strong></li>').join('')
  const adicionais = rows.flatMap(p=>p.additions || [])
  const baseMaisAdicionais = Number.isFinite(totals.base) ? valorGrupo([{amount:totals.base},...adicionais]) : 'Base incompleta'
  const porPessoa = rows.map(p=>[pessoaLinha(p,esc),valorGrupo(p.paidRubrics.filter(r=>r.group!=='encargo')),
    valorGrupo(p.paidRubrics.filter(r=>r.group==='encargo')),valorGrupo(p.paidRubrics),valorGrupo(p.pendingPayments)])
  const prov = totals.provisions
  const estimativa = prov ? valorGrupo([prov.fgts,prov.ferias,prov.decimoTerceiro].map(amount=>({amount}))) : 'Sem base'
  return painel(resumo,'Totais por funcionário','Em cada linha, as verbas e os encargos formam o total pago. Salário-base, viagens cadastradas e provisões são referências e ficam fora da soma dos títulos.',
    rows,['Funcionário','Verbas pagas','Encargos pagos','Total pago','Pendente'],porPessoa,
      '<details class="verba-tipo"><summary><strong>Composição do total pago</strong></summary>'+
      (composicao?'<ul class="folha-rubricas">'+composicao+'</ul>':'<p class="rec-note">Sem pagamentos registrados.</p>')+
      '</details><dl class="folha-nota-pagos"><dt>Salário-base + adicionais lançados</dt><dd>'+baseMaisAdicionais+
      '</dd><dt>Provisões estimadas de FGTS, férias com um terço e 13º</dt><dd>'+estimativa+'</dd></dl>')
}

function provisoes(valores,esc) {
  if (!valores) return '<span class="folha-nenhum">Sem base de cálculo</span>'
  return rubricas([
    {type:'FGTS',amount:valores.fgts},
    {type:'13º salário',amount:valores.decimoTerceiro},
    {type:'Férias + ⅓',amount:valores.ferias}
  ],undefined,esc)
}

function quadroFerias(dados, esc) {
  const {rows, totals} = dados
  const quitadas = r => (r.paidRubrics || []).filter(v=>v.type==='Férias')
  const pendentes = r => (r.pendingPayments || []).filter(v=>v.type==='Férias')
  const data = d => d.split('-').reverse().join('/')
  const resumo = indicador('Férias pagas',valorGrupo(rows.flatMap(quitadas)),'Pagamentos do mês no RH')+
    indicador('Férias pendentes',valorGrupo(rows.flatMap(pendentes)),'Títulos em aberto')+
    indicador('Provisão de férias + ⅓',totals.provisions?dinheiro(totals.provisions.ferias):'Sem base','Estimativa do mês')
  const linhas = rows.map(p => {
    const descansos = (p.vacations || []).map(v => '<div><strong>'+esc(data(v.start))+'</strong> · '+esc(v.status || 'Sem status')+
      '<small>'+(v.back?'Retorno em '+esc(data(v.back))+' · '+v.daysInMonth+' dia(s) neste mês':'Retorno a conferir no RH')+
      (v.soldDays>0?' · '+v.soldDays+' dia(s) vendidos neste período':'')+'</small></div>').join('')
    return [pessoaLinha(p,esc),descansos || 'Sem período datado',valorGrupo(quitadas(p)),valorGrupo(pendentes(p)),
      p.provisions?dinheiro(p.provisions.ferias):'Sem base']
  })
  return painel(resumo,'Férias por funcionário','O descanso aparece nos meses em que ocorre. O pagamento segue a competência do título. O dia de retorno já é dia de trabalho.',
    rows,['Funcionário','Período de férias','Pago','Pendente','Provisão com ⅓'],linhas)
}

function quadroEncargos(dados, esc) {
  const {rows,totals} = dados
  const encargos = (totals.paidRubrics || []).filter(r=>r.group==='encargo')
  const provisao = totals.provisions
  const resumo = indicador('FGTS registrado',valorGrupo(encargos.filter(r=>r.type==='FGTS')),'Títulos individuais no RH')+
    indicador('INSS registrado',valorGrupo(encargos.filter(r=>r.type==='INSS')),'Títulos individuais no RH')+
    indicador('FGTS estimado',provisao?dinheiro(provisao.fgts):'Sem base','Provisão do RH no mês')+
    indicador('Base das provisões',provisao?dinheiro(provisao.base):'Sem base','Salários e adiantamentos registrados')+
    indicador('Provisões estimadas',provisao?valorGrupo([{amount:provisao.fgts},{amount:provisao.decimoTerceiro},{amount:provisao.ferias}]):'Sem base','FGTS, 13º e férias')
  const linhas = rows.map(p=>{
    const encargosPessoa = (p.paidRubrics || []).filter(r=>r.group==='encargo')
    const pago = p.transferMonth ? 'Sem atribuição' : encargosPessoa.length ? rubricas(encargosPessoa,undefined,esc) : 'Sem lançamento'
    const base = p.provisions ? dinheiro(p.provisions.base) : 'Sem base de cálculo'
    return [pessoaLinha(p,esc),pago,base,provisoes(p.provisions,esc)]
  })
  return painel(resumo,'Impostos e encargos por funcionário',
    'FGTS e INSS registrados nesta consulta são encargos da empresa. Para mostrar descontos de INSS e IRRF por pessoa, é preciso que o holerite informe as retenções. O consolidado do plano aparece abaixo da lista. <a href="https://leogpereira-afk.github.io/impresilkrh/custos" target="_blank" rel="noopener noreferrer">Consultar custos no RH ↗</a>',
    rows,['Funcionário','Encargos registrados','Base das provisões','Provisões estimadas'],linhas)
}

function painel(resumo,titulo,nota,rows,colunas,linhas,antesDaTabela='') {
  const cabecalho = colunas.map(t=>'<th scope="col">'+t+'</th>').join('')
  const corpo = linhas.map(([pessoa,...valores])=>'<tr>'+pessoa+valores.map((v,i)=>'<td data-label="'+colunas[i+1]+'"><div>'+v+'</div></td>').join('')+'</tr>').join('')
  return '<div class="rec-stats folha-stats">'+resumo+'</div><section class="panel folha-equipe"><h3>'+titulo+'</h3>'+quadroPessoas(rows)+
    '<p class="rec-note">'+nota+'</p>'+antesDaTabela+'<table class="folha-tabela folha-tabela-verbas" aria-label="'+titulo+'"><thead><tr>'+
    cabecalho+'</tr></thead><tbody>'+corpo+'</tbody></table></section>'
}

export function consultaRubricas(vista,dados,esc) {
  if (!dados.rows.length) return '<p class="empty">Nenhum vínculo com a Impresilk foi identificado nesta competência.</p>'
  if (!Array.isArray(dados.totals.paidRubrics)) {
    return '<p class="panel">O detalhamento de rubricas desta competência está indisponível.</p>'
  }
  if (vista==='ferias') return quadroFerias(dados,esc)
  return vista==='horas' ? quadroHoras(dados,esc) : quadroEncargos(dados,esc)
}
