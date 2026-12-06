import { officialScoreText } from './oficial.js?v=6674a4fc1237';

const levels = ['Com apoio', 'Com autonomia', 'Orienta outras pessoas'];
const actionStates = ['Combinada', 'Em andamento', 'Concluída'];
const tabs = {skills:'Competências', combinados:'Combinados', preferences:'Como liderar', actions:'Plano de desenvolvimento', checkins:'Conversas'};
const assessmentLabels = {pending:'A avaliar', meets:'Cumpre', improve:'Precisa melhorar'};
const agreements = [
  ['communication','Comunicação','Como prefere receber uma demanda e esclarecer dúvidas?'],
  ['feedback','Feedback','Quando e de que forma prefere conversar sobre uma entrega?'],
  ['autonomy','Autonomia','O que pode decidir por conta própria? Quando deve consultar você?'],
  ['support','Apoio do líder','Qual apoio ajudaria a pessoa a avançar no trabalho?'],
];
const collator = new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true});
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const dateText = date => date ? date.split('-').reverse().join('/') : '';
const localDate = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
const count = (n,one,many) => n+' '+(n === 1 ? one : many);
function node(tag,cls,text) {
  const el=document.createElement(tag);
  if(cls) el.className=cls;
  if(text !== undefined && text !== null) el.textContent=text;
  return el;
}
function button(label,fn,style='person-light') {
  const b=node('button','person-btn '+style,label);
  b.type='button';b.addEventListener('click',fn);
  return b;
}
function nextAction(p) {
  return (p.leadership?.actions || []).filter(x=>x.status!=='Concluída')
    .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))[0];
}
function avatar(person,portraits) {
  const box=node('span','person-avatar');
  box.setAttribute('aria-hidden','true');
  const words=person.name.trim().split(/\s+/);
  const initials=[words[0],...(words.length>1?[words.at(-1)]:[])].map(w=>Array.from(w)[0]).join('').toLocaleUpperCase('pt-BR');
  box.textContent=initials;
  const src=portraits[person.id];
  if(typeof src === 'string' && (/^data:image\/(?:webp|png|jpeg);base64,/i.test(src) || /^\.\.?\/(?!\/)/.test(src))) {
    const img=node('img');img.alt='';img.decoding='async';img.loading='lazy';
    img.addEventListener('error',()=>{box.textContent=initials;},{once:true});
    box.replaceChildren(img);img.src=src;
  }
  return box;
}
function datesFirst(a,b) { return (a.due||'9999').localeCompare(b.due||'9999'); }
function labeledLine(parent,label,value) {
  if(!value) return;
  const line=node('div','person-dataline');
  line.append(node('dt','',label),node('dd','',value));parent.append(line);
}
function field(key,label,opts={}) {return {key,label,...opts};}

