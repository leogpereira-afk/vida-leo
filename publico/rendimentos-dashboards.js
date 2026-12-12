/* Dashboards de leitura, modelos extensíveis e visualizações com base rastreável. */
const RendimentosDashboards=(()=>{
 const catalogo=[['panorama','◉','Panorama'],['empresa','▦','Por empresa'],['ritmo','↗','Ritmo mensal'],['anos','◷','Comparar anos'],['empresas','⇄','Comparar empresas'],['composicao','◫','Composição'],['qualidade','✓','Qualidade da base']];
 const {linha,barras,agrupadas,cor,dinheiro,numero,porcento,botao:b,selecionar:select,baixarImagem}=FinanceiroGraficos;
 let ativa=null;
 const tabela=(headers,rows,moedaDesde=Infinity)=>RendimentosUI.tabela(headers,rows.map(row=>row.map((v,i)=>typeof v!=='number'?v:i>=moedaDesde||headers[i]==='R$'||['Histórico anual','Lançamentos','Diferença'].includes(headers[i])?dinheiro(v):headers[i]==='%'?porcento(v):v)));
 const favKey='leo-rendimentos-dash-favoritos-v1';
 function lerFavoritos(){try{const v=JSON.parse(localStorage.getItem(favKey)||'[]');return Array.isArray(v)?v.filter(f=>typeof f.nome==='string'&&f.filtros&&typeof f.filtros==='object').slice(0,15):[]}catch{return[]}}
 function modelo(estado){
  return RendimentosDashboardsModelo.criar(E.rendimentos,E.rendHist,hoje(),{...estado,natureza:'',forma:'',tipo:estado.dbTipo||'',instituicao:estado.dbInstituicao||''});
 }

 function listarRegistros(c,consultar,{pesquisa=false,previsto,vazio='Nenhum lançamento neste recorte.'}={}){
  const campo=el('<label class="ra-field db-busca-registros"><span>Buscar lançamento</span><input type="search" placeholder="Empresa, data, valor ou descrição"></label>');
  const busca=campo.querySelector('input');
  const resultado=el('<div class="db-registros"></div>');
  if(pesquisa)c.appendChild(campo);
  c.appendChild(resultado);
  let pagina=0;
  function atualizar(){
   const itens=consultar(busca.value||'').slice().sort((a,b)=>b.data.localeCompare(a.data));
   const tamanho=20;
   pagina=Math.min(pagina,Math.max(0,Math.ceil(itens.length/tamanho)-1));
   const inicio=pagina*tamanho;
   resultado.replaceChildren();
   if(!itens.length){
    const p=el('<p class="db-vazio" role="status"></p>');
    p.textContent=busca.value?'Nenhum lançamento encontrado para a busca.':vazio;
    resultado.appendChild(p);
    return;
   }
   const lista=el('<ul class="db-lista-registros" aria-label="Lançamentos"></ul>');
   for(const x of itens.slice(inicio,inicio+tamanho)){
    const li=el('<li><div class="db-registro-info"><strong></strong><span></span></div><b class="db-registro-valor"></b><div class="db-registro-acoes"></div></li>');
    const info=li.querySelector('.db-registro-info');
    info.querySelector('strong').textContent=x.empresa||'Sem empresa identificada';
    info.querySelector('span').textContent=[fmtDataAno(x.data),x.tipo,x.instituicao,previsto(x)?'Previsto':''].filter(Boolean).join(' · ');
    if(x.obs){const obs=el('<small></small>');obs.textContent=x.obs;info.appendChild(obs)}
    li.querySelector('.db-registro-valor').textContent=dinheiro(+x.valor);
    const acoes=li.querySelector('.db-registro-acoes');
    acoes.appendChild(b('Abrir ficha',()=>modalRendimento(x)));
    const copia=x.id&&RendimentosModelo.mensal(x)&&RendimentosUI.acaoProximoMes(x);
    if(copia)acoes.appendChild(copia);
    lista.appendChild(li);
   }
   resultado.appendChild(lista);
   if(itens.length>tamanho){
    const nav=el('<nav class="db-paginacao" aria-label="Paginação dos registros"></nav>');
    const anterior=b('Anterior',()=>{pagina--;atualizar()});
    const proxima=b('Próxima',()=>{pagina++;atualizar()});
    anterior.disabled=pagina===0;
    proxima.disabled=inicio+tamanho>=itens.length;
    const posicao=el('<span role="status"></span>');
    posicao.textContent=(inicio+1)+'–'+Math.min(inicio+tamanho,itens.length)+' de '+itens.length;
    nav.append(anterior,posicao,proxima);
    resultado.appendChild(nav);
   }
  }
  busca.oninput=()=>{pagina=0;atualizar()};
  atualizar();
 }
 function botaoEscolherRegistro(g,empresa){
  const filtros=empresa?{...g.contexto,empresas:[empresa]}:g.contexto;
  return b('Copiar para o próximo mês',()=>abrirModal('Copiar para o próximo mês','Escolha um lançamento mensal do período selecionado.',c=>{
   c.classList.add('db-detalhe');
   listarRegistros(c,busca=>g.d.recorte({...filtros,busca}).filter(x=>x.id&&RendimentosModelo.mensal(x)),
    {pesquisa:true,previsto:g.d.previsto,vazio:'Nenhum lançamento mensal com identificação no período selecionado.'});
  }),'ghost db-atalho-copiar');
 }
 function menuExportar(){
  const menu=el('<details class="db-export-painel"><summary>Exportar painel</summary><div></div></details>');
  menu.lastElementChild.append(b('PDF do painel',imprimir),b('Excel',()=>exportar('xlsx')),b('CSV',()=>exportar('csv')));
  return menu;
 }
 function mostrarLeitura(figura){
  const graficos=figura.matches('.db-linhas,.db-agrupadas')?[figura]:figura.querySelectorAll('.db-linhas,.db-agrupadas');
  for(const grafico of graficos){
   const pontos=grafico.querySelectorAll('[data-db-ponto]');
   if(!pontos.length)continue;
   const leitura=el('<p class="db-leitura" aria-hidden="true"></p>');
   const ler=ponto=>{leitura.textContent=ponto.getAttribute('aria-label')};
   ler(pontos[pontos.length-1]);
   const atualizar=e=>{const ponto=e.target.closest('[data-db-ponto]');if(ponto)ler(ponto)};
   grafico.addEventListener('focusin',atualizar);
   grafico.addEventListener('pointerover',atualizar);
   grafico.after(leitura);
  }
 }
 function renderTodos(m,{estado,mudar,legacy}){
  const g=modelo(estado);
  const root=el('<section class="db-todos" aria-label="Todos os gráficos de rendimentos"></section>');
  m.appendChild(root);
  const header=el('<header class="db-todos-cab"><div><h2>Todos os gráficos</h2><p></p></div><div></div></header>');
  const exibicao=el('<details class="db-menu-card"><summary>Exibição</summary><div></div></details>');
  exibicao.lastElementChild.append(b('Expandir todos',()=>mudar({dbExpansao:{}})),b('Recolher todos',()=>mudar({dbExpansao:Object.fromEntries(ativa.specs.map(s=>[s.key,true]))})));
  header.lastElementChild.append(exibicao,menuExportar());
  const indice=el('<nav class="db-indice" aria-label="Índice de gráficos"><label class="ra-field"><span>Ir para</span><select><option value="">Escolha um assunto ou gráfico</option></select></label></nav>');
  const seletor=indice.querySelector('select');
  indice.appendChild(botaoEscolherRegistro(g));
  root.append(header,indice);
  const destinos=new Map(),snapshots=[];
  for(const [id,ic,t]of catalogo){
   const grupo=el('<section class="db-todos-grupo"></section>');
   grupo.dataset.painel=id;
   root.appendChild(grupo);
   render(grupo,{estado:{...estado,dashboard:id,dbVisaoTodos:true,dbPreferencias:estado},mudar:patch=>mudar({...patch,dashboard:'todos'}),legacy,g});
   const titulo=grupo.querySelector('h2');
   titulo.tabIndex=-1;
   titulo.textContent=ic+' '+t;
   destinos.set(id,titulo);
   const opcoes=document.createElement('optgroup');
   opcoes.label=t;
   function opcao(valor,nome){const item=document.createElement('option');item.value=valor;item.textContent=nome;opcoes.appendChild(item)}
   opcao(id,t+' · início');
   grupo.querySelector('.db-acoes').replaceChildren(b('Abrir painel individual',()=>mudar({dashboard:id,dbBiblioteca:false})));
   for(const card of grupo.querySelectorAll('[data-db-modelo]')){
    const nome=card.querySelector('h3');
    nome.tabIndex=-1;
    destinos.set(card.dataset.dbModelo,nome);
    opcao(card.dataset.dbModelo,nome.textContent);
   }
   seletor.appendChild(opcoes);
   if(ativa?.id===id)snapshots.push(ativa);
  }
  seletor.onchange=()=>{
   const alvo=destinos.get(seletor.value);
   if(!alvo)return;
   const cartao=alvo.closest('.db-card');
   if(cartao?.querySelector('.db-card-body').hidden)cartao.querySelector('[aria-expanded]').click();
   alvo.focus({preventScroll:true});
   alvo.scrollIntoView({block:'start'});
   seletor.selectedIndex=0;
  };
  const base=snapshots[0];
  ativa=base?{...base,id:'todos',titulo:'Todos os gráficos',specs:snapshots.flatMap(a=>a.specs),notas:[...new Set(snapshots.flatMap(a=>a.notas))]}:null;
  header.querySelector('p').textContent=(ativa?.specs.length||0)+' gráficos em '+catalogo.length+' painéis';
 }
 function render(m,{estado,mudar,legacy,g}){
  if((!estado.dashboard||estado.dashboard==='todos')&&!estado.dbBiblioteca)return renderTodos(m,{estado,mudar,legacy});
  const M=RendimentosDashboardsModelo,nomes=M.MESES;
  g=g||modelo(estado);
  const id=catalogo.some(x=>x[0]===estado.dashboard)?estado.dashboard:'panorama',titulo=catalogo.find(x=>x[0]===id)[2];
  const root=el('<section class="db-area" aria-label="Dashboards de rendimentos"></section>');root.dataset.compacto=String(estado.dbCompacto!==false);m.appendChild(root);
  if(!estado.dbVisaoTodos){const nav=el('<nav class="db-nav" aria-label="Dashboards"></nav>');for(const [k,ic,nome]of [['todos','▦','Todos os gráficos'],...catalogo]){const bt=b(ic+' '+nome,()=>mudar({dashboard:k,dbBiblioteca:false}));bt.setAttribute('aria-pressed',String(k===id&&!estado.dbBiblioteca));nav.appendChild(bt)}root.appendChild(nav)}
  const contexto=[estado.anos.join(', '),estado.empresas.join(', ')||'Todas as empresas',estado.meses.length?estado.meses.map(i=>nomes[i-1]).join(', '):'Todos os meses',estado.de||estado.ate?[(estado.de||'início'),(estado.ate||'fim')].join(' a '):'',estado.dbTipo,estado.dbInstituicao].filter(Boolean).join(' · ');
  const heading=el('<header class="db-heading"><div><h2></h2><p></p></div><div class="db-acoes"></div></header>');heading.querySelector('h2').textContent=titulo;heading.querySelector('p').textContent=contexto;root.appendChild(heading);
  const specs=[],notas=[],notaBox=el('<details class="db-metodo"><summary>Critérios e cobertura deste painel</summary><div><p>Valores são rendimentos registrados, conforme o cadastro. Não representam automaticamente faturamento ou lucro da empresa. Sem informação é diferente de zero. Presença de registros não comprova fechamento. Valores futuros ficam separados.</p></div></details>');ativa={titulo,contexto,g,specs,notas,consulta:new Date().toLocaleString('pt-BR'),id};
  const notice=(texto,alerta=false)=>{notas.push(texto);const n=el('<p '+(alerta?'role="alert"':'')+' class="db-note">'+esc(texto)+'</p>');(alerta?root:notaBox.lastElementChild).appendChild(n)};
  const tools=el('<div class="db-tools"></div>'),opcoes=el('<details class="db-config"><summary>Opções do painel</summary><div class="db-tools"></div></details>'),extras=opcoes.lastElementChild;
  const filtroExtra=el('<details class="db-filtros"><summary>Natureza e instituição</summary><div></div></details>');filtroExtra.open=!!(estado.dbTipo||estado.dbInstituicao);filtroExtra.lastElementChild.append(select('Tipo de rendimento',estado.dbTipo||'',[['','Todos os tipos'],...g.tipos.map(t=>[t,t])],v=>mudar({dbTipo:v})),select('Instituição',estado.dbInstituicao||'',[['','Todas as instituições'],...g.instituicoes.map(t=>[t,t])],v=>mudar({dbInstituicao:v})));extras.appendChild(filtroExtra);
  const favs=lerFavoritos(),fav=select('Favoritos','',[['','Escolha uma visão salva'],...favs.map((f,i)=>[String(i),f.nome])],v=>{if(v!==''&&favs[+v])mudar({...favs[+v].filtros,dbBiblioteca:false})});extras.appendChild(fav);
  extras.appendChild(b('Salvar visão',()=>abrirModal('Salvar visão','Guarda somente os filtros e o dashboard neste navegador.',(c,fechar)=>{const form=el('<form class="db-fav-form"><label class="ra-field"><span>Nome da visão</span><input required maxlength="60" placeholder="Minha comparação"></label><p role="alert"></p></form>');form.appendChild(b('Salvar',()=>form.requestSubmit()));form.lastElementChild.type='submit';form.lastElementChild.onclick=null;form.onsubmit=e=>{e.preventDefault();const nome=form.querySelector('input').value.trim();if(!nome)return;const keys=['anos','empresas','meses','de','ate','dashboard','dbTipo','dbInstituicao','dbEmpresa','dbAno','dbMes','dbModo','dbJanela','dbBase','dbMedia','dbCompA','dbCompB','dbComposicao','dbPercentual','dbVisaoMatriz','dbTodasLinhas'];const filtros=Object.fromEntries(keys.filter(k=>estado[k]!==undefined).map(k=>[k,structuredClone(estado[k])]));try{localStorage.setItem(favKey,JSON.stringify([{nome,filtros},...favs.filter(f=>f.nome!==nome)].slice(0,15)));fechar();mudar({})}catch{form.querySelector('[role=alert]').textContent='Não foi possível salvar neste navegador.'}};c.appendChild(form)})));
  if(favs.length)extras.appendChild(b('Gerenciar visões',()=>abrirModal('Visões salvas','Remover uma visão não altera dados financeiros.',(c,fechar)=>{favs.forEach((f,i)=>{const row=el('<div class="db-fav-linha"><span></span></div>');row.firstElementChild.textContent=f.nome;row.appendChild(b('Remover',()=>{try{localStorage.setItem(favKey,JSON.stringify(favs.filter((_,j)=>i!==j)));fechar();mudar({})}catch{row.firstElementChild.textContent='Não foi possível remover a visão.'}}));c.appendChild(row)})})));
  extras.appendChild(b(estado.dbBiblioteca?'Voltar aos dashboards':'Explorar modelos anteriores',()=>mudar({dbBiblioteca:!estado.dbBiblioteca})));(estado.dbCompacto!==false?heading.firstElementChild:root).appendChild(tools);
  const foco=id==='empresa'?(g.empresas.includes(estado.dbEmpresa)?estado.dbEmpresa:g.empresas[0]):null;
  if(!estado.dbVisaoTodos)heading.querySelector('.db-acoes').append(botaoEscolherRegistro(g,foco),menuExportar(),opcoes);
  extras.appendChild(b(estado.dbCompacto===false?'Usar modo compacto':'Exibir informações detalhadas',()=>mudar({dbCompacto:estado.dbCompacto===false})));
  if(estado.dbBiblioteca){root.appendChild(el('<p class="db-note">Biblioteca anterior preservada. Os sete dashboards ficam nos chips acima.</p>'));legacy(root);return}
  const origem=el('<p class="db-origem">Fonte: registros e histórico de Rendimentos · leitura local em '+esc(ativa.consulta)+'. O estado da sincronização aparece na navegação da Central.</p>');
  if(g.natureza)notice('Filtro de tipo ou instituição aplicado somente aos lançamentos classificados. Históricos anuais sem essa classificação ficam fora desta visão.');

  function drill(p={}){
   if(p.semEmpresa){abrirModal('Base sem empresa identificada','Consulte Histórico para conferir a origem do valor não atribuído.',c=>c.appendChild(el('<p>Este total não pode ser atribuído automaticamente a uma empresa ou mês.</p>')));return}
   const scope={...p,empresa:p.empresa||p.nomeEmpresa},rows=g.registrosDo(scope);let list=rows;if(p.escopos){list=[...new Map(p.escopos.flatMap(s=>g.registrosDo({...s,empresa:scope.empresa})).map(x=>[x.id,x])).values()]}
   if(p.acumulado&&p.ano){list=g.d.recorte({anos:[p.ano],empresas:scope.empresa?[scope.empresa]:g.contexto.empresas,meses:p.diario?[p.mes]:Array.from({length:p.mes},(_,i)=>i+1).filter(m=>!g.meses.length||g.meses.includes(m)),de:p.diario?String(p.ano)+'-'+String(p.mes).padStart(2,'0')+'-01':(p.filtroOrigem?.de??g.contexto.de),ate:p.diario?p.iso:(p.filtroOrigem?.ate??g.contexto.ate)}).filter(x=>!g.d.previsto(x))}
   if(p.tipo)list=list.filter(x=>(x[p.campo||'tipo']||'Não classificado')===p.tipo);
   const subtitulo=[scope.empresa,p.iso||p.ano,estado.dbTipo,estado.dbInstituicao].filter(Boolean).join(' · ')||contexto;
   abrirModal('Registros do gráfico',esc(subtitulo),c=>{
    c.classList.add('db-detalhe');
    const nota=el('<p class="db-note"></p>');
    const valor=p.valor===null?'Sem valor conhecido':p.valor===undefined?'':p.unidade&&p.unidade!=='R$'?numero(p.valor)+' '+p.unidade:dinheiro(p.valor);
    nota.textContent=[list.length===1?'1 registro de origem':list.length+' registros de origem',valor&&'Valor do ponto · '+valor].filter(Boolean).join(' | ');
    c.appendChild(nota);
    listarRegistros(c,()=>list,{previsto:g.d.previsto,vazio:'Sem lançamentos individuais neste recorte. O valor pode vir do histórico anual.'});
   });

  }
  const kpis=rows=>{const box=el('<div class="db-kpis"></div>');rows.forEach(([label,v,nota,fn])=>{const n=b('',fn||(()=>{}),'ghost db-kpi');n.innerHTML='<span>'+esc(label)+'</span><strong>'+esc(v)+'</strong><small>'+esc(nota||'')+'</small>';if(!fn)n.disabled=true;box.appendChild(n)});root.appendChild(box)};
  const preferencias=estado.dbPreferencias||estado;
  const grade=el('<div class="db-grid"></div>');
  const chart=(key,t,descricao,draw,headers,rows,{opcional=false,larga=false,moedaDesde=Infinity}={})=>{
   const spec={key,t,descricao,draw,headers,rows,moedaDesde};
   specs.push(spec);
   const section=el('<section class="db-card"><header><div><h3></h3><p></p></div><div class="db-card-acoes"></div></header><div class="db-card-body"></div></section>');
   section.dataset.dbModelo=key;
   if(larga)section.classList.add('db-larga');
   section.querySelector('h3').textContent=t;
   section.querySelector('p').textContent=descricao;
   section.querySelector('header').title=descricao;
   const body=section.lastElementChild,acoes=section.querySelector('.db-card-acoes');
   body.id='db-painel-'+key;
   let viz,tab,usarTabela=(preferencias.dbTabelas||[]).includes(key);
   function exibir(){
    if(usarTabela&&!tab){tab=tabela(headers,rows,moedaDesde);tab.classList.add('db-dados');body.appendChild(tab)}
    if(!usarTabela&&!viz){viz=el('<div class="db-figura"></div>');const figura=draw();viz.appendChild(figura);mostrarLeitura(figura);body.prepend(viz)}
    if(viz)viz.hidden=usarTabela;
    if(tab)tab.hidden=!usarTabela;
   }
   function expandir(aberto){
    body.hidden=!aberto;
    expand.textContent=aberto?'Recolher':'Expandir';
    expand.setAttribute('aria-expanded',String(aberto));
    if(aberto)exibir();
   }
   const expand=b('',()=>{
    preferencias.dbExpansao={...(preferencias.dbExpansao||{}),[key]:!body.hidden};
    expandir(body.hidden);
   });
   expand.setAttribute('aria-controls',body.id);
   const tableBt=b('Tabela',()=>{
    usarTabela=body.hidden||!usarTabela;
    preferencias.dbExpansao={...(preferencias.dbExpansao||{}),[key]:false};
    preferencias.dbTabelas=(preferencias.dbTabelas||[]).filter(k=>k!==key);
    if(usarTabela)preferencias.dbTabelas.push(key);
    tableBt.setAttribute('aria-pressed',String(usarTabela));
    expandir(true);
   });
   tableBt.setAttribute('aria-pressed',String(usarTabela));
   tableBt.setAttribute('aria-controls',body.id);
   const menu=el('<details class="db-menu-card"><summary>Opções</summary><div></div></details>');
   const sobre=b('Sobre este gráfico',()=>abrirModal(esc(t),esc(descricao),c=>c.appendChild(el('<p>'+esc(contexto)+'. Fonte: registros e histórico de Rendimentos.</p>'))));
   const ampliar=b('Ampliar',()=>abrirModal(esc(t),esc(descricao),c=>{
    c.classList.add('db-ampliado');
    const figura=draw();
    c.appendChild(figura);
    mostrarLeitura(figura);
    c.appendChild(tabela(headers,rows,moedaDesde));
   }));
   const exports=el('<details class="db-export"><summary>Imagem</summary><div></div></details>');
   for(const tipo of ['svg','png'])exports.lastElementChild.appendChild(b(tipo.toUpperCase(),()=>{
    const svg=(viz||draw()).querySelector('svg');
    if(!svg){exports.lastElementChild.textContent='Este modelo usa tabela. Exporte os dados ou o PDF do painel.';return}
    baixarImagem(svg,t,tipo);
   }));
   menu.lastElementChild.append(sobre,ampliar,exports);
   acoes.append(expand,tableBt,menu);
   expandir(!(preferencias.dbExpansao?.[key]??(estado.dbVisaoTodos?false:opcional)));
   grade.appendChild(section);
   return section;
  };
  const seriesAnos=(emp,modo='recorte')=>g.anos.map(y=>({nome:String(y),pontos:g.serieMensal(y,emp,modo).map(p=>({...p,empresa:emp.length===1?emp[0]:undefined}))}));
  const tabelaSeries=series=>series.flatMap(s=>s.pontos.map(p=>[s.nome,p.iso||p.rotulo||String(p.ano),p.valor===null?'Sem informação':p.valor,p.valor===null?'Sem informação':p.incompleto?'Acumulado conhecido com lacunas':p.parcial?'Período parcial':'Registro disponível']));
  const linhas=(key,t,sub,ss,unidade='R$',opts={})=>chart(key,t,sub,()=>linha(ss,drill,unidade,t),['Série','Período',unidade,'Cobertura'],tabelaSeries(ss),opts);
  const bar=(key,t,sub,rr,unidade='R$',opts={})=>chart(key,t,sub,()=>barras(rr,drill,unidade,t),['Categoria',unidade],rr.map(r=>[r.rotulo||r.nome,r.valor===null?'Sem informação':r.valor]),opts);
  const heat=(key,t,sub,labels,rr,opts={})=>{
   const rows=rr.map(r=>[r.nome,...r.pontos.map(p=>p.valor===null?'Sem informação':p.valor)]);
   chart(key,t,sub,()=>{const max=Math.max(1,...rr.flatMap(r=>r.pontos.map(p=>Math.abs(p.valor||0)))),node=tabela(['Empresa / período',...labels],rr.map(r=>[r.nome,...r.pontos.map(p=>{if(p.valor===null)return '—';const bt=b(dinheiro(p.valor),()=>drill(p),'ghost db-heat-cell');bt.style.background='color-mix(in srgb, '+(p.valor<0?'#b45309':'var(--leo-accent)')+' '+(6+Math.abs(p.valor)/max*22)+'%, var(--card))';bt.title=r.nome+' · '+(p.rotulo||p.ano)+': '+dinheiro(p.valor);return bt})]));node.classList.add('db-heat');return node},['Empresa / período',...labels],rows,{...opts,moedaDesde:1});
  };
  const refAno=g.anos.at(-1)||+hoje().slice(0,4),modo=estado.dbModo||(g.anos.includes(+hoje().slice(0,4))?'equivalente':'recorte');
  const escolheModo=()=>{const l=select('Base de comparação',modo,[['equivalente','Mesmo corte anual até '+fmtDataAno(hoje()).slice(0,5)],['completo','Ano inteiro, parciais identificados'],['recorte','Recorte dos filtros globais']],v=>mudar({dbModo:v}));tools.appendChild(l);if(modo!=='recorte')notice('Comparação usa '+(modo==='equivalente'?'o mesmo mês e dia em cada ano. Intervalos de datas globais são substituídos por esse corte.':'o ano inteiro. Anos atuais e registros não fechados continuam identificados como parciais.')+' Empresas, meses e classificação selecionados continuam valendo.');return modo};
  const baseContexto='Valores registrados em reais, nominais. A presença de registros não comprova fechamento.';
  if(id==='panorama'){
   const comp=g.comparar(refAno,refAno-1,g.empresas,'equivalente'),rank=g.ranking();
   kpis([['Total registrado',dinheiro(g.analise.total),'No recorte selecionado',()=>drill()],['Média mensal datada',dinheiro(g.analise.media),g.analise.nMeses+' mês(es) com registros'],['Diferença no mesmo corte',dinheiro(comp.valor),refAno+' menos '+(refAno-1)+' · descritiva'],['Maior fonte',rank[0]?.nome||'Sem informação',rank[0]?dinheiro(rank[0].valor):'',()=>rank[0]&&drill({...rank[0],empresa:rank[0].nome})]]);
   tools.appendChild(select('Janela da evolução',estado.dbJanela||'recorte',[['recorte','Recorte selecionado'],['12','Últimos 12 meses de calendário'],['24','Últimos 24 meses de calendário']],v=>mudar({dbJanela:v})));
   const pontos=g.cronologia(g.empresas,estado.dbJanela||'recorte');linhas('panorama-evolucao','Evolução dos recebimentos',estado.dbJanela&&estado.dbJanela!=='recorte'?'Janela de calendário até o mês atual, prevalece sobre anos e meses globais.':'Meses dos anos selecionados. Lacunas interrompem a linha.',[{nome:'Registrado',pontos:pontos.map(p=>({...p,rotulo:p.iso}))}]);
   bar('panorama-fontes','Maiores fontes','Empresas do recorte, com ajustes preservados.',rank.map(p=>({...p,empresa:p.nome})));
   bar('panorama-anos','Totais anuais','Anos parciais e históricos não são projetados para os meses.',g.anual().map(p=>({...p,rotulo:p.ano+' · '+(p.fonte==='Histórico anual'?'histórico anual':p.parcial?'parcial':'registros')})),'R$',{opcional:true,larga:true});
   notice('No mesmo corte de '+refAno+' e '+(refAno-1)+', a diferença registrada é '+dinheiro(comp.valor)+'. '+comp.nota);
  }
  if(id==='empresa'){
   const empresa=g.empresas.includes(estado.dbEmpresa)?estado.dbEmpresa:g.empresas[0];tools.appendChild(select('Empresa em foco',empresa||'',g.empresas.map(e=>[e,e]),v=>mudar({dbEmpresa:v})),select('Média móvel',estado.dbMedia||'0',[['0','Sem média móvel'],['3','3 meses consecutivos'],['6','6 meses consecutivos']],v=>mudar({dbMedia:v})));
   if(!empresa){notice('Nenhuma empresa cadastrada neste recorte.',true);return}
   const annual=g.anual([empresa]),pontos=g.cronologia([empresa]),conhecidos=pontos.filter(p=>p.valor!==null),itens=g.registrosDo({empresa}),ultimo=itens.filter(RendimentosModelo.mensal).map(x=>x.data).sort().at(-1),c=g.comparar(refAno,refAno-1,[empresa]);
   kpis([['Empresa em foco',empresa,'A seleção vale somente para este painel'],['Total da empresa',dinheiro(M.soma(annual.map(p=>p.valor))),'Anos e meses selecionados',()=>drill({empresa})],['Último recebimento',ultimo?fmtDataAno(ultimo):'Sem data mensal',conhecidos.length+' mês(es) com registros'],['Diferença no mesmo corte',dinheiro(c.valor),refAno+' x '+(refAno-1)+' · descritiva']]);
   const ss=[{nome:empresa,pontos:pontos.map(p=>({...p,empresa,rotulo:p.iso}))}];if(+estado.dbMedia)ss.push({nome:'Média móvel '+estado.dbMedia+' meses',pontos:g.mediaMovel(ss[0].pontos,+estado.dbMedia)});
   linhas('empresa-trajetoria','Trajetória mensal',empresa+' · calendário contínuo. A média exige meses consecutivos conhecidos.',ss);
   bar('empresa-anos','Rendimentos anuais',empresa+' · fonte e cobertura disponíveis em Qualidade da base.',annual.map(p=>({...p,empresa,rotulo:String(p.ano)})));
   linhas('empresa-anos-mensais','O mesmo mês em cada ano',empresa+' · janeiro a dezembro, anos selecionados.',seriesAnos([empresa]),'R$',{opcional:true});
   linhas('empresa-acumulado','Acumulado por ano','Soma dos valores conhecidos; lacunas indicam cobertura incompleta.',seriesAnos([empresa]).map(s=>({...s,pontos:g.acumulada(s.pontos).map(p=>({...p,acumulado:true}))})),'R$',{opcional:true,larga:true});
  }
  if(id==='ritmo'){
   const ano=g.anos.includes(+estado.dbAno)?+estado.dbAno:refAno,pontos=g.serieMensal(ano),mes=+estado.dbMes||(ano===+hoje().slice(0,4)?+hoje().slice(5,7):12);
   tools.appendChild(select('Ano do ritmo',ano,g.anos.map(y=>[y,y]),v=>mudar({dbAno:+v})),select('Mês do detalhe diário',mes,nomes.map((n,i)=>[i+1,n]),v=>mudar({dbMes:+v})),select('Variação mensal',estado.dbVariacao||'reais',[['reais','Diferença em reais'],['percentual','Variação percentual']],v=>mudar({dbVariacao:v})));
   const conhecidos=pontos.filter(p=>p.valor!==null),atual=pontos[mes-1],anterior=pontos[mes-2],variacoes=g.variacoes(pontos),doze=g.cronologia(g.empresas,'12');
   kpis([['Total do ano no recorte',dinheiro(g.celula(ano).valor),'Sem incluir previsões',()=>drill({ano})],['Mês do detalhe',dinheiro(atual.valor),nomes[mes-1]+'/'+ano,()=>drill(atual)],['Variação mensal',dinheiro(M.diferenca(atual.valor,anterior?.valor??null).valor),'Mesmo ano · diferença descritiva'],['Últimos 12 meses',dinheiro(M.soma(doze.map(p=>p.valor))),doze.filter(p=>p.valor!==null).length+'/12 meses com registros']]);
   bar('ritmo-mensal','Mês a mês de '+ano,'Meses futuros e sem informação não viram zero.',pontos.map(p=>({...p,rotulo:p.rotulo+(p.parcial?' · parcial':'')})));
   const percent=estado.dbVariacao==='percentual';bar('ritmo-variacao','Mudança frente ao mês anterior','Referência zero, negativa ou ausente não gera variação percentual.',variacoes.map(p=>({...p,valor:percent?p.percentual:p.valor})),percent?'%':'R$');
   linhas('ritmo-acumulado','Acumulado no ano',conhecidos.length+' mês(es) com registros. Acumulado conhecido não comprova ano fechado.',[{nome:String(ano),pontos:g.acumulada(pontos).map(p=>({...p,acumulado:true}))}],'R$',{opcional:true});
   const limite=ano===+hoje().slice(0,4)&&mes===+hoje().slice(5,7)?+hoje().slice(8,10):new Date(Date.UTC(ano,mes,0)).getUTCDate(),prev=new Date(Date.UTC(ano,mes-2,1)),py=prev.getUTCFullYear(),pm=prev.getUTCMonth()+1;
   const diarios=[{nome:nomes[mes-1]+'/'+ano,pontos:g.diarios(ano,mes,g.empresas,limite)},{nome:nomes[pm-1]+'/'+py,pontos:g.diarios(py,pm,g.empresas,limite)},{nome:nomes[mes-1]+'/'+(ano-1),pontos:g.diarios(ano-1,mes,g.empresas,limite)}];
   linhas('ritmo-diario','Acumulado diário no mesmo corte','Até o dia '+limite+', limitado ao calendário de cada mês. Dias sem lançamento não comprovam ausência de movimento. São recebimentos registrados, não produtividade.',diarios,'R$',{opcional:true});
   linhas('ritmo-12','Últimos 12 meses de calendário','Janela própria: '+doze[0].iso+' a '+doze.at(-1).iso+'. Anos e meses globais não alteram esta janela.',[{nome:'Registrado',pontos:doze.map(p=>({...p,rotulo:p.iso}))}],'R$',{opcional:true,larga:true});
  }
  if(id==='anos'){
   escolheModo();const ss=seriesAnos(g.empresas,modo),anoA=g.anos.at(-1),anoB=g.anos.at(-2),co=anoB?g.comparar(anoA,anoB,g.empresas,modo):null;
   kpis([['Anos selecionados',String(g.anos.length),'Todos disponíveis nos filtros'],['Total nas bases anuais',dinheiro(M.soma(g.anual(g.empresas,modo).map(c=>c.valor))),'Mesmo recorte em cada ano'],['Diferença entre os dois últimos',dinheiro(co?.valor??null),co?anoA+' menos '+anoB:'Selecione pelo menos dois anos'],['Variação descritiva',porcento(co?.percentual??null),'Base positiva; não comprova fechamento']]);
   const show=estado.dbTodasLinhas?ss:ss.slice(-5);tools.appendChild(b(estado.dbTodasLinhas?'Exibir cinco anos por vez':'Mostrar todas as linhas',()=>mudar({dbTodasLinhas:!estado.dbTodasLinhas})));if(ss.length>show.length)notice('O gráfico sobrepõe os cinco anos mais recentes selecionados. As tabelas e totais continuam incluindo todos; use Mostrar todas as linhas para ampliar.');
   linhas('anos-meses','Janeiro a dezembro em cada ano',baseContexto,show);
   linhas('anos-acumulados','Acumulados anuais no mesmo corte','A linha termina onde termina a informação; lacunas não são preenchidas.',show.map(s=>({...s,pontos:g.acumulada(s.pontos).map(p=>({...p,acumulado:true}))})));
   const mes=+estado.dbMes||+hoje().slice(5,7);tools.appendChild(select('Mês comparado',mes,nomes.map((n,i)=>[i+1,n]),v=>mudar({dbMes:+v})));
   bar('anos-mes','O mesmo mês em todos os anos',nomes[mes-1]+' · fontes sem detalhe mensal não entram.',g.anos.map(y=>({...g.celula(y,g.empresas,[mes],modo),ano:y,mes,rotulo:String(y)})),'R$',{opcional:true});
   bar('anos-totais','Totais anuais e cobertura','Históricos anuais são usados somente quando a granularidade e o corte permitem.',g.anual(g.empresas,modo).map(p=>({...p,rotulo:p.ano+' · '+(p.fonte==='Histórico anual'?'histórico':p.parcial?'parcial':'registros')})),'R$',{opcional:true});
   heat('anos-mapa','Mapa de calor dos meses','— significa sem informação; zero informado continua visível.',nomes,ss.map(s=>({nome:s.nome,pontos:s.pontos})),{opcional:true,larga:true});
  }
  if(id==='empresas'){
   escolheModo();const anos=g.anos,visiveis=estado.dbTodasEmpresas?g.empresas:g.empresas.slice(0,6);tools.appendChild(b(estado.dbTodasEmpresas?'Até seis empresas por gráfico':'Mostrar todas as empresas',()=>mudar({dbTodasEmpresas:!estado.dbTodasEmpresas})));
   if(visiveis.length<g.empresas.length)notice('Os gráficos mostram as seis primeiras empresas selecionadas para preservar a leitura. A matriz inclui todas; a seleção de empresas pode ser ajustada no filtro global.');
   const series=visiveis.map(empresa=>({nome:empresa,pontos:g.anual([empresa],modo).map(p=>({...p,empresa}))}));
   kpis([['Empresas no recorte',String(g.empresas.length),'Cadastro existente'],['Anos comparados',String(anos.length),'Base nominal'],['Escala principal','Reais','Mesma escala para valores absolutos'],['Comparação relativa','Base 100','Período inicial comum e explícito']]);
   chart('empresas-agrupadas','Empresas em cada ano','Valores absolutos, com a mesma escala. '+baseContexto,()=>agrupadas(series,drill,'Empresas em cada ano'),['Empresa','Ano','R$','Fonte'],series.flatMap(s=>s.pontos.map(p=>[s.nome,p.ano,p.valor===null?'Sem informação':p.valor,p.fonte])));
   const cells=g.empresas.map(nome=>({nome,pontos:g.anual([nome],modo).map(p=>({...p,empresa:nome}))}));heat('empresas-matriz','Empresa por empresa, ano a ano','Todos os anos e empresas do recorte, inclusive os que não têm base em um dos anos.',anos.map(String),cells);
   const fonteSeries=visiveis.map(nome=>({nome,pontos:g.cronologia([nome]).map(p=>({...p,empresa:nome,rotulo:p.iso}))})),values=fonteSeries.flatMap(s=>s.pontos.map(p=>p.valor).filter(v=>v!==null)),escala=[Math.min(0,...values),Math.max(0,...values)];
   chart('empresas-pequenos','Trajetórias lado a lado','Escala comum para comparar valores absolutos. Meses do recorte global.',()=>{const box=el('<div class="db-pequenos"></div>');for(const s of fonteSeries){const item=el('<article><h4></h4></article>');item.querySelector('h4').textContent=s.nome;item.appendChild(linha([s],drill,'R$',s.nome,escala));box.appendChild(item)}return box},['Empresa','Mês','R$','Cobertura'],tabelaSeries(fonteSeries),{opcional:true,larga:true});
   const norm=g.normalizada(estado.dbBase,modo);tools.appendChild(select('Ano base 100',estado.dbBase||'',[['','Primeiro ano comum positivo'],...anos.map(y=>[y,y])],v=>mudar({dbBase:v})));
   if(norm.base)notice('Base 100 em '+norm.base+': cada empresa parte do seu valor positivo nesse mesmo ano. '+(norm.excluidas.length?'Sem base positiva: '+norm.excluidas.join(', ')+'.':'Todas as empresas têm base positiva.'));
   linhas('empresas-base100','Evolução relativa, base 100',norm.base?'Ano inicial '+norm.base+'. Não é rentabilidade sobre capital.':'Sem ano inicial comum positivo. Escolha um ano para conferir quais empresas têm base.',norm.series.map(s=>({...s,pontos:s.pontos.map(p=>({...p,empresa:s.nome}))})),'índice',{opcional:true,larga:true});
   const yA=+estado.dbCompA||refAno,yB=+estado.dbCompB||(g.anos.at(-2)||refAno-1),disponiveis=[...new Set([...g.d.anos,yA,yB])].sort((a,b)=>a-b);tools.appendChild(select('Ano atual da contribuição',yA,disponiveis.map(y=>[y,y]),v=>mudar({dbCompA:+v})),select('Ano de referência',yB,disponiveis.map(y=>[y,y]),v=>mudar({dbCompB:+v})));
   const contrib=g.contribuicao(yA,yB,modo),cr=contrib.rows.map(p=>({...p,rotulo:p.nome,empresa:p.nome,anos:[yA,yB]}));if(contrib.residual)cr.push({nome:'Diferença sem base por empresa',rotulo:'Sem base comparável por empresa',valor:contrib.residual,semEmpresa:true,cor:'#687087'});
   bar('empresas-contribuicao','Quem explica a diferença entre períodos',yA+' menos '+yB+': '+dinheiro(contrib.valor)+'. A parte sem base comparável é exibida separadamente, sem atribuição fictícia.',cr,'R$',{opcional:true,larga:true});
   if(contrib.semBase.length)notice('Sem base em um dos períodos: '+contrib.semBase.map(p=>p.nome).join(', ')+'. A parcela não atribuível permanece identificada na diferença.');
  }
  if(id==='composicao'){
   const c=g.concentracao();kpis([['Total líquido',dinheiro(c.liquido),'Entradas positivas e ajustes'],['Maior fonte',porcento(c.top1),'Sobre saldos positivos por fonte'],['Três maiores fontes',porcento(c.top3),'Sobre saldos positivos por fonte'],['Saldos negativos',dinheiro(c.ajustes),'Saldos por fonte, já consolidados']]);
   tools.appendChild(select('Composição por',estado.dbComposicao||'ano',[['ano','Ano'],['mes','Mês']],v=>mudar({dbComposicao:v})),select('Escala da composição',estado.dbPercentual?'percentual':'reais',[['reais','Valores em reais'],['percentual','Participação em 100%']],v=>mudar({dbPercentual:v==='percentual'})));
   const ps=g.composicao(estado.dbComposicao||'ano');
   chart('composicao-tempo','Participação das empresas ao longo do tempo','Base: empresas selecionadas. Parcelas negativas não são transformadas em participações positivas.',()=>{const box=el('<div class="db-composicao"></div>');for(const p of ps){const row=el('<div class="db-composicao-linha"><strong></strong><div></div><span></span></div>');row.firstElementChild.textContent=p.rotulo;row.lastElementChild.textContent=dinheiro(p.total);const base=p.partes.filter(x=>x.valor>0).reduce((s,x)=>s+x.valor,0);if(estado.dbPercentual&&!p.percentualValido){row.children[1].textContent='Composição de 100% indisponível: há ajustes negativos ou base não positiva.'}else{for(const parte of p.partes.filter(x=>x.valor>0)){const bt=b('',()=>drill({...p,empresa:parte.nome,valor:parte.valor}),'ghost db-parte');bt.style.flexBasis=(base?parte.valor/base*100:0)+'%';bt.style.background=cor(parte.nome);bt.textContent=parte.nome;bt.title=parte.nome+': '+dinheiro(parte.valor)+(base?' · '+porcento(parte.valor/base*100):'');row.children[1].appendChild(bt)}if(!base)row.children[1].textContent='Sem base positiva';const ajustes=p.partes.filter(x=>x.valor<0);if(ajustes.length)row.appendChild(el('<small>Saldos negativos: '+esc(ajustes.map(x=>x.nome+' '+dinheiro(x.valor)).join('; '))+'</small>'))}box.appendChild(row)}return box},['Período','Empresa','R$','Base percentual'],ps.flatMap(p=>p.partes.map(x=>[p.rotulo,x.nome,x.valor,p.percentualValido?'Positiva sem ajustes':'Não aplicável'])),{larga:true});
   bar('composicao-ranking','Fontes e total líquido','Participação deve ser lida junto com a base positiva e os ajustes.',c.rank.map(p=>({...p,empresa:p.nome})));
   const pos=c.rank.filter(x=>x.valor>0);let acumulado=0;bar('composicao-concentracao','Participação acumulada das maiores fontes','Denominador: '+dinheiro(c.base)+' de saldos positivos por fonte das empresas selecionadas.',pos.map(p=>{acumulado+=p.valor;return{...p,empresa:p.nome,valor:c.base?acumulado/c.base*100:null}}),'%',{opcional:true});
   for(const campo of ['tipo','instituicao'])bar('composicao-'+campo,'Distribuição por '+(campo==='tipo'?'tipo de rendimento':'instituição'),'Somente lançamentos classificados. Históricos anuais sem classificação não entram.',g.grupos(campo).map(p=>({...p,campo,tipo:p.nome})),'R$',{opcional:true});
   notice('Concentração calculada sobre '+dinheiro(c.base)+' de saldos positivos por fonte. Total líquido '+dinheiro(c.liquido)+'. Recebimentos não comprovam faturamento, lucro ou eficiência da empresa.');
  }
  if(id==='qualidade'){
   const rows=g.cobertura(),hist=rows.filter(x=>x.fonte==='Histórico anual'),invalidos=g.d.invalidos,semEmpresa=g.d.validos.filter(x=>!x.empresa),ano=g.anos.includes(+estado.dbAno)?+estado.dbAno:refAno;
   tools.appendChild(select('Ano da cobertura mensal',ano,g.anos.map(y=>[y,y]),v=>mudar({dbAno:+v})));
   kpis([['Base histórica anual',String(hist.length),'Empresa/ano sem detalhe mensal'],['Datas ou valores inválidos',String(invalidos.length),'Auditoria da base de origem'],['Sem empresa identificada',String(semEmpresa.length),'Não consolidar nomes automaticamente'],['Fechamento confirmado','Não disponível','Lançamentos não comprovam completude']]);
   heat('qualidade-meses','Cobertura mensal de '+ano,'— sem informação · R$ 0,00 somente quando informado. Intensidade representa o valor, não o fechamento.',nomes,rows.filter(r=>r.ano===ano).map(r=>({nome:r.nome,pontos:r.pontos.map(p=>({...p,empresa:r.nome}))})),{larga:true});
   const fontes=rows.map(r=>[r.nome,r.ano,r.valor===null?'Sem informação':r.valor,r.fonte,r.cobertura,r.parcial?'Parcial / em andamento':'Fechamento não informado']);
   chart('qualidade-fontes','Fonte e cobertura por empresa e ano','Sem indicação oficial de fechamento, o sistema informa apenas a cobertura registrada.',()=>tabela(['Empresa','Ano','R$','Fonte','Cobertura','Condição'],fontes),['Empresa','Ano','R$','Fonte','Cobertura','Condição'],fontes,{larga:true});
   const conciliacao=g.analise.conciliacao.map(c=>[c.ano,c.base,c.atual,c.diferenca]);chart('qualidade-conciliacao','Conciliação do histórico e dos lançamentos','A planilha registra a data de importação. Os lançamentos posteriores explicam diferenças nos totais anuais.',()=>tabela(['Ano','Histórico anual','Lançamentos','Diferença'],conciliacao.map(r=>[r[0],...r.slice(1).map(dinheiro)])),['Ano','Histórico anual','Lançamentos','Diferença'],conciliacao,{opcional:true,larga:true});
   const erros=invalidos.map(x=>[x.empresa||'Sem empresa identificada',x.data||'Sem data',String(x.valor??''),!M.valor(x.valor)&&x.valor!==0?'Conferir data e valor':'Conferir data/valor na ficha']);chart('qualidade-invalidos','Registros a conferir','Valores inválidos ficam fora dos cálculos. Esta auditoria não altera nenhum lançamento.',()=>tabela(['Empresa','Data informada','Valor informado','Pendência'],erros),['Empresa','Data informada','Valor informado','Pendência'],erros,{opcional:true,larga:true});
   notice('Esta área distingue lacunas de cadastro de resultados financeiros. Não inferir ausência de recebimento, desempenho ou situação da empresa a partir de um mês sem dados.');
  }
  notaBox.lastElementChild.prepend(origem);root.append(grade,notaBox);
  if(!specs.length)notice('Sem visualizações disponíveis para este recorte.');
 }
 function exportData(){if(!ativa)return[];const a=ativa,rows=[['Dashboards de Rendimentos',a.titulo],['Recorte',a.contexto],['Fonte','Registros e histórico de Rendimentos'],['Consulta',a.consulta],['Interpretação','Valores nominais. Lacuna não é zero. Recebimentos não comprovam faturamento ou lucro.'],[]];for(const s of a.specs)rows.push([s.t],[s.descricao],s.headers,...s.rows.map(r=>r.map(v=>v===null||v===undefined?'Sem informação':v)),[]);if(a.notas.length)rows.push(['Critérios e ressalvas'],...a.notas.map(n=>[n]));return rows}
 function exportar(tipo){const rows=exportData();if(!rows.length)return;if(tipo==='xlsx')baixarBlob(gerarXlsx([{nome:'Dashboard',linhas:rows}]),'rendimentos-dashboard.xlsx');else{const safe=v=>{const s=String(v??'');return '"'+(/^[=+@\-\t\r]/.test(s)&&typeof v!=='number'?"'"+s:s).replace(/"/g,'""')+'"'};baixarBlob(new Blob(['\ufeff'+rows.map(r=>r.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'rendimentos-dashboard.csv')}}
 function imprimir(){if(!ativa)return;const a=ativa;abrirModal('Relatório de dashboards','Confira o relatório. Para baixar, use Imprimir / salvar PDF.',(c)=>{c.classList.add('ra-print-report','db-relatorio');c.appendChild(el('<header><h1>'+esc(a.titulo)+' · Rendimentos</h1><p>'+esc(a.contexto)+'</p><p>Fonte: registros e histórico de Rendimentos · consulta em '+esc(a.consulta)+'</p><p>Valores nominais. Períodos com registros não comprovam fechamento.</p></header>'));for(const spec of a.specs){const section=el('<section class="db-print-secao"><h2>'+esc(spec.t)+'</h2><p>'+esc(spec.descricao)+'</p></section>');section.appendChild(spec.draw());const dados=el('<details><summary>Dados exatos</summary></details>');dados.appendChild(tabela(spec.headers,spec.rows,spec.moedaDesde));dados.open=true;section.appendChild(dados);c.appendChild(section)}if(a.notas.length)c.appendChild(el('<section><h2>Critérios</h2>'+a.notas.map(n=>'<p>'+esc(n)+'</p>').join('')+'</section>'));c.appendChild(b('Imprimir / salvar PDF',()=>window.print(),''))})}

 return{catalogo,render,exportData,imprimir,exportar,cor};
})();
