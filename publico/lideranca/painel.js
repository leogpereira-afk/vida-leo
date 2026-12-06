import { officialScoreText } from './oficial.js?v=6674a4fc1237';
import { resumoCombinados } from './combinados.js?v=1f8592927d41';

const meetingStates = ['Planejada', 'Realizada', 'Cancelada'];
const taskStates = ['A fazer', 'Em andamento', 'Concluída', 'Cancelada'];
const tabNames = { summary: 'Resumo', meetings: 'Encontros', tasks: 'Missões', people: 'Equipe e XP', log: 'Histórico' };
const openTask = task => ['A fazer','Em andamento','Concluída'].includes(task.status);
const byDate = (a, b) => (a || '9999').localeCompare(b || '9999');
const collate = (a, b) => (a || '').localeCompare(b || '', 'pt-BR');
const compareText = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const shortDate = date => {
  if (!date) return 'Sem data';
  const [year, month, day] = date.slice(0, 10).split('-');
  return year && month && day ? day + '/' + month + '/' + year : 'Sem data';
};
function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}
function button(label, callback, variant = 'vd-light') {
  const node = el('button', 'vd-btn ' + variant, label);
  node.type = 'button';
  node.addEventListener('click', callback);
  return node;
}
function pick(choices, value = '') {
  const input = el('select');
  for (const choice of choices) {
    const [id, title] = Array.isArray(choice) ? choice : [choice, choice];
    input.add(new Option(title, id));
  }
  input.value = value;
  return input;
}
function sections(parent, label) {
  const section = el('section', 'vd-block');
  const head = el('div', 'vd-heading');
  head.append(el('h2', '', label));
  const list = el('div', 'vd-list');
  section.append(head, list); parent.append(section);
  return { section, head, list };
}
function mini(label, action) { return button(label, action, 'vd-text vd-mini'); }
function meta(text) { return el('p', 'vd-meta', text); }
function empty(target, text) { target.append(el('p', 'vd-empty', text)); }
function row(label, info, stage, actions = []) {
  const line = el('article', 'vd-row');
  const main = el('div', 'vd-main');
  main.append(el('h3', 'vd-name', label));
  if (info) main.append(meta(info));
  line.append(main);
  if (stage) line.append(el('span', 'vd-stage', stage));
  if (actions.length) {
    const box = el('div', 'vd-actions'); box.append(...actions); line.append(box);
  }
  return line;
}
function counter(amount, one, many) { return amount + ' ' + (amount === 1 ? one : many); }
function signed(value) { return (value > 0 ? '+' : '') + Number(value).toLocaleString('pt-BR'); }

function localPortrait(source) {
  if (typeof source !== 'string' || !source.trim()) return '';
  if (/^data:image\/(?:jpe?g|png|gif|webp|avif);base64,/i.test(source)) return source;
  try {
    const url = new URL(source, location.href);
    if (location.protocol === 'file:' && url.protocol === 'file:' && !url.hostname) return url.href;
    if (url.protocol === 'blob:' && (url.origin === location.origin || location.protocol === 'file:' && url.href.startsWith('blob:null/'))) return url.href;
    if (url.origin === location.origin && ['http:', 'https:'].includes(url.protocol)) return url.href;
  } catch {}
  return '';
}

