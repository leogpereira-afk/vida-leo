import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerFolhaMensal } from '../supabase/functions/leo-sync/estrategia-folha.mjs'

// O simulador aceita apenas projeções e filtros usados neste leitor privado.
function banco(fichas, outros = [], falha = '') {
  const registros = []
  const adicionar = ([colecao, id, registro]) => registros.push({ colecao, id, registro, apagado: false })
  adicionar(['status', 'empregado', { contaComoAtivo: true }])
  adicionar(['status', 'encerrado', { contaComoAtivo: false }])
  for (const [id, valores] of fichas) {
    adicionar([
      'colaboradores',
      id,
      {
        empresa: 'Impresilk',
        dataAdmissao: '2025-12-01',
        statusId: 'empregado',
        nome: 'Pessoa fictícia',
        salario: 1000,
        ...valores
      }
    ])
  }
  outros.forEach(adicionar)
  const leituras = []
  function campo(row, nome) {
    return nome.startsWith('registro->>') ? row.registro[nome.slice('registro->>'.length)] : row[nome]
  }
  const sb = {
    leituras,
    from(tabela) {
      if (tabela==='config_global') return {select(){return this},eq(){return this},maybeSingle(){return {data:{vinculos:{'8.88':'socio'}}}}}
      assert.equal(tabela, 'registros')
      let data = registros.slice(),
        campos = '',
        colecao = ''
      const q = {
        select(s) {
          campos = s
          return q
        },
        eq(chave, valor) {
          if (chave === 'colecao') colecao = valor
          data = data.filter((row) => campo(row, chave) === valor)
          return q
        },
        gte(chave, valor) {
          data = data.filter(row => campo(row,chave) >= valor)
          return q
        },
        lt(chave, valor) {
          data = data.filter(row => campo(row,chave) < valor)
          return q
        },
        in(chave, valores) {
          data = data.filter((row) => valores.includes(campo(row, chave)))
          return q
        },
        ilike(chave, valor) {
          assert.equal(valor, 'Impresilk')
          data = data.filter((row) => String(campo(row, chave)).toLowerCase() === valor.toLowerCase())
          return q
        },
        contains(chave, valor) {
          assert.equal(chave, 'registro')
          assert.deepEqual(valor, { mudancas: [{ campo: 'Empresa' }] })
          data = data.filter((row) => row.registro.mudancas?.some((m) => m.campo === 'Empresa'))
          return q
        },
        order(chave) {
          assert.equal(chave, 'id')
          data.sort((a, b) => a.id.localeCompare(b.id))
          return q
        },
        async range(inicio, fim) {
          if (colecao === falha) return { error: true }
          const page = data.slice(inicio, fim + 1)
          leituras.push({ colecao, campos, ids: page.map((r) => r.id) })
          return {
            data: page.map((r) =>
              Object.fromEntries(
                campos.split(',').map((k) => {
                  if (k === 'id') return ['id', r.id]
                  const [nome, caminho] = k.split(':')
                  assert.equal(caminho, 'registro->' + nome)
                  return [nome, r.registro[nome] ?? null]
                })
              )
            )
          }
        }
      }
      return q
    }
  }
  return sb
}
const agora = new Date('2026-12-15T10:00:00Z')
const mes = '2026-12'
const movimento = (colecao, id, tipo, valor, extra = {}) => [
  colecao,
  id,
  { colaboradorId: 'p1', competencia: mes, tipo, valor, ...extra }
]
const pagamento = (id, tipo, valor, extra) => movimento('pagamentos', id, tipo, valor, extra)

test('competência validada antes da leitura, com limite do mês de São Paulo', async () => {
  const nenhumAcesso = {}
  for (const m of [
    null,
    undefined,
    '2025-12',
    '2026-00',
    '2026-13',
    '2026-1',
    '2026-01-01',
    '2026-10,or',
    '2027-01'
  ]) {
    await assert.rejects(lerFolhaMensal(nenhumAcesso, m, new Date('2027-01-01T01:00Z')), (e) => e.status === 400)
  }
  assert.equal((await lerFolhaMensal(banco([]), '2027-01', new Date('2027-01-01T03:00Z'))).competencia, '2027-01')
})

