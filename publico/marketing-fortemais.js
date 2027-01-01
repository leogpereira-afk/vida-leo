(function(root){
'use strict';
const NOMES={fortemais:'Fortemais',domo:'Domo',impresilk:'Impresilk',minaslab:'MinasLab'};
const USUARIOS={fortemais:'fortemais',domo:'domoconstrutora',impresilk:'impresilk',minaslab:'minaslab_'};
const EXTRAS=['facebook','pixel','linkedin','pinterest'];
const DEFS={
 facebook:{nome:'Facebook',url:'https://www.facebook.com/',texto:'Desempenho da página vinculada à Impresilk.',metricas:[['alcance','Contas alcançadas'],['visualizacoes','Visualizações'],['interacoes','Interações'],['cliques','Cliques nos botões'],['visitas_perfil','Visitas ao perfil'],['novos_seguidores','Novos seguidores']],tabelas:{},nota:'Alcance é o total da semana retornado pelo provedor, sem soma de pessoas entre dias.'},
 pixel:{nome:'Rastreamento Meta (Pixel Meta)',url:'https://business.facebook.com/events_manager2/',texto:'Eventos recebidos pelo pixel do site.',metricas:[['eventos','Eventos recebidos'],['pageview','PageView'],['lead','Lead'],['contact','Contact']],tabelas:{eventos:'Eventos recebidos'},nota:'Eventos técnicos não comprovam contatos qualificados ou vendas. A janela é a disponibilizada pela Meta.'},
 linkedin:{nome:'LinkedIn',url:'https://www.linkedin.com/developers/apps/',texto:'Página empresarial e conteúdo profissional.',metricas:[['impressoes','Impressões'],['cliques','Cliques'],['reacoes','Curtidas'],['comentarios','Comentários'],['compartilhamentos','Compartilhamentos']],tabelas:{},nota:'Estatísticas orgânicas do conteúdo. Acesso depende de aprovação da Community Management API; dias seguem UTC.'},
 pinterest:{nome:'Pinterest',url:'https://developers.pinterest.com/apps/',texto:'Descoberta de ideias e interesse nos Pins.',metricas:[['impressoes','Impressões'],['cliques','Cliques nos Pins'],['salvamentos','Salvamentos'],['cliques_saida','Cliques de saída']],tabelas:{},nota:'Períodos somente consolidados após processamento do Pinterest; dias seguem UTC. Acesso depende da aprovação do aplicativo.'},
 ga4:{nome:'Site',icone:'◉',url:'https://analytics.google.com/',texto:'Pessoas, navegação e ações no site.',metricas:[['usuarios','Visitantes ativos'],['novos_usuarios','Novos visitantes'],['sessoes','Sessões'],['sessoes_engajadas','Sessões engajadas'],['taxa_engajamento','Taxa de engajamento','percentual'],['tempo_engajamento','Tempo de engajamento por sessão','segundos'],['visualizacoes','Páginas vistas'],['eventos','Eventos'],['eventos_chave','Contatos / ações no site · Eventos principais'],['cliques_whatsapp','Cliques no WhatsApp'],['formularios','Formulários enviados']],tabelas:{paginas:'Páginas',canais:'Canais de aquisição',cidades:'Cidades',dispositivos:'Dispositivos',eventos:'Eventos'},nota:'Visitantes são pessoas distintas no período. Contatos / ações no site dependem da configuração do Analytics; cliques no WhatsApp não comprovam uma conversa ou uma venda.'},
 search:{nome:'Busca Google',icone:'⌕',url:'https://search.google.com/search-console',texto:'Como encontram o site na busca orgânica.',metricas:[['cliques','Cliques orgânicos'],['impressoes','Impressões'],['ctr','Taxa de cliques','percentual'],['posicao','Posição média','decimal']],tabelas:{consultas:'Termos pesquisados',paginas:'Páginas encontradas',paises:'Países',dispositivos:'Dispositivos'},nota:'Taxa de cliques = cliques ÷ impressões. Posição menor indica uma colocação melhor. Termos ocultados por privacidade podem fazer a soma das linhas diferir do total.'},
 perfil:{nome:'Perfil da Empresa',icone:'⌖',url:'https://business.google.com/',texto:'Descoberta e contato na Busca e no Maps.',metricas:[['impressoes_busca','Exibições na Busca'],['impressoes_maps','Exibições no Maps'],['cliques_site','Cliques no site'],['ligacoes','Cliques para ligar'],['rotas','Pedidos de rota'],['conversas','Conversas informadas'],['reservas','Reservas informadas']],tabelas:{termos:'Termos de descoberta'},nota:'Clique para ligar não confirma uma ligação atendida. A disponibilidade das métricas depende do tipo de perfil e do acesso aprovado pelo Google.'},
 instagram:{nome:'Instagram',icone:'◎',url:'https://www.instagram.com/fortemais/',texto:'Alcance, conteúdo e interesse no perfil.',metricas:[['alcance','Contas alcançadas'],['visualizacoes','Visualizações'],['visitas_perfil','Visitas ao perfil'],['interacoes','Interações'],['curtidas','Curtidas'],['comentarios','Comentários'],['compartilhamentos','Compartilhamentos'],['salvos','Salvamentos'],['toques_links','Toques nos links'],['seguidores','Seguidores ao fim do período'],['novos_seguidores','Novos seguidores'],['deixaram_seguir','Deixaram de seguir']],tabelas:{conteudos:'Conteúdos',cidades:'Cidades do público',formatos:'Formatos'},nota:'Alcance não é visita. Pessoas alcançadas não são somadas entre dias ou conteúdos. Algumas métricas exigem conta profissional, permissões ou público mínimo.'},
 google_ads:{nome:'Google Ads',icone:'↗',url:'https://ads.google.com/',texto:'Investimento e resultados na mídia Google.',metricas:[['gasto','Investimento','moeda'],['impressoes','Impressões'],['cliques','Cliques'],['ctr','Taxa de cliques','percentual'],['cpc','Custo por clique','moeda'],['conversoes','Conversões'],['custo_conversao','Custo por conversão','moeda']],tabelas:{campanhas:'Campanhas',termos:'Termos de pesquisa'},nota:'Conversões seguem a configuração e a atribuição do Google Ads. Não representam automaticamente contratos de venda.'},
 meta_ads:{nome:'Meta Ads',icone:'↗',url:'https://business.facebook.com/',texto:'Investimento, anúncios e contatos na Meta.',metricas:[['gasto','Investimento','moeda'],['alcance','Contas alcançadas'],['impressoes','Impressões'],['frequencia','Frequência','decimal'],['cliques','Cliques no link'],['ctr','Taxa de cliques no link','percentual'],['cpc','Custo por clique','moeda'],['cpm','Custo por mil impressões','moeda'],['leads','Leads'],['custo_lead','Custo por lead','moeda'],['conversas','Conversas iniciadas']],tabelas:{campanhas:'Campanhas',anuncios:'Anúncios'},nota:'Estes resultados são atribuídos aos anúncios e não representam o total de eventos recebidos pelo Pixel. Google e Meta podem registrar o mesmo clique: não some suas contagens. Leads, conversas e vendas são etapas diferentes; o alcance da Meta e do Instagram pode se sobrepor.'}
};
const TABS=[['visao','Visão geral'],['ga4','Site'],['search','Busca Google'],['perfil','Perfil da Empresa'],['instagram','Instagram'],['anuncios','Anúncios'],['admin','Administração']];
const STATUS={ok:'Leitura confirmada',parcial:'Leitura parcial',pendente:'Sem coleta confirmada',reconectar:'Reconectar na Administração',sem_permissao:'Permissão insuficiente',erro:'Falha na coleta',aguardando_provedor:'Aguardando provedor',vinculo_divergente:'Revisar vínculo da empresa'};
const ADMIN={nao_verificado:'A identificar',localizado:'Conta localizada',aguarda_autorizacao:'Autorização pendente',bloqueado:'Autorização bloqueada pelo provedor',autorizado:'Autorizado · falta validar coleta'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.split('-').reverse().join('/'):'—';
const hora=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Ainda sem coleta';
function valor(v,t,moeda){if(typeof v!=='number'||!Number.isFinite(v))return '—';if(t==='moeda'){if(!/^[A-Z]{3}$/.test(moeda||''))return v.toLocaleString('pt-BR',{maximumFractionDigits:2})+' (moeda não informada)';try{return v.toLocaleString('pt-BR',{style:'currency',currency:moeda})}catch{return v.toLocaleString('pt-BR')+' '+moeda}}if(t==='percentual')return v.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:2});if(t==='segundos')return v.toLocaleString('pt-BR',{maximumFractionDigits:1})+' s';return v.toLocaleString('pt-BR',{maximumFractionDigits:t==='decimal'?2:0})}
function estado(f){
 const atual=f.coleta?.estado||f.estado;
 return f.atrasado&&['ok','parcial'].includes(atual)?'Dados antigos':STATUS[atual]||'Sem confirmação';
}
function orientacao(f){
 const c=f.coleta||{},s=c.estado||f.estado;
 if(c.motivo==='admin_pagina')return 'Confira se o perfil é administrador da página da Impresilk.';
 if(c.motivo==='acesso_padrao')return 'Confira o acesso Padrão da conta de serviço para ler os leads dos formulários.';
 if(c.motivo==='aguardando_coleta')return 'Acesso alterado. Use Coletar agora em Administração para validar a conta.';
 if(s==='sem_permissao'||c.motivo==='permissao')return 'Confira se o perfil tem permissão para consultar esta conta.';
 if(s==='reconectar')return 'Renove a autorização em Administração.';
 if(s==='vinculo_divergente')return 'Confira se a conta corresponde à empresa.';
 if(s==='aguardando_provedor')return 'Aguarde a aprovação do provedor.';
 if(s==='erro')return 'Tente uma nova coleta e confira o resultado.';
 if(s==='parcial')return 'Confira os indicadores indisponíveis no painel da fonte.';
 if(s==='pendente')return 'Sem coleta confirmada. Teste a leitura.';
 if(f.atrasado)return 'Atualize a leitura para conferir o acesso.';
 return '';
}
function periodo(f,id){return f.periodos.find(p=>p.id===id)||null}
function resumo(d,selecoes,empresa='fortemais'){const nome=NOMES[empresa]||empresa;return 'Marketing · '+nome+'\n'+d.fontes.map(f=>{const p=periodo(f,selecoes[f.id]);return '\n'+f.nome+' — '+estado(f)+'\nColeta: '+hora(f.coletadoEm)+(p?'\nPeríodo: '+data(p.inicio)+' a '+data(p.fim)+'\n'+DEFS[f.id].metricas.filter(([k])=>p.metricas[k]!==null).map(([k,n,t])=>n+': '+valor(p.metricas[k],t,f.moeda)).join('; '):'\nSem indicadores confirmados.')}).join('\n')+'\n\nAnalise oportunidades para '+nome+'. Diferencie visitantes, contatos e vendas; não atribua causas sem evidência.'}
const IMAGENS={facebook:'instagram',pixel:'anuncios',linkedin:'site',pinterest:'instagram',ga4:'site',search:'search',perfil:'perfil',instagram:'instagram',google_ads:'anuncios',meta_ads:'anuncios',anuncios:'anuncios',visao:'visao',admin:'admin'};
const imagem=id=>`<img class="mkt-canal-img" src="./assets/marketing/${IMAGENS[id]}.svg" width="48" height="48" alt="" aria-hidden="true">`;
const presente=v=>typeof v==='number'&&Number.isFinite(v);
function compararPeriodo(f,p,k){
 if(falha(f)||!p?.completo||f.estado!=='ok'||f.atrasado||!presente(p.metricas[k]))return null;
 const dias=(Date.parse(p.fim)-Date.parse(p.inicio))/86400000;
 const anterior=f.periodos.find(q=>q.completo&&Date.parse(q.fim)+86400000===Date.parse(p.inicio)&&(Date.parse(q.fim)-Date.parse(q.inicio))/86400000===dias);
 if(!anterior||!presente(anterior.metricas[k])||anterior.metricas[k]<=0)return null;
 return {percentual:(p.metricas[k]-anterior.metricas[k])/anterior.metricas[k],inicio:anterior.inicio,fim:anterior.fim};
}
const indicadores=[
 ['visitantes','Visitantes','Visitantes ativos do site','mínimo'],
 ['cliques','Cliques & Ligações','Site e telefone no Perfil da Empresa','mínimo'],
 ['investimento','Investimento em Ads','Google Ads e Meta Ads','limite'],
 ['custo','Custo por Contato','Por lead dos anúncios da Meta','limite']
];
const duracao=p=>p?(Date.parse(p.fim)-Date.parse(p.inicio))/86400000+1:0;
const mesmo=(p,q)=>p&&q&&p.inicio===q.inicio&&p.fim===q.fim;
const doPeriodo=(f,p)=>f?.periodos.find(q=>mesmo(p,q));
const falha=f=>['reconectar','sem_permissao','erro','pendente'].includes(f?.coleta?.estado);
function janelas(fontes){
 const unicas=new Map();
 for(const f of fontes)for(const p of f.periodos){
  const chave=p.inicio+'_'+p.fim;
  const janela=unicas.get(chave)||{id:p.id,inicio:p.inicio,fim:p.fim,completo:false};
  if(p.completo)janela.completo=true;
  unicas.set(chave,janela);
 }
 return [...unicas.values()].sort((a,b)=>b.fim.localeCompare(a.fim)||b.inicio.localeCompare(a.inicio));
}
const semanaPreferida=ps=>ps.find(p=>duracao(p)===7&&p.completo)||ps.find(p=>duracao(p)===7);
function calcular(fontes,janela){
 const fonte=id=>fontes.find(f=>f.id===id);
 const obter=(id,k)=>{
  const f=fonte(id),p=doPeriodo(f,janela),n=p?.metricas?.[k];
  if(!presente(n))return null;
  return {n,confiavel:p.completo&&f.estado==='ok'&&!f.atrasado&&!falha(f)};
 };
 const visitantes=obter('ga4','usuarios'),site=obter('perfil','cliques_site'),ligacoes=obter('perfil','ligacoes');
 const cliques=site&&ligacoes?{n:site.n+ligacoes.n,confiavel:site.confiavel&&ligacoes.confiavel}:null;
 const ads=['google_ads','meta_ads'].map(id=>({id,gasto:obter(id,'gasto'),moeda:fonte(id)?.moeda})).filter(x=>x.gasto);
 const compat=ads.length&&ads[0].moeda&&ads.every(x=>x.moeda===ads[0].moeda);
 const investimento=compat?{n:ads.reduce((s,x)=>s+Math.round(x.gasto.n*100),0)/100,moeda:ads[0].moeda,
  confiavel:ads.length===2&&ads.every(x=>x.gasto.confiavel),
  nota:ads.length===1?'Parcial · '+DEFS[ads[0].id].nome:''}:null;
 // Uma conversão do Google não comprova um contato. Nunca dividir o gasto total por eventos do site.
 const meta=ads.find(x=>x.id==='meta_ads'),leads=obter('meta_ads','leads');
 const custo=meta?.moeda&&leads?.n>0?{n:meta.gasto.n/leads.n,moeda:meta.moeda,confiavel:meta.gasto.confiavel&&leads.confiavel}:null;
 return {visitantes,cliques,investimento,custo};
}
function semaforo(k,atual,anterior,meta,periodo){
 if(!presente(meta))return ['neutro','Meta a confirmar'];
 if(duracao(periodo)!==7)return ['neutro','Meta semanal'];
 if(!atual?.confiavel||(atual.moeda&&atual.moeda!=='BRL'))return ['neutro','Sem comparação'];
 const limite=k==='investimento'||k==='custo';
 if(limite?atual.n<=meta:atual.n>=meta)return ['verde',limite?'Dentro do limite':'Meta atingida'];
 if(anterior?.confiavel&&anterior.moeda===atual.moeda&&(limite?atual.n<anterior.n:atual.n>anterior.n))return ['amarelo','Em recuperação'];
 return ['vermelho',limite?'Acima do limite':'Abaixo da meta'];
}
const formatarKpi=x=>valor(x?.n,x?.moeda?'moeda':'',x?.moeda);
function dadosSemana(d,empresa,p){
 if(!p)return {empresa:NOMES[empresa],numeros:[],aviso:'Sem coleta semanal disponível.'};
 const valores=calcular(d.fontes,p);
 const antigas=d.fontes.filter(f=>f.atrasado&&doPeriodo(f,p)).map(f=>DEFS[f.id].nome);
 return {empresa:NOMES[empresa],inicio:p.inicio,fim:p.fim,
  numeros:indicadores.map(([k,n,def])=>{
   const x=valores[k];
   return n+' · '+(x?formatarKpi(x)+' ('+(x.nota||def)+(x.confiavel?'':', verificar cobertura')+')':'sem dado confirmado');
  }),aviso:antigas.length?'Dados antigos em '+antigas.join(', ')+'.':''};
}
function montar(container,{detalhe,api,atualizar,empresa='fortemais',dados=()=>null,salvar,cadastro,bloqueado=()=>false,anterior,integracao}){
 if(!Object.hasOwn(NOMES,empresa))throw Error('Empresa inválida.');
 const nome=NOMES[empresa],d=detalhe;
 const ids=Object.keys(DEFS).filter(id=>empresa==='impresilk'||!EXTRAS.includes(id));
 const tabs=TABS.slice();
 if(root.LeoMarketingConteudo)tabs.splice(1,0,['conteudo','Conteúdo & Marca']);
 if(empresa==='impresilk')tabs.splice(-1,0,...EXTRAS.map(id=>[id,DEFS[id].nome]));
 if(root.LeoMarketingConteudo)tabs.splice(2,0,tabs.pop());
 const valido=x=>x?.versao===1&&Array.isArray(x.fontes)&&ids.every(k=>x.fontes.some(f=>f.id===k&&Array.isArray(f.periodos)));
 if(!valido(d)){container.innerHTML='<p role="alert">O detalhamento desta empresa precisa ser atualizado no servidor.</p>';return}
 const ps=janelas(d.fontes),semana=semanaPreferida(ps);
 let janela=ps.find(p=>p.id===anterior?.periodo)||semana||ps.find(p=>p.completo)||ps[0];
 const busca=!integracao&&root.location?new URLSearchParams(root.location.search):null;
 let aba=busca?.has('fm')||busca?.has('conexoes')?'admin':anterior?.aba||'visao';
 function registrarAba(){
  if(integracao||!root.history?.replaceState||!root.location?.pathname)return;
  const q=new URLSearchParams(root.location.search);
  if(aba==='admin')q.set('conexoes','1');else q.delete('conexoes');
  root.history.replaceState(root.history.state,'',root.location.pathname+'?'+q+'#marketing');
 }
 let editando=null,salvando=false,metasAbertas=false,aviso='',bloco,direto;
 const livre=()=>!direto?.ocupado()&&!editando&&!salvando&&!metasAbertas&&!bloqueado()&&bloco?.podeAtualizar?.()!==false;
 function liberar(){
  if(livre())return true;
  container.querySelector('.fmkt-msg').textContent=direto?.ocupado()?'Aguarde a conferência do acesso.':'Salve ou cancele a edição antes de continuar.';return false;
 }
 function seletor(){
  const opcoes=ps.map(p=>`<option value="${esc(p.id)}" ${p===janela?'selected':''}>${data(p.inicio)} a ${data(p.fim)}${p.completo?'':' · parcial'}</option>`).join('');
  return `<label class="fmkt-periodo">Período<select data-periodo="${aba}" ${ps.length?'':'disabled'}>${opcoes||'<option>Sem período coletado</option>'}</select></label>`;
 }
 function topoResumo(){
  const valores=calcular(d.fontes,janela);
  const comparavel=ps.find(p=>duracao(janela)===7&&duracao(p)===7&&Date.parse(p.fim)+86400000===Date.parse(janela.inicio));
  const anteriores=calcular(d.fontes,comparavel);
  const metas=dados()?.metas?.[empresa]||{};
  const cards=indicadores.map(([k,n,nota])=>{
   const x=valores[k],meta=metas[k], [cor,texto]=semaforo(k,x,anteriores[k],meta,janela);
   const obs=x?.nota||(x&&!x.confiavel?'Verificar dados · ':'')+nota;
   return `<article data-indicador="${k}" data-sinal="${cor}"><h3>${n}</h3>
    <strong>${formatarKpi(x)}</strong><small>${obs}</small>
    <span class="mkt-sinal">${texto}${presente(meta)?' · '+valor(meta,['custo','investimento'].includes(k)?'moeda':'','BRL'):''}</span></article>`;
  }).join('');
  return `<section class="mkt-executivo"><header><h2>${!janela||duracao(janela)===7?'Resumo da semana':'Resumo do período'}</h2><button type="button" data-metas>Editar metas</button></header>
   <div class="mkt-indicadores">${cards}</div>
   ${metasAbertas?formMetas(metas):''}
   <details class="mkt-criterios"><summary>Como ler estes números</summary>
    <p>Visitantes são pessoas ativas no site. Cliques e ligações somam cliques no site e no telefone do Perfil da Empresa. Um clique não confirma uma conversa.</p>
    <p>Investimento soma gastos de Google Ads e Meta Ads apenas na mesma moeda e nas mesmas datas. Uma fonte isolada fica marcada como parcial. Custo por contato usa o gasto da Meta dividido pelos leads dos seus anúncios. Conversões genéricas do Google não entram nessa conta.</p>
    <p>Verde indica meta cumprida. Amarelo indica recuperação em relação à semana anterior, ainda fora da meta. Vermelho indica resultado fora da meta sem melhora confirmada. Períodos incompletos ou antigos não recebem avaliação. O traço indica dado indisponível.</p>
   </details></section>`;
 }
 function formMetas(metas){
  if(!dados())return '<p role="alert">As metas não foram carregadas. Releia os dados antes de editar.</p>';
  return `<form class="mkt-metas"><h3>Metas semanais · ${nome}</h3>
  ${indicadores.map(([k,n,_,regra])=>`<label>${n} · ${regra}${regra==='limite'?' em R$':''}<input name="${k}" inputmode="decimal" autocomplete="off" placeholder="A confirmar" value="${presente(metas[k])?String(metas[k]).replace('.',','):''}"></label>`).join('')}
  <div class="fmkt-acoes"><button type="submit">Salvar metas</button><button type="button" data-fechar-metas>Cancelar</button></div><p role="alert"></p></form>`;
 }
 function configurarMetas(){
  const abrir=container.querySelector('[data-metas]');if(!abrir)return;
  abrir.onclick=()=>{
   if(!dados()){container.querySelector('.fmkt-msg').textContent='As metas não foram carregadas. Use Reler dados antes de editar.';return}
   if(metasAbertas||!liberar())return;
   metasAbertas=true;desenhar();container.querySelector('.mkt-metas input')?.focus();
  };
  const form=container.querySelector('.mkt-metas');if(!form)return;
  form.querySelector('[data-fechar-metas]').onclick=()=>{metasAbertas=false;desenhar()};
  form.onsubmit=async e=>{
   e.preventDefault();if(salvando)return;
   const novas={};
   for(const [k] of indicadores){
    const texto=form.querySelector('[name="'+k+'"]').value.trim();
    if(texto&&!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(texto)&&!/^\d+\.\d{1,2}$/.test(texto)){
     form.querySelector('[role=alert]').textContent='Use valores positivos ou zero. Deixe em branco para confirmar depois.';return;
    }
    novas[k]=texto===''?null:Number(/^\d+\.\d{1,2}$/.test(texto)?texto:texto.replaceAll('.','').replace(',','.'));
   }
   salvando=true;form.querySelectorAll('input,button').forEach(x=>x.disabled=true);
   try{
    const doc=dados();await salvar({...doc,metas:{...doc.metas,[empresa]:novas}});
    metasAbertas=false;aviso='Metas salvas.';desenhar();
   }catch(e){form.querySelector('[role=alert]').textContent=e.message}
   finally{salvando=false;form.querySelectorAll('input,button').forEach(x=>x.disabled=false)}
  };
 }
 function fonte(id){return d.fontes.find(f=>f.id===id)}
 function link(id,label){return `<a class="fmkt-link" href="${id==='instagram'?'https://www.instagram.com/'+USUARIOS[empresa]+'/':DEFS[id].url}" target="_blank" rel="noopener noreferrer">${esc(label||'Abrir '+DEFS[id].nome)} ↗</a>`}
 function kpis(f,p,compacto=false,restante=false){
 const render=defs=>`<div class="fmkt-kpis">${defs.map(([k,n,t])=>{const v=p?.metricas[k],c=compararPeriodo(f,p,k);return `<div class="${presente(v)?'':'fmkt-ausente'}"><span>${n}</span><strong>${valor(v,t,f.moeda)}</strong><small>${!presente(v)?k==='cliques_whatsapp'&&f.contatos?'Aguardando separação por canal':'Não disponibilizado':p.completo?'Período consolidado':'Período parcial'}</small>${c?`<small class="fmkt-variacao">${c.percentual>0?'+':''}${valor(c.percentual,'percentual')} vs. ${data(c.inicio)}–${data(c.fim)}</small>`:''}</div>`}).join('')}</div>`;
 const defs=DEFS[f.id].metricas,extras=defs.slice(4);
 if(compacto)return render(defs.slice(0,2));
 if(restante)return render(defs.slice(2));
 return render(defs.slice(0,4))+(!compacto&&extras.length?`<details class="fmkt-extra"><summary>Mais indicadores <span class="mkt-chip">${extras.filter(([k])=>presente(p?.metricas[k])).length} de ${extras.length} disponíveis</span></summary>${render(extras)}</details>`:'');
 }
 function contatos(f){
 const c=f.id==='ga4'&&f.contatos;if(!c||typeof c!=='object')return '';
 const estados={ok:'Leitura por canal',aguardando_dados:'Aguardando processamento',aguardando_configuracao:'Configuração pendente',erro:'Coleta não concluída'};
 const p=c.periodo,m=p?.metricas||{},preservada=['erro','aguardando_dados','aguardando_configuracao'].includes(c.estado)&&c.ultimaLeituraConfirmada===true,podeExibir=['ok','aguardando_dados'].includes(c.estado)||preservada;
 const canais=[['whatsapp','WhatsApp'],['telefone','Telefone'],['email','E-mail']];
 const pendencia=(c.estado==='aguardando_configuracao'?(preservada?'A configuração da separação por canal precisa ser conferida no Google Analytics.':'A separação dos contatos ainda precisa ser configurada no Google Analytics.'):c.estado==='erro'?(preservada?'A atualização falhou. Tente novamente em Administração.':'Não foi possível atualizar os contatos. Tente coletar novamente em Administração.'):c.estado==='aguardando_dados'?'O Google pode levar de 24 a 48 horas para disponibilizar a separação por canal.':'Dados recentes, sujeitos a processamento.')+(preservada?' A última leitura confirmada foi preservada, com a data de coleta original.':'');
 return `<section class="fmkt-ranking fmkt-contatos" aria-label="Contatos no site"><header><h3>Contatos no site</h3><span class="mkt-chip ${c.estado==='ok'?'bom':'pendente'}">${preservada?'Última leitura preservada':estados[c.estado]||'Aguardando confirmação'}</span></header><p class="mkt-nota">${p?(preservada?'Período da última leitura: ':'Período recente: ')+data(p.inicio)+' a '+data(p.fim):'Período recente ainda não disponível'} · Google Analytics</p><div class="fmkt-kpis" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))">${canais.map(([id,titulo])=>{const n=podeExibir&&presente(m[id])?m[id]:null;return `<div data-contato="${id}" class="${presente(n)?'':'fmkt-ausente'}"${id==='whatsapp'?' style="--canal-fundo:#eaf7f2"':''}><span>${titulo}</span><strong>${valor(n)}</strong><small>${presente(n)?preservada?'Última leitura confirmada':'Cliques registrados':'Aguardando dados por canal'}</small></div>`}).join('')}</div><p class="mkt-nota">${pendencia}</p><p class="mkt-origem">Separação por canal desde ${data(c.inicioMedicao)} <span>Coleta: ${hora(c.coletadoEm)}</span></p><details class="fmkt-cadastro"><summary>Como interpretar estes contatos</summary><p>Dados recentes, sujeitos a processamento. Este intervalo é independente do período consolidado selecionado acima.</p><p>Os contatos históricos agrupados não podem ser separados por canal sem dados confirmados do Google. “—” indica ausência de dados; zero só aparece quando recebido da fonte.</p><p>São cliques com consentimento de medição, não mensagens enviadas ou conversas concluídas. Google e Meta podem registrar o mesmo clique: não some suas contagens.</p></details></section>`;
 }
 function destaque(f,p){
 const escolha={ga4:['paginas','visualizacoes','Páginas mais vistas'],search:['consultas','cliques','O que procuram no Google'],instagram:['conteudos','interacoes','Conteúdos com mais interações'],google_ads:['campanhas','gasto','Investimento por campanha'],meta_ads:['campanhas','gasto','Investimento por campanha']};
 const cfg=escolha[f.id];if(!cfg||!p)return '';
 const [t,k,titulo]=cfg,linhas=(p.tabelas[t]||[]).filter(r=>presente(r[k])).slice().sort((a,b)=>b[k]-a[k]).slice(0,5);
 if(!linhas.length)return '';
 const max=Math.max(1,...linhas.map(r=>r[k])),tipo=DEFS[f.id].metricas.find(x=>x[0]===k)?.[2];
 return `<section class="fmkt-ranking" aria-label="${titulo}"><h3>${titulo}</h3><p class="mkt-nota">Até 5 registros recebidos · ${data(p.inicio)} a ${data(p.fim)}</p><ol>${linhas.map(r=>`<li><div><span>${esc(r.nome)}</span><strong>${valor(r[k],tipo,f.moeda)}</strong></div><span class="fmkt-track" aria-hidden="true"><i style="width:${r[k]/max*100}%"></i></span></li>`).join('')}</ol><p class="mkt-nota">${DEFS[f.id].metricas.find(x=>x[0]===k)?.[1]||esc(k)} por registro. A listagem pode ter cobertura limitada.</p></section>`;
 }
 function tabelas(f,p){const def=DEFS[f.id];let html='';if(p?.serie.length){const k=def.metricas[0][0];const linhas=p.serie;const max=Math.max(1,...linhas.map(x=>x[k]||0));html+=`<details class="fmkt-serie" open><summary>Evolução diária · ${def.metricas[0][1]}</summary><div class="fmkt-mini-serie" role="img" aria-label="Valores diários, sem soma de pessoas">${linhas.map(x=>`<i style="height:${!presente(x[k])?0:(x[k]/max)*100}%" title="${data(x.dia)}: ${valor(x[k],def.metricas[0][2],f.moeda)}"></i>`).join('')}</div><div class="fmkt-table-wrap"><table><thead><tr><th>Dia</th><th>${def.metricas[0][1]}</th></tr></thead><tbody>${linhas.map(x=>`<tr><td>${data(x.dia)}</td><td>${valor(x[k],def.metricas[0][2],f.moeda)}</td></tr>`).join('')}</tbody></table></div></details>`}
 for(const [id,nome] of Object.entries(def.tabelas)){const rows=p?.tabelas[id]||[];const ks=rows.length?Object.keys(rows[0]).filter(k=>k!=='nome'):[];html+=`<details class="fmkt-table"><summary>${nome} <span class="mkt-chip">${rows.length?rows.length+' linhas':'Sem dados'}</span></summary>${rows.length?`<div class="fmkt-table-wrap"><table><thead><tr><th>${nome}</th>${ks.map(k=>`<th>${def.metricas.find(x=>x[0]===k)?.[1]||esc(k)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.nome)}</td>${ks.map(k=>`<td>${valor(row[k],def.metricas.find(x=>x[0]===k)?.[2],f.moeda)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="mkt-vazio">Esta listagem ainda não foi recebida para o período.</p>'}</details>`}return html}
 function admin(){return `${pendencias()}<div data-cadastro></div><details class="mkt-fonte mkt-catalogo" ${editando?"open":""}><summary>Cadastros e responsáveis · ${nome}</summary><header><div><p class="mkt-nota">Contas, responsáveis e próximos passos. Cadastro não concede acesso nem comprova coleta.</p></div></header><div class="fmkt-admin-grid">${ids.map(id=>{const a=d.administracao.fontes[id],f=fonte(id);return `<article class="fmkt-admin"><h3>${DEFS[id].nome}</h3><span class="mkt-chip">Cadastro · ${ADMIN[a.situacao]}</span><dl><dt>Responsável</dt><dd>${esc(a.responsavel||'A definir')}</dd><dt>Conta administradora</dt><dd>${esc(a.conta||'A identificar')}</dd><dt>Propriedade / perfil</dt><dd>${esc(a.ativo||'A validar')}</dd><dt>Últimos dados</dt><dd>${f.coletadoEm?hora(f.coletadoEm):"Sem coleta confirmada"}</dd></dl>${a.observacao?`<p>${esc(a.observacao)}</p>`:''}<div class="fmkt-acoes"><button type="button" data-editar="${id}">Organizar cadastro</button>${link(id,'Abrir serviço')}</div></article>`}).join('')}</div><p class="mkt-nota">Guarde apenas identificação e orientação. Senhas, tokens e chaves ficam nos serviços de conexão, nunca neste cadastro.</p></details>${editando?editor():''}`}
 function editor(){const a=d.administracao.fontes[editando];return `<section class="mkt-fonte fmkt-editor"><h2>Organizar ${DEFS[editando].nome}</h2><form data-admin-form><div class="fmkt-admin-grid">${[['responsavel','Responsável'],['conta','Conta administradora'],['ativo','Propriedade, perfil ou conta de anúncios'],['observacao','Pendência ou orientação']].map(([k,n])=>`<label>${n}<input name="${k}" value="${esc(a[k])}" maxlength="240" autocomplete="off"></label>`).join('')}<label>Situação do cadastro<select name="situacao">${Object.entries(ADMIN).map(([id,n])=>`<option value="${id}" ${a.situacao===id?'selected':''}>${n}</option>`).join('')}</select></label></div><div class="fmkt-acoes"><button type="submit" ${salvando?'disabled':''}>${salvando?'Salvando…':'Salvar cadastro'}</button><button type="button" data-cancelar ${salvando?'disabled':''}>Cancelar</button></div></form></section>`}
 function tabFonte(id,compacto=false){
  const f=fonte(id),def=DEFS[id],p=doPeriodo(f,janela),a=d.administracao.fontes[id];
  const aviso=orientacao(f)||f.coleta?.mensagem;
  const situacao=aviso||(falha(f)?'Revisar coleta':p?estado(f):f.periodos.length?'Sem dados no período':estado(f));
  const principal=`<header><div class="fmkt-identidade">${imagem(id)}<div><h2>${def.nome}</h2>${compacto?'':`<p class="mkt-nota">${def.texto}</p>`}</div></div><span class="mkt-chip ${p&&f.estado==='ok'&&!f.atrasado&&!falha(f)?'bom':'pendente'}">${esc(situacao)}</span></header>`;
  const detalhes=()=>`<p class="mkt-origem">${esc(f.identidade||'Vínculo da '+nome+' a validar')} · ${hora(f.coletadoEm)}</p>
   ${f.estado!=='ok'||falha(f)?'<button type="button" data-aba="admin">Ver administração</button>':''}
   ${f.avisos.map(t=>`<p class="mkt-nota">${esc(t)}</p>`).join('')}
   ${destaque(f,p)}${tabelas(f,p)}
   <details class="fmkt-cadastro"><summary>Origem e critérios</summary><p>Cadastro administrativo · ${ADMIN[a.situacao]}${a.observacao?' · '+esc(a.observacao):''}</p><p>${def.nota}</p><p>“—” indica dado ausente. Zero aparece apenas quando informado pela fonte. Pessoas distintas vêm do relatório do período.</p></details>${link(id)}`;
  return `<section class="mkt-fonte fmkt-fonte ${compacto?'mkt-compacto':''}" data-canal="${id}">${principal}
   ${compacto?'':contatos(f)}${kpis(f,p,compacto)}
   ${compacto?`<details class="mkt-mais"><summary>Ver detalhes</summary>${kpis(f,p,false,true)}${detalhes()}<button type="button" data-aba="${id.endsWith('_ads')?'anuncios':id}">Abrir canal →</button></details>`:detalhes()}</section>`;
 }
 function pendencias(){
  if(empresa!=='impresilk')return '<div data-direto></div>';
  const base='https://leogpereira-afk.github.io/painel-impresilk/configuracoes?secao=marketing';
  const grupos=[
   ['Meta','meta',['instagram','facebook','meta_ads','pixel']],
   ['LinkedIn','linkedin',['linkedin']],
   ['Google Ads','google_ads',['google_ads']],
   ['Google','google',['ga4','search','perfil']],
   ['Pinterest','pinterest',['pinterest']]
  ];
  const confirmado=f=>(f.coleta?.estado||f.estado)==='ok'&&!f.atrasado&&!!f.coletadoEm;
  const linha=id=>{
   const f=fonte(id),s=f.coleta?.estado||f.estado;
   const dia=f.coleta?.tentativaEm||f.coletadoEm;
   const tom=confirmado(f)?'ok':['erro','reconectar','sem_permissao','vinculo_divergente'].includes(s)?'erro':'pendente';
   return `<div class="mkt-canal" data-fonte-imp="${id}">
    <div><h4>${id==='pixel'?'Rastreamento Meta':DEFS[id].nome}</h4><span>${esc(f.identidade||'Conta ainda sem confirmação')}</span></div>
    <div><b class="mkt-situacao" data-tom="${tom}">${estado(f)}</b>${dia?`<small>${tom==='erro'?'Tentativa':'Coleta'} · ${hora(dia)}</small>`:''}</div>
    ${orientacao(f)?`<small>${s==='pendente'?'Confira o acesso no painel.':orientacao(f)}</small>`:''}</div>`;
  };
  const grupo=([n,slug,origens],tag)=>`<${tag} class="mkt-provedor">
   <div class="mkt-provedor-topo"><h3>${n}</h3><a class="fmkt-link" href="${base}&amp;fonte=${slug}" target="_blank" rel="noopener noreferrer">Conferir no painel ↗</a></div>
   ${origens.map(linha).join('')}</${tag}>`;
  return `<section class="mkt-fonte fmkt-direto mkt-acessos">
   <div class="mkt-direto-topo"><h2>Conexões · Impresilk</h2><b class="mkt-situacao" data-tom="${ids.every(k=>confirmado(fonte(k)))?'ok':'pendente'}">${ids.filter(k=>confirmado(fonte(k))).length} de ${ids.length} leituras confirmadas</b></div>
   <p class="mkt-nota">Teste cada serviço no painel da Impresilk. Depois, use Reler dados aqui. Horários de Brasília.</p>
   <ul>${grupos.slice(0,3).map(g=>grupo(g,'li')).join('')}</ul>
   ${grupos.slice(3).map(g=>grupo(g,'article')).join('')}</section>`;
 }
 function visao(){
  const ordem=['ga4','perfil','instagram','search','google_ads','meta_ads',...(empresa==='impresilk'?EXTRAS:[])];
  return `${topoResumo()}<div class="mkt-subtitulo"><h2>Canais</h2><span>${nome.toUpperCase()}</span></div>
   <div class="fmkt-visao mkt-canais">${ordem.map(id=>tabFonte(id,true)).join('')}</div>
   <section class="fmkt-proximos"><button type="button" data-fm-resumo>Preparar análise para Aurora</button><div data-fm-resumo-area></div></section>`;
 }
 function banner(){
  const nomes=d.fontes.filter(f=>f.atrasado).map(f=>DEFS[f.id].nome);
  return nomes.length?`<aside class="mkt-antigas"><span><b>Há mais de 48 horas sem atualização</b> · ${nomes.join(', ')}</span><button type="button" data-aba="admin">Ver acessos</button></aside>`:'';
 }
 function desenhar(){
  const scroll=container.querySelector('.fmkt-tabs')?.scrollLeft||0;
  bloco=direto=null;
  container.innerHTML=`<div class="mkt-barra"><div class="mkt-navegacao">
   <button type="button" data-rolar="-1" aria-label="Abas anteriores" hidden>‹</button>
   <nav class="fmkt-tabs" aria-label="Marketing da ${nome}">${tabs.map(([id,n])=>`<button type="button" data-aba="${id}" aria-pressed="${aba===id}"><span>${n}</span></button>`).join('')}</nav>
   <button type="button" data-rolar="1" aria-label="Mais abas" hidden>›</button></div>
   ${['admin','conteudo'].includes(aba)?'':seletor()}</div>
   <div class="fmkt-msg" role="status" aria-live="polite">${esc(aviso)}</div>
   ${aba==='conteudo'?'':banner()}<div class="fmkt-corpo">${aba==='visao'?visao():aba==='admin'?admin():aba==='conteudo'?'<div data-conteudo></div>':aba==='anuncios'?'<div class="fmkt-visao fmkt-dupla">'+tabFonte('google_ads')+tabFonte('meta_ads')+'</div>':tabFonte(aba)}</div>`;
  const nav=container.querySelector('.fmkt-tabs'),b=nav.querySelector('[aria-pressed=true]');
  // Só a barra de canais pode rolar. Mantenha a aba ativa fora da área das setas.
  const setas=container.querySelectorAll('[data-rolar]');
  function indicarRolagem(){
   setas[0].hidden=!(nav.scrollLeft>2);
   setas[1].hidden=!(nav.scrollWidth-nav.clientWidth-nav.scrollLeft>2);
  }
  for(const seta of setas)seta.onclick=()=>nav.scrollBy({left:Number(seta.dataset.rolar)*nav.clientWidth*0.75});
  nav.onscroll=indicarRolagem;
  let posicao=scroll;
  if(b&&b.offsetLeft+b.offsetWidth>scroll+nav.clientWidth-34)posicao=b.offsetLeft+b.offsetWidth-nav.clientWidth+34;
  if(b&&b.offsetLeft<scroll+34)posicao=b.offsetLeft-34;
  if(nav.style)nav.style.scrollBehavior='auto';
  nav.scrollLeft=Math.max(0,posicao);
  if(nav.style)nav.style.scrollBehavior='';
  indicarRolagem();
  if(root.ResizeObserver){
   const observador=new root.ResizeObserver(()=>{
    if(!nav.isConnected){observador.disconnect();return}
    indicarRolagem();
   });
   observador.observe(nav);
  }
  if(aba==='admin'){
   if(empresa!=='impresilk'&&root.LeoMarketingDireto)direto=root.LeoMarketingDireto.montar(container.querySelector('[data-direto]'),{api,empresa,lerRetorno:!integracao,bloqueado:()=>!!editando||salvando||bloqueado()});
   cadastro?.(container.querySelector('[data-cadastro]'));
  }
  if(aba==='conteudo'){
   const alvo=container.querySelector('[data-conteudo]');
   if(!dados())alvo.innerHTML='<p class="mkt-alerta" role="alert">Não foi possível ler o calendário. Use Reler dados para tentar novamente.</p>';
   else bloco=root.LeoMarketingConteudo.montar(alvo,{empresa,dados:dados(),salvar,integracao,
    hoje:new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()),
    semana:dadosSemana(d,empresa,duracao(janela)===7?janela:semana)});
  }
  configurarMetas();
  container.querySelectorAll('[data-aba]').forEach(b=>b.onclick=()=>{if(!liberar())return;aba=b.dataset.aba;registrarAba();aviso='';desenhar();container.querySelector('.fmkt-tabs [aria-pressed=true]')?.focus({preventScroll:true})});
  const seletorPeriodo=container.querySelector('[data-periodo]');
  if(seletorPeriodo)seletorPeriodo.onchange=()=>{
   if(!liberar()){seletorPeriodo.value=janela?.id||'';return}
   janela=ps.find(p=>p.id===seletorPeriodo.value)||janela;aviso='';desenhar();
  };
 container.querySelectorAll('[data-editar]').forEach(b=>b.onclick=()=>{if(!livre()){container.querySelector('.fmkt-msg').textContent='Salve ou cancele o cadastro aberto antes de editar outro.';return}editando=b.dataset.editar;desenhar();container.querySelector('.fmkt-editor input')?.focus()});
 const cancel=container.querySelector('[data-cancelar]');if(cancel)cancel.onclick=()=>{editando=null;aviso='';desenhar()};
 const form=container.querySelector('[data-admin-form]');if(form)form.onsubmit=async e=>{e.preventDefault();if(salvando)return;const draft={fontes:{...d.administracao.fontes}};draft.fontes[editando]=Object.fromEntries(['responsavel','conta','ativo','observacao','situacao'].map(k=>[k,form.querySelector('[name="'+k+'"]').value]));salvando=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);try{const r=await api('POST',{acao:'marketingAdministracao',empresa,administracao:draft});if(r?.ok!==true||!r.administracao?.fontes)throw Error();d.administracao=r.administracao;editando=null;aviso='Cadastro salvo. A situação da coleta continua sendo confirmada pelo servidor.';desenhar()}catch{aviso='Não foi possível salvar. Seus campos foram mantidos; tente novamente.';container.querySelector('.fmkt-msg').textContent=aviso}finally{salvando=false;form.querySelectorAll('button').forEach(b=>b.disabled=false)}};
 const r=container.querySelector('[data-fm-resumo]');if(r)r.onclick=()=>{const target=container.querySelector('[data-fm-resumo-area]');target.innerHTML='<label>Resumo para copiar<textarea readonly rows="10"></textarea></label><p class="mkt-nota">Nenhuma mensagem foi enviada.</p>';target.querySelector('textarea').value=resumo(d,Object.fromEntries(d.fontes.map(f=>[f.id,doPeriodo(f,janela)?.id])),empresa);target.querySelector('textarea').focus()};
 }
 desenhar();return {podeAtualizar:livre,emConexao:()=>!!direto?.ocupado(),estado:()=>({aba,periodo:janela?.id})};
}
root.LeoFortemaisMarketing={montar,valor,resumo,compararPeriodo,calcular,janelas,semaforo,dadosSemana};
})(globalThis);