export async function mountPeople(root,store,{portraits={},personId='',initialTab='skills',onJourney,createNew=false,createForCycle=false}={}) {
  const view=node('section','people-hub');
  const region=node('div','person-content');
  const message=node('p','person-message');
  message.setAttribute('role','status');
  view.append(message,region);root.replaceChildren(view);
  let snap=await store.snapshot();
  let active=personId;
  let tab=Object.hasOwn(tabs,initialTab)?initialTab:'skills',query='',company='';
  let modal=null,closed=false,editNumber=0;
  const personById=id=>snap.people.find(p=>p.id===id);
  const sortedPeople=()=>[...snap.people].sort((a,b)=>collator.compare(a.name,b.name));
  const companyNames=()=>[...new Map(sortedPeople().filter(p=>p.company).map(p=>[fold(p.company),p.company])).values()].sort(collator.compare);
  function notify(text) { message.textContent=text; }
  function focusHeading() { const h=region.querySelector('h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true});} }
  function render() {
    if(closed) return;
    region.replaceChildren();
    const person=personById(active);
    if(person) profile(person);
    else directory();
  }
  function openPerson(id) {active=id;tab='skills';notify('');render();focusHeading();}
  function directory() {
    const head=node('header','person-head');
    const heading=node('div');
    heading.append(node('h2','','Pessoas'),node('p','person-muted','Competências, acordos de trabalho e próximos passos de cada pessoa.'));
    head.append(heading,button('Adicionar pessoa',()=>editIdentity(null),'person-primary'));
    const bar=node('div','person-tools');
    const search=node('input');search.type='search';search.placeholder='Buscar por nome, cargo ou competência';search.setAttribute('aria-label','Buscar pessoas');search.value=query;
    const label=node('label','person-company');label.append(node('span','','Empresa'));
    const filter=node('select');filter.setAttribute('aria-label','Filtrar por empresa');
    filter.append(new Option('Todas as empresas',''),new Option('Empresa a informar','-'));
    companyNames().forEach(name=>filter.append(new Option(name,fold(name))));
    filter.value=company;label.append(filter);bar.append(search,label);
    const list=node('div','person-list');const total=node('p','person-count');total.setAttribute('aria-live','polite');
    const section=node('section','person-directory');section.append(bar,total,list);region.append(head,section);
    function fill() {
      list.replaceChildren();
      const words=fold(query).split(/\s+/).filter(Boolean);
      const matches=sortedPeople().filter(p=>{
        const terms=fold([p.name,p.role,p.company,...(p.leadership?.skills||[]).map(k=>k.name)].join(' '));
        return (!company || (company==='-'?!p.company:fold(p.company)===company)) && words.every(w=>terms.includes(w));
      });
      total.textContent=count(matches.length,'pessoa','pessoas');
      for(const person of matches) {
        const card=button('',()=>openPerson(person.id),'person-row');
        const identity=node('span','person-id');
        identity.append(node('strong','',person.name),node('small','', [person.role,person.company].filter(Boolean).join(' · ')||'Cargo e empresa a informar'));
        const work=node('span','person-priority');
        const a=nextAction(person);
        if(a){work.append(node('small','','Próxima ação'),node('span','',a.title+(a.due?' · '+dateText(a.due):'')));}
        const arrow=node('span','person-arrow','›');arrow.setAttribute('aria-hidden','true');
        card.append(avatar(person,portraits),identity,work,arrow);list.append(card);
      }
      if(!matches.length)list.append(node('p','person-empty',snap.people.length?'Nenhuma pessoa corresponde à busca.':'Adicione a primeira pessoa para começar o acompanhamento.'));
    }
    search.oninput=()=>{query=search.value;fill();};
    filter.onchange=()=>{company=filter.value;fill();};
    fill();
  }
  function profile(person) {
    const bar=node('div','person-backbar');
    bar.append(button('‹  Todas as pessoas',()=>{active='';notify('');render();focusHeading();},'person-link'));
    if(onJourney) bar.append(button('Consultar Jornada do Líder',()=>onJourney(person.id),'person-link'));
    const cover=node('header','person-cover');
    const id=node('div','person-cover-name');
    id.append(node('h2','',person.name),node('p','',[person.role,person.company||'Empresa a informar'].filter(Boolean).join(' · ')));
    cover.append(avatar(person,portraits),id,button('Editar cadastro',()=>editIdentity(person),'person-on-dark'));
    const nav=node('div','person-tabs');nav.setAttribute('role','group');nav.setAttribute('aria-label','Áreas da ficha');
    const content=node('section','person-sheet');
    function setTab(key,moveFocus=false) {
      tab=key;content.replaceChildren();
      for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.key===key));
      if(key==='skills') skills(person,content);
      else if(key==='combinados') manifestoAssessments(person,content);
      else if(key==='preferences') preferences(person,content);
      else if(key==='actions') actions(person,content);
      else conversations(person,content);
      if(moveFocus)nav.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    }
    for(const [key,text] of Object.entries(tabs)){
      if(key==='combinados' && person.pertenceVirada===false)continue;
      const b=button(text,()=>setTab(key,true),'person-tab');b.dataset.key=key;nav.append(b);
    }
    region.append(bar,cover);
    const line=node('div','person-summary');
    const score=snap.scores?.find(s=>s.personId===person.id);
    const missions=(snap.tasks || []).filter(t=>t.personId===person.id && t.status!=='Cancelada');
    const nDone=missions.filter(t=>t.status==='Validada').length;
    if(store.placarPdg) {
      const official=officialScoreText(person);
      line.append(node('strong','',official.label));
      if(official.detail)line.append(node('span','',official.detail));
    } else {
      line.append(node('span','',score?.officialPoints==null?'XP oficial a conferir':score.officialPoints+' XP no painel da Impresilk'));
    }
    if(score?.missionPoints)line.append(node('span','',score.missionPoints.toLocaleString('pt-BR',{signDisplay:'exceptZero'})+' XP em missões da Central'));
    line.append(node('span','',nDone+' de '+count(missions.length,'missão validada','missões validadas')));
    if(person.pertenceVirada!==false){line.prepend(node('strong','','Participa de A Virada'));region.append(line);}
    region.append(conversationGuide(person),nav,content);
    setTab(tab==='combinados' && person.pertenceVirada===false ? 'skills' : tab);
  }
  function conversationGuide(person) {
    const guide=node('details','person-meeting');
    guide.append(node('summary','','Preparar a próxima conversa individual'));
    const plan=node('ol');
    function add(topic,question,value,indicator) {
      const li=node('li');
      li.append(node('strong','',topic));
      if(value) li.append(node('span','person-agreed-text',value));
      if(indicator) li.append(node('span','person-agreed-text','Sinal de melhora · '+indicator));
      li.append(node('span','person-question',question));
      plan.append(li);
    }
    const {checkins=[],preferences={},skills=[]}=person.leadership||{};
    const last=[...checkins].sort((a,b)=>b.date.localeCompare(a.date))[0];
    const action=nextAction(person);
    const focus=skills.find(s=>s.target&&s.target!==s.level);
    if(last?.nextStep)add('Retomar o combinado.', 'O que aconteceu desde a conversa de '+dateText(last.date)+'?',last.nextStep);
    else add('Ouvir.', 'Qual entrega recente funcionou bem? Onde você precisou de ajuda?');
    if(action)add('Revisar a prática.',action.indicator?'Em qual entrega conseguimos observar essa melhora?':'Que resultado já podemos observar?',action.title,action.indicator);
    else if(focus)add('Escolher uma prática.', 'Em qual tarefa você pode praticar '+focus.name+' para chegar ao nível “'+focus.target+'”?');
    else add('Escolher uma prática.', 'Que habilidade você quer exercitar em uma entrega concreta desta semana?');
    if(preferences.support)add('Ajustar o apoio.', 'O apoio que combinamos está funcionando? O que devemos ajustar?',preferences.support);
    else add('Combinar apoio.', 'O que você precisa de mim e quando voltamos a conversar?');
    guide.append(plan);return guide;
  }
  function sheetHead(section,title,sub,action,fn) {
    const head=node('header','person-subhead'),copy=node('div');
    copy.append(node('h3','',title),node('p','person-muted',sub));
    head.append(copy,button(action,fn,'person-primary'));section.append(head);
  }
  function tile(parent,title,action) {
    const row=node('article','person-record');
    const head=node('div','person-record-head');
    head.append(node('h4','',title),button('Editar',action,'person-link'));
    row.append(head);parent.append(row);return row;
  }
  function skills(person,section) {
    sheetHead(section,'Competências','Registre uma habilidade e uma situação em que ela aparece no trabalho.','Adicionar competência',()=>editSkill(person));
    const items=person.leadership?.skills||[];
    if(!items.length) section.append(node('p','person-empty','Qual habilidade essa pessoa já usa bem? Qual vocês querem desenvolver no próximo ciclo?'));
    items.forEach(s=>{
      const card=tile(section,s.name,()=>editSkill(person,s));
      const d=node('dl','person-facts');
      labeledLine(d,'Hoje',s.level);labeledLine(d,'Próximo nível',s.target);labeledLine(d,'Exemplo observado',s.evidence);
      if(d.children.length)card.append(d);
      card.append(button('Criar ação para esta competência',()=>editAction(person,null,s.id),'person-link'));
    });
  }
  function manifestoAssessments(person,section) {
    const rules=snap.manifestoRules || [];
    const assessments=new Map((snap.manifestoAssessments || []).filter(a=>a.personId===person.id).map(a=>[a.ruleId,a]));
    section.append(node('h3','','Combinados do manifesto'));
    if(!rules.length) {
      section.append(node('p','person-empty','O manifesto ainda não tem regras ativas.'));
      return;
    }
    const totals={meets:0,improve:0,pending:0};
    const list=node('div','person-rule-list');
    for(const rule of rules) {
      const assessment=assessments.get(rule.id);
      const status=assessment?.status || 'pending';
      totals[status]++;
      const card=node('article','person-record');
      const head=node('div','person-record-head');
      const label=assessment?'Editar avaliação':'Avaliar';
      const edit=button(label,()=>editAssessment(person,rule,assessment),'person-link');
      edit.setAttribute('aria-label',label+' · '+rule.title);
      head.append(node('h4','',rule.title),edit);
      const chip=node('span','person-assessment-status',assessmentLabels[status]);
      chip.dataset.status=status;
      const statuses=node('div','person-assessment-tags');
      statuses.append(chip);
      if(assessment && assessment.ruleRevision < rule.revision) {
        statuses.append(node('span','person-rule-changed','Regra editada desde a avaliação'));
      }
      card.append(head,statuses,node('p','person-rule-description',rule.description));
      if(assessment?.note) {
        const facts=node('dl','person-facts');
        labeledLine(facts,'Observação',assessment.note);
        card.append(facts);
      }
      list.append(card);
    }
    const summary=node('dl','person-assessment-counts');
    for(const [status,total] of Object.entries(totals)) {
      const pair=node('div');
      pair.dataset.status=status;
      pair.append(node('dt','',assessmentLabels[status]),node('dd','',total));summary.append(pair);
    }
    section.append(summary,list);
  }
  function editAssessment(person,rule,assessment) {
    dialog(rule.title,'Salvar avaliação',[
      field('status','Situação do combinado',{choices:Object.entries(assessmentLabels),value:assessment?.status || 'pending',wide:true,hint:rule.description}),
      field('note','Observação ou próximo passo (opcional)',{type:'area',wide:true,max:1500,value:assessment?.note,placeholder:'O que aconteceu na prática? O que vocês combinaram para a próxima entrega?'}),
    ],values=>store.saveManifestoAssessment({
      personId:person.id,ruleId:rule.id,revision:assessment?.revision || 0,ruleRevision:rule.revision,...values
    }));
  }
  function preferences(person,section) {
    const pref=person.leadership?.preferences||{};
    sheetHead(section,'Como liderar esta pessoa','Registre o que vocês combinaram sobre comunicação, autonomia e apoio.','Editar acordos',()=>editPreferences(person));
    if(pref.agreedOn)section.append(node('p','person-count','Conversa de '+dateText(pref.agreedOn)));
    const grid=node('div','person-agreements');
    for(const [key,label,hint] of agreements) {
      const row=node('section','person-agreement'+(pref[key]?'':' is-empty'));
      row.append(node('h4','',label),node('p','',pref[key]||hint));grid.append(row);
    }
    section.append(grid);
  }
  function actions(person,section) {
    sheetHead(section,'Plano de desenvolvimento','Combine uma prática concreta, o sinal de melhora e a data para revisar o resultado.','Adicionar ação',()=>editAction(person));
    const items=[...(person.leadership?.actions||[])].sort((a,b)=>Number(a.status==='Concluída')-Number(b.status==='Concluída')||datesFirst(a,b));
    if(!items.length)section.append(node('p','person-empty','Nenhuma ação combinada. Escolham uma competência e uma tarefa real em que a pessoa possa praticá-la.'));
    items.forEach(a=>{
      const card=tile(section,a.title,()=>editAction(person,a));
      const skill=(person.leadership?.skills||[]).find(s=>s.id===a.skillId);
      const tags=node('div','person-tags');
      tags.append(node('span','person-tag',a.status));
      if(a.due)tags.append(node('span','person-date','Revisar em '+dateText(a.due)));card.append(tags);
      const d=node('dl','person-facts');labeledLine(d,'Competência',skill?.name);
      labeledLine(d,'Como perceber a melhora',a.indicator);labeledLine(d,'Resultado observado',a.result);if(d.children.length)card.append(d);
    });
  }
  function conversations(person,section) {
    sheetHead(section,'Conversas de acompanhamento','Retome o que aconteceu, o apoio combinado e a próxima ação.','Registrar conversa',()=>editCheckin(person));
    const rows=[...(person.leadership?.checkins||[])].sort((a,b)=>b.date.localeCompare(a.date));
    if(!rows.length)section.append(node('p','person-empty','Ainda não há conversas registradas. O primeiro encontro pode começar com uma situação recente que a pessoa queira discutir.'));
    for(const r of rows){
      const card=tile(section,dateText(r.date),()=>editCheckin(person,r));card.append(node('p','person-notes',r.notes));
      if(r.nextStep){const d=node('dl','person-facts');labeledLine(d,'Próximo passo',r.nextStep);card.append(d);}
    }
  }
  function dialog(title,submitLabel,fields,save,after) {
    modal?.close();const calledBy=document.activeElement;
    const d=node('dialog','person-dialog'),form=node('form','person-form');modal=d;
    const head=node('header');const name=node('h3','',title);
    name.id='person-title-'+crypto.randomUUID();d.setAttribute('aria-labelledby',name.id);
    const close=button('Fechar',()=>d.close(),'person-link');head.append(name,close);
    const inputs=new Map(),body=node('div','person-form-body');
    const rowKey=++editNumber;
    for(const f of fields) {
      const label=node('label','person-field'+(f.wide?' is-wide':''));
      const text=node('span','',f.label+(f.required?' *':''));const ctrl=node(f.choices?'select':f.type==='area'?'textarea':'input');
      ctrl.id='person-'+rowKey+'-'+f.key;label.htmlFor=ctrl.id;ctrl.name=f.key;
      text.id=ctrl.id+'-label';ctrl.setAttribute('aria-labelledby',text.id);
      if(f.choices) {
        for(const opt of f.choices){const [value,caption]=Array.isArray(opt)?opt:[opt,opt];ctrl.append(new Option(caption,value));}
      }else if(ctrl.tagName==='INPUT')ctrl.type=f.type||'text';
      if(f.placeholder)ctrl.placeholder=f.placeholder;
      ctrl.required=Boolean(f.required);
      if(f.type==='checkbox'){ctrl.checked=Boolean(f.value);ctrl.disabled=Boolean(f.disabled);label.classList.add('is-check');}else ctrl.value=f.value||'';
      if(f.max)ctrl.maxLength=f.max;
      if(f.type==='checkbox')label.append(ctrl,text);else label.append(text,ctrl);
      body.append(label);inputs.set(f.key,ctrl);
      if(f.hint){const hint=node('small','',f.hint);hint.id=ctrl.id+'-hint';ctrl.setAttribute('aria-describedby',hint.id);label.append(hint);}
      if(f.suggestions?.length){
        const dl=node('datalist');dl.id=ctrl.id+'-list';ctrl.setAttribute('list',dl.id);
        for(const x of f.suggestions)dl.append(new Option(x));label.append(dl);
      }
    }
    const error=node('p','person-error');error.setAttribute('role','alert');
    const foot=node('footer');const cancel=button('Cancelar',()=>d.close());
    const submit=node('button','person-btn person-primary',submitLabel);submit.type='submit';foot.append(cancel,submit);
    form.append(head,body,error,foot);d.append(form);view.append(d);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      const values=Object.fromEntries(Array.from(inputs,([k,v])=>[k,v.type==='checkbox'?v.checked:v.value.trim()]));
      for(const f of fields)if(f.required&&!values[f.key]){error.textContent='Preencha o campo '+f.label+'.';inputs.get(f.key).focus();return;}
      error.textContent='';submit.disabled=true;cancel.disabled=true;close.disabled=true;
      try{
        const person=await save(values);snap=await store.snapshot();
        if(closed)return;
        d.close();after?.(person);render();notify('Ficha atualizada.');focusHeading();
      }catch(err){
        error.textContent=err?.message||'Não foi possível salvar as alterações.';
        submit.disabled=false;cancel.disabled=false;close.disabled=false;
        if(/outra aba|atualizad[oa]|revisão/i.test(error.textContent)){
          const reload=button('Carregar ficha atual',async()=>{try{snap=await store.snapshot();if(!closed){d.close();render();focusHeading();}}catch(e){error.textContent=e.message;}},'person-link');
          error.append(document.createElement('br'),reload);
        }
      }
    };
    d.addEventListener('cancel',e=>{if(submit.disabled)e.preventDefault();});
    d.addEventListener('close',()=>{d.remove();if(modal===d)modal=null;if(calledBy?.isConnected)calledBy.focus({preventScroll:true});},{once:true});
    d.showModal();inputs.get(fields[0].key).focus();
  }
  function editIdentity(person) {
    dialog(person?'Editar cadastro':'Adicionar pessoa',person?'Salvar cadastro':'Salvar pessoa',[
      field('name','Nome',{value:person?.name,required:true,wide:true,max:180}),
      field('company','Empresa',{value:person?.company,suggestions:companyNames(),max:160}),
      field('role','Cargo ou função',{value:person?.role,max:160}),
      field('pertenceVirada','Participa de A Virada',{
        type:'checkbox',value:person ? person.pertenceVirada!==false : createForCycle,
        disabled:!!person && person.pertenceVirada!==false,wide:true
      }),
    ],data=>store.savePerson({...data,...(person?{id:person.id,revision:person.revision}:{})}),saved=>{active=saved.id;});
  }
  function savePart(person,key,value) {
    return store.savePerson({id:person.id,revision:person.revision,leadership:{[key]:value}});
  }
  function updateRow(person,key,item,values) {
    const existing=person.leadership?.[key]||[];
    const rows=item ? existing.map(row=>row.id===item.id?{...row,...values}:row) : [...existing,{id:crypto.randomUUID(),...values}];
    return savePart(person,key,rows);
  }
  function editSkill(person,item) {
    const choices=[['','A definir'],...levels];
    dialog(item?'Editar competência':'Adicionar competência','Salvar competência',[
      field('name','Competência',{value:item?.name,required:true,wide:true,placeholder:'Ex.: delegação',max:160}),
      field('level','Nível observado',{choices,value:item?.level}),field('target','Nível desejado',{choices,value:item?.target}),
      field('evidence','Exemplo observado',{type:'area',value:item?.evidence,wide:true,hint:'Descreva a situação, o que a pessoa fez e o efeito no trabalho.'}),
    ],v=>updateRow(person,'skills',item,v));
  }
  function editPreferences(person) {
    const pref=person.leadership?.preferences||{};
    const fields=agreements.map(([key,label,hint])=>field(key,label,{value:pref[key],type:'area',hint}));
    fields.push(field('agreedOn','Data da conversa',{value:pref.agreedOn,type:'date'}));
    dialog('Acordos de trabalho','Salvar acordos',fields,v=>savePart(person,'preferences',v));
  }
  function editAction(person,item,skillId='') {
    const skills=(person.leadership?.skills||[]).map(s=>[s.id,s.name]);
    dialog(item?'Editar ação':'Adicionar ação','Salvar ação',[
      field('title','Prática combinada',{value:item?.title,required:true,wide:true,placeholder:'Ex.: delegar a conferência de uma ordem de serviço'}),
      field('skillId','Competência associada',{choices:[['','Sem vínculo'],...skills],value:item?.skillId||skillId}),
      field('due','Data de revisão',{value:item?.due,type:'date'}),
      field('indicator','Como perceber a melhora',{value:item?.indicator,type:'area',wide:true,placeholder:'O que será observado para saber se a prática ajudou?'}),
      field('status','Situação',{choices:actionStates,value:item?.status||actionStates[0]}),
      field('result','Resultado observado',{value:item?.result,type:'area',wide:true}),
    ],v=>updateRow(person,'actions',item,v),()=>{tab='actions';});
  }
  function editCheckin(person,item) {
    dialog(item?'Editar conversa':'Registrar conversa','Salvar conversa',[
      field('date','Data do encontro',{value:item?.date||localDate(),type:'date',required:true}),
      field('notes','O que foi conversado',{value:item?.notes,type:'area',required:true,wide:true,hint:'Registre fatos observados e a visão da pessoa sobre o que aconteceu.'}),
      field('nextStep','Próximo passo combinado',{value:item?.nextStep,type:'area',wide:true}),
    ],v=>updateRow(person,'checkins',item,v));
  }
  render();
  if(createNew)editIdentity(null);
  return Object.assign(()=>{closed=true;modal?.close();view.remove();},{
    async refresh(){snap=await store.snapshot();render();}
  });
}
