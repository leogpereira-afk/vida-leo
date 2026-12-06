const marks = {
  agenda: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18m-13 4h3"/>',
  decision: '<path d="M12 3v17m-5 1h10M4 7l8-3 8 3M4 7l-3 7a4 4 0 0 0 6 0L4 7Zm16 0-3 7a4 4 0 0 0 6 0l-3-7Z"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.7 2.2"/>',
  journal: '<path d="M5 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V6a2 2 0 0 1 1-2Zm-.5 13H19M8 8h7m-7 4h5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chart: '<path d="M4 4v15h16M8 15v-4m4 4V7m4 8V9"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18m-11 0v10"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>'
};

const glyph = key => '<svg class="pn-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + marks[key] + '</svg>';
const labels = { aberta: 'A iniciar', andamento: 'Em andamento', aguardando: 'Aguardando', concluida: 'Concluída' };
const companyMark = { impresilk: 'IM', fortemais: 'FO', minaslab: 'ML', domo: 'DO' };
const countText = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const dateKey = value => typeof value === 'string' ? value.slice(0, 10) : '';
const dateSort = value => dateKey(value) || '9999-12-31';
const deadlineOrder = (a, b) => dateSort(a.due).localeCompare(dateSort(b.due)) || a.title.localeCompare(b.title, 'pt-BR');
const shortDate = value => {
  const day = dateKey(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Sem data';
  return day.slice(8) + '/' + day.slice(5, 7);
};

// A semana de gestão vai de segunda a domingo, independentemente do filtro do diário.
export function prazosDaSemana(tasks, reference) {
  const monday = new Date(dateKey(reference) + 'T12:00:00Z');
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const start = monday.toISOString().slice(0,10);
  monday.setUTCDate(monday.getUTCDate() + 6);
  const end = monday.toISOString().slice(0,10);
  const inWeek = date => date >= start && date <= end;
  const schedule = new Map();
  const planned = [];
  const moved = [];
  for (const item of tasks) {
    const changes = (item.history || []).filter(entry =>
      entry && Object.hasOwn(entry,'fromDue') && Object.hasOwn(entry,'toDue') && entry.fromDue !== entry.toDue
    );
    const dates = changes.flatMap(entry => [dateKey(entry.fromDue), dateKey(entry.toDue)]);
    dates.push(dateKey(item.due));
    const baseline = dates.find(inWeek);
    if (!baseline) continue;
    const transfers = changes.filter(entry => entry.fromDue && (inWeek(dateKey(entry.fromDue)) || inWeek(dateKey(entry.toDue))));
    schedule.set(item.id,{baseline,original:dates.find(Boolean),transfers});
    planned.push(item);
    if (transfers.length) moved.push(item);
  }
  planned.sort((a,b) => schedule.get(a.id).baseline.localeCompare(schedule.get(b.id).baseline) || deadlineOrder(a,b));
  const ontime = planned.filter(item => {
    const completed = dateKey(item.completedAt || item.completed);
    return item.status === 'concluida' && completed && completed <= schedule.get(item.id).baseline;
  });
  const pending = planned.filter(item => item.status !== 'concluida');
  return {planned, ontime, pending, moved, schedule, start, end};
}

export function panorama(ctx) {
  const { state, esc, name, inScope, inPeriod, today } = ctx;
  let table = false;

  function snapshot() {
    const tasks = state.tasks.filter(inScope);
    const open = tasks.filter(item => item.status !== 'concluida').sort(deadlineOrder);
    const expired = open.filter(item => dateKey(item.due) && dateKey(item.due) < today);
    const unsettled = state.decisions.filter(inScope).filter(item => !item.resolution).sort(deadlineOrder);
    const delegated = unsettled.filter(item => item.delegation?.status === 'aguardando');
    const decisions = unsettled.filter(item => item.delegation?.status !== 'aguardando');
    const todayDue = open.filter(item => dateKey(item.due) === today);
    const logs = state.logs.filter(inScope).filter(item => inPeriod(dateKey(item.date))).sort((a,b) => b.date.localeCompare(a.date));
    return { tasks, open, expired, decisions, delegated, todayDue, logs, ...prazosDaSemana(tasks,today) };
  }

  function cmd(action, id) {
    return 'data-cmd="' + esc(action) + '"' + (id === undefined ? '' : ' data-id="' + esc(String(id)) + '"');
  }

  function dueText(item) {
    const day = dateKey(item.due);
    if (!day) return 'Sem prazo';
    if (day === today) return 'Vence hoje';
    return (day < today ? 'Venceu em ' : 'Até ') + shortDate(day);
  }

  function kpis(data) {
    const owners = new Set(data.open.map(item => item.owner).filter(Boolean)).size;
    const sectors = new Set(data.logs.map(item => item.sector).filter(Boolean)).size;
    const dueNow = data.decisions.filter(item => item.due && dateKey(item.due) <= today).length;
    let oldest = 'Nenhum prazo em atraso';
    if (data.expired.length) {
      const days = Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(dateKey(data.expired[0].due) + 'T12:00:00Z')) / 86400000);
      oldest = 'Maior atraso de ' + countText(days, 'dia', 'dias');
    }
    const cards = [
      ['decisions', 'Decisões pendentes', data.decisions.length, dueNow ? dueNow + ' com prazo até hoje' : 'Nenhuma vence até hoje', 'decision'],
      ['open', 'Ações em aberto', data.open.length, countText(owners, 'responsável', 'responsáveis'), 'task'],
      ['expired', 'Ações vencidas', data.expired.length, oldest, 'time'],
      ['logs', 'Registros no período', data.logs.length, countText(sectors, 'setor com registro', 'setores com registro'), 'journal']
    ];
    return '<div class="pn-kpis">' + cards.map(([key, title, number, note, icon]) =>
      '<button type="button" class="pn-kpi pn-kpi-' + key + '" ' + cmd('pn-list', key) + '>' +
      '<span class="pn-kpi-label"><span class="pn-kpi-glyph">' + glyph(icon) + '</span>' + title + '</span>' +
      '<span class="pn-kpi-value">' + number + '</span><span class="pn-kpi-note">' + note + '</span></button>'
    ).join('') + '</div>';
  }

  function scopeText(item) {
    const parts = state.company === 'grupo' ? [name(item.company), item.sector] : [item.sector];
    return parts.filter(Boolean).map(esc).join(' · ');
  }

  function focus({decisions,delegated}) {
    const first = decisions[0];
    const status = first && first.due && dateKey(first.due) <= today ? ' pn-focus-urgent' : '';
    return '<section class="pn-focus"><div class="pn-orbits" aria-hidden="true"></div>' +
      '<div class="pn-focus-head"><span class="pn-focus-icon">' + glyph('decision') + '</span><h2>Na mesa de decisão</h2></div>' +
      (first ? '<div class="pn-focus-body"><div class="pn-focus-meta"><span>' + scopeText(first) + '</span><span class="pn-focus-date' + status + '">' + esc(dueText(first)) + '</span></div>' +
        '<button type="button" class="pn-focus-title" ' + cmd('decision', first.id) + '>' + esc(first.title) + '</button>' +
        '<button type="button" class="pn-focus-link" ' + cmd('decision', first.id) + '>Analisar decisão ' + glyph('arrow') + '</button></div>' :
        '<div class="pn-focus-body"><p class="pn-focus-empty">' + (delegated.length ? 'Aguardando retorno das decisões delegadas.' : 'Nenhuma decisão pendente.') + '</p></div>') +
      '<div class="pn-focus-bottom"><span><i></i>' + countText(decisions.length, 'decisão pendente', 'decisões pendentes') + '</span>' +
      (delegated.length ? '<button type="button" ' + cmd('pn-list','delegated') + '>' + countText(delegated.length,'retorno delegado','retornos delegados') + '</button>' : '') +
      '<button type="button" ' + cmd('pn-list','decisions') + '>Ver fila ' + glyph('chevron') + '</button></div></section>';
  }

  function groups(data) {
    if (state.company === 'grupo') {
      const rows = Object.keys(ctx.companies).map(id => ({ id, label: name(id), items: data.open.filter(item => item.company === id) }));
      const unassigned = data.open.filter(item => !Object.hasOwn(ctx.companies, item.company));
      if (unassigned.length) rows.push({ id: 'grupo', label: 'Grupo / a classificar', items: unassigned });
      return rows;
    }
    const sectors = new Set([...data.tasks, ...data.decisions, ...data.logs].map(item => item.sector || 'Sem setor'));
    return [...sectors].map(id => ({ id, label: id, items: data.open.filter(item => (item.sector || 'Sem setor') === id) }))
      .sort((a,b) => b.items.length - a.items.length || a.label.localeCompare(b.label, 'pt-BR'));
  }

  function groupLink(row) {
    const business = state.company === 'grupo' && row.id !== 'grupo';
    const badge = business ? '<span class="pn-company-symbol pn-symbol-' + esc(row.id) + '">' + esc(companyMark[row.id] || row.label[0]) + '</span>' : '';
    const action = business ? 'company' : 'pn-group';
    return '<button type="button" class="pn-group-name" ' + cmd(action, row.id) + ' title="' + esc((business ? 'Abrir ' : 'Ver ações de ') + row.label) + '">' + badge + '<span>' + esc(row.label) + '</span></button>';
  }

  function chart(data) {
    const rows = groups(data);
    const statuses = ['aberta','andamento','aguardando'];
    const max = Math.max(0, ...rows.map(row => row.items.length));
    const title = state.company === 'grupo' ? 'Ações por empresa' : 'Ações por setor';
    const counts = items => statuses.map(status => items.filter(item => item.status === status).length);
    const body = table ? '<div class="pn-table-scroll"><table class="pn-table"><thead><tr><th>' + (state.company === 'grupo' ? 'Empresa' : 'Setor') + '</th>' + statuses.map(s => '<th>' + labels[s] + '</th>').join('') + '<th>Total</th></tr></thead><tbody>' +
      rows.map(row => '<tr><th scope="row">' + groupLink(row) + '</th>' + counts(row.items).map(c => '<td>' + c + '</td>').join('') + '<td><button type="button" class="pn-table-total" ' + cmd('pn-group',row.id) + ' aria-label="' + esc('Ver ações de ' + row.label) + '">' + row.items.length + '</button></td></tr>').join('') + '</tbody></table></div>' :
      '<div class="pn-chart-rows">' + rows.map(row => {
        const numbers = counts(row.items);
        const alt = row.label + ', ' + countText(row.items.length, 'ação aberta', 'ações abertas') + '. ' + statuses.map((s,i) => labels[s] + ', ' + numbers[i]).join('. ');
        const bars = statuses.map((s,i) => numbers[i] ? '<span class="pn-bar-' + s + '" style="width:' + (numbers[i] / max * 100) + '%"></span>' : '').join('');
        return '<div class="pn-chart-row">' + groupLink(row) +
          '<button type="button" class="pn-chart-bar" ' + cmd('pn-group',row.id) + ' aria-label="' + esc(alt) + '" title="' + esc(alt) + '"><span class="pn-bar-track">' + bars + '</span><b>' + row.items.length + '</b></button></div>';
      }).join('') + '</div><div class="pn-chart-axis" aria-hidden="true"><span>0</span><span>' + (max ? countText(max, 'ação','ações') : '') + '</span></div>' +
      '<div class="pn-chart-legend">' + statuses.map(s => '<span><i class="pn-bar-' + s + '"></i>' + labels[s] + '</span>').join('') + '</div>';
    return '<section class="pn-panel pn-chart"><div class="pn-panel-heading"><div><h2>' + title + '</h2><p>Carteira de ações em aberto</p></div><div class="pn-chart-mode" role="group" aria-label="Visualização das ações">' +
      [['chart','Gráfico'],['table','Tabela']].map(([mode,label]) => '<button type="button" ' + cmd('pn-mode',mode) + ' aria-label="' + label + '" title="' + label + '" aria-pressed="' + (table === (mode==='table')) + '">' + glyph(mode) + '</button>').join('') + '</div></div>' +
      (rows.length ? body : '<p class="pn-empty">Os setores aparecem após o primeiro registro.</p>') + '</section>';
  }

  function diary({logs}) {
    return '<section class="pn-panel"><div class="pn-panel-heading"><div><h2>Últimos registros</h2><p>Diário do período selecionado</p></div><button type="button" class="pn-text-link" ' + cmd('tab','diario') + '>Abrir diário ' + glyph('arrow') + '</button></div>' +
      (logs.length ? '<div class="pn-diary-list">' + logs.slice(0,3).map(item => '<button type="button" ' + cmd('log',item.id) + ' class="pn-entry"><time datetime="' + esc(dateKey(item.date)) + '">' + esc(shortDate(item.date)) + '</time><span class="pn-entry-copy"><b>' + esc(item.title) + '</b><small>' + scopeText(item) + '</small></span>' + glyph('chevron') + '</button>').join('') + '</div>' :
      '<p class="pn-empty">Nenhum registro no período selecionado.</p>') + '</section>';
  }

  function companyFacts(data, company) {
    const fromCompany = item => item.company === company;
    const open = data.open.filter(fromCompany);
    const logs = data.logs.filter(fromCompany);
    const sources = new Set(data.decisions.filter(fromCompany).map(item => item.logId).filter(Boolean));
    // Um fato associado a decisão pendente tem precedência. Em cada grupo, vale o mais recente.
    const change = logs.find(item => sources.has(item.id)) || logs[0];
    const commitments = [
      ...open.map(item => ({action:'task', item, due:item.due, detail:item.owner || 'Sem responsável'})),
      ...data.decisions.filter(fromCompany).map(item => ({action:'decision', item, due:item.due, detail:'Decisão pendente'})),
      ...data.delegated.filter(fromCompany).map(item => ({action:'decision', item, due:item.delegation.due, detail:item.delegation.owner || 'Retorno delegado'}))
    ].filter(entry => dateKey(entry.due) >= today).sort((a,b) => dateSort(a.due).localeCompare(dateSort(b.due)));
    return { change, priority: open[0], next: commitments[0] };
  }

  function factLink(action, item, note) {
    return '<button type="button" class="pn-fact-link" ' + cmd(action,item.id) + '><b>' + esc(item.title) + '</b>' +
      (note ? '<small>' + esc(note) + '</small>' : '') + '</button>';
  }

  function comparison(data) {
    if (state.company !== 'grupo') {
      const row = companyFacts(data, state.company);
      return '<section class="pn-panel pn-company-view"><div class="pn-panel-heading"><div><h2>Prioridades da empresa</h2></div></div>' +
        '<div class="pn-priorities">' + [
          ['Pendência prioritária', row.priority ? factLink('task',row.priority,(row.priority.owner || 'Sem responsável') + ' · ' + dueText(row.priority)) : 'Nenhuma ação em aberto.'],
          ['Próximo compromisso', row.next ? factLink(row.next.action,row.next.item,shortDate(row.next.due) + ' · ' + row.next.detail) : 'Nenhum compromisso com data futura.'],
          ['Mudança no período', row.change ? factLink('log',row.change,shortDate(row.change.date) + ' · ' + (row.change.sector || 'Sem setor')) : 'Sem registro no período.']
        ].map(([label,value]) => '<div class="pn-priority"><h3>' + label + '</h3><div>' + value + '</div></div>').join('') + '</div></section>';
    }
    return '<section class="pn-panel pn-comparison"><div class="pn-panel-heading"><div><h2>Panorama das empresas</h2><p>Fato do período e primeira pendência por prazo</p></div></div>' +
      '<div class="pn-company-table-wrap"><table class="pn-company-table"><thead><tr><th>Empresa</th><th>Mudança no período</th><th>Pendência e responsável</th><th><span class="pn-sr">Abrir empresa</span></th></tr></thead><tbody>' +
      Object.entries(ctx.companies).map(([company,label]) => {
        const row = companyFacts(data,company);
        return '<tr><th scope="row">' + groupLink({id:company,label}) + '</th>' +
          '<td data-label="Mudança no período">' + (row.change ? factLink('log',row.change,shortDate(row.change.date) + ' · ' + (row.change.sector || 'Sem setor')) : 'Sem registro no período.') + '</td>' +
          '<td data-label="Pendência">' + (row.priority ? factLink('task',row.priority,(row.priority.owner || 'Sem responsável') + ' · ' + dueText(row.priority)) : 'Nenhuma ação em aberto.') + '</td>' +
          '<td><button type="button" class="pn-company-open" ' + cmd('company',company) + ' aria-label="Abrir ' + esc(label) + '">Abrir ' + glyph('chevron') + '</button></td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }

  function meeting(data) {
    return '<section class="pn-panel pn-meeting"><div class="pn-panel-heading"><div><h2>Reunião semanal</h2><p>Prazos de ' + shortDate(data.start) + ' a ' + shortDate(data.end) + '</p></div><span class="pn-meeting-icon">' + glyph('agenda') + '</span></div>' +
      '<div class="pn-agenda-list">' + [['planned','Ações previstas na semana',data.planned.length], ['ontime','Concluídas no prazo',data.ontime.length], ['pending','Ainda em aberto',data.pending.length], ['moved','Reagendadas',data.moved.length]].map(([key,label,n]) =>
      '<button type="button" ' + cmd('pn-list', key) + '><span>' + label + '</span><b>' + n + '</b></button>').join('') + '</div>' +
      '<button type="button" class="pn-meeting-link" ' + cmd('tab','reuniao') + '>Abrir pauta da reunião ' + glyph('arrow') + '</button></section>';
  }

  function showRows(data, key, group) {
    const descriptor = group ? [group.label, 'task', group.items] : {
      decisions: ['Decisões pendentes', 'decision', data.decisions],
      delegated: ['Aguardando retorno delegado', 'decision', data.delegated],
      today: ['Ações de hoje', 'task', data.todayDue],
      open: ['Ações em aberto', 'task', data.open],
      expired: ['Ações vencidas', 'task', data.expired],
      logs: ['Registros no período', 'log', data.logs],
      planned: ['Ações previstas na semana', 'task', data.planned],
      ontime: ['Concluídas no prazo', 'task', data.ontime],
      pending: ['Previstas e ainda em aberto', 'task', data.pending],
      moved: ['Ações reagendadas', 'task', data.moved]
    }[key];
    if (!descriptor) return false;
    const [heading, action, items] = descriptor;
    const context = state.company === 'grupo' ? 'Grupo' : name(state.company);
    const noun = action === 'task' ? ['ação', 'ações'] : action === 'decision' ? ['decisão', 'decisões'] : ['registro', 'registros'];
    const weeklyView = ['planned','ontime','pending','moved'].includes(key);
    function detailFor(item) {
      if (key === 'delegated') return [item.delegation.owner || 'A definir', 'Retorno ' + shortDate(item.delegation.due)];
      if (action === 'log') return [shortDate(item.date)];
      if (action === 'decision') return [dueText(item)];
      if (weeklyView) {
        const {baseline,original,transfers} = data.schedule.get(item.id);
        const details = [item.owner || 'Sem responsável', 'Previsão inicial ' + shortDate(original)];
        if (baseline !== original) details.push('Referência da semana ' + shortDate(baseline));
        for (const entry of transfers) {
          const revised = entry.toDue ? shortDate(entry.toDue) : 'sem prazo';
          details.push('Reagendada de ' + shortDate(entry.fromDue) + ' para ' + revised + (entry.date ? ' em ' + shortDate(entry.date) : ''));
        }
        if (item.status === 'concluida') details.push('Concluída ' + shortDate(item.completedAt || item.completed));
        else details.push(dueText(item));
        return details;
      }
      const status = item.status === 'concluida'
        ? ['Prazo ' + shortDate(item.due), 'Concluída ' + shortDate(item.completedAt || item.completed)] : [dueText(item)];
      return [item.owner || 'Sem responsável', ...status];
    }
    const html = '<p class="pn-list-summary">' + esc(context) + ' · ' + countText(items.length, ...noun) + (weeklyView ? ' · ' + shortDate(data.start) + ' a ' + shortDate(data.end) : '') + '</p>' +
      (weeklyView ? '<p class="pn-list-summary">Cada ação conta uma vez. A pontualidade considera o primeiro prazo previsto nessa semana.</p>' : '') + (items.length ? '<div class="pn-drill-list">' +
      items.map(item => {
        const detail = [scopeText(item), ...detailFor(item).map(esc)].filter(Boolean).join(' · ');
        return '<button type="button" ' + cmd(action,item.id) + ' class="pn-drill"><span class="pn-drill-copy"><b>' + esc(item.title) + '</b><small>' + detail + '</small></span>' + glyph('chevron') + '</button>';
      }).join('') + '</div>' : '<p class="pn-empty">Nenhum item neste recorte.</p>');
    ctx.modal(group ? 'Ações em aberto · ' + heading : heading, html);
    return true;
  }

  return {
    resumo() {
      const data = snapshot();
      return '<div class="pn-home">' + kpis(data) + '<button type="button" class="pn-today" ' + cmd('pn-list','today') + '><span>' + glyph('agenda') + ' Ações de hoje</span><span><b>' + data.todayDue.length + '</b>' + glyph('chevron') + '</span></button><div class="pn-main-grid">' + focus(data) + chart(data) + '</div>' + comparison(data) + '<div class="pn-secondary-grid">' + diary(data) + meeting(data) + '</div></div>';
    },
    handle(action,id) {
      if (action === 'pn-mode') {
        table = id === 'table';
        ctx.render();
        return true;
      }
      if (action === 'pn-list') return showRows(snapshot(), id);
      if (action === 'pn-group') {
        const data = snapshot();
        const group = groups(data).find(item => item.id === id);
        if (group) return showRows(data, null, group);
      }
      return false;
    }
  };
}
