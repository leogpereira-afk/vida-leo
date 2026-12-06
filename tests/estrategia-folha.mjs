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
    ['c1', 'outro', 'p1']
  )
  const pessoa = agosto.rows.find((r) => r.id === 'p1')
  assert.equal(pessoa.rosterStatus, 'verificar_datas')
  assert.equal(pessoa.salary, null)
  assert.equal(pessoa.baseSource, 'indisponivel')
  assert.equal(pessoa.paidSalary, 220)
  assert.equal(pessoa.paidAdditionsTotal, 10)
  assert.equal(agosto.rows[0].additionsTotal, 35)
  assert.equal(agosto.totals.missingBase, 2)
  const setembro = await lerFolhaMensal(sb, '2026-09', agora)
  assert.deepEqual(
    setembro.rows.map((p) => p.id),
    ['outro']
  )
  assert.equal(setembro.totals.missingBase, 0)
})