test('base, cadastro, lançamento, aprovação e pagamento são discriminados sem somar as fontes', async () => {
  const sb = banco(
    [
      ['p1', { adicionais: 30 }],
      ['p2', { salario: 500, adicionais: 0 }],
      ['p3', { salario: 300 }]
    ],
    [
      movimento('lancamentos', 'l1', 'bonus', 12.35),
      movimento('lancamentos', 'l2', 'hora_extra', 0),
      movimento('lancamentos', 'l3', 'desconto', 90),
      movimento('lancamentos', 'l4', 'diaria', 17.98),
      movimento('lancamentos', 'l5', 'bonus', 1000, { competencia: '2026-11' }),
      ['fechamentos', 'f1', { colaboradorId: 'p1', competencia: mes, aprovado: true }],
      pagamento('v1', 'Bônus', 12.35, { idMubi: 'titulo', statusErp: 'PAGO' }),
      pagamento('v2', 'Bônus', 12.35, { idMubi: 'titulo', statusErp: 'LIQUIDADO' }),
      pagamento('v3', 'Horas Extras', 11.45, { statusErp: 'NÃO PAGO' }),
      pagamento('v4', 'Salário', 880.75),
      pagamento('v5', 'Diária', 19.98),
      pagamento('v6', 'Adiantamento', 33),
      pagamento('v7', 'Vale Transporte', 55),
      pagamento('v8', 'Salário', 1900, { competencia: '2026-11' })
    ]
  )
  const folha = await lerFolhaMensal(sb, mes, agora)
  const p = folha.rows[0],
    sem = folha.rows[1]
  assert.equal(folha.rows.length, 3)
  assert.equal(p.salary, 1000)
  assert.equal(p.baseSource, 'cadastro')
  assert.equal(p.approval, 'aprovada')
  assert.equal(p.registeredAllowance, 30)
  assert.deepEqual(p.additions, [
    { type: 'Bônus', amount: 12.35 },
    { type: 'Diária', amount: 17.98 },
    { type: 'Horas extras', amount: 0 }
  ])
  assert.equal(p.additionsTotal, 30.33)
  assert.deepEqual(p.paidAdditions, [{ type: 'Bônus', amount: 12.35 }])
  assert.equal(p.paidAdditionsTotal, 12.35)
  assert.equal(p.paidSalary, 880.75)
  assert.equal(p.paidDaily, 19.98)
  assert.equal(folha.totals.base, 1800)
  assert.equal(folha.totals.additions, 30.33)
  assert.equal(folha.totals.paidAdditions, 12.35)
  assert.equal(folha.totals.paidSalary, 880.75)
  assert.equal(folha.totals.paidDaily, 19.98)
  assert.equal(folha.totals.withRegisteredAllowance, 2)
  assert.equal(sem.registeredAllowance, 0)
  assert.equal(folha.rows[2].registeredAllowance, null)
  assert.equal(sem.additionsTotal, null)
  assert.deepEqual(sem.paidAdditions, [])
  assert.equal(sem.paidSalary, null)
  assert.equal(sem.approval, 'sem_fechamento')
})

test('seleciona o vínculo pelo identificador do RH, data de admissão/saída inclusive e empresa', async () => {
  const sb = banco(
    [
      ['p1', {}],
      ['ex', { statusId: 'encerrado', dataAdmissao: '2026-06-01', dataDesligamento: '2026-06-01' }],
      ['antes', { statusId: 'encerrado', dataDesligamento: '2026-05-31' }],
      ['semdata', { statusId: 'encerrado' }],
      ['futuro', { dataAdmissao: '2026-07-01' }],
      ['outra', { empresa: 'Outra empresa' }],
      ['semEmpresa', { empresa: null }],
      ['direcao', { ehDirecao: true }],
      ['transferido', {}],
      ['ajuste', {}]
    ],
    [
      [
        'alteracoes',
        'a1',
        {
          colecao: 'colaboradores',
          registroId: 'transferido',
          criadoEm: '2026-07-01T12:00:00Z',
          mudancas: [{ campo: 'Empresa', de: 'Outra empresa', para: 'Impresilk' }]
        }
      ],
      [
        'alteracoes',
        'a2',
        {
          colecao: 'colaboradores',
          registroId: 'ajuste',
          criadoEm: '2026-12-01T12:00:00Z',
          mudancas: [{ campo: 'Empresa', de: '—', para: 'Impresilk' }]
        }
      ],
      [
        'movimentacoes',
        'm1',
        { colaboradorId: 'p1', data: '2026-08-01', salarioAnterior: 700, salarioNovo: 1000 }
      ],
      [
        'movimentacoes',
        'm2',
        { colaboradorId: 'ex', data: '2026-08-01', salarioAnterior: 750, salarioNovo: 1100 }
      ],
      pagamento('q', 'Bônus', 123, { colaboradorId: 'transferido', competencia: '2026-07' })
    ]
  )
  const jun = await lerFolhaMensal(sb, '2026-06', agora)
  assert.deepEqual(
    jun.rows.map((r) => r.id),
    ['ajuste', 'ex', 'p1']
  )
  const ex = jun.rows.find((r) => r.id === 'ex')
  assert.equal(ex.rosterStatus, 'desligado')
  assert.equal(ex.baseSource, 'referencia_atual')
  assert.equal(jun.rows.at(-1).baseSource, 'historico')
  assert.equal(jun.rows.at(-1).salary, 700)
  const sigilosas = sb.leituras.filter(
    (r) => r.campos.includes('registro->salario') && r.colecao === 'colaboradores'
  )
  assert.ok(sigilosas.length)
  assert.ok(sigilosas.every((r) => r.ids.every((id) => ['ajuste', 'ex', 'p1'].includes(id))))
  const jul = await lerFolhaMensal(sb, '2026-07', agora)
  const emTransferencia = jul.rows.find((r) => r.id === 'transferido')
  assert.equal(emTransferencia.transferMonth, true)
  assert.equal(emTransferencia.paidAdditionsTotal, null)
})

