import { adequadoParaReuniao } from './pauta.js';
const statuses = {
  aberta: 'Aberta',
  andamento: 'Em andamento',
  aguardando: 'Aguardando',
  concluida: 'Concluída'
}
const filters = {
  todas: 'Todas',
  minhas: 'Minhas',
  delegadas: 'Delegadas',
  vencidas: 'Vencidas',
  semprazo: 'Sem prazo',
  semresponsavel: 'Sem responsável',
  organizar: 'A organizar'
}
const agenda = ['Panorama', 'Decisões', 'Combinados']
const formatDate = value => {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : 'Sem prazo'
}
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export function fluxos(ctx) {
  const { state: s, esc, name, inScope, inPeriod, today } = ctx
  const e = value => esc(String(value ?? ''))
  const task = id => s.tasks.find(item => item.id === id && inScope(item))
  const log = id => s.logs.find(item => item.id === id && inScope(item))
  const decision = id => s.decisions.find(item => item.id === id && inScope(item))
  const logSource = item => item?.logId || (typeof item?.source === 'string' ? item.source : item?.source?.logId) || ''
  const fromLog = id => id && s.tasks.find(item => logSource(item) === id && inScope(item))
  const active = item => item.status !== 'concluida'
  const late = item => Boolean(active(item) && item.due && item.due < today)
  const mine = item => ['leo', 'voce', 'eu', 'leonardo', 'leonardo pereira'].includes(normalize(item.owner))
  const companyName = entity => name(entity.company) || entity.company
  const contextText = entity => [companyName(entity), entity.sector].filter(Boolean).map(e).join(' · ')
  const needsTriage = item => active(item) && (!item.owner || !item.sector || !item.due)
  const statusOf = item => needsTriage(item) && item.status === 'aberta' ? 'A organizar' : statuses[item.status] || 'Aberta'
  const tag = (label, tone = '') => `<span class="fx-tag ${tone}">${e(label)}</span>`
  const button = (label, cmd, id = '', style = 'btn') => `<button type="button" class="${style}" data-cmd="${e(cmd)}" data-id="${e(id)}">${e(label)}</button>`
  const field = (label, inner, wide = false) => `<label class="field${wide ? ' fx-wide' : ''}"><span>${e(label)}</span>${inner}</label>`
  const options = (entries, value) => Object.entries(entries).map(([key, text]) => `<option value="${e(key)}"${key === value ? ' selected' : ''}>${e(text)}</option>`).join('')
  const empty = text => `<p class="empty">${e(text)}</p>`
  const dueText = item => item.due ? (late(item) ? 'Vencida em ' : 'Prazo ') + formatDate(item.due) : 'Sem prazo'
  const byDue = (a, b) => Number(active(b)) - Number(active(a)) || (a.due || '9999').localeCompare(b.due || '9999') || String(a.title).localeCompare(String(b.title), 'pt-BR')
  const getHistory = item => Array.isArray(item.history) ? item.history : []
  const findMeeting = () => s.meetings?.[s.company]
  const liveMeeting = () => findMeeting()?.current
  const presentation = () => s.tab === 'reuniao'
  // Somente assuntos apropriados à projeção entram na pauta.
  const presentable = adequadoParaReuniao
  const saveView = message => { ctx.save(); ctx.close(); ctx.render(); if (message) ctx.notify(message) }
  function bindForm(id, handler) {
    const form = document.getElementById(id)
    form?.addEventListener('submit', event => {
      event.preventDefault()
      if (!form.reportValidity()) return
      const data = Object.fromEntries(new FormData(form).entries())
      Object.keys(data).forEach(key => { data[key] = String(data[key]).trim() })
      for (const input of form.querySelectorAll('[required]')) {
        if (!String(input.value).trim()) { input.focus(); ctx.notify('Preencha o campo destacado.'); return }
      }
      handler(data)
    })
  }
  const formActions = label => `<div class="fx-form-actions"><button type="submit" class="btn primary">${e(label)}</button></div>`
  const titleInput = value => `<input name="title" value="${e(value)}" maxlength="160" required autocomplete="off">`
  const companySelect = (value, locked = false, group = false) => locked
    ? `<span class="fx-fixed">${e(name(value))}</span><input type="hidden" name="company" value="${e(value)}">`
    : `<select name="company" required>${!group && value === 'grupo' ? '<option value="" disabled selected>Selecione a empresa</option>' : ''}${options(group ? {grupo:'Grupo inteiro', ...ctx.companies} : ctx.companies, value)}</select>`
  const sectorInput = (value, required = true) => `<input name="sector" value="${e(value || '')}" maxlength="70" placeholder="Ex.: Operações" ${required ? 'required' : ''}>`
  const dateInput = (value, required = false) => `<input type="date" name="due" value="${e(value || '')}" ${required ? 'required' : ''}>`
  function taskRow(item) {
    return `<button type="button" class="fx-item fx-task" data-cmd="task" data-id="${e(item.id)}">
      <span class="fx-status-dot fx-${e(item.status)}" aria-hidden="true"></span><span class="fx-main"><strong>${e(item.title)}</strong>
      <small>${contextText(item)} · ${e(item.owner || 'Sem responsável')}</small></span>
      <span class="fx-item-end">${tag(statusOf(item), item.status === 'concluida' ? 'fx-ok' : '')}<small class="${late(item) ? 'fx-overdue' : ''}">${e(dueText(item))}</small></span></button>`
  }
  function decisionStatus(item) {
    if (item.resolution) return 'Decidida'
    if (item.delegation?.status === 'aguardando') return 'Aguardando retorno'
    return item.delegation?.status === 'recebido' ? 'Retorno recebido' : 'A decidir'
  }
  function decisionRow(item) {
    return `<button type="button" class="fx-item" data-cmd="decision" data-id="${e(item.id)}">
      <span class="fx-main"><strong>${e(item.title)}</strong><small>${contextText(item)}</small></span>
      <span class="fx-item-end">${tag(decisionStatus(item), item.resolution || item.delegation?.status === 'recebido' ? 'fx-ok' : 'fx-warn')}<small>${e(formatDate(item.due))}</small></span></button>`
  }
  const diaryTypes = {ocorrencia:'Ocorrência', risco:'Risco', avanco:'Avanço', reuniao:'Reunião'}
  const diaryAttention = {atencao:'Pede atenção', decisao:'Decisão pendente', vencida:'Ação vencida', sempasso:'Próximo passo a definir'}

  function diaryDetail(item) {
    const local = item.diaryDetail || {}
    const value = key => local[key] ?? item[key] ?? ''
    const type = normalize(value('type'))
    const related = value('relatedSectors')
    const sectors = (Array.isArray(related) ? related : String(related).split(',')).map(sector => String(sector).trim())
    const unique = new Map()
    for (const sector of sectors) {
      const key = normalize(sector)
      if (key && key !== normalize(item.sector) && !unique.has(key)) unique.set(key, sector)
    }
    return {
      type:Object.hasOwn(diaryTypes,type) ? type : Array.isArray(item.taskIds) || Array.isArray(item.decisionIds) ? 'reuniao' : 'ocorrencia',
      fact:value('fact'), impact:value('impact'), nextStep:value('nextStep'), owner:value('owner'), relatedSectors:[...unique.values()]
    }
  }
  function diaryRecord(item) {
    const fields = diaryDetail(item)
    const linked = fromLog(item.id)
    const decisions = s.decisions.filter(next => next.logId === item.id || item.decisionIds?.includes(next.id))
    const pending = decisions.filter(next => !next.resolution).sort(byDue)
    const nextStep = fields.nextStep || (linked && active(linked) ? linked.title : '') || pending[0]?.title || ''
    const owner = fields.owner || (linked && active(linked) ? linked.owner : '') || pending[0]?.delegation?.owner || ''
    const sectors = [item.sector || 'Sem setor', ...fields.relatedSectors]
    const overdue = Boolean(linked && late(linked))
    const attention = fields.type === 'risco' || overdue || pending.length > 0
    return {item, fields, linked, decisions, pending, nextStep, owner, sectors, overdue, attention}
  }
  function diaryFilter() {
    const saved = s.diaryFilters?.[s.company] || {}
    return {sector:s.diarySectors?.[s.company] || '', type:saved.type || '', attention:saved.attention || '', search:saved.search || ''}
  }
  function diaryMatches(row, filters) {
    if (filters.sector && !row.sectors.some(sector => normalize(sector) === normalize(filters.sector))) return false
    if (filters.type && row.fields.type !== filters.type) return false
    const attention = {atencao:row.attention, decisao:row.pending.length > 0, vencida:row.overdue, sempasso:!row.nextStep}
    if (filters.attention && !attention[filters.attention]) return false
    const words = normalize(filters.search).split(/\s+/).filter(Boolean)
    if (!words.length) return true
    const text = normalize([row.item.title, companyName(row.item), ...row.sectors, diaryTypes[row.fields.type], row.fields.fact, row.fields.impact, row.nextStep, row.owner].join(' '))
    return words.every(word => text.includes(word))
  }
  function diaryCount(count, single, many) {
    return count + ' ' + (count === 1 ? single : many)
  }
  function diaryLogRow(row) {
    const {item, fields, linked, pending, nextStep, overdue} = row
    const meta = [companyName(item), item.sector || 'Sem setor', diaryTypes[fields.type]]
    const markers = []
    if (pending.length) markers.push(tag(diaryCount(pending.length,'decisão pendente','decisões pendentes'),'fx-warn'))
    if (linked) markers.push(tag(overdue ? 'Ação vencida' : 'Ação ' + (statuses[linked.status] || 'vinculada').toLowerCase(), overdue ? 'fx-warn' : ''))
    return `<button type="button" class="fx-item fx-log dy-log" data-cmd="log" data-id="${e(item.id)}">
      <span class="fx-log-dot dy-dot-${fields.type}" aria-hidden="true"></span><span class="fx-main"><small>${e(meta.join(' · '))}</small><strong>${e(item.title)}</strong>
      ${fields.fact || fields.impact ? `<span class="fx-excerpt">${e(fields.fact || fields.impact)}</span>` : ''}
      ${nextStep ? `<span class="dy-next"><b>Próximo passo</b> ${e(nextStep)}</span>` : ''}
      ${markers.length ? `<span class="dy-markers">${markers.join('')}</span>` : ''}</span></button>`
  }
  function diarySections() {
    const filters = diaryFilter()
    const period = s.logs.filter(inScope).filter(item => inPeriod(item.date)).sort((a,b) => String(b.date).localeCompare(String(a.date))).map(diaryRecord)
    const rows = period.filter(row => diaryMatches(row,filters))
    const days = new Map()
    for (const row of rows) {
      const day = String(row.item.date || '').slice(0,10)
      if (!days.has(day)) days.set(day,[])
      days.get(day).push(row)
    }
    const bySector = new Map()
    for (const row of period) {
      for (const sector of row.sectors) {
        const key = normalize(sector)
        if (!bySector.has(key)) bySector.set(key,{sector, count:0, attention:0, latest:row.item.title})
        const summary = bySector.get(key)
        summary.count++
        if (row.attention) summary.attention++
      }
    }
    const sectors = [...bySector.values()].sort((a,b) => b.attention-a.attention || b.count-a.count || a.sector.localeCompare(b.sector,'pt-BR'))
    const filtered = Boolean(filters.sector || filters.type || filters.attention || filters.search)
    const timeline = [...days].map(([day,records]) => `<section class="fx-day"><h3><time datetime="${e(day)}">${e(formatDate(day))}</time></h3><div class="fx-list">${records.map(diaryLogRow).join('')}</div></section>`).join('')
    const decisions = [...new Map(rows.flatMap(row => row.pending.map(item => [item.id,item]))).values()].sort(byDue)
    return `<div class="fx-columns dy-columns"><section class="panel"><div class="section-head"><h2>Linha do tempo</h2><span class="dy-total" role="status">${e(diaryCount(rows.length,'registro','registros'))}</span></div>
      ${timeline || empty(filtered && period.length ? 'Nenhum registro corresponde aos filtros.' : 'Nenhum registro neste período.')}
      ${filtered ? button('Limpar filtros','diary-clear','','btn dy-clear') : ''}</section>
      <aside class="dy-aside"><section class="panel"><div class="section-head"><div><h2>Resumo por setor</h2><p class="sub">Registros do período e assuntos que pedem atenção.</p></div></div>
      <div class="fx-list">${sectors.map(summary => `<button type="button" class="fx-item dy-sector" data-cmd="diary-sector" data-id="${e(summary.sector)}" aria-pressed="${normalize(filters.sector) === normalize(summary.sector)}"><span class="fx-main"><strong>${e(summary.sector)}</strong><small>${e(summary.latest)}</small><span class="dy-sector-count">${e(diaryCount(summary.count,'registro','registros'))}${summary.attention ? ' · ' + summary.attention + ' em atenção' : ''}</span></span><span aria-hidden="true">›</span></button>`).join('') || empty('Nenhum setor com registro no período.')}</div></section>
      <section class="panel"><div class="section-head"><h2>Decisões pendentes</h2>${tag(decisions.length)}</div><div class="fx-list">${decisions.map(decisionRow).join('') || empty('Nenhuma decisão pendente nos registros exibidos.')}</div></section></aside></div>`
  }
  function diaryControl(key,label,entries,selected,placeholder) {
    return field(label,`<select id="dy-${key}" data-diary-filter="${key}"><option value="">${e(placeholder)}</option>${options(entries,selected)}</select>`)
  }
  function diario() {
    const allSectors = new Map()
    for (const item of s.logs.filter(inScope)) {
      for (const sector of [item.sector || 'Sem setor', ...diaryDetail(item).relatedSectors]) {
        const key = normalize(sector)
        if (!allSectors.has(key)) allSectors.set(key,sector)
      }
    }
    const sectors = [...allSectors.values()].sort((a,b) => a.localeCompare(b,'pt-BR'))
    const filters = diaryFilter()
    const selectedSector = allSectors.get(normalize(filters.sector)) || filters.sector
    return `<section class="panel dy-tools"><div class="section-head"><h2>Registros do período</h2>${button('Novo registro','new-log','','btn primary')}</div>
      <div class="dy-filters">${field('Buscar no diário',`<input id="dy-search" type="search" data-diary-filter="search" value="${e(filters.search)}" maxlength="160" placeholder="Buscar fato, setor ou pessoa">`)}
      ${diaryControl('sector','Setor',Object.fromEntries(sectors.map(sector => [sector,sector])),selectedSector,'Todos os setores')}
      ${diaryControl('type','Tipo',diaryTypes,filters.type,'Todos os tipos')}${diaryControl('attention','Acompanhamento',diaryAttention,filters.attention,'Todos os registros')}</div></section>
      <div id="dy-results">${diarySections()}</div>`
  }
  function updateDiaryFilter(key,value) {
    if (key === 'sector') {
      s.diarySectors ||= {}
      s.diarySectors[s.company] = value
    } else {
      s.diaryFilters ||= {}
      s.diaryFilters[s.company] = {...s.diaryFilters[s.company], [key]:value}
    }
    ctx.save()
    const results = document.getElementById('dy-results')
    if (results) results.innerHTML = diarySections()
  }
  document.addEventListener('input', event => {
    if (event.target.matches('#dy-search') && s.tab === 'diario') updateDiaryFilter('search',event.target.value)
  })
  document.addEventListener('change', event => {
    const field = event.target.dataset.diaryFilter
    if (s.tab === 'diario' && ['sector','type','attention'].includes(field)) updateDiaryFilter(field,event.target.value)
  })
  function handleDiaryDetail(action,id,el) {
    if (action === 'diary-sector') {
      const sector = normalize(diaryFilter().sector) === normalize(id) ? '' : id
      const select = document.getElementById('dy-sector')
      if (select) select.value = sector
      updateDiaryFilter('sector',sector)
      if (el) select?.focus({preventScroll:true})
    } else if (action === 'diary-clear') {
      s.diarySectors ||= {}
      s.diarySectors[s.company] = ''
      if (s.diaryFilters) delete s.diaryFilters[s.company]
      ctx.save(); ctx.render()
      document.getElementById('dy-search')?.focus({preventScroll:true})
    } else if (action === 'diary-edit') {
      editDiaryDetail(id)
    } else if (action === 'diary-decision') {
      requestDiaryDecision(id)
    } else return false
    return true
  }
  const taskPriorities = {alta:'Alta', normal:'Normal', baixa:'Baixa'}
  const taskFilters = {
    todas:filters.todas, hoje:'Hoje', semana:'Próximos 7 dias', vencidas:filters.vencidas,
    bloqueadas:'Impedimentos e retornos', organizar:filters.organizar,
    minhas:filters.minhas, delegadas:filters.delegadas, semprazo:filters.semprazo, semresponsavel:filters.semresponsavel
  }
  const taskPriority = item => Object.hasOwn(taskPriorities, item.priority) ? item.priority : 'normal'
  const hasObstacle = item => active(item) && Boolean(item.blocker || item.status === 'aguardando')
  const taskPrefs = () => s.actionViews?.[s.company] || {}
  const nextWeekEnd = new Date(today + 'T12:00:00Z')
  nextWeekEnd.setUTCDate(nextWeekEnd.getUTCDate() + 7)
  const lastUpcomingDay = nextWeekEnd.toISOString().slice(0,10)

  function acaoFiltrada(item, filter) {
    if (filter === 'minhas') return mine(item)
    if (filter === 'delegadas') return Boolean(item.owner) && !mine(item)
    if (filter === 'vencidas') return late(item)
    if (filter === 'semresponsavel') return active(item) && !item.owner
    if (filter === 'organizar') return needsTriage(item)
    if (filter === 'semprazo') return active(item) && !item.due
    if (filter === 'hoje') return active(item) && item.due === today
    if (filter === 'semana') return active(item) && item.due > today && item.due <= lastUpcomingDay
    if (filter === 'bloqueadas') return hasObstacle(item)
    return true
  }
  function taskWindow(item) {
    if (!active(item)) return 'concluidas'
    if (!item.due) return 'semprazo'
    if (late(item)) return 'vencidas'
    if (item.due === today) return 'hoje'
    if (item.due <= lastUpcomingDay) return 'semana'
    return 'futuras'
  }
  function actionCard(item, board) {
    const priority = taskPriority(item)
    const labels = []
    if (!board) labels.push(tag(statusOf(item)))
    if (priority !== 'normal') labels.push(tag('Prioridade ' + taskPriorities[priority].toLowerCase(), priority === 'alta' ? 'fx-warn' : ''))
    const obstacle = hasObstacle(item) ? item.blocker || 'Retorno pendente' : ''
    const context = [s.company === 'grupo' ? companyName(item) : '', item.sector, item.owner || 'Sem responsável'].filter(Boolean).join(' · ')
    return `<button type="button" class="fx-item ax-card" data-cmd="task" data-id="${e(item.id)}">
      <span class="fx-main"><strong>${e(item.title)}</strong><small>${e(context)}</small>
      ${obstacle ? `<span class="ax-obstacle">${e(item.blocker ? 'Impedimento · ' + obstacle : obstacle)}</span>` : ''}
      ${active(item) && item.nextStep ? `<span class="ax-next">Próximo passo · ${e(item.nextStep)}</span>` : ''}</span>
      <span class="ax-end"><span class="ax-due ${late(item) ? 'ax-late' : ''}">${e(item.due === today && active(item) ? 'Vence hoje' : dueText(item))}</span>
      ${labels.length ? `<span class="ax-tags">${labels.join('')}</span>` : ''}</span></button>`
  }
  function actionGroups(rows, board) {
    if (!rows.length) return empty('Nenhuma ação corresponde aos filtros selecionados.')
    const groups = board ? statuses : {
      vencidas:'Vencidas', hoje:'Para hoje', semana:'Próximos 7 dias', futuras:'Mais adiante', semprazo:'Sem prazo', concluidas:'Concluídas'
    }
    const buckets = Object.fromEntries(Object.keys(groups).map(key => [key, []]))
    for (const item of rows) {
      const key = board ? (Object.hasOwn(statuses,item.status) ? item.status : 'aberta') : taskWindow(item)
      buckets[key].push(item)
    }
    return `<div class="${board ? 'ax-board' : 'ax-dates'}">${Object.entries(groups).map(([key,label]) => {
      const batch = buckets[key]
      if (!board && !batch.length) return ''
      return `<section class="ax-group ax-group-${key}"><h3>${e(label)}<span class="ax-count">${batch.length}</span></h3>
        <div class="fx-list">${batch.map(item => actionCard(item,board)).join('') || '<span class="ax-no-cards">Sem ações</span>'}</div></section>`
    }).join('')}</div>`
  }
  function acoes() {
    const scope = s.tasks.filter(inScope)
    const prefs = taskPrefs()
    const selected = Object.hasOwn(taskFilters, s.taskFilter) ? s.taskFilter : 'todas'
    const scoped = scope.filter(item => (!prefs.priority || taskPriority(item) === prefs.priority) && (!prefs.owner || normalize(item.owner) === prefs.owner))
    const priorityOrder = {alta:0,normal:1,baixa:2}
    const rows = scoped.filter(item => acaoFiltrada(item, selected)).sort((a,b) =>
      (a.due || '9999').localeCompare(b.due || '9999') || priorityOrder[taskPriority(a)] - priorityOrder[taskPriority(b)] || byDue(a,b))
    const board = prefs.layout === 'quadro'
    const extra = [prefs.priority && 'Prioridade ' + taskPriorities[prefs.priority]?.toLowerCase(), prefs.owner && (scope.find(item => normalize(item.owner) === prefs.owner)?.owner || prefs.owner)].filter(Boolean)
    return `<section class="panel ax-panel"><div class="section-head"><h2>Ações e responsáveis</h2>${button('Nova ação', 'new-task','','btn primary')}</div>
      <div class="ax-tools"><div class="ax-switch" role="group" aria-label="Visualização das ações">${['lista','quadro'].map((id,i) =>
        `<button type="button" data-cmd="task-view" data-id="${id}" aria-pressed="${i === Number(board)}">${['Lista por prazo','Quadro por situação'][i]}</button>`).join('')}</div>
        ${button(extra.length ? 'Filtros (' + extra.length + ')' : 'Filtros','task-options')}</div>
      ${extra.length ? `<div class="ax-applied"><span>${extra.map(e).join(' · ')}</span>${button('Limpar filtros','task-clear','','ax-clear')}</div>` : ''}
      <div class="ax-cuts" role="group" aria-label="Filtrar ações">${Object.entries(taskFilters).map(([id,label]) =>
        `<button type="button" class="chip" data-cmd="task-filter" data-id="${id}" aria-pressed="${selected === id}">${e(label)} <span class="fx-count">${scoped.filter(item => acaoFiltrada(item,id)).length}</span></button>`).join('')}</div>
      ${actionGroups(rows, board)}</section>`
  }
  function saveTaskPrefs(patch) {
    s.actionViews ||= {}
    s.actionViews[s.company] = {...taskPrefs(), ...patch}
    ctx.save()
    ctx.render()
  }
  function openTaskOptions() {
    const prefs = taskPrefs()
    const owners = new Map()
    for (const item of s.tasks.filter(inScope)) {
      const key = normalize(item.owner)
      if (key && !owners.has(key)) owners.set(key,item.owner)
    }
    const ownerChoices = [...owners].sort((a,b) => a[1].localeCompare(b[1],'pt-BR'))
    ctx.modal('Filtrar ações', `<form id="fx-task-options"><div class="form-grid">
      ${field('Prioridade', `<select name="priority">${options({'':'Todas as prioridades',...taskPriorities},prefs.priority || '')}</select>`)}
      ${field('Responsável', `<select name="owner"><option value="">Todos os responsáveis</option>${ownerChoices.map(([key,label]) => `<option value="${e(key)}" ${key === prefs.owner ? 'selected' : ''}>${e(label)}</option>`).join('')}</select>`)}
      </div>${formActions('Aplicar filtros')}</form>`)
    bindForm('fx-task-options', data => {
      ctx.close()
      saveTaskPrefs({priority:data.priority, owner:data.owner})
    })
  }
  function handleActionDetail(action, id, el) {
    switch (action) {
      case 'task-view':
        if (['lista','quadro'].includes(id)) saveTaskPrefs({layout:id})
        break
      case 'task-filter':
        if (Object.hasOwn(taskFilters,id)) {
          const offset = el?.closest('.ax-cuts')?.scrollLeft || 0
          s.taskFilter = id
          ctx.save()
          ctx.render()
          const selected = el && document.querySelector('.ax-cuts button[aria-pressed=true]')
          if (selected) {
            selected.parentElement.scrollLeft = offset
            selected.focus({preventScroll:true})
          }
        }
        break
      case 'task-options': openTaskOptions(); break
      case 'task-clear':
        s.taskFilter = 'todas'
        saveTaskPrefs({priority:'',owner:''})
        break
      case 'task-progress': if (!presentation()) openTaskProgress(id); break
      default: return false
    }
    return true
  }
  function diaryFields(current) {
    return `${field('Tipo de registro',`<select name="type">${options(diaryTypes,current.type)}</select>`)}
      ${field('Responsável pelo acompanhamento',`<input name="owner" maxlength="80" value="${e(current.owner)}" placeholder="Nome da pessoa">`)}
      ${field('Fato observado',`<textarea name="fact" rows="2" maxlength="1500" placeholder="O que aconteceu?">${e(current.fact)}</textarea>`,true)}
      ${field('Impacto ou contexto',`<textarea name="impact" rows="2" maxlength="2000">${e(current.impact)}</textarea>`,true)}
      ${field('Próximo passo',`<textarea name="nextStep" rows="2" maxlength="500" placeholder="Qual é o próximo encaminhamento?">${e(current.nextStep)}</textarea>`,true)}
      ${field('Outros setores envolvidos',`<input name="relatedSectors" maxlength="240" value="${e(current.relatedSectors.join(', '))}" placeholder="Separe os setores por vírgula">`,true)}`
  }
  function submittedDiaryFields(data,sector) {
    return diaryDetail({sector,type:data.type, fact:data.fact, impact:data.impact, nextStep:data.nextStep, owner:data.owner, relatedSectors:data.relatedSectors})
  }
  function createDiaryDecision(item,data) {
    s.decisions.unshift({id:ctx.uid(), company:item.company, sector:item.sector, title:data.question, impact:diaryDetail(item).impact, due:data.due, logId:item.id})
  }
  function newLog() {
    ctx.modal('Novo registro no diário', `<form id="fx-log-form"><div class="form-grid">
      ${field('Título do registro', titleInput(''), true)}${field('Empresa', companySelect(s.company))}${field('Setor principal', sectorInput(''))}
      ${field('Data do registro', `<input type="date" name="date" value="${e(today)}" required>`)}<div class="fx-wide dy-form-grid">${diaryFields(diaryDetail({}))}</div>
      ${field('Decisão necessária (opcional)', '<input name="question" maxlength="160" placeholder="O que precisa ser decidido?">', true)}
      ${field('Prazo da decisão (opcional)', dateInput(''))}</div>${formActions('Salvar registro')}</form>`)
    bindForm('fx-log-form', data => {
      const entry = {id:ctx.uid(), company:data.company, sector:data.sector, date:data.date, title:data.title, ...submittedDiaryFields(data,data.sector)}
      s.logs.unshift(entry)
      if (data.question) createDiaryDecision(entry,data)
      saveView('Registro salvo no diário.')
    })
  }
  function editDiaryDetail(id) {
    const item = log(id)
    if (!item || presentation()) return
    ctx.modal('Complementar registro',`<form id="dy-edit-form"><p class="fx-origin">${e(item.title)} · ${contextText(item)}</p>
      <div class="form-grid dy-form-grid">${diaryFields(diaryDetail(item))}</div>${formActions('Salvar complemento')}</form>`)
    bindForm('dy-edit-form',data => {
      item.diaryDetail = {...item.diaryDetail,...submittedDiaryFields(data,item.sector)}
      ctx.save(); ctx.render(); showLog(id); ctx.notify('Complemento salvo no diário.')
    })
  }
  function requestDiaryDecision(id) {
    const item = log(id)
    if (!item || presentation()) return
    const existing = diaryRecord(item).pending[0]
    if (existing) { showDecision(existing.id); return }
    ctx.modal('Solicitar decisão',`<form id="dy-decision-form"><p class="fx-origin">${e(item.title)} · ${contextText(item)}</p><div class="form-grid">
      ${field('O que precisa ser decidido?', '<input name="question" maxlength="160" required>')}
      ${field('Prazo da decisão (opcional)',dateInput(''))}</div>${formActions('Registrar decisão pendente')}</form>`)
    bindForm('dy-decision-form',data => {
      if (!diaryRecord(item).pending.length) createDiaryDecision(item,data)
      ctx.save(); ctx.render(); showLog(id); ctx.notify('Decisão vinculada ao registro.')
    })
  }
  const detail = (label, value) => `<div><dt>${e(label)}</dt><dd>${e(value || '—')}</dd></div>`
  function minutesForLog(item) {
    return s.meetings?.[item?.company]?.history?.find(record => record.logId === item.id)
  }
  function showLog(id) {
    const item = log(id)
    if (!item) return
    const meeting = presentation()
    const row = diaryRecord(item)
    const minutes = minutesForLog(item)
    const {fields} = row
    const safe = presentable(item) && presentable({title:[fields.fact,fields.impact,fields.nextStep,fields.owner,...fields.relatedSectors].join(' ')})
    if (meeting && !safe) return
    const decisions = row.decisions.filter(next => !meeting || presentable(next))
    const linked = row.linked && (!meeting || presentable(row.linked)) ? row.linked : null
    const agreements = Array.isArray(item.taskIds) ? item.taskIds.map(task).filter(next => next && (!meeting || presentable(next))) : []
    const fallbackTask = linked && active(linked) ? linked : null
    const fallbackDecision = decisions.find(next => !next.resolution)
    const nextStep = fields.nextStep || fallbackTask?.title || fallbackDecision?.title || 'A definir'
    const owner = fields.owner || fallbackTask?.owner || fallbackDecision?.delegation?.owner || 'A definir'
    const allowed = safe && (ctx.canAgenda?.('log',id) ?? true)
    const onAgenda = ctx.agendaContains?.('log',id)
    const agendaButton = !meeting && allowed ? (onAgenda ? tag('Na pauta da reunião','fx-ok') : button('Levar à reunião','agenda-add-log',id)) : ''
    const prose = (heading,text) => text ? `<h4>${e(heading)}</h4><p class="fx-prose">${e(text)}</p>` : ''
    ctx.modal('Registro do diário', `<div class="fx-detail"><span class="eyebrow">${contextText(item)} · ${e(formatDate(item.date))}</span>
      <h3>${e(item.title)}</h3><span class="dy-markers">${tag(diaryTypes[fields.type],fields.type === 'risco' ? 'fx-warn' : '')}${fields.relatedSectors.length ? tag('Envolve ' + fields.relatedSectors.join(', ')) : ''}</span>
      ${minutes && !meeting ? button('Abrir ata da reunião','log-meeting',id) : ''}
      ${prose('Fato observado',fields.fact)}${prose('Impacto ou contexto',fields.impact)}
      <dl class="fx-facts dy-facts">${detail('Próximo passo',nextStep)}${detail('Responsável',owner)}</dl>
      ${decisions.length ? `<h4>Decisões vinculadas</h4><div class="fx-list">${decisions.map(decisionRow).join('')}</div>` : ''}
      ${agreements.length ? `<h4>Combinados da reunião</h4><div class="fx-list">${agreements.map(taskRow).join('')}</div>` : ''}
      ${!meeting ? `<div class="dy-origin">${item.originRef ? button('Ver registro de origem','log-source',id) : '<span class="sub">Registro da Central</span>'}${button('Complementar registro','diary-edit',id)}</div>` : ''}
      <div class="fx-form-actions">${agendaButton}${!meeting && !row.pending.length ? button('Solicitar decisão','diary-decision',id) : ''}
      ${linked ? button('Abrir ação vinculada','task',linked.id,'btn primary') : (!meeting ? button('Transformar em ação','new-task',id,'btn primary') : '')}</div></div>`)
  }
  function showSource(id) {
    const entry = log(id)
    if (!entry?.originRef || presentation()) return
    const origin = entry.originRef
    ctx.modal('Registro de origem', `<div class="fx-detail"><span class="eyebrow">Fonte demonstrativa</span><h3>${e(entry.title)}</h3>
      <dl class="fx-facts">${detail('Sistema de origem',origin.system)}${detail('Data do registro',formatDate(entry.date))}${detail('Referência',origin.record)}</dl>
      ${entry.fact ? `<h4>Fato na origem</h4><p class="fx-prose">${e(entry.fact)}</p>` : ''}${entry.impact ? `<h4>Contexto na origem</h4><p class="fx-prose">${e(entry.impact)}</p>` : ''}
      <div class="fx-form-actions">${button('Voltar ao registro do diário','log',id)}</div></div>`)
  }
  function openTaskForm(id = '', existing = null, meeting = false, resolved = null) {
    const source = log(id)
    const linked = fromLog(id)
    if (linked && !existing) { showTask(linked.id); return }
    const base = existing || resolved || source || {}
    const company = base.company || s.company
    const quick = !meeting
    const sourceTracking = !presentation() && !existing ? source : null
    const initialOwner = sourceTracking?.diaryDetail?.owner ?? existing?.owner ?? sourceTracking?.owner ?? ''
    const initialStep = sourceTracking?.diaryDetail?.nextStep ?? existing?.nextStep ?? sourceTracking?.nextStep ?? ''
    ctx.modal(existing ? 'Editar ação' : meeting ? 'Novo combinado' : 'Nova ação', `<form id="fx-task-form">
      ${source && (!presentation() || presentable(source)) ? `<p class="fx-origin">Origem no diário · ${e(source.title)}</p>` : ''}
      <div class="form-grid">${field('Ação', titleInput(existing?.title || resolved?.title || source?.title || ''), true)}
      ${field('Empresa', companySelect(company, Boolean(source) || (meeting && s.company !== 'grupo'), quick))}${field(quick ? 'Setor (opcional)' : 'Setor', sectorInput(base.sector || '', !quick))}
      ${field(quick ? 'Responsável (opcional)' : 'Responsável', `<input name="owner" value="${e(initialOwner)}" maxlength="80" placeholder="Nome da pessoa" ${quick ? '' : 'required'}>`)}
      ${field(meeting ? 'Prazo do combinado' : 'Prazo (opcional)', dateInput(existing?.due || resolved?.due, meeting))}
      ${field('Situação', `<select name="status">${options(statuses, existing?.status || 'aberta')}</select>`)}
      ${!presentation() ? field('Prioridade', `<select name="priority">${options(taskPriorities, taskPriority(base))}</select>`) : ''}</div>
      ${!presentation() ? `<details class="ax-form-details" ${existing || initialStep ? 'open' : ''}><summary>Próximo passo e impedimento</summary><div class="form-grid">
        ${field('Próximo passo', `<textarea name="nextStep" maxlength="500" rows="2" placeholder="Qual é a próxima providência?">${e(initialStep)}</textarea>`,true)}
        ${field('Impedimento ou retorno aguardado', `<textarea name="blocker" rows="2" maxlength="400" placeholder="O que falta para avançar?">${e(base.blocker)}</textarea>`,true)}
        </div></details>` : ''}
      ${existing ? field('Observação para o histórico (opcional)', '<textarea name="note" rows="2" maxlength="800"></textarea>', true) : ''}
      ${quick && !existing ? '<p class="fx-help">Basta o título para guardar a ação. Você pode completar os dados em A organizar.</p>' : ''}
      ${formActions(existing ? 'Salvar alterações' : meeting ? 'Adicionar combinado' : 'Criar ação')}</form>`)
    bindForm('fx-task-form', data => {
      let origin = source?.id || ''
      const tracking = {
        priority:Object.hasOwn(taskPriorities,data.priority) ? data.priority : taskPriority(base),
        nextStep:data.nextStep ?? existing?.nextStep ?? '',
        blocker:data.blocker ?? existing?.blocker ?? ''
      }
      if (existing) {
        const changes = []
        const dueChange = (existing.due || '') !== data.due ? {fromDue:existing.due || '',toDue:data.due} : null
        if (dueChange) changes.push(`Prazo reprogramado de ${formatDate(existing.due)} para ${formatDate(data.due)}.`)
        if ((existing.owner || '') !== data.owner) changes.push(`Responsável alterado de ${existing.owner || 'sem responsável'} para ${data.owner || 'sem responsável'}.`)
        if (existing.status !== data.status) changes.push(`Situação alterada para ${statuses[data.status]}.`)
        if (taskPriority(existing) !== tracking.priority) changes.push(`Prioridade alterada para ${taskPriorities[tracking.priority].toLowerCase()}.`)
        if ((existing.nextStep || '') !== tracking.nextStep) changes.push(tracking.nextStep ? 'Próximo passo · ' + tracking.nextStep : 'Próximo passo removido.')
        if ((existing.blocker || '') !== tracking.blocker) changes.push(tracking.blocker ? 'Impedimento · ' + tracking.blocker : 'Impedimento retirado.')
        if (existing.sector !== data.sector || existing.title !== data.title || existing.company !== data.company) changes.push('Dados da ação atualizados.')
        if (data.note) changes.push(data.note)
        if (changes.length) existing.history = [...getHistory(existing), {date:today, text:changes.join(' '), ...dueChange}]
        if (existing.status !== data.status) recordCompletion(existing, data.status)
        Object.assign(existing, {title:data.title, sector:data.sector, company:data.company, owner:data.owner, due:data.due, status:data.status, ...tracking})
      } else {
        if (origin && fromLog(origin)) { showTask(fromLog(origin).id); return }
        if (meeting) {
          origin = ctx.uid()
          s.logs.unshift({id:origin, company:data.company, sector:data.sector, title:data.title, date:today, impact:'Combinado registrado na reunião.'})
        }
        const item = {id:ctx.uid(), title:data.title, sector:data.sector, company:data.company, owner:data.owner, due:data.due, status:data.status, ...tracking, source:origin, created:today, history:[{date:today, text:meeting ? 'Combinado registrado na reunião.' : 'Ação criada.'}]}
        recordCompletion(item, data.status)
        s.tasks.unshift(item)
        if ((meeting || (resolved && presentation())) && liveMeeting()) liveMeeting().tasks.push(item.id)
      }
      saveView(existing ? 'Ação atualizada.' : meeting ? 'Combinado adicionado à pauta e às ações.' : 'Ação criada.')
    })
  }
  function recordCompletion(item, status) {
    if (status === 'concluida') { item.completed = today; item.completedAt = today }
    else { delete item.completed; delete item.completedAt }
  }
  function historyMarkup(history) {
    return history.slice().reverse().map(entry => {
      const label = typeof entry === 'string' ? entry : entry.text || entry.note || entry.description || entry.label || ''
      return `<li>${entry.date ? `<small>${e(formatDate(entry.date))}</small>` : ''}<span>${e(label)}</span></li>`
    }).join('')
  }
  function showTask(id) {
    const item = task(id)
    if (!item || (presentation() && !presentable(item))) return
    const origin = log(logSource(item))
    const meeting = presentation()
    const scheduled = !meeting && ctx.agendaContains?.('task',id)
    const canSchedule = !meeting && presentable(item) && (ctx.canAgenda?.('task',id) ?? true)
    const history = getHistory(item).filter(Boolean).slice().sort((a,b) => String(a.date || '').localeCompare(String(b.date || '')))
    ctx.modal('Acompanhamento da ação', `<div class="fx-detail"><span class="eyebrow">${contextText(item)}</span><h3>${e(item.title)}</h3>
      <dl class="fx-facts">${detail('Responsável', item.owner || 'Sem responsável')}${detail('Prazo', formatDate(item.due))}${detail('Situação',statusOf(item))}${!meeting ? detail('Prioridade',taskPriorities[taskPriority(item)]) : ''}</dl>
      ${!meeting ? `<div class="ax-tracking"><div><h4>Próximo passo</h4><p>${e(item.nextStep || 'A definir')}</p></div>
        ${item.blocker || hasObstacle(item) ? `<div class="ax-hold"><h4>Impedimento ou retorno aguardado</h4><p>${e(item.blocker || 'Retorno pendente. Registre quem precisa responder e o que falta para avançar.')}</p></div>` : ''}</div>` : ''}
      ${!meeting && origin ? `<p>${button('Ver origem no diário','log',origin.id)}</p>` : ''}
      <div class="fx-form-actions ax-detail-actions">${!meeting ? button('Registrar andamento','task-progress',id) + button('Editar / reprogramar','edit-task',id) : ''}
        ${scheduled ? '<span class="fx-tag fx-ok">Na pauta da reunião</span>' : canSchedule ? button('Levar à reunião','agenda-add-task',id) : ''}
        ${active(item) ? button('Concluir ação','finish-task',id,'btn primary') : button('Reabrir ação','reopen-task',id)}</div>
      ${!meeting ? `<h4>Histórico</h4><ol class="fx-history">${historyMarkup(history) || '<li>Sem atualizações registradas.</li>'}</ol>` : ''}</div>`)
  }
  function openTaskProgress(id) {
    const item = task(id)
    if (!item) return
    ctx.modal('Registrar andamento', `<form id="fx-task-progress"><p class="fx-origin">${e(item.title)}</p><div class="form-grid">
      ${field('Data do andamento', `<input type="date" name="date" value="${e(today)}" max="${e(today)}" required>`)}
      ${field('O que aconteceu?', '<textarea name="note" rows="3" maxlength="800" required></textarea>')}</div>
      <div class="fx-form-actions">${button('Voltar à ação','task',id)}<button class="btn primary" type="submit">Salvar andamento</button></div></form>`)
    bindForm('fx-task-progress', data => {
      item.history = [...getHistory(item), {date:data.date, text:data.note, type:'andamento'}]
      ctx.save()
      ctx.render()
      showTask(id)
      ctx.notify('Andamento registrado.')
    })
  }
  function showDecision(id) {
    const item = decision(id)
    if (!item || (presentation() && !presentable(item))) return
    const origin = log(item.logId)
    const candidate = fromLog(item.logId)
    const meeting = presentation()
    const linked = candidate && (!meeting || presentable(candidate)) ? candidate : null
    const res = item.resolution
    const resultText = typeof res === 'string' ? res : res?.text || res?.title || ''
    ctx.modal('Decisão', `<div class="fx-detail"><span class="eyebrow">${contextText(item)}</span><h3>${e(item.title)}</h3>
      ${item.impact && !meeting ? `<p class="fx-prose">${e(item.impact)}</p>` : ''}
      <dl class="fx-facts">${detail('Prazo da decisão',formatDate(item.due))}${detail('Situação',decisionStatus(item))}</dl>
      ${!meeting && ctx.canAgenda('decision',id) ? (ctx.agendaContains('decision',id) ? tag('Na pauta da reunião','fx-ok') : button('Levar à reunião','agenda-add-decision',id)) : ''}
      ${origin && !meeting ? button('Ver origem no diário','log',origin.id) : ''}
      ${item.delegation ? `<h4>Delegação</h4><dl class="fx-facts">${detail('Responsável pelo retorno',item.delegation.owner)}${detail('Prazo de retorno',formatDate(item.delegation.due))}</dl>${!meeting && item.delegation.request ? `<p class="fx-prose">${e(item.delegation.request)}</p>` : ''}${item.delegation.status === 'recebido' ? `<h4>Retorno recebido em ${e(formatDate(item.delegation.returnedAt))}</h4><p class="fx-prose">${e(item.delegation.response)}</p>` : ''}` : ''}
      ${!res ? `<div class="fx-form-actions">${button(item.delegation ? 'Alterar delegação' : 'Delegar decisão','delegate-decision',id)}${item.delegation?.status === 'aguardando' ? button('Registrar retorno','return-decision',id) : ''}</div>` : ''}
      ${!meeting && item.history?.length ? `<details class="fx-archive"><summary>Histórico da decisão</summary><ol class="fx-history">${historyMarkup(item.history)}</ol></details>` : ''}
      ${res ? `<h4>Decisão registrada</h4><p class="fx-prose">${e(resultText)}</p><div class="fx-form-actions">${linked ? button('Abrir ação vinculada','task',linked.id) : button('Criar ação da decisão','decision-task',id,'btn primary')}</div>`
      : `<form id="fx-decision-form">${field('Decisão tomada','<textarea name="resolution" rows="3" required maxlength="1000" placeholder="Registre o que ficou definido"></textarea>')}
        ${!linked ? '<label class="fx-check"><input type="checkbox" name="create"> Criar ação de acompanhamento em seguida</label>' : ''}
        ${formActions('Registrar decisão')}</form>`}</div>`)
    if (!res) bindForm('fx-decision-form', data => {
      if (item.resolution) { showDecision(id); return }
      item.resolution = data.resolution
      item.resolvedAt = today
      item.history = [...getHistory(item), {date:today, text:'Decisão registrada. ' + data.resolution}]
      if (!item.logId || !log(item.logId)) {
        item.logId = ctx.uid()
        s.logs.unshift({id:item.logId, company:item.company, sector:item.sector, title:item.title, date:today, impact:item.impact || data.resolution})
      }
      if (meeting && liveMeeting() && !liveMeeting().decisions.includes(id)) liveMeeting().decisions.push(id)
      saveView('Decisão registrada.')
      if (data.create) openTaskForm(item.logId, null, false, item)
    })
  }
  function delegateDecision(id, returning) {
    const item = decision(id)
    if (!item || item.resolution || (presentation() && !presentable(item))) return
    const current = item.delegation
    if (returning && current?.status !== 'aguardando') return
    ctx.modal(returning ? 'Registrar retorno' : 'Delegar decisão', `<form id="fx-delegate-form"><p class="fx-origin">${e(item.title)}</p><div class="form-grid">
      ${returning ? field('Retorno de ' + current.owner, '<textarea name="response" rows="4" maxlength="1200" required></textarea>', true)
        : field('Quem deve retornar?', `<input name="owner" maxlength="80" value="${e(current?.owner)}" required>`) + field('Prazo de retorno', dateInput(current?.due || item.due, true)) + field('Orientação (opcional)', `<textarea name="request" rows="3" maxlength="1000">${e(current?.request)}</textarea>`, true)}
      </div>${formActions(returning ? 'Salvar retorno' : 'Salvar delegação')}</form>`)
    bindForm('fx-delegate-form', data => {
      if (returning) {
        if (item.delegation?.status !== 'aguardando') return
        Object.assign(item.delegation, {status:'recebido', response:data.response, returnedAt:today})
        item.history = [...getHistory(item), {date:today,text:'Retorno de ' + current.owner + '. ' + data.response}]
      } else {
        item.delegation = {owner:data.owner,due:data.due,request:data.request,delegatedAt:today,status:'aguardando'}
        item.history = [...getHistory(item), {date:today,text:'Delegada a ' + data.owner + ' para retorno até ' + formatDate(data.due) + '.' + (data.request ? ' ' + data.request : '')}]
      }
      if (presentation() && liveMeeting() && !liveMeeting().decisions.includes(id)) liveMeeting().decisions.push(id)
      ctx.save(); ctx.render()
      if (!presentation() || presentable(item)) showDecision(id)
      else ctx.close()
      ctx.notify(returning ? 'Retorno registrado.' : 'Decisão delegada.')
    })
  }
  function publicScope(items) {
    return items.filter(inScope).filter(presentable)
  }
  function meetingSlot() {
    s.meetings ||= {}
    return s.meetings[s.company] ||= {current:null, history:[]}
  }
  const topicNames = {log:'Registro do diário', task:'Ação', decision:'Decisão'}
  const topicStates = {pendente:'A discutir', tratado:'Tratado', adiado:'Adiado'}
  const sourceFor = (type, id) => ({log,task,decision})[type]?.(id)
  const safeText = value => typeof value === 'string' && presentable({title:value}) ? value : ''
  const projectionItem = item => presentable(item) && (!item.resolution || presentable({title:typeof item.resolution === 'string' ? item.resolution : item.resolution.text || item.resolution.title || ''}))
  const taskFacts = item => ({id:item.id, title:item.title, company:item.company, sector:item.sector, owner:item.owner || '', due:item.due || '', status:item.status || 'aberta'})
  function publicTopics() {
    return (ctx.agendaItems?.() || []).filter(item => {
      const source = sourceFor(item.type,item.id)
      return source && inScope(source) && projectionItem(source) && presentable(item)
    })
  }
  function validForRoom(...values) {
    if (values.every(value => !value || safeText(value))) return true
    ctx.notify('Este texto contém informação reservada. Use uma descrição própria para a reunião.')
    return false
  }
  function startMeeting() {
    const slot = meetingSlot()
    if (!slot.current) {
      slot.current = {id:ctx.uid(), date:today, step:0, notes:'', tasks:[], decisions:[], reviews:[], discussions:[], ...slot.preparation}
      delete slot.preparation
    }
    ctx.save(); ctx.render()
  }
  function meetingPlan() {
    const slot = meetingSlot()
    const plan = slot.current || slot.preparation || {}
    ctx.modal('Preparar reunião', `<form id="fx-meeting-plan"><div class="form-grid">
      ${field('Objetivo da reunião',`<textarea name="purpose" rows="2" maxlength="300" placeholder="Qual resultado a equipe precisa alcançar?">${e(safeText(plan.purpose))}</textarea>`,true)}
      ${field('Participantes (opcional)',`<input name="attendees" maxlength="300" value="${e(safeText(plan.attendees))}" placeholder="Nomes ou equipes">`,true)}
      ${field('Próxima revisão (opcional)',`<input type="date" name="nextReview" value="${e(plan.nextReview)}">`)}</div>${formActions('Salvar preparação')}</form>`)
    bindForm('fx-meeting-plan', data => {
      if (!validForRoom(data.purpose,data.attendees)) return
      const values = {purpose:data.purpose,attendees:data.attendees,nextReview:data.nextReview}
      if (slot.current) Object.assign(slot.current,values)
      else slot.preparation = values
      saveView('Preparação salva.')
    })
  }
  function planBlock(plan, editing = true) {
    const purpose = safeText(plan?.purpose), people = safeText(plan?.attendees)
    return `<div class="mt-plan"><div class="mt-heading"><h3>Objetivo da reunião</h3>${editing ? button('Editar preparação','meeting-plan','','btn mt-small') : ''}</div>
      <p class="fx-prose">${e(purpose || 'Defina o resultado esperado para orientar a pauta.')}</p>
      ${people || plan?.nextReview ? `<dl class="mt-meta">${people ? detail('Participantes',people) : ''}${plan?.nextReview ? detail('Próxima revisão',formatDate(plan.nextReview)) : ''}</dl>` : ''}</div>`
  }
  function topicList(current) {
    const topics = publicTopics()
    return `<div class="mt-section"><div class="mt-heading"><div><h3>Pauta selecionada</h3><p class="sub">Assuntos enviados para a reunião de ${e(name(s.company))}.</p></div>${tag(topics.length)}</div>
      <div class="fx-list">${topics.map(item => {
        const update = current?.discussions?.find(row => row.type === item.type && row.id === item.id)
        return `<div class="mt-row"><div class="fx-main"><small>${topicNames[item.type]} · ${contextText(item)}</small><strong>${e(item.title)}</strong>${update?.note && safeText(update.note) ? `<span class="sub">${e(update.note)}</span>` : ''}</div>
          <div class="mt-row-actions">${current ? tag(topicStates[update?.status] || topicStates.pendente,update?.status === 'tratado' ? 'fx-ok' : '') : ''}
          ${button('Abrir','agenda-open-'+item.type,item.id,'btn mt-small')}
          ${current ? button(update ? 'Rever discussão' : 'Registrar discussão','meeting-topic-'+item.type,item.id,'btn mt-small') : button('Retirar da pauta','agenda-remove-'+item.type,item.id,'btn mt-small')}</div></div>`
      }).join('') || empty('Para montar a pauta, envie um registro do Diário, uma decisão ou uma ação para esta reunião.')}</div></div>`
  }
  function discussTopic(type,id) {
    const current = liveMeeting()
    const item = publicTopics().find(row => row.type === type && row.id === id)
    if (!current || !item) return
    const existing = current.discussions?.find(row => row.type === type && row.id === id)
    ctx.modal('Discussão da pauta', `<form id="fx-meeting-topic"><p class="fx-origin">${e(item.title)}</p><div class="form-grid">
      ${field('Encaminhamento',`<select name="status">${options(topicStates,existing?.status || 'tratado')}</select>`)}
      ${field('O que ficou definido? (opcional)',`<textarea name="note" rows="3" maxlength="1000">${e(safeText(existing?.note))}</textarea>`)}
      </div><p class="fx-help">Assuntos adiados ou ainda em discussão ficam na pauta da próxima reunião.</p>${formActions('Salvar discussão')}</form>`)
    bindForm('fx-meeting-topic', data => {
      if (current !== liveMeeting() || !ctx.agendaContains(type,id) || !Object.hasOwn(topicStates,data.status) || !validForRoom(data.note)) return
      current.discussions ||= []
      const row = current.discussions.find(row => row.type === type && row.id === id)
      const facts = {type,id,status:data.status,note:data.note}
      if (row) Object.assign(row,facts)
      else current.discussions.push(facts)
      saveView('Discussão registrada.')
    })
  }
  function previousTasks() {
    const previous = findMeeting()?.history?.[0]
    const ids = [...previous?.tasks || [], ...previous?.carryForward || []]
    return [...new Set(ids)].map(task).filter(item => item && inScope(item) && projectionItem(item))
  }
  function reviewBlock(current) {
    const previous = findMeeting()?.history?.[0]
    if (!previous) return ''
    const previousItems = previousTasks()
    const reviewed = previousItems.filter(item => current.reviews?.some(row => row.id === item.id))
    return `<div class="mt-section"><div class="mt-heading"><div><h3>Combinados da última reunião</h3><p class="sub">${e(formatDate(previous.date))} · ${reviewed.length} de ${previousItems.length} revisados</p></div></div>
      <div class="fx-list">${previousItems.map(item => {
        const review = current.reviews?.find(row => row.id === item.id)
        return `<div class="mt-row"><div class="fx-main"><strong>${e(item.title)}</strong><small>${e(item.owner || 'Sem responsável')} · ${e(dueText(item))} · ${e(statusOf(item))}</small>
          ${review?.note && safeText(review.note) ? `<span class="sub">${e(review.note)}</span>` : ''}</div><div class="mt-row-actions">
           ${review ? tag('Revisado','fx-ok') : ''}${button('Abrir ação','task',item.id,'btn mt-small')}${button(review ? 'Editar revisão' : 'Revisar combinado','meeting-review-task',item.id,'btn mt-small')}</div></div>`
      }).join('') || empty('Nenhum combinado da última reunião para revisar.')}</div></div>`
  }
  function reviewTask(id) {
    const current = liveMeeting()
    const item = previousTasks().find(entry => entry.id === id)
    if (!current || !item) return
    const existing = current.reviews?.find(row => row.id === id)
    ctx.modal('Revisar combinado', `<form id="fx-meeting-review"><p class="fx-origin">${e(item.title)}</p><div class="form-grid">
      ${field('Situação da ação',`<select name="status">${options(statuses,item.status || 'aberta')}</select>`)}
      ${field('Responsável',`<input name="owner" maxlength="80" value="${e(item.owner)}">`)}
      ${field('Prazo do combinado',dateInput(item.due))}
      ${field('Resultado da revisão (opcional)',`<textarea name="note" rows="3" maxlength="800" placeholder="O que avançou ou precisa de atenção?">${e(safeText(existing?.note))}</textarea>`,true)}</div>${formActions('Salvar revisão')}</form>`)
    bindForm('fx-meeting-review', data => {
      if (current !== liveMeeting() || !Object.hasOwn(statuses,data.status) || !validForRoom(data.owner,data.note)) return
      const changes = []
      const dueChange = (item.due || '') !== data.due ? {fromDue:item.due || '',toDue:data.due} : null
      if (dueChange) changes.push('Prazo alterado para ' + formatDate(data.due) + '.')
      if ((item.owner || '') !== data.owner) changes.push('Responsável atualizado para ' + (data.owner || 'sem responsável') + '.')
      if (item.status !== data.status) {
        recordCompletion(item,data.status)
        changes.push('Situação alterada para ' + statuses[data.status] + '.')
      }
      if (data.note && data.note !== existing?.note) changes.push(data.note)
      if (changes.length || !existing) item.history = [...getHistory(item),{date:today,text:['Combinado revisado na reunião.',...changes].join(' '),...dueChange}]
      Object.assign(item,{owner:data.owner,due:data.due,status:data.status})
      const facts = {...taskFacts(item),note:data.note}
      current.reviews ||= []
      if (existing) Object.assign(existing,facts)
      else current.reviews.push(facts)
      saveView('Revisão salva na reunião e na ação.')
    })
  }
  function meetingNotes() {
    const current = liveMeeting()
    if (!current) return
    ctx.modal('Anotações da reunião', `<form id="fx-notes-form">${field('Notas de trabalho',`<textarea name="notes" rows="5" maxlength="3000">${e(safeText(current.notes))}</textarea>`)}
      <p class="sub">As anotações ficam disponíveis na ata desta reunião.</p>${formActions('Guardar anotações')}</form>`)
    bindForm('fx-notes-form', data => {
      if (!validForRoom(data.notes)) return
      current.notes = data.notes
      saveView('Anotações guardadas.')
    })
  }
  const safeRows = (rows,type) => rows.filter(row => {
    const live = sourceFor(type || row.type,row.id)
    return (!live || projectionItem(live)) && projectionItem(row) && (!row.note || safeText(row.note))
  })
  function captureMinutes(current) {
    const decisions = [...new Set(current.decisions || [])].map(decision).filter(projectionItem)
    return {
      agreements:[...new Set(current.tasks || [])].map(task).filter(projectionItem).map(taskFacts),
      decisions:decisions.map(item => ({
        id:item.id, title:item.title, company:item.company, sector:item.sector, status:decisionStatus(item),
        resolution:typeof item.resolution === 'string' ? item.resolution : item.resolution?.text || item.resolution?.title || '',
        owner:item.delegation?.owner || '', due:item.delegation?.due || item.due || '', response:item.delegation?.response || ''
      })),
      reviews:safeRows(current.reviews || [],'task').map(item => ({...item})),
      topics:publicTopics().map(item => {
        const discussion = current.discussions?.find(row => row.type === item.type && row.id === item.id)
        return {type:item.type,id:item.id,title:item.title,company:item.company,sector:item.sector,status:discussion?.status || 'pendente',note:safeText(discussion?.note)}
      })
    }
  }
  function finishMeeting() {
    const current = liveMeeting()
    if (!current) return
    const preview = captureMinutes(current)
    const pending = preview.topics.filter(row => row.status !== 'tratado').length
    const remaining = previousTasks().filter(item => !preview.reviews.some(row => row.id === item.id)).length
    ctx.modal('Encerrar reunião', `<form id="fx-close-meeting"><p class="sub">${preview.agreements.length} combinado(s), ${preview.decisions.length} decisão(ões) acompanhada(s) e ${preview.reviews.length} revisão(ões).</p>
      ${remaining ? `<p class="fx-help">Combinados da última reunião ainda sem revisão: ${remaining}.</p>` : ''}
      ${pending ? `<p class="fx-help">Assuntos que continuam na próxima pauta: ${pending}.</p>` : ''}
      <div class="form-grid mt-close">${field('Síntese para o diário', '<textarea name="summary" rows="3" maxlength="1200" placeholder="Quais foram os principais encaminhamentos?"></textarea>')}
      ${field('Data da próxima revisão (opcional)',`<input type="date" name="nextReview" value="${e(current.nextReview)}">`)}
      </div>${formActions('Encerrar e salvar no diário')}</form>`)
    bindForm('fx-close-meeting', data => {
      const slot = findMeeting()
      if (slot?.current?.id !== current.id || !validForRoom(data.summary)) return
      const minutes = captureMinutes(current)
      const entry = {id:ctx.uid(), company:s.company, sector:'Diretoria', date:today, title:'Reunião de diretoria · ' + name(s.company), impact:data.summary || 'Reunião encerrada com ' + minutes.agreements.length + ' combinado(s) e ' + minutes.decisions.length + ' decisão(ões) acompanhada(s).', taskIds:minutes.agreements.map(row => row.id), decisionIds:minutes.decisions.map(row => row.id), meetingId:current.id}
      const record = {...current, carryForward:previousTasks().filter(active).map(item => item.id), nextReview:data.nextReview, minutes, summary:entry.impact, logId:entry.id}
      slot.history ||= []
      slot.history.unshift(record)
      s.logs.unshift(entry)
      minutes.topics.filter(row => row.status === 'tratado').forEach(row => ctx.agendaRemove(row.type,row.id))
      slot.current = null
      saveView('Reunião encerrada. Ata e resumo salvos.')
    })
  }
  function resultSection(title,rows,markup) {
    if (!rows.length) return ''
    return `<h4>${e(title)}</h4><div class="fx-list">${rows.map(row => `<div class="mt-row"><div class="fx-main"><strong>${e(row.title)}</strong>${markup(row)}</div></div>`).join('')}</div>`
  }
  function meetingOutcome(id) {
    const recorded = findMeeting()?.history?.find(item => item.id === id)
    if (!recorded) return
    const minutes = recorded.minutes
    const agreements = [...new Set(recorded.tasks || [])].map(task).filter(projectionItem)
    const previousDecisions = (recorded.decisions || []).map(decision).filter(projectionItem)
    const taskResult = row => `<small>${e(row.owner || 'Sem responsável')} · ${e(row.due ? 'Prazo '+formatDate(row.due) : 'Sem prazo')} · ${e(statuses[row.status] || row.status)}</small>${row.note ? `<p class="fx-prose">${e(row.note)}</p>` : ''}`
    const note = text => safeText(text) ? `<p class="fx-prose">${e(text)}</p>` : ''
    const result = minutes ? [
      resultSection('Revisão dos combinados anteriores',safeRows(minutes.reviews || [],'task'),taskResult),
      resultSection('Assuntos da pauta',safeRows(minutes.topics || []),row => `<small>${topicNames[row.type]} · ${e(topicStates[row.status])}</small>${note(row.note)}`),
      resultSection('Decisões e delegações',safeRows(minutes.decisions || [],'decision'),row => `<small>${e(row.status)}${row.owner ? ' · Retorno de '+e(row.owner) : ''}${row.due ? ' · Prazo '+e(formatDate(row.due)) : ''}</small>${note(row.resolution)}${row.response ? note('Retorno: '+row.response) : ''}`),
      resultSection('Combinados desta reunião',safeRows(minutes.agreements || [],'task'),taskResult)
    ].join('') : `<h4>Decisões registradas</h4><div class="fx-list">${previousDecisions.map(decisionRow).join('') || empty('Nenhuma decisão registrada na pauta.')}</div>`
    ctx.modal('Resultado da reunião', `<div class="fx-detail mt-minutes"><span class="eyebrow">Ata · ${e(name(s.company))} · ${e(formatDate(recorded.date))}</span>
      ${safeText(recorded.purpose) ? `<h3>${e(recorded.purpose)}</h3>` : ''}${note(recorded.summary)}
      ${safeText(recorded.attendees) || recorded.nextReview ? `<dl class="mt-meta">${safeText(recorded.attendees) ? detail('Participantes',recorded.attendees) : ''}${recorded.nextReview ? detail('Próxima revisão',formatDate(recorded.nextReview)) : ''}</dl>` : ''}
      ${result}${minutes && !result ? empty('Nenhum encaminhamento registrado nesta reunião.') : ''}
      ${agreements.length ? `<details class="fx-archive"${minutes ? '' : ' open'}><summary>Combinados · acompanhamento atual</summary><div class="fx-list">${agreements.map(taskRow).join('')}</div></details>` : ''}
      ${recorded.logId && log(recorded.logId) && presentable(log(recorded.logId)) ? button('Ver síntese no Diário','meeting-diary',recorded.logId) : ''}
      ${safeText(recorded.notes) ? button('Consultar anotações','meeting-past-notes',id) : ''}</div>`)
  }
  function weeklyBlock(items) {
    const week = ctx.prazosDaSemana?.(items,today)
    if (!week) return ''
    return `<h3 class="fx-week-heading">Entregas da semana</h3><div class="fx-stats"><div><strong>${week.planned.length}</strong><span>Previstas</span></div><div><strong>${week.ontime.length}</strong><span>Concluídas no prazo</span></div><div><strong>${week.pending.length}</strong><span>Pendentes</span></div></div>`
  }
  function reuniao() {
    const slot = findMeeting() || {}
    const current = slot.current
    const history = slot.history || []
    const decisions = publicScope(s.decisions).filter(projectionItem).filter(item => !item.resolution).sort(byDue)
    const allTasks = publicScope(s.tasks)
    const tasks = allTasks.filter(active).sort(byDue)
    const lateTasks = tasks.filter(late)
    const logs = publicScope(s.logs).filter(item => inPeriod(item.date)).sort((a,b) => b.date.localeCompare(a.date))
    const intro = `<div class="fx-meeting-head"><div><span class="eyebrow">Sala de diretoria</span><h2>Reunião de ${e(name(s.company))}</h2></div>${tag(current ? 'Reunião em andamento' : 'Em preparação',current ? 'fx-ok' : '')}</div>`
    const past = history.length ? `<section class="panel fx-past"><div class="section-head"><h2>Reuniões encerradas</h2></div><div class="fx-list">${history.map(item => `<button type="button" class="fx-item" data-cmd="meeting-outcome" data-id="${e(item.id)}"><span class="fx-main"><strong>Reunião de ${e(formatDate(item.date))}</strong><small>${e(safeText(item.purpose) || safeText(item.summary))}</small></span><span class="mt-past-link">Ver ata ›</span></button>`).join('')}</div></section>` : ''
    if (!current) {
      return `<section class="panel fx-meeting">${intro}${history[0]?.nextReview ? `<p class="mt-review-date">Revisão combinada para <strong>${e(formatDate(history[0].nextReview))}</strong></p>` : ''}${planBlock(slot.preparation)}${topicList(null)}
        ${weeklyBlock(allTasks)}
        <div class="fx-form-actions fx-meeting-ctas">${button('Iniciar reunião','meeting-start','','btn primary')}</div></section>${past}`
    }
    const step = current.step || 0
    const linkedTasks = (current.tasks || []).map(task).filter(projectionItem)
    const done = (current.decisions || []).map(decision).filter(projectionItem)
    let content = ''
    if (step === 0) {
      content = `${reviewBlock(current)}${topicList(current)}${weeklyBlock(allTasks)}<details class="fx-archive"><summary>Panorama e assuntos do período</summary>
        <div class="fx-summary-line">${tag(`${logs.length} registros no período`)}${tag(`${decisions.length} decisões pendentes`)}${tag(`${lateTasks.length} ações vencidas`, lateTasks.length ? 'fx-warn' : '')}</div>
        <div class="fx-list">${logs.map(item => `<div class="fx-item"><span class="fx-main"><strong>${e(item.title)}</strong><small>${contextText(item)} · ${e(formatDate(item.date))}</small></span></div>`).join('') || empty('Nenhum assunto registrado no período.')}</div></details>`
    } else if (step === 1) {
      const selected = publicTopics().filter(item => item.type === 'decision').map(item => item.id)
      decisions.sort((a,b) => Number(selected.includes(b.id)) - Number(selected.includes(a.id)))
      content = `<h3>Decisões pendentes</h3><div class="fx-list">${decisions.map(decisionRow).join('') || empty('Todas as decisões da pauta foram tratadas.')}</div>
        ${done.length ? `<h3>Decisões acompanhadas nesta reunião</h3><div class="fx-list">${done.map(decisionRow).join('')}</div>` : ''}`
    } else {
      const others = tasks.filter(item => !(current.tasks || []).includes(item.id))
      content = `<div class="section-head"><h3>Combinados desta reunião</h3>${button('Adicionar combinado','meeting-agreement')}</div>
        <div class="fx-list">${linkedTasks.map(taskRow).join('') || empty('Adicione um combinado com responsável e prazo para acompanhar a execução.')}</div>
        ${others.length ? `<details class="fx-archive"><summary>Ações em aberto (${others.length})</summary><div class="fx-list">${others.map(item => `<div class="mt-existing-action">${taskRow(item)}${item.owner && item.due ? button('Incluir nos combinados','meeting-link-task',item.id,'btn mt-small') : ''}</div>`).join('')}</div></details>` : ''}`
    }
    return `<section class="panel fx-meeting">${intro}${planBlock(current)}
      <nav class="fx-steps" aria-label="Etapas da reunião">${agenda.map((title,i) => `<button type="button" data-cmd="meeting-step" data-id="${i}" ${i === step ? 'aria-current="step"' : ''}><span>${i+1}</span>${e(title)}</button>`).join('')}</nav>
      <div class="fx-agenda-body">${content}</div><div class="fx-form-actions fx-meeting-ctas">${button('Anotações','meeting-notes')}
      ${step < agenda.length-1 ? button('Avançar na pauta','meeting-step',String(step+1),'btn primary') : button('Encerrar reunião','meeting-finish','','btn primary')}</div></section>`
  }
  function handleMeetingDetail(action,id) {
    if (action === 'meeting-plan') meetingPlan()
    else if (action === 'meeting-review-task') reviewTask(id)
    else if (action.startsWith('meeting-topic-') && Object.hasOwn(topicNames,action.slice(14))) discussTopic(action.slice(14),id)
    else if (action === 'meeting-past-notes') {
      const entry = findMeeting()?.history?.find(row => row.id === id)
      if (safeText(entry?.notes)) ctx.modal('Anotações da reunião',`<p class="fx-prose">${e(entry.notes)}</p>${button('Voltar ao resultado','meeting-outcome',id)}`)
    } else return false
    return true
  }
  function handle(action, id, el) {
    if (handleDiaryDetail(action,id,el) || handleActionDetail(action,id,el) || handleMeetingDetail(action,id,el)) return true
    switch (action) {
      case 'new-log': newLog(); break
      case 'log': showLog(id); break
      case 'log-meeting': {
        const entry = log(id)
        const record = entry && minutesForLog(entry)
        if (record) {
          if (s.company !== entry.company) ctx.setCompany(entry.company)
          ctx.go('reuniao')
          meetingOutcome(record.id)
        }
        break
      }
      case 'meeting-diary': {
        const entry = log(id)
        if (entry && presentable(entry)) { ctx.go('diario'); showLog(id) }
        break
      }
      case 'meeting-link-task': {
        const item = task(id)
        const current = liveMeeting()
        if (current && item && active(item) && presentable(item) && item.owner && item.due && !current.tasks.includes(id)) {
          current.tasks.push(id)
          ctx.save(); ctx.render(); ctx.notify('Ação incluída nos combinados da reunião.')
        }
        break
      }
      case 'log-source': showSource(id); break
      case 'decision': showDecision(id); break
      case 'delegate-decision': delegateDecision(id, false); break
      case 'return-decision': delegateDecision(id, true); break
      case 'decision-task': {
        const item = decision(id)
        if (item) openTaskForm(item.logId, null, false, item)
        break
      }
      case 'new-task': openTaskForm(id); break
      case 'task': showTask(id); break
      case 'edit-task': { const item = task(id); if (item) openTaskForm(logSource(item), item); break }
      case 'finish-task':
      case 'reopen-task': {
        const item = task(id)
        const status = action === 'finish-task' ? 'concluida' : 'aberta'
        if (item && item.status !== status) {
          item.status = status
          recordCompletion(item, status)
          item.history = [...getHistory(item), {date:today, text:status === 'concluida' ? 'Ação concluída.' : 'Ação reaberta.'}]
          saveView(status === 'concluida' ? 'Ação concluída.' : 'Ação reaberta.')
        }
        break
      }
      case 'review': ctx.go('reuniao'); break
      case 'meeting-start': startMeeting(); break
      case 'meeting-step': {
        const current = liveMeeting()
        const step = Number(id)
        if (current && Number.isInteger(step) && step >= 0 && step < agenda.length) { current.step = step; ctx.save(); ctx.render() }
        break
      }
      case 'meeting-notes': meetingNotes(); break
      case 'meeting-agreement': if (liveMeeting()) openTaskForm('', null, true); break
      case 'meeting-finish': finishMeeting(); break
      case 'meeting-outcome': meetingOutcome(id); break
      default: return false
    }
    return true
  }
  return {diario, acoes, reuniao, handle}
}
