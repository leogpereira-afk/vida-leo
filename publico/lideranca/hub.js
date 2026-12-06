import { mountAccountStatus } from './conta-status.js?v=eb89b3590541';
import { apresentarCiclo } from './apresentar.js';
import { mountOfficialSnapshot } from './oficial.js?v=6674a4fc1237';
import { mountLeadership } from './ui.js?v=476ca12d8c60';
import { mountPeople } from './pessoas.js?v=e5a05f595042';
import { mountJourney } from './jornada.js';
import { mountManifesto } from './manifesto.js?v=2b9bb8b57920';
import { mountVirada } from './painel.js?v=f446ef93cfd0';

const sections = [
  ['virada', 'A Virada'],
  ['manifesto', 'Manifesto'],
  ['jornada', 'Jornada'],
  ['pessoas', 'Pessoas'],
  ['treinamento', 'Treinamentos'],
  ['palestra', 'Palestras'],
];
const official = 'https://leogpereira-afk.github.io/painel-impresilk/virada';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

export async function mountLeadershipHub(root, {library, program, art, observedOn, portraits={}, initialSection='virada', onImportPreview, cloud}) {
  const view = node('section','lh');
  root.replaceChildren(view);
  const header = node('header','lh-top');
  header.append(node('h1','lh-title','Liderança & Palestras'));
  const nav = node('nav','lh-nav');
  nav.setAttribute('aria-label','Áreas de liderança');
  const body = node('div','lh-body');
  const message = node('p','lh-note');
  message.setAttribute('role','status');
  const updateStatus = cloud ? mountAccountStatus(header,cloud) : null;
  updateStatus?.();
  header.append(nav);
  view.append(header, body, message);
  let current = '', version = 0, dispose, closePresentation;
  const regionId='lh-area-'+crypto.randomUUID();
  body.id=regionId;
  let refreshDashboard, refreshSection, refreshPending=false;
  async function refresh(reason) {
    if (reason === 'placar' && current !== 'virada' && current !== 'pessoas') return;
    refreshPending=true;
    if(view.querySelector('dialog[open]') || view.contains(document.activeElement) && document.activeElement?.matches('input,textarea,select')) return;
    refreshPending=false;
    await refreshSection?.();
  }
  function revisit() {if(refreshPending) queueMicrotask(()=>{if(view.isConnected)refresh().catch(()=>{});});}
  view.addEventListener('close',revisit,true);
  view.addEventListener('focusout',revisit);
  const importArea = onImportPreview ? createImportArea() : null;
  function createImportArea() {
    const area = node('div','lh-source');
    const description = node('span','','Use o arquivo HTML apenas para recuperar uma prévia anterior.');
    description.id = regionId+'-importacao';
    const choose = node('button','btn ghost','Importar prévia');
    choose.type = 'button';
    choose.setAttribute('aria-describedby',description.id);
    const fileInput = node('input');
    fileInput.type = 'file';
    fileInput.accept = '.html,.htm,text/html';
    fileInput.hidden = true;
    const status = node('span','');
    status.setAttribute('role','status');
    choose.onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file || choose.disabled) return;
      fileInput.value = '';
      choose.disabled = true;
      status.textContent = 'Importando a prévia…';
      try {
        await onImportPreview(file);
        await refreshDashboard?.();
        status.textContent = 'Prévia importada. A equipe e os materiais estão disponíveis no painel.';
      } catch (error) {
        status.textContent = error?.message || 'Não foi possível importar a prévia.';
      } finally {
        choose.disabled = false;
      }
    };
    area.append(description, choose, fileInput, status);
    return area;
  }
  const controls = new Map();
  for (const [id,label] of sections) {
    const control = node('button','',label);
    control.type='button';
    control.setAttribute('aria-controls',regionId);
    control.addEventListener('click',()=>open(id));
    controls.set(id,control); nav.append(control);
  }

  function scene() {
    const hero=node('section','lh-hero');
    const photo=node('img','lh-photo');
    photo.alt='Silk acompanha a equipe na análise de um projeto de comunicação visual.';
    photo.src=art.oficina;
    const copy=node('div','lh-copy');
    copy.append(node('p','lh-kicker','Impresilk · 90 dias'),node('h2','lh-display','A Virada'),node('p','lh-deck','Menos retrabalho. Mais clareza para liderar.'));
    const actions=node('div','lh-actions');
    const present=node('button','lh-cta','Apresentar ciclo');present.type='button';present.setAttribute('aria-haspopup','dialog');
    present.onclick=()=>{closePresentation=apresentarCiclo(view,art,present);};
    const missions=node('button','lh-secondary','Ver missões');
    const people=node('button','lh-secondary','Equipe e XP');
    missions.type=people.type='button';
    actions.append(present,missions,people);copy.append(actions);
    hero.append(photo,copy);
    return {hero, missions, people};
  }
  function cover(item) {
    const label = (item.title+' '+item.files?.map(f=>f.title).join(' ')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if (/virada/.test(label)) return {src:art.silk, style:'mascote'};
    if (item.type==='treinamento') return {src:art.oficina,style:'oficina'};
    if (/meetmind|marketing/.test(label)) return {src:art.auditorio,style:'palestra'};
    return {src:art.inteligencia,style:'ciencia'};
  }
  function navigateTo(id, options = {}) {
    controls.get(id)?.focus({preventScroll:true});
    header.scrollIntoView({block:'nearest'});
    return open(id, options);
  }
  async function open(id, options = {}) {
    if (id===current) return;
    current=id; const ticket=++version;
    refreshDashboard = null; refreshSection = null;
    closePresentation?.();closePresentation=null;dispose?.(); dispose=null;
    for(const [key,control] of controls) control.setAttribute('aria-pressed',String(key===id));
    message.textContent='';
    const section=node('section','lh-page');
    body.replaceChildren(section);
    try {
      if(id==='virada'){
        const {hero,missions,people}=scene();
        const work=node('div','lh-work');
        work.id=regionId+'-painel';
        missions.setAttribute('aria-controls',work.id);people.setAttribute('aria-controls',work.id);
        const source=node('footer','lh-source');
        const link=node('a','','Consultar A Virada na Impresilk ↗');
        link.href=official;link.rel='noopener noreferrer';link.target='_blank';
        source.append(node('span','',program.placarPdg ? 'O XP oficial de cada participante vem do Painel da Impresilk.' : observedOn ? 'Saldo inicial conferido no Painel da Impresilk em '+observedOn+'.' : (cloud ? 'O saldo do PDG mostra a última conferência registrada.' : 'Os registros de acompanhamento ficam neste navegador.')),link);
        section.append(hero,work,source);
        missions.disabled=people.disabled=true;
        const dashboard=await mountVirada(work,program,{
          officialPanel:mountOfficialSnapshot, portraits, initialTab:options.dashboardTab,
          onProfile:(personId,initialTab)=>navigateTo('pessoas',{personId,initialTab}),
          onNewPerson:()=>navigateTo('pessoas',{createNew:true,createForCycle:true}),
          onJourney:initialSection=>navigateTo('jornada',{initialSection}),
        });
        if(ticket!==version){dashboard?.destroy();return;}
        refreshDashboard = refreshSection = dashboard.refresh;
        if (importArea) section.append(importArea);
        dispose=()=>dashboard.destroy();
        function go(tab){
          dashboard.show(tab);
          const heading=work.querySelector('.vd-tabs [aria-pressed="true"]');
          heading?.focus({preventScroll:true}); (heading||work).scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        }
        missions.disabled=people.disabled=false;
        missions.onclick=()=>go('tasks');people.onclick=()=>go('people');
      }else if(id==='manifesto'){
        const cleanup=await mountManifesto(section,program);
        if(ticket!==version){cleanup?.();return;}
        dispose=cleanup; refreshSection=cleanup?.refresh;
      }else if(id==='pessoas'){
        const cleanup=await mountPeople(section,program,{
          portraits, personId:options.personId, initialTab:options.initialTab, createNew:options.createNew, createForCycle:options.createForCycle,
          onJourney:personId=>navigateTo('jornada',{personId}),
        });
        if(ticket!==version){cleanup?.();return;}
        dispose=cleanup; refreshSection=cleanup?.refresh;
      }else if(id==='jornada'){
        dispose=mountJourney(section,{
          art, initialSection:options.initialSection,
          onPeople:()=>navigateTo('pessoas',{personId:options.personId}),
          onTasks:()=>navigateTo('virada',{dashboardTab:'tasks'}),
        });
      }else{
        const cleanup=await mountLeadership(section,library,{type:id,cover,cloud:!!cloud,onTypeChange:next=>{
          if(ticket!==version || !controls.has(next))return;
          current=next;for(const [key,c] of controls)c.setAttribute('aria-pressed',String(key===next));
        }});
        if(ticket!==version){cleanup?.();return;}
        dispose=cleanup; refreshSection=cleanup?.refresh;
      }
    }catch(e){if(ticket===version){current='';message.textContent=e?.message||'Não foi possível abrir esta área. Tente novamente.';}}
  }
  if (initialSection==='glossario') await open('jornada',{initialSection});
  else await open(controls.has(initialSection) ? initialSection : 'virada');
  return Object.assign(()=>{version++;refreshDashboard=refreshSection=null;closePresentation?.();dispose?.();view.remove();},{refresh,updateStatus});
}