test('dado financeiro inválido, título conflitante ou fonte indisponível não se convertem em zero', async () => {
  const sb = banco(
    [
      ['p1', { salario: null }],
      ['p2', {}]
    ],
    [movimento('lancamentos', 'l1', 'comissao', -1), pagamento('m1', 'Salário', null)]
  )
  const f = await lerFolhaMensal(sb, mes, agora)
  assert.equal(f.totals.base, null)
  assert.equal(f.totals.knownBase, 1000)
  assert.equal(f.totals.missingBase, 1)
  assert.equal(f.totals.additions, null)
  assert.equal(f.totals.paidSalary, null)
  assert.equal(f.rows[0].hasPaidSalary, true)
  assert.equal(f.rows[0].additions[0].amount, null)
  const conflito = banco(
    [['p1', {}]],
    [pagamento('x1', 'Bônus', 12, { idMubi: 'repetido' }), pagamento('x2', 'Bônus', 30, { idMubi: 'repetido' })]
  )
  await assert.rejects(lerFolhaMensal(conflito, mes, agora), /não confirmou/)
  await assert.rejects(lerFolhaMensal(banco([['p1', {}]], [], 'pagamentos'), mes, agora), /não confirmou/)
})

test('datas de contrato incoerentes exigem verba confirmada por ID, empresa e mês', async () => {
  const invertida = { statusId: 'encerrado', dataAdmissao: '2026-10-01', dataDesligamento: '2026-08-01' }
  const semDatas = { statusId: 'encerrado', dataAdmissao: null, dataDesligamento: null }
  const sb = banco(
    [
      ['p1', invertida],
      ['c1', semDatas],
      ['c2', semDatas],
      ['transferida', invertida],
      ['outra', { ...invertida, empresa: 'Outra empresa' }],
      ['outro', {}]
    ],
    [
      pagamento('s1', 'Salário', 220, { competencia: '2026-08', dataPagamento: '2026-08-15' }),
      pagamento('c1', 'Comissão', 10, { competencia: '2026-08' }),
      pagamento('z1', 'Salário', 220, { competencia: '2026-08', colaboradorId: 'transferida' }),
      pagamento('z2', 'Salário', 220, { competencia: '2026-08', colaboradorId: 'outra' }),
      pagamento('z3', 'Salário', 220, { competencia: '2026-08', colaboradorId: 'c2', statusErp: 'PENDENTE' }),
      pagamento('z4', 'Adiantamento', 40, { competencia: '2026-08', colaboradorId: 'c2' }),
      movimento('lancamentos', 'r1', 'hora_extra', 35, { competencia: '2026-08', colaboradorId: 'c1' }),
      [
        'alteracoes',
        'tr',
        {
          colecao: 'colaboradores',
          registroId: 'transferida',
          criadoEm: '2026-08-02T15:00:00Z',
          mudancas: [{ campo: 'Empresa', de: 'Anterior', para: 'Impresilk' }]
        }
      ]
    ]
  )
  const agosto = await lerFolhaMensal(sb, '2026-08', agora)
  assert.deepEqual(
    agosto.rows.map((p) => p.id),
    ['c1', 'c2', 'outro', 'p1']
  )
  const pessoa = agosto.rows.find((r) => r.id === 'p1')
  assert.equal(pessoa.rosterStatus, 'verificar_datas')
  assert.equal(pessoa.salary, null)
  assert.equal(pessoa.baseSource, 'indisponivel')
  assert.equal(pessoa.paidSalary, 220)
  assert.equal(pessoa.paidAdditionsTotal, 10)
  assert.equal(agosto.rows[0].additionsTotal, 35)
  const comAdiantamento = agosto.rows.find((r) => r.id === 'c2')
  assert.equal(comAdiantamento.salary, null)
  assert.deepEqual(comAdiantamento.paidRubrics, [{ type: 'Adiantamento', group: 'remuneracao', amount: 40 }])
  assert.equal(agosto.totals.missingBase, 3)
  const setembro = await lerFolhaMensal(sb, '2026-09', agora)
  assert.deepEqual(
    setembro.rows.map((p) => p.id),
    ['outro']
  )
  assert.equal(setembro.totals.missingBase, 0)
})

