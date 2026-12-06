const categoriasRH = new Map(
  Object.entries({
    hora_extra: 'Horas extras',
    empreita: 'Empreita',
    diaria: 'Diária',
    bonus: 'Bônus',
    bonus_viagem: 'Bônus de viagem',
    comissao: 'Comissão',
    limpeza: 'Limpeza'
  })
)
const categoriasPagas = new Set([
  'Horas Extras',
  'Bônus',
  'Comissão',
  'Incentivo de Produtividade',
  'Incentivo de Viagens'
])
// Tipos de pagamento da folha do RH (lib/folha). FGTS e INSS são custos
// nominais da empresa. Retenções no holerite não vêm nessa coleção.
const gruposPagos = new Map(
  Object.entries({
    remuneracao: ['Salário', 'Adiantamento', '13º Salário', 'Férias', 'Rescisão'],
    adicional: [...categoriasPagas, 'Diária'],
    beneficio: ['Vale Transporte', 'Alimentação', 'Plano de Saúde', 'Farmácia'],
    encargo: ['FGTS', 'INSS'],
    outro: [
      'Uniforme', 'Treinamentos', 'Freelancer (Empreita)', 'Limpeza/Faxina',
      'Prestação de Serviços', 'Estágio/Bolsa', 'Confraternização', 'Outros'
    ]
  }).flatMap(([grupo, tipos]) => tipos.map((tipo) => [tipo, grupo]))
)
const mesLocal = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit'
})
const normalizar = (valor) =>
  String(valor ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
const centavos = (valor) =>
  typeof valor === 'number' &&
  Number.isFinite(valor) &&
  valor >= 0 &&
  Number.isSafeInteger(Math.round(valor * 100))
    ? Math.round(valor * 100)
    : null
const reais = (valor) => (valor === null ? null : valor / 100)
function soma(valores) {
  if (!valores.length || valores.some((v) => v === null)) return null
  const total = valores.reduce((a, b) => a + b, 0)
  return Number.isSafeInteger(total) ? total : null
}
function erroFonte() {
  return new Error('O RH não confirmou os dados da competência.')
}

// A mesma regra de quitação do RH (lib/mubiPagamentos). Planilhas legadas não trazem status.
function tituloPago(status) {
  const s = normalizar(status)
  return (
    !s ||
    (/PAG|QUITAD|BAIXAD|LIQUIDAD|COMPENSAD/.test(s) &&
      !/ABERT|PENDENT|VENCID|A ?PAGAR|CANCEL|ESTORN|\bNAO\b|PARCIAL/.test(s))
  )
}
function registros(sb, colecao, campos) {
  const selecao = ['id', ...campos.map((k) => k + ':registro->' + k)].join(',')
  return sb.from('registros').select(selecao).eq('colecao', colecao).eq('apagado', false)
}
async function paginas(criar) {
  const rows = []
  for (let i = 0; i < 100000; i += 400) {
    const { data, error } = await criar()
      .order('id')
      .range(i, i + 399)
    if (error || !Array.isArray(data)) throw erroFonte()
    rows.push(...data)
    if (data.length < 400) return rows
  }
  throw erroFonte()
}
function porPessoa(rows, chave = 'colaboradorId') {
  const m = new Map()
  for (const row of rows) {
    const id = row[chave]
    if (!m.has(id)) m.set(id, [])
    m.get(id).push(row)
  }
  return m
}
function dataValida(dia) {
  if (typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false
  const dt = new Date(dia + 'T12:00:00Z')
  return Number.isFinite(dt.getTime()) && dt.toISOString().slice(0, 10) === dia
}
function situacao(ficha, mes, atual, statusAtivos) {
  if (normalizar(ficha.empresa) !== 'IMPRESILK' || ficha.ehDirecao) return null
  const entradaValida = dataValida(ficha.dataAdmissao)
  const saidaValida = dataValida(ficha.dataDesligamento)
  if (!ficha.dataDesligamento && statusAtivos.has(ficha.statusId)) {
    if (entradaValida) return ficha.dataAdmissao.slice(0, 7) <= mes ? 'ativo' : null
    return mes === atual ? 'ativo' : 'verificar_datas'
  }
  if (!entradaValida || !saidaValida || ficha.dataAdmissao > ficha.dataDesligamento) return 'verificar_datas'
  if (ficha.dataAdmissao.slice(0, 7) > mes) return null
  return mes <= ficha.dataDesligamento.slice(0, 7) ? 'desligado' : 'pagamento_apos_saida'
}
const camposVinculo = ['empresa', 'dataAdmissao', 'dataDesligamento', 'ehDirecao', 'statusId']
async function quadroNaCompetencia(sb, mes, atual) {
  const [vinculos, status, areas, cargos] = await Promise.all([
    paginas(() => registros(sb, 'colaboradores', camposVinculo).ilike('registro->>empresa', 'Impresilk')),
    paginas(() => registros(sb, 'status', ['contaComoAtivo'])),
    paginas(() => registros(sb, 'areas', ['nome'])),
    paginas(() => registros(sb, 'cargos', ['nome']))
  ])
  if (!status.length) throw erroFonte()
  const ativos = new Set(status.filter((row) => row.contaComoAtivo === true).map((row) => row.id))
  return {
    elegiveis: vinculos.filter((f) => situacao(f, mes, atual, ativos)),
    setores: new Map(areas.map((a) => [a.id, a.nome])),
    cargos: new Map(cargos.map((c) => [c.id, c.nome])),
    ativos
  }
}
function entradaPorTransferencia(historico) {
  let desde = ''
  for (const evento of historico) {
    const troca = (evento.mudancas ?? []).some(
      (m) =>
        m.campo === 'Empresa' &&
        normalizar(m.para) === 'IMPRESILK' &&
        !['', '—', '-', 'IMPRESILK'].includes(normalizar(m.de))
    )
    if (troca) {
      const dia = String(evento.criadoEm ?? '').slice(0, 10)
      if (!dataValida(dia)) throw erroFonte()
      if (dia > desde) desde = dia
    }
  }
  return desde
}
function baseDoMes(mes, atual, salario, desde, ate, movimentos) {
  const vigente = centavos(salario)
  if (mes === atual) return { salary: reais(vigente), baseSource: vigente === null ? 'indisponivel' : 'cadastro' }
  const historico = movimentos
    .filter(
      (m) =>
        dataValida(m.data) &&
        m.data >= desde &&
        m.data <= ate &&
        (m.salarioAnterior != null || m.salarioNovo != null)
    )
    .sort((a, b) => a.data.localeCompare(b.data))
  const antes = historico.filter((m) => m.data.slice(0, 7) <= mes)
  const depois = historico.filter((m) => m.data.slice(0, 7) > mes)
  // O último valor novo e o primeiro anterior são os limites do mês. Vários
  // movimentos no mesmo dia sem horário não permitem adivinhar a ordem.
  const candidatos = []
  if (antes.length)
    candidatos.push(...antes.filter((m) => m.data === antes.at(-1).data).map((m) => centavos(m.salarioNovo)))
  if (depois.length)
    candidatos.push(...depois.filter((m) => m.data === depois[0].data).map((m) => centavos(m.salarioAnterior)))
  // Quando falta a outra ponta e o cadastro já diverge do último movimento,
  // o histórico não informa em qual mês a diferença começou.
  if (antes.length && !depois.length && vigente !== null) candidatos.push(vigente)
  const conhecidos = [...new Set(candidatos.filter((n) => n !== null))]
  if (conhecidos.length === 1 && candidatos.every((n) => n !== null))
    return { salary: reais(conhecidos[0]), baseSource: 'historico' }
  return { salary: reais(vigente), baseSource: vigente === null ? 'indisponivel' : 'referencia_atual' }
}
function resumoPorRubrica(linhas, rotulo) {
  const porTipo = new Map()
  for (const row of linhas) {
    const tipo = rotulo(row)
    if (!tipo) continue
    if (!porTipo.has(tipo)) porTipo.set(tipo, [])
    porTipo.get(tipo).push(centavos(row.valor))
  }
  const additions = [...porTipo]
    .map(([type, vs]) => ({ type, amount: reais(soma(vs)) }))
    .sort((a, b) => a.type.localeCompare(b.type, 'pt-BR'))
  return { items: additions, total: reais(soma(additions.map((v) => centavos(v.amount)))) }
}
function rubricasPagas(linhas) {
  const resumo = resumoPorRubrica(linhas, (l) => l.tipo)
  return resumo.items.map((r) => ({ ...r, group: gruposPagos.get(r.type) }))
}
function apurarPonto(registros) {
  if (!registros.length) return { overtimeMinutes: null, overtimeStatus: 'sem_registro' }
  const valores = new Set(registros.map((p) => p.extrasMin))
  const minutos = registros[0].extrasMin
  if (valores.size !== 1 || !Number.isSafeInteger(minutos) || minutos < 0)
    return { overtimeMinutes: null, overtimeStatus: 'conferir' }
  return { overtimeMinutes: minutos, overtimeStatus: 'registrado' }
}
// A prévia de custos do RH (lib/encargos) provisiona somente sobre o salário
// e o adiantamento baixados. Valores provisionados não são títulos pagos.
function provisoes(baixas) {
  const base = soma(baixas.filter((p) => ['Salário', 'Adiantamento'].includes(p.tipo)).map((p) => centavos(p.valor)))
  if (base === null) return null
  return {
    base: reais(base),
    fgts: reais(Math.round(base * 0.08)),
    decimoTerceiro: reais(Math.round(base / 12)),
    ferias: reais(Math.round((base / 12) * 1.3333))
  }
}
// O RH guarda a conta original do ERP no último segmento da descrição.
function contaDoTitulo(descricao) {
  const trecho = String(descricao ?? '').split(' · ').at(-1).trim()
  const partes = trecho.match(/^(\d+(?:\.\d+)*)\s*-\s*(.+)$/u)
  return partes ? { code: partes[1], name: partes[2].trim() } : null
}

async function planoDaCompetencia(sb, competencia, rows) {
  const codigos = [...new Set(rows.flatMap(r => [...r.payments, ...r.pendingPayments].map(p => p.account?.code)).filter(Boolean))]
  if (!codigos.length) return []
  return (await paginas(() => registros(sb, 'planoContas', ['codigo', 'nome'])
    .eq('registro->>competencia', competencia)
    .in('registro->>codigo', codigos))).map(c => ({ code: c.codigo, name: c.nome }))
}

// O plano do RH é consolidado, sem CNPJ em cada conta. Só retornar contas
// classificadas como custo de pessoal; aplicar os bloqueios nas duas numerações.
async function custosDoPlano(sb, mes) {
  const plano = await paginas(() => registros(sb, 'planoContas', ['codigo','nome','equivaleA','folha','valor','origem'])
    .eq('registro->>competencia', mes))
  if (!plano.length) return []
  const [classes, config] = await Promise.all([
    paginas(() => registros(sb, 'classificacaoCustos', ['codigo','classe'])),
    sb.from('config_global').select('vinculos:config->vinculosSocioConta').eq('id', true).maybeSingle()
  ])
  if (config.error || !config.data) throw erroFonte()
  const donos = config.data.vinculos ?? {}
  const classe = new Map(classes.map(c => [c.codigo,c.classe]))
  const filhos = new Map()
  for (const c of plano) {
    const pai = c.codigo.split('.').slice(0,-1).join('.')
    if (!filhos.has(pai)) filhos.set(pai,[])
    filhos.get(pai).push(centavos(c.valor))
  }
  const custos = []
  for (const c of plano) {
    const codigos = [c.equivaleA,c.codigo].filter(Boolean)
    const grupo = classe.get(c.equivaleA) ?? classe.get(c.codigo)
    if (!['individual','encargo','rateio'].includes(grupo) ||
        codigos.some(k => /^2\.14\.(1|2)(?:\.|$)/.test(k) || classe.get(k)==='confidencial')) continue
    const nome = String(c.nome ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
    const dono = donos[c.codigo+'|'+nome] || (c.equivaleA && donos[c.equivaleA+'|'+nome]) || donos[c.codigo]
    if (dono && dono!=='nenhum') continue
    let valor = centavos(c.valor)
    // No plano do contador, o pai pode também ter despesa própria.
    if (!c.folha) {
      const partes = filhos.get(c.codigo) ?? []
      if (!partes.length || partes.some(v => v===null) || valor===null) continue
      valor -= partes.reduce((a,b)=>a+b,0)
      if (valor<=0) continue
    }
    custos.push({code:c.codigo, name:c.nome, group:grupo, amount:reais(valor), source:c.origem==='erp'?'ERP':'Plano do contador'})
  }
  return custos
}

function detalharTitulo(p) {
  return {
    type: p.tipo,
    account: contaDoTitulo(p.descricao),
    matchedByText: ['nome', 'descricao'].includes(p.casadoPor),
    amount: reais(centavos(p.valor)),
    paidOn: dataValida(p.pagoEm) ? p.pagoEm : null,
    dueOn: dataValida(p.dataPagamento) ? p.dataPagamento : null
  }
}
function situacaoTitulo(status) {
  if (tituloPago(status)) return 'pago'
  return ['PENDENTE', 'EM ABERTO', 'ABERTO', 'A PAGAR', 'VENCIDO'].includes(normalizar(status)) ? 'pendente' : 'outro'
}
function titulosUnicos(pagamentos, map) {
  const novos = []
  for (const p of pagamentos) {
    if (!gruposPagos.has(p.tipo)) continue
    const key = p.idMubi == null || p.idMubi === '' ? 'rh:' + p.id : 'erp:' + p.idMubi
    const anterior = map.get(key)
    if (
      anterior &&
      (anterior.tipo !== p.tipo ||
        anterior.valor !== p.valor ||
        anterior.colaboradorId !== p.colaboradorId ||
        situacaoTitulo(anterior.statusErp) !== situacaoTitulo(p.statusErp))
    )
      throw erroFonte()
    if (!anterior) {
      map.set(key, p)
      novos.push(p)
    }
  }
  return novos
}
export async function lerFolhaMensal(sb, competencia, agora = new Date()) {
  const atual = mesLocal.format(agora)
  if (
    typeof competencia !== 'string' ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia) ||
    competencia < '2026-01' ||
    competencia > atual
  )
    throw Object.assign(new Error('Informe uma competência entre janeiro de 2026 e o mês atual.'), { status: 400 })
  const quadro = await quadroNaCompetencia(sb, competencia, atual)
  const rows = [],
    titulosVistos = new Map()
  const diaSP = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo'})
  const hoje = diaSP.format(agora)
  const inicioMes = competencia+'-01'
  const mesSeguinte = new Date(Date.UTC(Number(competencia.slice(0,4)),Number(competencia.slice(5)),1)).toISOString().slice(0,10)
  for (let inicio = 0; inicio < quadro.elegiveis.length; inicio += 50) {
    const grupo = quadro.elegiveis.slice(inicio, inicio + 50)
    const ids = grupo.map((f) => f.id)
    const alteracoes = await paginas(() =>
      registros(sb, 'alteracoes', ['registroId', 'mudancas', 'criadoEm'])
        .eq('registro->>colecao', 'colaboradores')
        .in('registro->>registroId', ids)
        .contains('registro', { mudancas: [{ campo: 'Empresa' }] })
    )
    const porTransferencia = porPessoa(alteracoes, 'registroId')
    const entradas = new Map(ids.map((id) => [id, entradaPorTransferencia(porTransferencia.get(id) || [])]))
    const elegiveis = ids.filter((id) => entradas.get(id).slice(0, 7) <= competencia)
    if (!elegiveis.length) continue
    // Em competência com transferência entre empresas, não há CNPJ nas baixas.
    // Preserve a base da ficha, mas não atribua lançamentos do antigo vínculo.
    const idsFinanceiros = elegiveis.filter((id) => entradas.get(id).slice(0, 7) !== competencia)
    const mes = (colecao, campos) =>
      idsFinanceiros.length
        ? paginas(() =>
            registros(sb, colecao, ['colaboradorId', ...campos])
              .in('registro->>colaboradorId', idsFinanceiros)
              .eq('registro->>competencia', competencia)
          )
        : []
    const [lancamentos, fechamentos, pagamentos, espelhos, viagens, ferias] = await Promise.all([
      mes('lancamentos', ['tipo', 'valor', 'data']),
      mes('fechamentos', ['aprovado']),
      mes('pagamentos', ['tipo', 'valor', 'statusErp', 'idMubi', 'dataPagamento', 'pagoEm', 'casadoPor', 'descricao']),
      mes('pontos', ['extrasMin']),
      idsFinanceiros.length ? paginas(() => registros(sb,'viagens',['colaboradorId','dataInicio','dias','valorTotal','status'])
        .in('registro->>colaboradorId',idsFinanceiros)
        .gte('registro->>dataInicio',competencia+'-01').lt('registro->>dataInicio',new Date(Date.UTC(Number(competencia.slice(0,4)),Number(competencia.slice(5)),2)).toISOString().slice(0,10))) : [],
      idsFinanceiros.length ? paginas(() => registros(sb,'ferias',['colaboradorId','dataInicio','dataRetorno','status','abonoDias'])
        .in('registro->>colaboradorId',idsFinanceiros).lt('registro->>dataInicio',mesSeguinte)) : []
    ])
    const periodos = porPessoa(ferias.filter(f => normalizar(f.status)!=='CANCELADA').map(f => ({
      ...f, inicio:f.dataInicio?.slice(0,10), retorno:f.dataRetorno?.slice(0,10)
    })).filter(f => dataValida(f.inicio) && (f.inicio>=inicioMes || (dataValida(f.retorno) && f.retorno>inicioMes))))
    const viagensPorPessoa = porPessoa(viagens.map(v => {
      const inicio = v.dataInicio
      // O formulário grava dia civil. Importações também podem trazer hora e fuso.
      const instante = typeof inicio==='string' && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(inicio) ? new Date(inicio) : null
      const dia = instante && Number.isFinite(instante.getTime()) ? diaSP.format(instante) : inicio
      return {...v,dataInicio:dia}
    }).filter(v => dataValida(v.dataInicio) && v.dataInicio.slice(0,7)===competencia && normalizar(v.status)!=='CANCELADA'))
    const lan = porPessoa(lancamentos)
    const fec = porPessoa(fechamentos)
    const titulos = titulosUnicos(pagamentos, titulosVistos)
    const pag = porPessoa(titulos.filter(p => situacaoTitulo(p.statusErp) === 'pago'))
    const pendentes = porPessoa(titulos.filter(p => situacaoTitulo(p.statusErp) === 'pendente'))
    const pontos = porPessoa(espelhos)
    // Não atribuir um período fictício a um contrato inconsistente. Lançamentos
    // nominais da competência sustentam somente a presença nessa competência.
    const situacoes = new Map(grupo.map((f) => [f.id, situacao(f, competencia, atual, quadro.ativos)]))
    const comPeriodo = (id) => ['ativo', 'desligado'].includes(situacoes.get(id))
    const confirmados = elegiveis.filter((id) => {
      if (comPeriodo(id)) return true
      const aposSaida = situacoes.get(id) === 'pagamento_apos_saida'
      const pagamentosPessoa = [...(pag.get(id) || []), ...(aposSaida ? pendentes.get(id) || [] : [])]
      return (
        pagamentosPessoa.some((p) => centavos(p.valor) !== null) ||
        (!aposSaida && (lan.get(id) || []).some((l) => categoriasRH.has(l.tipo) && centavos(l.valor) !== null))
      )
    })
    if (!confirmados.length) continue
    const fichas = await paginas(() =>
      registros(sb, 'colaboradores', [
        ...camposVinculo,
        'nome',
        'funcao',
        'cargoId',
        'areaId',
        'salario',
        'adicionais'
      ])
        .ilike('registro->>empresa', 'Impresilk')
        .in('id', confirmados)
    )
    if (
      fichas.length !== confirmados.length ||
      fichas.some(
        (f) =>
          !situacao(f, competencia, atual, quadro.ativos) ||
          !grupo.some((antes) => antes.id === f.id && camposVinculo.every((k) => antes[k] === f[k]))
      )
    )
      throw erroFonte()
    const idsHistorico = fichas
      .filter((f) => comPeriodo(f.id) && (competencia !== atual || f.dataDesligamento))
      .map((f) => f.id)
    const movimentos = idsHistorico.length
      ? await paginas(() =>
          registros(sb, 'movimentacoes', ['colaboradorId', 'data', 'salarioAnterior', 'salarioNovo']).in(
            'registro->>colaboradorId',
            idsHistorico
          )
        )
      : []
    const mov = porPessoa(movimentos)
    for (const ficha of fichas) {
      const id = ficha.id
      const rosterStatus = situacao(ficha, competencia, atual, quadro.ativos)
      const verificarDatas = rosterStatus === 'verificar_datas'
      const aposSaida = rosterStatus === 'pagamento_apos_saida'
      const desde = [!verificarDatas && dataValida(ficha.dataAdmissao) ? ficha.dataAdmissao : '', entradas.get(id)]
        .sort()
        .at(-1)
      const ate = [ficha.dataDesligamento || hoje, hoje].sort()[0]
      const pertence = (d) => !dataValida(d) || d >= desde
      const lanc = aposSaida ? [] : (lan.get(id) || []).filter((l) => pertence(l.data))
      const adicionais = resumoPorRubrica(lanc, (l) => categoriasRH.get(l.tipo))
      const baixas = (pag.get(id) || []).filter((p) => pertence(p.dataPagamento))
      const emAberto = (pendentes.get(id) || []).filter(p => pertence(p.dataPagamento))
      if (aposSaida && !baixas.length && !emAberto.length) continue
      const pagos = resumoPorRubrica(baixas, (p) => (categoriasPagas.has(p.tipo) ? p.tipo : null))
      const paidSalary = reais(soma(baixas.filter((p) => p.tipo === 'Salário').map((p) => centavos(p.valor))))
      const diarias = baixas.filter((p) => p.tipo === 'Diária')
      const paidDaily = reais(soma(diarias.map((p) => centavos(p.valor))))
      const fech = aposSaida ? [] : fec.get(id) || []
      if (fech.some((f) => typeof f.aprovado !== 'boolean') || new Set(fech.map((f) => f.aprovado)).size > 1)
        throw erroFonte()
      const approval = fech.length ? (fech[0].aprovado ? 'aprovada' : 'aberta') : 'sem_fechamento'
      rows.push({
        id,
        person: ficha.nome?.trim() || 'Nome não informado',
        sector: quadro.setores.get(ficha.areaId) || '',
        role: quadro.cargos.get(ficha.cargoId) || ficha.funcao || '',
        rosterStatus,
        ...apurarPonto(aposSaida ? [] : pontos.get(id) || []),
        paidRubrics: rubricasPagas(baixas),
        vacations: (periodos.get(id) || []).filter(f => pertence(f.inicio) && f.inicio<=(ficha.dataDesligamento || mesSeguinte)).map(f => {
          const valido = dataValida(f.retorno) && f.retorno>f.inicio
          const inicio = f.inicio>inicioMes ? f.inicio : inicioMes
          const fim = valido && f.retorno<mesSeguinte ? f.retorno : mesSeguinte
          return {start:f.inicio,back:valido?f.retorno:null,status:f.status,
            daysInMonth:valido?(Date.parse(fim)-Date.parse(inicio))/86400000:null,
            soldDays:Number.isSafeInteger(f.abonoDias) && f.abonoDias>=0 ? f.abonoDias : null}
        }),
        trips: (viagensPorPessoa.get(id) || []).filter(v => pertence(v.dataInicio) && v.dataInicio<=ate).map(v => ({
          start:v.dataInicio, days:Number.isFinite(v.dias) && v.dias>=0 ? v.dias : null,
          amount:reais(centavos(v.valorTotal)), status:v.status
        })),
        payments: baixas.map(detalharTitulo),
        pendingPayments: emAberto.map(detalharTitulo),
        provisions: provisoes(baixas),
        paidDaily,
        hasPaidDaily: diarias.length > 0,
        paidSalary,
        hasPaidSalary: baixas.some((p) => p.tipo === 'Salário'),
        ...(!comPeriodo(id)
          ? { salary: null, baseSource: 'indisponivel' }
          : baseDoMes(
              competencia,
              rosterStatus === 'desligado' ? null : atual,
              ficha.salario,
              desde,
              ate,
              mov.get(id) || []
            )),
        registeredAllowance: aposSaida ? null : reais(centavos(ficha.adicionais)),
        additions: adicionais.items,
        additionsTotal: adicionais.total,
        paidAdditions: pagos.items,
        paidAdditionsTotal: pagos.total,
        approval,
        transferMonth: entradas.get(id).slice(0, 7) === competencia
      })
    }
  }
  rows.sort((a, b) => a.person.localeCompare(b.person, 'pt-BR') || a.id.localeCompare(b.id))
  const totals = totalizarFolha(rows)
  return {
    competencia,
    consultadoEm: agora.toISOString(),
    costAccounts: await custosDoPlano(sb, competencia),
    chart: await planoDaCompetencia(sb, competencia, rows),
    rows,
    totals,
    coverage:
      totals.withAdditions || totals.withPaidRubrics || totals.withOvertimeMinutes
        ? 'com_lancamentos'
        : 'sem_lancamentos'
  }
}

function totalizarFolha(rows) {
  const bases = rows.filter((r) => r.rosterStatus !== 'pagamento_apos_saida').map((r) => centavos(r.salary)),
    cadastrais = rows.map((r) => centavos(r.registeredAllowance)).filter((v) => v !== null)
  const comVerbas = rows.filter((r) => r.additions.length),
    comPagos = rows.filter((r) => r.paidAdditions.length)
  const comSalarioPago = rows.filter((r) => r.hasPaidSalary)
  const diariasPagas = rows.filter((r) => r.hasPaidDaily)
  const pontos = rows.filter((r) => r.overtimeStatus === 'registrado')
  const comProvisao = rows.filter((r) => r.provisions)
  const rubricas = rows.flatMap((r) => r.paidRubrics.map((p) => ({ tipo: p.type, valor: p.amount })))
  const totals = {
    paidRubrics: rubricasPagas(rubricas),
    withPaidRubrics: rows.filter((r) => r.paidRubrics.length).length,
    overtimeMinutes: soma(pontos.map((r) => r.overtimeMinutes)),
    withOvertimeMinutes: pontos.length,
    withProvisions: comProvisao.length,
    provisions: comProvisao.length
      ? Object.fromEntries(
          Object.keys(comProvisao[0].provisions).map((chave) => [
            chave, reais(soma(comProvisao.map((r) => centavos(r.provisions[chave]))))
          ])
        )
      : null,
    paidDaily: reais(soma(diariasPagas.map((r) => centavos(r.paidDaily)))),
    withPaidDaily: diariasPagas.length,
    paidSalary: reais(soma(comSalarioPago.map((r) => centavos(r.paidSalary)))),
    withPaidSalary: comSalarioPago.length,
    people: rows.length,
    base: reais(soma(bases)),
    knownBase: reais(soma(bases.filter((v) => v !== null))) ?? 0,
    missingBase: bases.filter((v) => v === null).length,
    registeredAllowance: reais(soma(cadastrais)),
    withRegisteredAllowance: cadastrais.length,
    additions: reais(soma(comVerbas.map((r) => centavos(r.additionsTotal)))),
    withAdditions: comVerbas.length,
    paidAdditions: reais(soma(comPagos.map((r) => centavos(r.paidAdditionsTotal)))),
    withPaidAdditions: comPagos.length
  }
  return totals
}
