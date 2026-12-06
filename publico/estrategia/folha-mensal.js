import { viagensDaFolha, custosContabeis, planoDeContas, verbasPorTipo } from './verbas-por-tipo.js?v=totalFolha1'
import { totalDaFolha, consultaRubricas, dinheiro, indicador, pagamentosPorGrupo, pessoaLinha, quadroPessoas, resumoPagamentos, rubricas } from './folha-rubricas.js?v=totalFolha1'

const vistas = {total:'Total da folha',salarios:'Salários e pagamentos',verbas:'Empreitas e outras verbas',viagens:'Diárias e viagens',ferias:'Férias',plano:'Plano de contas',horas:'Horas extras',encargos:'Impostos e encargos'}
const fuso = 'America/Sao_Paulo'
const anoMes = new Intl.DateTimeFormat('sv-SE', {timeZone:fuso, year:'numeric', month:'2-digit'})
const mesPorExtenso = new Intl.DateTimeFormat('pt-BR', {timeZone:'UTC', month:'long', year:'numeric'})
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
  let vista = 'salarios'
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
      vista = 'salarios'
      void carregar(mesAtual(),true)
    } else if (aberta && acao.startsWith('folha-vista-') && Object.hasOwn(vistas,acao.slice(12))) {
      vista = acao.slice(12)
      render()
      document.getElementById('folha-vista-'+vista)?.focus({preventScroll:true})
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

  function lancamentos(pessoa,temPagamentos) {
    if (pessoa.transferMonth) {
      return '<small>Transferência de empresa neste mês. Os lançamentos e pagamentos ficaram sem atribuição à Impresilk.</small>'
    }
    const lancados = pessoa.additions || []
    const pagos = pessoa.paidAdditions || []
    let html = lancados.length ? rubricas(lancados,pessoa.additionsTotal,esc) : '<span class="folha-nenhum">Sem lançamento</span>'
    if (pessoa.approval==='aprovada' || pessoa.approval==='aberta') {
      html += '<small>'+(pessoa.approval==='aprovada'?'Folha variável aprovada':'Folha variável em aberto')+'</small>'
    }
    if (Array.isArray(pessoa.paidRubrics)) return temPagamentos ? html+pagamentosPorGrupo(pessoa,esc) : html
    if (temPagamentos) {
      html += '<div class="folha-pagamentos"><small>Pagamentos registrados</small><div class="folha-pago-salario"><span>Salário</span><strong>'+
        (pessoa.hasPaidSalary || Number.isFinite(pessoa.paidSalary)?dinheiro(pessoa.paidSalary):'Sem lançamento')+'</strong></div>'+
        (pagos.length?rubricas(pagos,pessoa.paidAdditionsTotal,esc):'<small>Adicionais sem lançamento</small>')+
        (pessoa.hasPaidDaily?'<div class="folha-pago-salario"><span>Diárias pagas</span><strong>'+dinheiro(pessoa.paidDaily)+'</strong></div>':'')+'</div>'
    }
    return html
  }

  function tabela() {
    if (!dados.rows.length) return '<p class="empty">Nenhum vínculo com a Impresilk foi identificado nesta competência.</p>'
    const quadro = quadroPessoas(dados.rows)
    const temSalarioPago = dados.rows.some(p=>p.hasPaidSalary || Number.isFinite(p.paidSalary))
    const temAdicionalPago = dados.rows.some(p=>p.paidAdditions?.length)
    const temDiarias = dados.totals.withPaidDaily > 0
    const rubricasPagas = dados.totals.paidRubrics
    const temPagos = Array.isArray(rubricasPagas) ? rubricasPagas.some(r=>r.group!=='encargo') : temSalarioPago || temAdicionalPago || temDiarias
    const linhas = dados.rows.map(p=>{
      const datasPendentes = p.rosterStatus==='verificar_datas'
      const infoBase = fonteDaBase[p.baseSource] || fonteDaBase.indisponivel
      const ficha = Number.isFinite(p.registeredAllowance) ? dinheiro(p.registeredAllowance) : '<span class="folha-nenhum">Sem valor cadastrado</span>'
      return '<tr>'+pessoaLinha(p,esc)+
        '<td data-label="Salário-base">'+(datasPendentes?'<strong>Sem confirmação</strong>':p.rosterStatus==='pagamento_apos_saida'?'Vínculo encerrado':'<strong>'+dinheiro(p.salary)+'</strong><small>'+infoBase+'</small>')+'</td>'+
        '<td data-label="Verbas do mês">'+lancamentos(p,temPagos)+'</td>'+
        '<td data-label="Adicional da ficha atual">'+ficha+'</td></tr>'
    }).join('')
    return '<section class="panel folha-equipe"><h3>Detalhamento por funcionário</h3>'+quadro+
      (Array.isArray(rubricasPagas)?resumoPagamentos(rubricasPagas):temPagos?'<div class="folha-nota-pagos"><strong>Pagamentos registrados no mês</strong><dl>'+
        '<div><dt>Salários</dt><dd>'+(temSalarioPago?dinheiro(dados.totals.paidSalary):'Sem lançamento')+'</dd></div>'+
        '<div><dt>Adicionais</dt><dd>'+(temAdicionalPago?dinheiro(dados.totals.paidAdditions):'Sem lançamento')+'</dd></div>'+
        (temDiarias?'<div><dt>Diárias pagas</dt><dd>'+dinheiro(dados.totals.paidDaily)+'</dd></div>':'')+'</dl>'+
        '<p>Salários correspondem aos pagamentos classificados como salário no financeiro. Um adicional lançado no RH também pode aparecer aqui quando for pago.</p></div>':
        '<p class="rec-note">Nenhum pagamento de salário, adicional ou diária atribuído à Impresilk nesta competência.</p>')+
      '<table class="folha-tabela" aria-label="Salários e adicionais por funcionário"><thead><tr><th scope="col">Funcionário</th><th scope="col">Salário-base</th>'+
      '<th scope="col">Verbas do mês</th><th scope="col">Adicional da ficha atual</th>'+
      '</tr></thead><tbody>'+linhas+'</tbody></table></section>'
  }

  function html() {
    const opcoes = mesesDisponiveis(mesAtual()).map(m=>{
      const label = mesPorExtenso.format(new Date(m+'-01T12:00:00Z'))
      return '<option value="'+m+'"'+(m===competencia?' selected':'')+'>'+esc(label)+'</option>'
    }).join('')
    const botoes = Object.entries(vistas).map(([id,nome])=>{
      const cmd = 'folha-vista-'+id
      return '<button type="button" id="'+cmd+'" data-cmd="'+cmd+'" aria-pressed="'+(vista===id)+'">'+nome+'</button>'
    }).join('')
    const navegacao = '<div class="folha-vistas" role="group" aria-label="Detalhamento da equipe">'+botoes+'</div>'
    const conteudo = dados ? (vista==='total'?totalDaFolha(dados,esc)+custosContabeis(dados,esc):vista==='salarios'?resumo()+tabela():vista==='verbas'?verbasPorTipo(dados,esc):vista==='viagens'?viagensDaFolha(dados,esc):vista==='plano'?planoDeContas(dados,esc)+custosContabeis(dados,esc):consultaRubricas(vista,dados,esc)+(vista==='encargos'?custosContabeis(dados,esc):'')) : (falha
      ? '<div class="panel folha-aviso" role="status"><p>Não foi possível consultar os salários deste mês.</p><button class="btn" type="button" data-cmd="repetir-folha-mensal">Tentar novamente</button></div>'
      : '<div class="panel" role="status">Consultando a folha do mês…</div>')
    return '<section class="rec-page folha-mes" aria-label="Salários da Impresilk">'+
      '<div class="panel folha-cabecalho"><div><button type="button" class="folha-voltar" data-cmd="fechar-folha-mensal"><span aria-hidden="true">←</span> Voltar à equipe</button>'+
      '<h2>Salários da Impresilk</h2><p class="sub">Salário-base, pagamentos, horas extras e encargos por funcionário.</p></div>'+
      '<label for="mes-folha">Mês da folha<select id="mes-folha">'+opcoes+'</select></label></div>'+navegacao+conteudo+'</section>'
  }
  return {
    get aberta() {return aberta}, html, handle, fechar, trocar,
    atualizar() {if(aberta) void carregar(competencia,false)}
  }
}