test('descreve os minutos do espelho, o valor lançado e o valor baixado independentemente', async () => {
  const ponto = (id, pessoa, minutos, comp = mes) => [
    'pontos', id, { competencia: comp, colaboradorId: pessoa, extrasMin: minutos, dias: ['campo privado'] }
  ]
  const sb = banco(
    [['p1', {}], ['p2', {}], ['p3', {}], ['p4', {}], ['p5', {}], ['p6', { empresa: 'Outra' }]],
    [
      ponto('a', 'p1', 75), ponto('legado', 'p1', 75), ponto('b', 'p2', 0),
      ponto('c', 'p3', 3), ponto('d', 'p3', 8), ponto('x', null, 1000),
      ponto('m', 'p4', 75, '2026-11'), ponto('n', 'p5', -1), ponto('z', 'p6', 200),
      movimento('lancamentos', 'l1', 'hora_extra', 18),
      pagamento('v1', 'Horas Extras', 16),
      pagamento('v2', 'Horas Extras', 60, { statusErp: 'EM ABERTO' })
    ]
  )
  const f = await lerFolhaMensal(sb, mes, agora)
  assert.deepEqual(f.rows.map((p) => [p.id, p.overtimeStatus, p.overtimeMinutes]), [
    ['p1', 'registrado', 75], ['p2', 'registrado', 0], ['p3', 'conferir', null],
    ['p4', 'sem_registro', null], ['p5', 'conferir', null]
  ])
  assert.equal(f.totals.overtimeMinutes, 75)
  assert.equal(f.totals.withOvertimeMinutes, 2)
  assert.deepEqual(f.rows[0].additions, [{ type: 'Horas extras', amount: 18 }])
  assert.deepEqual(f.totals.paidRubrics, [{ type: 'Horas Extras', group: 'adicional', amount: 16 }])
  assert.ok(sb.leituras.filter((l) => l.colecao === 'pontos').every((l) =>
    l.campos === 'id,colaboradorId:registro->colaboradorId,extrasMin:registro->extrasMin'
  ))
})

test('discrimina benefícios, encargos nominais baixados e provisões do RH pela base de pagamentos', async () => {
  const sb = banco([['p1', {}], ['p2', {}], ['p3', {}]], [
    pagamento('a', 'Salário', 180), pagamento('b', 'Adiantamento', 60),
    pagamento('c', 'FGTS', 13, { idMubi: 'guia-individual' }),
    pagamento('cc', 'FGTS', 13, { idMubi: 'guia-individual' }),
    pagamento('d', 'INSS', 10), pagamento('e', 'Alimentação', 20), pagamento('f', 'Bônus', 16),
    pagamento('g', 'Férias', 220), pagamento('h', 'FGTS', 77, { statusErp: 'ESTORNADO' }),
    pagamento('i', 'INSS', 18, { colaboradorId: null }), pagamento('j', 'Retirada', 150),
    pagamento('k', 'Adiantamento', 0, { colaboradorId: 'p2' })
  ])
  const f = await lerFolhaMensal(sb, mes, agora)
  assert.deepEqual(f.totals.provisions, { base: 240, fgts: 19.2, decimoTerceiro: 20, ferias: 26.67 })
  assert.equal(f.totals.withProvisions, 2)
  assert.deepEqual(f.rows[1].provisions, { base: 0, fgts: 0, decimoTerceiro: 0, ferias: 0 })
  assert.equal(f.rows[2].provisions, null)
  assert.deepEqual(f.rows[2].paidRubrics, [])
  assert.deepEqual(f.rows[0].paidRubrics.filter((r) => r.group === 'encargo'), [
    { type: 'FGTS', group: 'encargo', amount: 13 }, { type: 'INSS', group: 'encargo', amount: 10 }
  ])
  assert.deepEqual(f.totals.paidRubrics.find((r) => r.type === 'Alimentação'), {
    type: 'Alimentação', amount: 20, group: 'beneficio'
  })
  assert.deepEqual(f.rows[0].paidAdditions, [{ type: 'Bônus', amount: 16 }])
  assert.ok(!f.totals.paidRubrics.some((r) => r.type === 'Retirada' || r.type === 'IRRF'))
})

