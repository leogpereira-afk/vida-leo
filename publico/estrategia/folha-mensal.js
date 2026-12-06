const fuso = 'America/Sao_Paulo'
const anoMes = new Intl.DateTimeFormat('sv-SE', {timeZone:fuso, year:'numeric', month:'2-digit'})
const mesPorExtenso = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC', month:'long', year:'numeric'})
const moeda = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})
const primeiraCompetencia = '2026-01'
const fonteDaBase = {
  cadastro:'Base cadastral vigente',
  historico:'Histórico salarial do RH',
  referencia_atual:'Referência do cadastro atual',
  indisponivel:'Sem base informada'
}

function mesesDisponiveis(ultimo) {
  const [ano, mes] = ultimo.split('-').map(Number)
  const meses = []
  for (let n=ano*12+mes-1; n>=2026*12; n--) {
    meses.push(Math.floor(n/12)+'-'+String(n%12+1).padStart(2,'0'))
  }
  return meses
}

export function folhaMensal({esc, render, request}) {
  let aberta = false, competencia = '', dados = null, falha = false, consulta = 0
  const dinheiro = valor => Number.isFinite(valor) ? moeda.format(valor) : 'Não informado'
  const mesAtual = () => anoMes.format(new Date())

  async function carregar(mes, foco) {
    const numero = ++consulta
    competencia = mes
    dados = null
    falha = false
    render()
    if (foco) document.getElementById('mes-folha')?.focus({preventScroll:true})
    try {
      const resposta = await request('estrategiaFolhaMensal', {competencia:mes})
      if (numero!==consulta || !aberta) return
      if (resposta?.competencia!==mes || !Array.isArray(resposta.rows) || !resposta.totals) {
        throw new Error('Consulta mensal incompleta')
      }
      dados = resposta
    } catch {
      if (numero!==consulta || !aberta) return
      falha = true
    }
    const devolverFoco = document.activeElement?.id === 'mes-folha'
    render()
    if (devolverFoco) document.getElementById('mes-folha')?.focus({preventScroll:true})
  }

  function fechar() {
    if (!aberta) return
    aberta = false
    consulta++
    dados = null
    falha = false
  }

  function handle(acao) {
    if (acao==='abrir-folha-mensal') {
      aberta = true
      void carregar(mesAtual(),true)
    } else if (acao==='fechar-folha-mensal') {
      fechar()
      render()
      document.getElementById('abrir-folha')?.focus({preventScroll:true})
    } else if (acao==='repetir-folha-mensal' && aberta) {
      void carregar(competencia,true)
    } else return false
    return true
  }

  function trocar(mes) {
    if (aberta && mes!==competencia && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && mes>=primeiraCompetencia && mes<=mesAtual()) {
      void carregar(mes,true)
    }
  }

  function indicador(titulo,valor,legenda) {
    return '<div class="rec-stat"><small>'+titulo+'</small><strong>'+valor+'</strong><span>'+legenda+'</span></div>'
  }

  function resumo() {
    const {totals, rows} = dados
    const faltaBase = totals.missingBase > 0
    const base = faltaBase && totals.missingBase<rows.length ? totals.knownBase : totals.base
    const contemReferencia = rows.some(r=>r.baseSource==='referencia_atual')
    const baseLegenda = contemReferencia ? 'Inclui referências do cadastro atual' : 'Base mensal por pessoa'
    const temAdicional = rows.some(r=>r.additions?.length)
    const valorAdicionais = temAdicional ? dinheiro(totals.additions) : 'Sem lançamento'
    const quantidade = totals.withAdditions ?? 0
    const subAdicionais = temAdicional ? 'Lançamentos em '+quantidade+(quantidade===1?' ficha':' fichas') : 'Sem verba adicional registrada neste mês'
    const cobertura = totals.withRegisteredAllowance+' de '+rows.length+' fichas com valor cadastrado'
    return '<div class="rec-stats folha-stats">'+
      indicador(faltaBase?'Salário-base disponível (parcial)':'Salário-base',dinheiro(base),baseLegenda)+
      indicador('Adicionais lançados no mês',valorAdicionais,subAdicionais)+
      indicador('Adicionais das fichas atuais',totals.withRegisteredAllowance?dinheiro(totals.registeredAllowance):'Não informado',cobertura)+'</div>'
  }

  function rubricas(itens,total) {
    const lista = itens.map(r=>'<li><span>'+esc(r.type)+'</span><strong>'+dinheiro(r.amount)+'</strong></li>').join('')
    const subtotal = itens.length>1
      ? '<li class="folha-subtotal"><span>Subtotal</span><strong>'+dinheiro(total)+'</strong></li>' : ''
    return '<ul class="folha-rubricas">'+lista+subtotal+'</ul>'
  }

  function lancamentos(pessoa,temPagamentos) {
    if (pessoa.transferMonth) {
      return '<small>Transferência de empresa neste mês. Os lançamentos e pagamentos ficaram sem atribuição à Impresilk.</small>'
    }
    const lancados = pessoa.additions || []
    const pagos = pessoa.paidAdditions || []
    let html = lancados.length ? rubricas(lancados,pessoa.additionsTotal) : '<span class="folha-nenhum">Sem lançamento</span>'
    if (pessoa.approval==='aprovada' || pessoa.approval==='aberta') {
      html += '<small>'+(pessoa.approval==='aprovada'?'Folha variável aprovada':'Folha variável em aberto')+'</small>'
    }
    if (temPagamentos) {
      html += '<div class="folha-pagamentos"><small>Pagamentos registrados</small><div class="folha-pago-salario"><span>Salário</span><strong>'+
        (pessoa.hasPaidSalary || Number.isFinite(pessoa.paidSalary)?dinheiro(pessoa.paidSalary):'Sem lançamento')+'</strong></div>'+
        (pagos.length?rubricas(pagos,pessoa.paidAdditionsTotal):'<small>Adicionais sem lançamento</small>')+
        (pessoa.hasPaidDaily?'<div class="folha-pago-salario"><span>Diárias pagas</span><strong>'+dinheiro(pessoa.paidDaily)+'</strong></div>':'')+'</div>'
    }
    return html
  }

  function tabela() {
    if (!dados.rows.length) return '<p class="empty">Nenhum vínculo com a Impresilk foi identificado nesta competência.</p>'
    const totalPessoas = dados.rows.length
    const revisarDatas = dados.rows.filter(p=>p.rosterStatus==='verificar_datas').length
    const confirmados = totalPessoas - revisarDatas
    const quadro = revisarDatas
      ? '<p class="folha-vinculos">'+totalPessoas+(totalPessoas===1?' pessoa':' pessoas')+' · '+confirmados+
        (confirmados===1?' vínculo confirmado':' vínculos confirmados')+'<br>'+revisarDatas+
        (revisarDatas===1?' ficha':' fichas')+' com lançamentos · conferir datas</p>'
      : '<p class="sub">'+totalPessoas+(totalPessoas===1?' vínculo identificado':' vínculos identificados')+
        ' nesta competência. A base é o valor mensal integral, inclusive nos meses de admissão e desligamento. O adicional da ficha é o valor cadastrado hoje.</p>'
    const temSalarioPago = dados.rows.some(p=>p.hasPaidSalary || Number.isFinite(p.paidSalary))
    const temAdicionalPago = dados.rows.some(p=>p.paidAdditions?.length)
    const temDiarias = dados.totals.withPaidDaily > 0
    const temPagos = temSalarioPago || temAdicionalPago || temDiarias
    const linhas = dados.rows.map(p=>{
      const datasPendentes = p.rosterStatus==='verificar_datas'
      const local = [p.role,p.sector,p.rosterStatus==='desligado'?'Vínculo encerrado':null].filter(Boolean).map(esc).join(' · ')
      const infoBase = fonteDaBase[p.baseSource] || fonteDaBase.indisponivel
      const ficha = Number.isFinite(p.registeredAllowance) ? dinheiro(p.registeredAllowance) : '<span class="folha-nenhum">Sem valor cadastrado</span>'
      return '<tr><th scope="row"><strong>'+esc(p.person)+'</strong><small>'+local+'</small>'+
        (datasPendentes?'<small class="folha-datas">Datas do vínculo a conferir no RH</small>':'')+'</th>'+
        '<td data-label="Salário-base">'+(datasPendentes?'<strong>Sem confirmação</strong>':'<strong>'+dinheiro(p.salary)+'</strong><small>'+infoBase+'</small>')+'</td>'+
        '<td data-label="Adicionais do mês">'+lancamentos(p,temPagos)+'</td>'+
        '<td data-label="Adicional da ficha atual">'+ficha+'</td></tr>'
    }).join('')
    return '<section class="panel folha-equipe"><h3>Detalhamento por funcionário</h3>'+quadro+
      (temPagos?'<div class="folha-nota-pagos"><strong>Pagamentos registrados no mês</strong><dl>'+
        '<div><dt>Salários</dt><dd>'+(temSalarioPago?dinheiro(dados.totals.paidSalary):'Sem lançamento')+'</dd></div>'+
        '<div><dt>Adicionais</dt><dd>'+(temAdicionalPago?dinheiro(dados.totals.paidAdditions):'Sem lançamento')+'</dd></div>'+
        (temDiarias?'<div><dt>Diárias pagas</dt><dd>'+dinheiro(dados.totals.paidDaily)+'</dd></div>':'')+'</dl>'+
        '<p>Salários correspondem aos pagamentos classificados como salário no financeiro. Um adicional lançado no RH também pode aparecer aqui quando for pago.</p></div>':
        '<p class="rec-note">Nenhum pagamento de salário, adicional ou diária atribuído à Impresilk nesta competência.</p>')+
      '<table class="folha-tabela" aria-label="Salários e adicionais por funcionário"><thead><tr><th scope="col">Funcionário</th><th scope="col">Salário-base</th>'+
      '<th scope="col">Adicionais do mês</th><th scope="col">Adicional da ficha atual</th>'+
      '</tr></thead><tbody>'+linhas+'</tbody></table></section>'
  }

  function html() {
    const opcoes = mesesDisponiveis(mesAtual()).map(m=>{
      const label = mesPorExtenso.format(new Date(m+'-01T12:00:00Z'))
      return '<option value="'+m+'"'+(m===competencia?' selected':'')+'>'+esc(label)+'</option>'
    }).join('')
    const conteudo = dados ? resumo()+tabela() : (falha
      ? '<div class="panel folha-aviso" role="status"><p>Não foi possível consultar os salários deste mês.</p><button class="btn" type="button" data-cmd="repetir-folha-mensal">Tentar novamente</button></div>'
      : '<div class="panel" role="status">Consultando a folha do mês…</div>')
    return '<section class="rec-page folha-mes" aria-label="Salários da Impresilk">'+
      '<div class="panel folha-cabecalho"><div><button type="button" class="folha-voltar" data-cmd="fechar-folha-mensal"><span aria-hidden="true">←</span> Voltar à equipe</button>'+
      '<h2>Salários da Impresilk</h2><p class="sub">Base mensal e adicionais por funcionário.</p></div>'+
      '<label for="mes-folha">Mês da folha<select id="mes-folha">'+opcoes+'</select></label></div>'+conteudo+'</section>'
  }
  return {
    get aberta() {return aberta}, html, handle, fechar, trocar,
    atualizar() {if(aberta) void carregar(competencia,false)}
  }
}
