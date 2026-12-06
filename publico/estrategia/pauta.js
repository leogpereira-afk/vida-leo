const collections = { log: 'logs', task: 'tasks', decision: 'decisions' }
const restricted = /salari|holerite|contracheque|extrato bancario|dados bancarios|saldo bancari|saldo da conta|saldo em conta|conta bancari|agencia bancari|conta.corrente|chave.pix|r\$\s*\d|remuneracao individual|folha de pagamento|cpf\b/

export function adequadoParaReuniao(item) {
  if (!item || item.private || item.confidential || item.sensitive || item.visibility === 'private' || item.meetingVisible === false) return false
  const detail = item.diaryDetail || {}
  const fields = [item.title, item.sector, item.impact, item.owner, item.fact, item.nextStep, item.blocker,
    detail.fact, detail.impact, detail.nextStep, detail.owner, detail.relatedSectors,
    typeof item.resolution === 'string' ? item.resolution : item.resolution?.text || item.resolution?.title,
    item.delegation?.owner, item.delegation?.request, item.delegation?.response]
  const text = fields.flat().join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return !restricted.test(text)
}

export function pauta(ctx) {
  const state = ctx.state
  function entries() { return state.strategyAgendas?.[state.company] || [] }
  function entity(type, id) {
    if (!Object.hasOwn(collections, type)) return
    return state[collections[type]].find(row => row.id === id && ctx.inScope(row) && adequadoParaReuniao(row))
  }
  function canAgenda(type, id) { return Boolean(entity(type, id)) }
  function agendaItems() {
    return entries().flatMap(({type, id}) => {
      const row = entity(type, id)
      return row ? [{type, id, title:row.title, company:row.company, sector:row.sector}] : []
    })
  }
  function agendaContains(type, id) { return entries().some(row => row.type === type && row.id === id) && canAgenda(type, id) }
  function agendaRemove(type, id) {
    if (state.strategyAgendas?.[state.company]) {
      state.strategyAgendas[state.company] = entries().filter(row => row.type !== type || row.id !== id)
    }
  }
  function handle(cmd, id, el, flows) {
    const match = /^agenda-(add|remove|open)-(log|task|decision)$/.exec(cmd)
    if (!match) return false
    const [, operation, type] = match
    if (!canAgenda(type, id)) return true
    if (operation === 'open') {
      flows.handle(type, id, el)
    } else if (operation === 'remove') {
      agendaRemove(type, id)
      ctx.save(); ctx.close(); ctx.render(); ctx.notify('Assunto retirado da pauta.')
    } else if (agendaContains(type, id)) {
      ctx.go('reuniao')
    } else {
      state.strategyAgendas ||= {}
      state.strategyAgendas[state.company] = [...entries(), {type, id}]
      ctx.save(); ctx.close(); ctx.render(); ctx.notify('Assunto incluído na pauta da reunião.')
    }
    return true
  }
  return { agendaItems, agendaContains, agendaRemove, canAgenda, handle }
}