test('pagamento individual do acerto depois da saída não reativa contrato ou aumenta salário-base', async () => {
  const saiu = { statusId: 'encerrado', dataDesligamento: '2026-10-05', adicionais: 100 }
  const sb = banco([['p1', saiu], ['p2', saiu], ['p3', {}], ['p4', saiu]], [
    pagamento('a', 'FGTS', 23), pagamento('b', 'Férias', 16), pagamento('c', 'Freelancer (Empreita)', 22, { pagoEm: '2026-12-10', casadoPor: 'descricao' }),
    pagamento('d', 'Salário', 20, { colaboradorId: 'p2' }),
    pagamento('e', 'INSS', 23, { colaboradorId: 'p4', statusErp: 'EM ABERTO' }),
    movimento('lancamentos', 'l', 'hora_extra', 15)
  ])
  const f = await lerFolhaMensal(sb, mes, agora)
  assert.deepEqual(f.rows.map((p) => p.id), ['p1', 'p2', 'p3', 'p4'])
  assert.equal(f.rows[3].pendingPayments[0].amount, 23)
  assert.deepEqual(f.rows[3].payments, [])
  assert.equal(f.rows[3].salary, null)
  const p = f.rows[0]
  assert.equal(p.rosterStatus, 'pagamento_apos_saida')
  assert.equal(p.salary, null)
  assert.equal(p.registeredAllowance, null)
  assert.equal(p.provisions, null)
  assert.deepEqual(p.additions, [])
  assert.deepEqual(p.paidRubrics.map((r) => r.type), ['Férias', 'FGTS', 'Freelancer (Empreita)'])
  assert.deepEqual(p.payments.find((item) => item.type === 'Freelancer (Empreita)'), {
    type: 'Freelancer (Empreita)', account: null, amount: 22, matchedByText: true, paidOn: '2026-12-10', dueOn: null
  })
  assert.equal(f.rows[1].salary, null)
  assert.equal(f.rows[1].paidSalary, 20)
  assert.equal(f.totals.base, 1000)
  assert.equal(f.totals.missingBase, 0)
})

test('preserva a conta original da baixa e confere só o código e nome da mesma competência', async () => {
  const sb = banco([['p1', {}]], [
    pagamento('a', 'Outros', 17, { descricao: 'observação privada · 8.5-Verba de exemplo' }),
    pagamento('b', 'Outros', 2, { descricao: 'sem conta' }),
    pagamento('c', 'Bônus', 8, { statusErp: 'PENDENTE', descricao: '8.5-Verba de exemplo' }),
    pagamento('d', 'Bônus', 12, { statusErp: 'ESTORNADO' }),
    ['planoContas', 'c', { competencia: mes, codigo: '8.5', nome: 'Outro nome no catálogo', valor: 9000 }],
    ['planoContas', 'd', { competencia: '2026-10', codigo: '8.5', nome: 'Anterior' }]
  ])
  const f = await lerFolhaMensal(sb, mes, agora)
  assert.deepEqual(f.rows[0].payments.map(p => p.account), [{code:'8.5', name:'Verba de exemplo'}, null])
  assert.deepEqual(f.rows[0].pendingPayments.map(p => p.amount), [8])
  assert.deepEqual(f.chart, [{code:'8.5', name:'Outro nome no catálogo'}])
  assert.equal(f.rows[0].paidRubrics[0].amount, 19)
  assert.doesNotMatch(JSON.stringify(f), /observação privada|Anterior|9000/)
})

