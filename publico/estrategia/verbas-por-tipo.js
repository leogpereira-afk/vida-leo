import { dinheiro } from './folha-rubricas.js?v=verbasRH2'

// Nomes do lançamento variável e do pagamento que representam a mesma verba.
const nomesRH = new Map([
  ['Freelancer (Empreita)', 'Empreita'], ['Limpeza/Faxina', 'Limpeza e faxina'],
  ['Limpeza', 'Limpeza e faxina'], ['Horas Extras', 'Horas extras'],
  ['Bônus de viagem', 'Incentivo de Viagens']
])
const rotulo = tipo => nomesRH.get(tipo) ?? tipo

function total(itens) {
  if (!itens.length) return 'Sem registro'
  if (itens.some(i => !Number.isFinite(i.amount))) return 'Não informado'
  return dinheiro(itens.reduce((s,i) => s + Math.round(i.amount * 100), 0) / 100)
}

function detalheBaixa(item) {
  const data = item.paidOn || item.dueOn
  const quando = data ? (item.paidOn ? 'Pago em ' : 'Vencimento em ') + data.split('-').reverse().join('/') : 'Data não informada'
  return '<li>'+quando+' · '+dinheiro(item.amount)+(item.matchedByText?' · Vínculo por nome ou descrição no RH':'')+'</li>'
}

export function verbasPorTipo(dados, esc) {
  const grupos = new Map()
  for (const pessoa of dados.rows) {
    const lancados = pessoa.additions || []
    const pagos = pessoa.paidRubrics || []
    const tipos = new Set([...lancados,...pagos].map(i=>rotulo(i.type)))
    for (const tipo of tipos) {
      if (!grupos.has(tipo)) grupos.set(tipo,[])
      grupos.get(tipo).push({
        nome:pessoa.person, lancados:lancados.filter(i=>rotulo(i.type)===tipo),
        pagos:pagos.filter(i=>rotulo(i.type)===tipo),
        baixas:(pessoa.payments || []).filter(i=>rotulo(i.type)===tipo)
      })
    }
  }
  const tipos = [...grupos.keys()].sort((a,b)=>a.localeCompare(b,'pt-BR'))
  if (grupos.has('Empreita')) tipos.unshift(...tipos.splice(tipos.indexOf('Empreita'),1))
  const blocos = tipos.map(tipo=>{
    const pessoas = grupos.get(tipo)
    const pagos = pessoas.flatMap(p=>p.pagos)
    const lancados = pessoas.flatMap(p=>p.lancados)
    const resumo = '<span><strong>'+esc(tipo)+'</strong><small>'+pessoas.length+(pessoas.length===1?' pessoa':' pessoas')+'</small></span>'+
      '<span>Lançado <b>'+total(lancados)+'</b></span><span>Pago <b>'+total(pagos)+'</b></span>'
    const linhas = pessoas.map(p=>'<li><strong>'+esc(p.nome)+'</strong><div>Lançado · '+total(p.lancados)+'<br>Pago · '+total(p.pagos)+'</div>'+
      (p.baixas.length?'<ul>'+p.baixas.map(detalheBaixa).join('')+'</ul>':'')+'</li>').join('')
    return '<details class="verba-tipo"><summary>'+resumo+'</summary><ul>'+linhas+'</ul></details>'
  })
  return '<section class="panel folha-equipe"><h3>Verbas por tipo</h3>'+
    (blocos.length?'<p class="rec-note">Abra uma verba para ver quem recebeu. Lançado vem da folha variável. Pago vem do financeiro. O mesmo valor pode aparecer nas duas etapas.</p>'+blocos.join(''):
     '<p class="rec-note">O RH ainda não tem verbas lançadas ou pagas para a Impresilk nesta competência. Escolha outro mês para consultar o histórico.</p>')+'</section>'
}