export async function mountVirada(root, store, options = {}) {
  const view = el('section', 'vd');
  view.setAttribute('aria-label', 'Gestão de A Virada');
  const status = el('div', 'vd-message'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const kpis = el('div', 'vd-kpis');
  const tabs = el('div', 'vd-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label','Seções do painel A Virada');
  const body = el('div', 'vd-body');
  view.append(status, kpis, tabs, body); root.replaceChildren(view);
  let snap = {people:[], meetings:[], tasks:[], entries:[], scores:[], activity:[]};
  let active = Object.hasOwn(tabNames, options.initialTab || '') ? options.initialTab : 'summary';
  let ticket = 0, currentDialog = null;
  let taskStage = '', taskPerson = '', meetingStage = '', ledgerPerson = '', peopleQuery = '';
  let people, meetings, tasks, scores, agreements;
  const tabButtons = new Map();

  function switchTab(tab) {
    if (!Object.hasOwn(tabNames, tab)) return;
    active = tab; draw();
  }
  for (const [key, label] of Object.entries(tabNames)) {
    const node = button(label, () => switchTab(key));
    tabButtons.set(key, node); tabs.append(node);
  }
  async function refresh() {
    const sequence = ++ticket;
    const update = await store.snapshot();
    if (sequence !== ticket || view.parentNode !== root) return;
    const cyclePeople = update.people.filter(person => person.pertenceVirada !== false);
    people = new Map(cyclePeople.map(item => [item.id, item]));
    snap = {...update, people:cyclePeople, activity:update.activity.filter(item => !item.personId || people.has(item.personId))};
    meetings = new Map(snap.meetings.map(item => [item.id, item]));
    tasks = new Map(snap.tasks.map(item => [item.id, item]));
    scores = new Map(snap.scores.map(item => [item.personId, item]));
    agreements = new Map(cyclePeople.map(person=>[person.id,
      resumoCombinados(snap.manifestoRules,snap.manifestoAssessments,person.id)]));
    draw();
  }
  function notify(text, error = false) {
    status.textContent = text;
    status.classList.toggle('vd-error', error);
    status.setAttribute('role', error ? 'alert' : 'status');
  }
  function failure(error) { return error?.message || 'Não foi possível salvar. Tente novamente.'; }
  function draw() {
    if (!people) return;
    kpis.replaceChildren(); body.replaceChildren();
    for (const [key, node] of tabButtons) node.setAttribute('aria-pressed', String(key === active));
    const open = snap.tasks.filter(openTask);
    const overdue = open.filter(task => task.due && task.due < today());
    const planned = snap.meetings.filter(entry => entry.status === 'Planejada');
    const validated = snap.tasks.filter(entry => entry.status === 'Validada').length;
    function kpi(title, value, description, target, amber = false) {
      const tile = el('button', 'vd-kpi' + (amber ? ' vd-amber' : '')); tile.type = 'button';
      tile.append(el('small', '', title), el('strong', '', value), el('p', '', description));
      tile.addEventListener('click', () => {
        if (target === 'tasks') { taskStage = 'abertas'; taskPerson = ''; }
        if (target === 'meetings') meetingStage = 'Planejada';
        if (target === 'people') peopleQuery = '';
        switchTab(target);
      });
      kpis.append(tile);
    }
    kpi('Encontros previstos', planned.length, counter(snap.meetings.filter(m => m.status === 'Realizada').length, 'realizado', 'realizados'), 'meetings');
    kpi('Missões abertas', open.length, overdue.length ? counter(overdue.length, 'vencida', 'vencidas') : 'Nenhuma vencida', 'tasks');
    kpi('Equipe', snap.people.length, counter(validated, 'missão validada', 'missões validadas'), 'people', true);
    if (active === 'summary') { teamSummary(); renderStages(); summary(); }
    else if (active === 'meetings') meetingPage();
    else if (active === 'tasks') taskPage();
    else if (active === 'people') teamPage();
    else logPage();
  }
  function labelForPerson(id) { return people.get(id)?.name || 'Sem responsável'; }
  const meetingOrder = (a,b) => byDate(a.date,b.date) || collate(a.title,b.title);
  const taskOrder = (a,b) => byDate(a.due,b.due) || collate(a.title,b.title);
  function meetingRow(m) {
    const relevant = snap.tasks.filter(t => t.meetingId === m.id);
    const suffix = relevant.length ? ' · ' + counter(relevant.length, 'missão', 'missões') : '';
    return row(m.title, shortDate(m.date) + suffix, m.status, [mini('Ver encontro', () => meetingDetail(m))]);
  }
  function taskRow(t) {
    let deadline = t.due ? 'Prazo ' + shortDate(t.due) : 'Sem prazo';
    if (t.due && t.due < today() && openTask(t)) deadline += ' · Vencida';
    const lines = [labelForPerson(t.personId), deadline, meetings.get(t.meetingId)?.title].filter(Boolean);
    const actions = [];
    if (openTask(t)) actions.push(button('Validar missão',()=>validate(t),'vd-primary vd-mini'));
    if (t.status==='Validada') actions.push(mini('Reabrir',()=>reopen(t)));
    if (t.status!=='Validada') actions.push(mini('Editar',()=>editTask(t)));
    const line=row(t.title,lines.join(' · '),t.status,actions);
    if(t.validation){
      const detail=el('details','vd-detail');detail.append(el('summary','','Evidência e resultado'));
      detail.append(meta(labelForPerson(t.validation.validatorId)),el('p','',t.validation.evidence));
      if(t.validation.result)detail.append(el('strong','','Resultado observado'),el('p','',t.validation.result));
      line.querySelector('.vd-main').append(detail);
    }
    return line;
  }
  function validate(t) {
    const owner=people.get(t.personId);
    const validators=personOptions().filter(([id])=>id!==t.personId && (!owner?.mentorId || id===owner.mentorId || people.get(id)?.isDirector===true));
    if(!validators.length){
      const {dlg,content,foot}=dialog('Validar missão');
      if(owner?.mentorId){
        content.append(meta('A validação precisa do mentor do responsável ou de alguém da direção. Nenhum deles está disponível neste cadastro.'));
        foot.append(button('Voltar',()=>dlg.close(),'vd-light'));
      }else{
        content.append(meta('A validação precisa de outra pessoa, além do responsável pela missão.'));
        foot.append(button('Cadastrar pessoa',()=>editPerson(null,()=>validate(t)),'vd-primary'));
      }
      return;
    }
    const requestId=crypto.randomUUID();
    formDialog('Validar missão','Validar e creditar 10 XP',[
      {key:'validatorId',label:'Quem verificou a entrega?',choices:[['','Selecione o validador'],...validators],required:true,wide:true},
      {key:'evidence',label:'Evidência da entrega',type:'area',required:true,wide:true,
        hint:'Descreva o que foi conferido ou cole o link do comprovante.'},
      {key:'result',label:'Resultado observado',type:'area',required:Boolean(owner?.mentorId),wide:true,
        hint:'O que mudou depois da entrega?'}
    ],values=>store.validateTask(t.id,{...values,requestId,revision:t.revision}),'Missão validada. O acompanhamento registrou +10 XP.',null,
      t.title+' · Responsável: '+labelForPerson(t.personId));
  }
  function reopen(t) {
    const requestId=crypto.randomUUID();
    formDialog('Reabrir missão','Reabrir e estornar 10 XP',[
      {key:'reason',label:'Motivo da reabertura',type:'area',required:true,wide:true,
        hint:'A missão volta para Em andamento e os 10 XP da validação são estornados.'}
    ],values=>store.reopenTask(t.id,{...values,requestId,revision:t.revision}),'Missão reaberta. O acompanhamento registrou −10 XP.',null,t.title);
  }
  function summary() {
    const columns = el('div','vd-columns'); body.append(columns);
    const e = sections(columns,'Próximos encontros');
    e.head.append(button('Novo encontro',()=>editMeeting(),'vd-light vd-mini'));
    const items = snap.meetings.filter(m=>m.status==='Planejada').sort(meetingOrder);
    for (const m of items.slice(0,3)) e.list.append(meetingRow(m));
    if (!items.length) empty(e.list, 'Cadastre a data e a pauta do próximo encontro.');
    if (items.length > 3) e.section.append(mini('Ver todos os encontros',()=>{meetingStage='Planejada';switchTab('meetings');}));
    const t = sections(columns, 'Missões em aberto');
    columns.prepend(t.section);
    t.head.append(button(snap.tasks.length?'Nova missão':'Criar primeira missão',()=>editTask(),'vd-primary vd-mini'));
    const todo = snap.tasks.filter(openTask).sort(taskOrder);
    for (const task of todo.slice(0,3)) t.list.append(taskRow(task));
    if (!todo.length) empty(t.list,snap.tasks.length?'Nenhuma missão em aberto.':'Escolha um responsável, descreva a entrega e combine o prazo.');
    if (todo.length > 3) t.section.append(mini('Ver missões em aberto',()=>{taskStage='abertas';taskPerson='';switchTab('tasks');}));
    if (options.onProfile) {
      const upcoming = snap.people.flatMap(person => (person.leadership?.actions || [])
        .filter(action => action.status !== 'Concluída')
        .map(action => ({person,action})));
      upcoming.sort((a,b)=>byDate(a.action.due,b.action.due)||collate(a.person.name,b.person.name));
      if (upcoming.length) {
        const next = sections(body,'Ações individuais a acompanhar');
        for (const {person,action} of upcoming.slice(0,4)) {
          const due = action.due ? 'Prazo '+shortDate(action.due) : 'Prazo a combinar';
          next.list.append(row(action.title,[person.name,person.company,due].filter(Boolean).join(' · '),
            action.status,[mini('Abrir plano',()=>options.onProfile(person.id,'actions'))]));
        }
      }
    }
  }
  function labeledFilter(name, control, onchange) {
    control.setAttribute('aria-label',name); control.addEventListener('change',onchange); return control;
  }
  function meetingPage() {
    const {head,list,section} = sections(body,'Encontros');
    head.append(button('Novo encontro',()=>editMeeting(),'vd-primary'));
    const tools = el('div','vd-tools'); section.insertBefore(tools,list);
    const filter = pick([['','Todos os encontros'],...meetingStates],meetingStage);
    tools.append(labeledFilter('Filtrar situação do encontro',filter,()=>{meetingStage=filter.value;draw();}));
    const items = snap.meetings.filter(m=>!meetingStage || m.status===meetingStage).sort((a,b)=>{
      const ap=a.status==='Planejada', bp=b.status==='Planejada';
      if(ap!==bp) return ap?-1:1;
      return ap?meetingOrder(a,b):meetingOrder(b,a);
    });
    for (const m of items) list.append(meetingRow(m));
    if (!items.length) empty(list,meetingStage?'Nenhum encontro nesta situação.':'O primeiro encontro começa com uma data e uma pauta.');
  }
  function personOptions() { return [...snap.people].sort((a,b)=>collate(a.name,b.name)).map(p=>[p.id,p.name]); }
  function taskPage() {
    const {head,list,section} = sections(body,'Missões'); head.append(button('Nova missão',()=>editTask(),'vd-primary'));
    const tools = el('div','vd-tools'); section.insertBefore(tools,list);
    const filter = pick([['','Todas as situações'],['abertas','Em aberto'],...taskStates,'Validada'],taskStage);
    const person = pick([['','Todos os responsáveis'],['sem','Sem responsável'],...personOptions()],taskPerson);
    tools.append(labeledFilter('Filtrar situação da missão',filter,()=>{taskStage=filter.value;draw();}),
      labeledFilter('Filtrar responsável',person,()=>{taskPerson=person.value;draw();}));
    const items = snap.tasks.filter(t=>(!taskStage || (taskStage==='abertas'?openTask(t):t.status===taskStage))
      && (!taskPerson || (taskPerson==='sem'?!t.personId:t.personId===taskPerson))).sort((a,b)=>Number(openTask(b))-Number(openTask(a))||taskOrder(a,b));
    for (const t of items) list.append(taskRow(t));
    if (!items.length) empty(list,taskStage||taskPerson?'Nenhuma missão corresponde aos filtros.':'Cadastre uma entrega e combine o responsável e o prazo.');
  }
  function orderedPeople() {
    return [...snap.people].sort((a,b)=>collate(a.name,b.name));
  }
  function teamBoard(title) {
    const board = sections(body,title);
    if (snap.people.length) {
      const ruleCount = snap.manifestoRules?.length || 0;
      const context = [counter(snap.people.length,'líder','líderes'),counter(ruleCount,'combinado ativo','combinados ativos')];
      if (ruleCount && Array.from(agreements.values()).every(({counts})=>counts.pending===ruleCount)) {
        context.push('Todas as avaliações estão pendentes');
      }
      board.section.insertBefore(el('p','vd-roster-context',context.join(' · ')),board.list);
    }
    return board;
  }
  function teamSummary() {
    const board = teamBoard('Líderes e combinados');
    board.head.append(mini('Consultar equipe',()=>{peopleQuery='';switchTab('people');}));
    for (const person of orderedPeople()) scoreRow(board.list,person,false);
    if (!snap.people.length) {
      empty(board.list,'Cadastre os participantes para acompanhar os combinados e o XP.');
      board.list.append(button('Cadastrar pessoa',()=>editPerson(),'vd-light vd-mini'));
    }
  }
  function agreementsFor(person) {
    const {items,counts} = agreements.get(person.id);
    const area = el('div','vd-agreements');
    const metrics = el('dl','vd-agreement-counts');
    for (const [status,label] of [['meets','Cumpre'],['pending','A avaliar'],['improve','Precisa melhorar']]) {
      const metric = el('div','vd-agreement-count');
      const value = el('dd','',counts[status]);
      value.dataset.count = status;
      if (!counts[status]) value.dataset.zero = '';
      metric.append(el('dt','',label),value);
      metrics.append(metric);
    }
    area.append(metrics);
    const improvements = items.filter(item=>item.status==='improve');
    if (improvements.length) {
      const list = el('ul','vd-improvement-list');
      list.setAttribute('aria-label','Combinados que precisa melhorar');
      for (const item of improvements) {
        const entry = el('li','',item.rule.title);
        if (item.needsReview) entry.append(el('span','vd-rule-revision',' · Revisar avaliação'));
        list.append(entry);
      }
      area.append(list);
    }
    const otherReviews = items.filter(item=>item.needsReview && item.status!=='improve').length;
    if (otherReviews) area.append(meta(counter(otherReviews,'avaliação a rever','avaliações a rever')+' entre os demais combinados.'));
    return area;
  }
  function scoreRow(list,person,editable) {
    const line = el('article','vd-score-card');
    line.dataset.personId = person.id;
    const initials = person.name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join('').toLocaleUpperCase('pt-BR');
    const icon=el('span','vd-avatar',initials);icon.setAttribute('aria-hidden','true');
    const photo=localPortrait(options.portraits?.[person.id]);
    if(photo){
      const image=el('img');image.alt='';image.loading='lazy';image.decoding='async';
      image.addEventListener('error',()=>{icon.textContent=initials;},{once:true});
      icon.replaceChildren(image);image.src=photo;
    }
    const main=el('div','vd-main'); main.append(el('h3','vd-name',person.name));
    const occupation = [person.role, person.company].filter(Boolean).join(' · ');
    if (occupation) main.append(meta(occupation));
    const assigned=snap.tasks.filter(t=>t.personId===person.id&&t.status!=='Cancelada');
    if (editable || assigned.length) main.append(meta(assigned.filter(t=>t.status==='Validada').length+' de '+counter(assigned.length,'missão validada','missões validadas')));
    const current=scores.get(person.id);
    const managed=!!store.placarPdg;
    let score;
    if (managed) {
      const official=officialScoreText(person);
      score=el('span','vd-score',official.label);
      if (official.detail) {
        score.title=official.detail;
        if (editable) main.append(meta(official.detail));
      }
      if (person.officialPoints==null || person.pdgStatus!=='live') score.classList.add('vd-unscored');
      if (current?.missionPoints) main.append(meta(signed(current.missionPoints)+' XP em missões da Central'));
    } else {
      const value=current?.officialPoints;
      const hasLocalPoints = current?.missionPoints > 0;
      const officialLabel = value == null ? 'Sem saldo oficial' : Number(value).toLocaleString('pt-BR')+' XP · PDG';
      score=el('span','vd-score',hasLocalPoints ? signed(current.missionPoints)+' XP · missões' : officialLabel);
      if (hasLocalPoints) main.append(meta(officialLabel));
      if (value==null && !hasLocalPoints) score.classList.add('vd-unscored');
    }
    const identity = el('div','vd-person-info');
    identity.append(icon,main);
    line.append(identity,score,agreementsFor(person));
    if (editable) {
      const actions=el('div','vd-actions'); actions.append(mini('Extrato',()=>{ledgerPerson=person.id;switchTab('log');}),
        options.onProfile ? mini('Abrir ficha',()=>options.onProfile(person.id)) : mini('Editar',()=>editPerson(person))); main.append(actions);
    }
    list.append(line);
  }
  function teamPage() {
    const board = teamBoard('Equipe e XP');
    const actions=el('div','vd-actions');
    actions.append(button('Cadastrar pessoa',()=>editPerson(),'vd-primary'));
    board.head.append(actions);
    const tools=el('div','vd-tools');board.section.insertBefore(tools,board.list);
    const search=el('input');search.type='search';search.value=peopleQuery;search.placeholder='Buscar pessoa';search.setAttribute('aria-label','Buscar pessoa por nome ou função');tools.append(search);
    function fill() {
      board.list.replaceChildren();
      const words=compareText(peopleQuery).split(/\s+/).filter(Boolean);
      const matched=orderedPeople().filter(p=>words.every(w=>compareText(p.name+' '+(p.role||'')).includes(w)));
      for(const p of matched)scoreRow(board.list,p,true);
      if(!matched.length)empty(board.list,peopleQuery?'Nenhuma pessoa encontrada.':'Ainda não há pessoas cadastradas.');
    }
    search.addEventListener('input',()=>{peopleQuery=search.value;fill();});fill();
    if(typeof options.officialPanel==='function'){
      const area=el('div','vd-official-panel');body.append(area);
      options.officialPanel(area,{store,snapshot:snap,refresh,notify});
    }
  }
  function logPage() {
    const {section,list}=sections(body,store.placarPdg?'Extrato das missões da Central':'Extrato de XP');
    const tools=el('div','vd-tools');section.insertBefore(tools,list);
    const person=pick([['','Todas as pessoas'],...personOptions()],ledgerPerson);
    tools.append(labeledFilter('Filtrar extrato por pessoa',person,()=>{ledgerPerson=person.value;draw();}));
    const reversed=new Set(snap.entries.filter(x=>x.kind==='reversal').map(x=>x.reversesId));
    const records=snap.entries.filter(x=>x.category==='mission'&&(!ledgerPerson||x.personId===ledgerPerson)).sort((a,b)=>byDate(b.date,a.date)||collate(b.createdAt,a.createdAt));
    for(const entry of records){
      const entryType=entry.kind==='reversal'?'Reabertura':reversed.has(entry.id)?'Validação estornada':'Validação';
      const event=meetings.get(entry.meetingId)?.title, task=tasks.get(entry.taskId)?.title;
      const info=[shortDate(entry.date),labelForPerson(entry.personId),event,task].filter(Boolean).join(' · ');
      const line=row(entry.reason,info,entryType);
      const main=line.querySelector('.vd-main');
      main.append(el('strong','vd-score',signed(entry.points)+' XP'));
      if(entry.validatorId)main.append(meta('Validação por '+labelForPerson(entry.validatorId)));
      if(entry.evidence)main.append(el('p','vd-detail',entry.evidence));
      if(entry.result)main.append(el('strong','','Resultado observado'),el('p','vd-detail',entry.result));
      list.append(line);
    }
    if(!records.length)empty(list,ledgerPerson?'Esta pessoa ainda não tem lançamentos.':'As validações e reaberturas de missões aparecerão aqui com o motivo e a data.');
    const feed=sections(body,'Alterações recentes');
    const activity=[...snap.activity].filter(a=>a.action!=='import'&&(!ledgerPerson||a.personId===ledgerPerson)).sort((a,b)=>collate(b.at,a.at));
    const labels={person:'Pessoa',meeting:'Encontro',task:'Missão',stage:'Etapa',points:'Validação',reversal:'Estorno'};
    for(const entry of activity.slice(0,25)){
      const date=new Date(entry.at);
      const when=Number.isFinite(date.valueOf())?date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
      feed.list.append(row(entry.title,[when,people.get(entry.personId)?.name].filter(Boolean).join(' · '),labels[entry.type]||'Registro'));
    }
    if(!activity.length)empty(feed.list,'As alterações registradas no painel aparecerão aqui.');
  }
  function dialog(title) {
    if(currentDialog?.open)currentDialog.close();
    const dlg=el('dialog','vd-dialog');const heading=el('div','vd-dialog-head');
    const label=el('h2','',title);label.id='vd-'+Math.random().toString(36).slice(2);
    dlg.setAttribute('aria-labelledby',label.id);
    heading.append(label,button('Fechar',()=>dlg.close(),'vd-text vd-mini'));
    const content=el('div','vd-dialog-body');const foot=el('div','vd-dialog-foot');
    dlg.append(heading,content,foot);view.append(dlg);
    dlg.addEventListener('close',()=>{if(currentDialog===dlg)currentDialog=null;dlg.remove();},{once:true});
    currentDialog=dlg;dlg.showModal();return {dlg,content, foot};
  }
  function formDialog(title, verb, fields, callback, success, after, explanation) {
    const {dlg,content,foot}=dialog(title);
    if(explanation)content.append(meta(explanation));
    const form=el('form','vd-form');form.id='vd-form-'+Math.random().toString(36).slice(2);
    const grid=el('div','vd-fields');form.append(grid);
    const controls={};
    for(const field of fields){
      const wrap=el('label','vd-field'+(field.wide?' vd-wide':''));
      const caption=el('span','',field.label);caption.id=form.id+'-'+field.key+'-label';
      wrap.append(caption);let control;
      if(field.choices)control=pick(field.choices,field.value??'');
      else if(field.type==='area'){control=el('textarea');control.rows=3;control.value=field.value??'';}
      else {control=el('input');control.type=field.type||'text';control.value=field.value??'';}
      if(field.required)control.required=true;
      if(field.type==='number'){control.step='1';if(field.min!=null)control.min=String(field.min);}
      if(field.placeholder)control.placeholder=field.placeholder;
      if(!field.choices && (!field.type || field.type==='area'))control.maxLength=field.type==='area'?3000:240;
      control.setAttribute('aria-labelledby',caption.id);controls[field.key]=control;wrap.append(control);
      if(field.hint){const hint=el('small','vd-meta',field.hint);hint.id=form.id+'-'+field.key+'-hint';control.setAttribute('aria-describedby',hint.id);wrap.append(hint);}
      grid.append(wrap);
    }
    const error=el('p','vd-error');error.setAttribute('role','alert');form.append(error);content.append(form);
    const save=el('button','vd-btn vd-primary',verb);save.type='submit';save.setAttribute('form',form.id);
    foot.append(button('Cancelar',()=>dlg.close(),'vd-light'),save);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(save.disabled)return;const values={};
      for(const [key,input] of Object.entries(controls)){
        values[key]=String(input.value).trim();
        if(input.required&&!values[key]){input.focus();error.textContent='Preencha os campos obrigatórios.';return;}
      }
      save.disabled=true;error.textContent='';
      try {const saved=await callback(values);await refresh();dlg.close();notify(success);if(after)after(saved);}
      catch(err){error.textContent=failure(err);save.disabled=false;}
    });
    (Object.values(controls).find(input=>!input.value)||Object.values(controls)[0])?.focus();
    return {dlg, controls};
  }
  function editPerson(p, after) {
    if (!p && !after && options.onNewPerson) { options.onNewPerson(); return; }
    formDialog(p?'Editar pessoa':'Cadastrar pessoa',p?'Salvar alterações':'Cadastrar pessoa',[
      {key:'name',label:'Nome',value:p?.name,required:true,wide:true},
      {key:'role',label:'Função na equipe',value:p?.role,wide:true},
      {key:'company',label:'Empresa',value:p?.company,wide:true}
    ],values=>store.savePerson(p ? {...values,id:p.id,revision:p.revision} : values),p?'Pessoa atualizada.':'Pessoa cadastrada.',after);
  }
  function editMeeting(m) {
    formDialog(m?'Editar encontro':'Novo encontro',m?'Salvar alterações':'Criar encontro',[
      {key:'title',label:'Nome do encontro',value:m?.title,required:true,wide:true},
      {key:'date',label:'Data',type:'date',value:m?.date??today(),required:true},
      {key:'status',label:'Situação',choices:meetingStates,value:m?.status||meetingStates[0]},
      {key:'notes',label:'Pauta e decisões',value:m?.notes,type:'area',wide:true}
    ],v=>store.saveMeeting({...m,...v}),'Encontro salvo.');
  }
  function meetingDetail(m) {
    const {dlg,content,foot}=dialog(m.title);
    content.append(meta([shortDate(m.date),m.status].join(' · ')));
    if(m.notes)content.append(el('p','vd-detail',m.notes));
    const section=sections(content,'Missões deste encontro');
    const associated=snap.tasks.filter(t=>t.meetingId===m.id).sort(taskOrder);
    for(const task of associated) section.list.append(row(task.title,[labelForPerson(task.personId),task.due?shortDate(task.due):'Sem prazo'].join(' · '),task.status,[mini('Ver missão',()=>{dlg.close();taskStage='';taskPerson=task.personId;switchTab('tasks');})]));
    if(!associated.length)empty(section.list,'Registre o que ficou combinado para o próximo encontro.');
    section.head.append(mini('Nova missão',()=>editTask(null,m.id)));
    foot.append(button('Editar encontro',()=>editMeeting(m),'vd-light'));
    if(m.status==='Planejada') {
      const done=button('Marcar como realizado',async()=>{
        done.disabled=true;
        try{await store.saveMeeting({...m,status:'Realizada'});await refresh();dlg.close();notify('Encontro marcado como realizado.');}
        catch(err){done.disabled=false;content.append(el('p','vd-error',failure(err)));}
      },'vd-primary');foot.append(done);
    }
  }
  function meetingOptions() {
    return [...snap.meetings].sort(meetingOrder).map(m=>[m.id,m.title+(m.date?' · '+shortDate(m.date):'')]);
  }
  function personFirst(action, after) {
    const {content,foot}=dialog(action);
    content.append(meta('Cadastre primeiro a pessoa responsável por este registro.'));
    foot.append(button('Cadastrar pessoa',()=>editPerson(null,after),'vd-primary'));
  }
  function editTask(t, meetingId='', personId='') {
    if(!snap.people.length){personFirst('Nova missão',p=>editTask(null,meetingId,p.id));return;}
    formDialog(t?'Editar missão':'Nova missão',t?'Salvar alterações':'Criar missão',[
      {key:'title',label:'O que precisa ser entregue?',value:t?.title,required:true,wide:true},
      {key:'personId',label:'Responsável',choices:[['','Selecione a pessoa'],...personOptions()],value:t?.personId||personId,required:true},
      {key:'due',label:'Prazo',type:'date',value:t?.due},
      {key:'meetingId',label:'Encontro relacionado',choices:[['','Sem encontro vinculado'],...meetingOptions()],value:t?.meetingId||meetingId},
      {key:'status',label:'Situação',choices:taskStates,value:t?.status||taskStates[0]},
      {key:'notes',label:'Orientações para a entrega',type:'area',value:t?.notes,wide:true}
    ],v=>store.saveTask({...t,...v}),'Missão salva.');
  }
  function renderStages() {
    const journey=el('section','vd-block vd-journey');
    const header=el('div','vd-heading');header.append(el('h2','','Jornada de 90 dias'));
    const start=snap.cycle?.startDate || '';
    if(typeof store.setCycleStart==='function'){
      header.append(mini(start?'Ajustar início':'Definir início',()=>{
        formDialog('Início do ciclo','Salvar data',[
          {key:'date',label:'Data de início',type:'date',value:start,wide:true,
            hint:'Deixe em branco para voltar a “Início a combinar”.'}
        ],v=>store.setCycleStart(v.date,snap.cycle?.revision),'Data do ciclo atualizada.');
      }));
    }
    journey.append(header);
    // The difference between two civil dates stays exact across daylight-saving changes.
    const day=start?Math.floor((Date.parse(today()+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000)+1:null;
    let label='Início a combinar';
    if(day!==null){
      if(day<1)label='Início previsto para '+shortDate(start);
      else if(day>90)label='Ciclo iniciado em '+shortDate(start)+' · Período de 90 dias encerrado no calendário';
      else label='Início em '+shortDate(start)+' · Dia '+day+' de 90 no calendário';
    }
    journey.append(el('p','vd-cycle-summary',label));
    const list=el('ol','vd-roadmap');
    const stages=[...(snap.stages||[])].sort((a,b)=>(a.order??9999)-(b.order??9999)||byDate(a.date,b.date));
    const defaults=[['Clareza','Entender e combinar'],['Prática','Aplicar e corrigir'],['Evolução','Consolidar e ensinar']];
    for(let i=0;i<3;i++){
      const stage=stages[i],from=i*30+1,to=(i+1)*30;
      const current=day!==null&&day>=from&&day<=to;
      const card=el('li','vd-milestone'+(current?' vd-current':''));
      const period=el('span','vd-period','Dias '+from+' a '+to+(current?' · Período atual':''));
      if(current)card.setAttribute('aria-current','step');
      const notes=String(stage?.notes||defaults[i][1]).replace(/^Dias?\s+\d+\s*(?:a|[-–—])\s*\d+\s*[·:—–-]\s*/i,'');
      card.append(period,el('h3','',stage?.title||stage?.name||defaults[i][0]),el('p','',notes));
      if (options.onJourney) {
        const phase = ['clareza','pratica','evolucao'][i];
        const guide = mini('Ver roteiro',()=>options.onJourney(phase));
        guide.setAttribute('aria-label','Ver roteiro da fase '+defaults[i][0]);
        card.append(guide);
      }
      list.append(card);
    }
    journey.append(list);
    if (options.onJourney) journey.append(mini('Consultar glossário da jornada',()=>options.onJourney('glossario')));
    if(stages.length>3){
      const detail=el('details','vd-detail');detail.append(el('summary','','Outras etapas do programa'));
      for(const stage of stages.slice(3))detail.append(row(stage.title||stage.name,stage.notes||'',stage.status||''));
      journey.append(detail);
    }
    body.append(journey);
  }
  // Only this view's data is refreshed. The caller owns the enclosing navigation.
  const firstLoad=async()=>{
    try{await refresh();}catch(err){
      notify(failure(err),true);body.replaceChildren(button('Tentar novamente',firstLoad,'vd-light'));
    }
  };
  await firstLoad();
  return {refresh,destroy(){ticket++;currentDialog?.close();view.remove();},show:switchTab};
}