test('concilia viagens, incentivos e custos coletivos sem repetir os pagamentos nem o saldo do pai', async () => {
  const conta = (codigo,nome,valor,folha=true,extra={}) => ['planoContas',codigo,{codigo,nome,valor,folha,competencia:mes,...extra}]
  const classe = (codigo,grupo) => ['classificacaoCustos',codigo,{codigo,classe:grupo}]
  const viagem = (id,status,extra={}) => ['viagens',id,{dataInicio:mes+'-02',colaboradorId:'p1',dias:2,valorTotal:70,status,...extra}]
  const f = await lerFolhaMensal(banco([['p1',{}],['p2',{empresa:'Outra'}]],[
    conta('8','Grupo fictício',90,false),conta('8.1','Encargo fictício',70),conta('8.88','Privada',10),
    conta('9','Custo renumerado',6,true,{equivaleA:'8.1'}), classe('8','encargo'),classe('8.1','encargo'),classe('8.88','rateio'),
    viagem('v1','Concluída',{dataInicio:mes+'-02T12:00:00.000Z'}),viagem('v2','Cancelada'),viagem('v3','Planejada',{colaboradorId:'p2'}),
    viagem('v4','Concluída',{dataInicio:'2026-01-02'}),pagamento('d','Diária',70),pagamento('i','Incentivo de Viagens',12),
    pagamento('g','FGTS',4),pagamento('pend','Diária',7,{statusErp:'PENDENTE'})
  ]),mes,agora)
  assert.equal(f.rows[0].trips.length,1)
  assert.equal(f.rows[0].trips[0].amount,70)
  assert.equal(f.totals.paidDaily,70)
  assert.deepEqual(f.costAccounts.map(c=>[c.code,c.amount]),[['8',10],['8.1',70],['9',6]])
  const { viagensDaFolha,custosContabeis } = await import('../publico/estrategia/verbas-por-tipo.js')
  const h = viagensDaFolha(f,String)
  for(const trecho of ['Diária','Incentivo de Viagens','Pendente','7,00','Concluída']) assert.ok(h.includes(trecho))
  assert.doesNotMatch(h,/Cancelada|FGTS/)
  assert.match(custosContabeis(f,String),/86,00/)
})

test('férias atravessam a competência, excluem o dia de retorno e preservam a competência da baixa', async () => {
  const periodo = (id,inicio,retorno,status='Agendada') => ['ferias',id,{colaboradorId:'p1',dataInicio:inicio,dataRetorno:retorno,status}]
  const bancoRH = banco([['p1',{}]],[
    periodo('f','2026-11-29','2026-12-03'),periodo('anterior','2026-11-20','2026-12-01'),
    periodo('cancelada','2026-12-12','2026-12-20','Cancelada'),periodo('sem-data',null,null,'Em aberto'),
    pagamento('v','Férias',77,{competencia:'2026-11'}),pagamento('p','Férias',45,{statusErp:'PENDENTE'})
  ])
  const f = await lerFolhaMensal(bancoRH,mes,agora)
  assert.deepEqual(f.rows[0].vacations.map(v=>[v.start,v.daysInMonth]),[['2026-11-29',2]])
  assert.deepEqual(f.rows[0].paidRubrics,[])
  const {consultaRubricas} = await import('../publico/estrategia/folha-rubricas.js')
  const html = consultaRubricas('ferias',f,String)
  for(const trecho of ['Férias por funcionário','03/12/2026','2 dia(s)','45,00','Sem base']) assert.ok(html.includes(trecho))
})

test('total mensal reúne todos os pagamentos uma vez e mantém provisão e pendência identificadas', async () => {
  const base=banco([['p1',{}],['p2',{}]],[
    pagamento('s','Salário',300),pagamento('d','Diária',15.34),pagamento('g','FGTS',30),
    pagamento('f','Férias',82.21,{colaboradorId:'p2'}),pagamento('p','Diária',10,{statusErp:'PENDENTE'}),
    movimento('lancamentos','ld','diaria',15.34)
  ])
  const f=await lerFolhaMensal(base,mes,agora)
  const {totalDaFolha}=await import('../publico/estrategia/folha-rubricas.js')
  const html=totalDaFolha(f,String)
  for(const trecho of ['2.015,34','427,55','437,55','345,34','315,34','82,21','10,00','Composição do total pago'])
    assert.ok(html.includes(trecho),trecho)
  assert.doesNotMatch(html,/1\.000,00/)
  f.rows[0].paidRubrics[0].amount=null
  assert.match(totalDaFolha(f,String),/Total pago<\/small><strong>Não informado/)
})
