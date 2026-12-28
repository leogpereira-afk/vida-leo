import { companies as allCompanies, today as demoToday, initialState } from './dados.js';
import { criarContaEstrategia } from './conta.js';
import { recursosConta } from './recursos-conta.js?v=totalFolha1';
import { montarSincronizacao } from './sincronizacao.js';
import { panorama, prazosDaSemana } from './panorama.js';
import { fluxos } from './fluxos.js';
import { pauta } from './pauta.js';
import { recursos } from './recursos.js';
const storeKey='central.leo.previas.empresas-estrategia.v1';
const demo=new URLSearchParams(location.search).get('demo')==='1';
const companies=demo ? allCompanies : {impresilk:allCompanies.impresilk};
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
const today=demo ? demoToday : calendar.format(new Date());
const weekStart=prazosDaSemana([],today).start;
const state=demo ? initialState() : {company:'impresilk',tab:'resumo',period:'semana',taskFilter:'todas',logs:[],tasks:[],decisions:[],meetings:{},strategyAgendas:{}};
if(demo) try { const saved=JSON.parse(localStorage.getItem(storeKey)); if(saved && ['tasks','decisions','logs'].every(k=>Array.isArray(saved[k]))) Object.assign(state,saved); } catch {}
const apiURL='https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync';
function sessaoAtual() {try{return localStorage.getItem('cl_token') || sessionStorage.getItem('cl_token') || ''}catch{return ''}}
const sessao=demo ? '' : sessaoAtual();
let ready=demo,locked=false,conta,controle,intervaloConta;
let contaConfirmada=false,estadoConta='loading';
async function request(acao,payload={}) {
  if (!sessao || locked || sessaoAtual()!==sessao) {bloquear();throw Object.assign(new Error('Entre novamente na Central.'),{status:401})}
  const res=await fetch(apiURL,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sessao},body:JSON.stringify({...payload,acao})});
  if (locked || sessaoAtual()!==sessao || res.status===401 || res.status===403) {
    bloquear();throw Object.assign(new Error('Sessão da Central indisponível.'),{status:401});
  }
  const data=await res.json().catch(()=>null);
  if(!res.ok || !data)throw Object.assign(new Error(data?.erro || 'Falha na consulta da Central.'),{status:res.status});
  return data;
}
const tabs={resumo:'Resumo',pessoas:'Pessoas',financeiro:'Financeiro',diario:'Diário',acoes:'Ações',reuniao:'Reunião',acervo:'Acervo'};
const tabText={pessoas:'Pessoas e salários',financeiro:'Bancos e contas',diario:'Diário por setor',acoes:'Planejamento de ações',reuniao:'Reunião da semana',acervo:'Acervo e fontes'};
const subtitles={grupo:'Decisões, prazos e fatos das empresas em um só lugar.',impresilk:'Prioridades, pessoas e entregas da comunicação visual.',fortemais:'Acompanhamento das obras e das decisões de gestão.',domo:'Decisões e ações da incorporação.',minaslab:'Acompanhamento das entregas e da equipe do laboratório.'};
const marks={impresilk:['IM','violet'],fortemais:['FO','orange'],domo:['DO','blue'],minaslab:['ML','green']};
const glyphs={resumo:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',acoes:'M4 5h16v15H4z M8 11l2 2 5-5 M8 16h8',financeiro:'M3 9l9-5 9 5 M4 10h16 M6 12v5m6-5v5m6-5v5 M3 20h18',pessoas:'M16 20v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2 M14 7a4 4 0 11-8 0 4 4 0 018 0 M17 4a3 3 0 010 6m1 4a4 4 0 013 4',diario:'M4 4h6c1 0 2 1 2 2 0-1 1-2 2-2h6v15h-6c-1 0-2 1-2 2 0-1-1-2-2-2H4z M12 7v12',reuniao:'M4 6h16v14H4z M7 3v5m10-5v5M4 10h16 M8 14h3m2 0h3',acervo:'M3 6h7l2 2h9v12H3z',mais:'M12 5v14 M5 12h14',celular:'M7 2h10a1 1 0 011 1v18a1 1 0 01-1 1H7a1 1 0 01-1-1V3a1 1 0 011-1z M10 18h4',seta:'M4 12h15m-6-6 6 6-6 6',chevron:'m9 5 7 7-7 7',calendar:'M4 6h16v14H4z M7 3v5m10-5v5M4 10h16'};
function icon(k){const d=glyphs[k] || glyphs[k==='plus'?'mais':'seta'];return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function name(id){return companies[id] || (id==='grupo'?'Grupo inteiro':'Sem empresa');}
const uid=()=>globalThis.crypto?.randomUUID?.() || 'e-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11);
const inScope=item=>state.company==='grupo'||item.company===state.company;
function meetingDate(){return state.meetings?.[state.company]?.history?.[0]?.date || (demo ? '2026-12-03' : weekStart);}
function inPeriod(iso){const date=String(iso||'').slice(0,10); const start=({hoje:today,reuniao:meetingDate(),semana:weekStart})[state.period];return date>=start && date<=today;}
const $=q=>document.querySelector(q);
let toastTimer, focusOrigin;
function notify(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3400);}
function save(){if(!demo){if(ready && !locked)conta.save(state);return}try{localStorage.setItem(storeKey,JSON.stringify(state));}catch{notify('O navegador bloqueou o armazenamento. As alterações duram nesta sessão.');}}
function modal(title,html){const dialog=$('#detail');if(!dialog.open) focusOrigin=document.activeElement;$('#dialog-title').textContent=title;$('#dialog-content').innerHTML=html;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;}
function close(){if($('#detail').open)$('#detail').close();}
$('#detail').addEventListener('close',()=>{if($('#detail').open)return;if(focusOrigin?.isConnected)focusOrigin.focus({preventScroll:true});else $('#conteudo').focus({preventScroll:true});});
$('#detail').addEventListener('click',e=>{if(e.target!==$('#detail'))return;const r=$('#detail').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
const positions=new Map();
function posKey(){return state.company+'/'+state.tab+'/'+state.period;}
function urlKey(){return '#'+encodeURIComponent(state.company)+'/'+encodeURIComponent(state.tab)+'/'+encodeURIComponent(state.period);}
function readRoute(){const [co,t,p]=location.hash.slice(1).split('/');if((co==='grupo'||Object.hasOwn(companies,co))&&Object.hasOwn(tabs,t)){state.company=co;state.tab=t;if(['hoje','semana','reuniao'].includes(p))state.period=p;}}
function switchView(patch){const previous=posKey();positions.set(previous,$('#page')?.scrollTop || 0);Object.assign(state,patch);closeMenu();close();save();if(location.hash!==urlKey())try{history.pushState({},'',urlKey());}catch{}render();if(posKey()!==previous)$('#page')?.scrollTo?.(0,positions.get(posKey())||0);}
function go(tab){if(Object.hasOwn(tabs,tab))switchView({tab});}
function setCompany(company){if(company==='grupo'||Object.hasOwn(companies,company))switchView({company,tab:'resumo',taskFilter:'todas'});}
function closeMenu(){document.body.classList.remove('menu-open');$('#scrim').hidden=true;$('#menu-toggle').setAttribute('aria-expanded','false');}
function menu(){if(document.body.classList.contains('menu-open')){closeMenu();$('#menu-toggle').focus();}else{document.body.classList.add('menu-open');$('#scrim').hidden=false;$('#menu-toggle').setAttribute('aria-expanded','true');$('#rail button')?.focus();}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-open')){closeMenu();$('#menu-toggle').focus();}});
window.addEventListener('popstate',()=>{positions.set(posKey(),$('#page')?.scrollTop || 0);readRoute();close();closeMenu();render();$('#page')?.scrollTo?.(0,positions.get(posKey())||0);});
const ctx={state,prazosDaSemana,esc,name,inScope,inPeriod,go,setCompany,render,save,modal,close,notify,today,uid,icon,companies};
const agendaUI=pauta(ctx);
const {agendaItems,agendaContains,agendaRemove,canAgenda}=agendaUI;
Object.assign(ctx,{agendaItems,agendaContains,agendaRemove,canAgenda});
const resources=demo ? recursos(ctx) : recursosConta({...ctx,request}),flows=fluxos(ctx),overview=panorama(ctx);
function navButton(cmd,id,label,art,active=false){return '<button class="rail-btn'+(active?' active':'')+'" data-cmd="'+cmd+'" data-id="'+id+'" '+(active?'aria-current="page"':'')+'>'+art+'<span>'+label+'</span></button>';}
function sidebar(){
  const brand='<div class="rail-brand"><img src="../assets/logo-leonardo-goncalves.png" alt="Leonardo Gonçalves"></div>';
  $('#rail').innerHTML=brand+'<nav><a class="back-central" href="../#inicio"><span aria-hidden="true">←</span> Início da Central</a><p class="rail-label">Estratégia</p>'+navButton('company','grupo','Visão do grupo',icon('resumo'),state.company==='grupo'&&state.tab==='resumo')+'<p class="rail-label">Empresas</p>'+Object.entries(companies).map(([id,label])=>navButton('company',id,label,'<span aria-hidden="true" class="mark '+marks[id][1]+'">'+marks[id][0]+'</span>',state.company===id)).join('')+'<p class="rail-label">Gestão</p><a class="gestao-link" href="../#estrategia">Planejamento anual</a><a class="gestao-link" href="../#bancos">Bancos e documentos</a><p class="rail-label">Atalhos</p>'+navButton('tab','reuniao','Reunião da semana',icon('reuniao'),state.tab==='reuniao')+navButton('tab','acervo','Acervo e fontes',icon('acervo'),state.tab==='acervo')+'</nav><div class="rail-bottom">'+navButton('phone','','Abrir no celular',icon('celular'))+'</div>';
}
function periodSelector(){if(!demo)return '<label class="period-select">'+icon('calendar')+'<select id="period" aria-label="Período"><option value="hoje">Hoje</option><option value="semana">Esta semana</option><option value="reuniao">Desde a última reunião</option></select></label>';return '<label class="period-select">'+icon('calendar')+'<select id="period" aria-label="Período"><option value="hoje">Hoje · 6 dez.</option><option value="semana">Semana · 30 nov. a 6 dez.</option><option value="reuniao">Desde a última reunião</option></select></label>';}
function render(){if(!ready || locked)return;sidebar();
  globalThis.BarraApp?.gestao(state.tab,go,tabs);
  $('#mobile-company').innerHTML='<option value="grupo">Grupo inteiro</option>'+Object.entries(companies).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
  $('#mobile-company').value=state.company;const group=state.company==='grupo';const overviewTab=state.tab==='resumo';const label=overviewTab?(group?'Visão do grupo':name(state.company)):tabText[state.tab];const bread=overviewTab?'Planejamento e Estratégia':(group?'Grupo inteiro':name(state.company));
  const action=({resumo:['new-task','Nova ação']})[state.tab];
  const showPeriod=['resumo','diario'].includes(state.tab);
  $('#heading').innerHTML='<div><span class="context-line">'+esc(bread)+'</span><h1>'+esc(label)+'</h1>'+(overviewTab?'<p class="subtitle">'+esc((demo || state.company!=='grupo' ? subtitles[state.company] : 'Dados disponíveis da Impresilk e acompanhamento da diretoria.'))+'</p>':'')+'</div><div class="head-actions">'+(showPeriod?periodSelector():'')+(action?'<button data-cmd="'+action[0]+'" class="btn primary">'+icon('mais')+action[1]+'</button>':'')+'</div>';
  if(showPeriod)$('#period').value=state.period;
  $('#tabs').innerHTML=Object.entries(tabs).map(([id,label])=>'<button data-cmd="tab" data-id="'+id+'" '+(state.tab===id?'aria-current="page" class="selected"':'')+'>'+icon(id)+label+'</button>').join('');
  if(state.tab!=='pessoas')resources.fecharSalarios?.();
  const content=({resumo:()=>overview.resumo(),pessoas:()=>resources.pessoas(),financeiro:()=>resources.financeiro(),diario:()=>flows.diario(),acoes:()=>flows.acoes(),reuniao:()=>flows.reuniao(),acervo:()=>resources.acervo()})[state.tab];
  $('#conteudo').innerHTML=content();
  const nav=$('#tabs'), active=nav.querySelector('.selected');
  if(active){const r=active.getBoundingClientRect(),n=nav.getBoundingClientRect();if(r.right>n.right)nav.scrollLeft+=r.right-n.right+8;else if(r.left<n.left)nav.scrollLeft+=r.left-n.left-8;}
  document.title=label+' · Planejamento e Estratégia';
}
function phone(){
  const address='https://leogpereira-afk.github.io/vida-leo/estrategia/';
  modal('Abrir no celular','<div class="phone-panel"><p>Escaneie o código para abrir Planejamento e Estratégia no celular.</p><img class="qr" src="telefone.png" alt="Código QR para Empresas e Estratégia"><a class="phone-url" href="'+address+'">Abrir Planejamento e Estratégia</a><p class="muted">'+(demo?'As alterações da demonstração ficam neste navegador.':'Entre com sua conta da Central para consultar os mesmos registros.')+'</p></div>');
}
document.addEventListener('change',e=>{if(e.target.id==='mobile-company')return setCompany(e.target.value);if(e.target.id==='period' && ['hoje','semana','reuniao'].includes(e.target.value))switchView({period:e.target.value});});
document.addEventListener('click',e=>{const el=e.target.closest('[data-cmd]');if(!el||el.disabled)return;const a=el.dataset.cmd,id=el.dataset.id||'';
  if(!ready || locked)return;
  if(a==='recarregar-conta'){atualizarConta();return}
  if(a==='conflito-conta'){
    modal('Revisar conflito','<p>A conta e este aparelho alteraram o mesmo registro. Guarde o seu rascunho antes de adotar a versão da conta.</p><div class="fx-form-actions"><button class="btn" data-cmd="baixar-rascunho">Baixar meu rascunho</button><button class="btn primary" data-cmd="usar-remoto">Usar versão da conta</button></div>');return
  }
  if(a==='baixar-rascunho'){
    const draft=conta.draft();if(!draft)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'})), a=document.createElement('a');
    a.href=url;a.download='estrategia-rascunho.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return
  }
  if(a==='usar-remoto'){conta.useRemote().then(ok=>{if(ok)close()}).catch(()=>{if(!locked)notify('Não foi possível carregar a versão da conta. Seu rascunho foi preservado.')});return}
  if(a==='menu')return menu();
  if(a==='close-dialog')return close();
  if(a==='phone')return phone();
  if(a==='company')return setCompany(id);
  if(a==='tab')return go(id);
  if(agendaUI.handle(a,id,el,flows))return;
  if(flows.handle(a,id,el))return;
  if(resources.handle(a,id,el))return;
  overview.handle(a,id,el);
});
function acesso(texto,repetir=false) {
  const box=$('#access');box.hidden=false;$('#shell').hidden=true;$('#access-message').textContent=texto;
  $('#access-retry').hidden=!repetir
}
function bloquear() {
  resources.fecharSalarios?.();
  locked=true;ready=false;contaConfirmada=false;clearInterval(intervaloConta);
  conta?.stop();controle?.destruir();close();
  $('#conteudo').replaceChildren();$('#dialog-content').replaceChildren();$('#sync-diario').replaceChildren();
  acesso('Entre com a conta do titular na Central e abra Planejamento e Estratégia.')
}
function statusConta(status) {
  if(locked)return;
  estadoConta=status.state;
  if(estadoConta==='auth'){bloquear();return}
  const node=$('#account-status');node.hidden=false;
  node.textContent=status.message || '';
  const retries=$('#account-action');retries.hidden=!['error','conflict'].includes(status.state);
  retries.dataset.cmd=status.state==='conflict'?'conflito-conta':'recarregar-conta';
  retries.textContent=status.state==='conflict'?'Revisar conflito':'Tentar novamente';
}
async function atualizarConta(){
  if(!conta||locked)return;
  const sincronizada=await conta.sync();
  if(locked)return;
  if(!sincronizada && !(contaConfirmada && estadoConta==='conflict' && conta.draft())){
    if(!ready)acesso('A conta não pôde ser carregada. Confira a conexão e tente novamente.',true);
    return;
  }
  if(!ready){
    ready=true;$('#access').hidden=true;$('#shell').hidden=false;
    $('.demo').textContent='Conta privada';$('#account-bar').hidden=false;
    render();
    controle=montarSincronizacao({elemento:$('#sync-diario'),api:request,aoAtualizar:(fontes,mensagem='')=>{if(!locked)resources.atualizar(fontes,mensagem)}});
    await controle.iniciar();
  }
}
function iniciar(){
  readRoute();
  if(demo){$('#access').hidden=true;$('#shell').hidden=false;render();return}
  if(!sessao){bloquear();return}
  conta=criarContaEstrategia({request,onChange:dados=>{
    if(locked)return;
    contaConfirmada=true;
    if($('#detail').open && !$('#detail [data-cmd="usar-remoto"]')){close();notify('A conta foi atualizada. Reabra o registro para usar a versão atual.')}
    Object.assign(state,dados);render()
  },onStatus:statusConta});
  $('#access-retry').addEventListener('click',atualizarConta);
  atualizarConta();
  function retomar(atualizarFontes){
    if(locked)return;
    if(sessaoAtual()!==sessao){bloquear();return}
    if(document.hidden || $('#detail').open)return;
    atualizarConta();
    if(atualizarFontes)controle?.atualizar();
  }
  const aoRetomar=()=>retomar(true);
  intervaloConta=setInterval(()=>retomar(false),60000);
  document.addEventListener('visibilitychange',aoRetomar);
  window.addEventListener('focus',aoRetomar);
  window.addEventListener('online',aoRetomar);
  window.addEventListener('pageshow',event=>{if(event.persisted)aoRetomar()});
  window.addEventListener('storage',e=>{if((e.key==='cl_token'||e.key===null)&&sessaoAtual()!==sessao)bloquear()});
}
iniciar();
