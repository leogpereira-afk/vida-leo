/* Projeção das obras e dos empreendimentos. As duas telas editam a mesma ficha. */
const FM_COMERCIAL = ['Fora de venda','À venda','Em negociação','Reservada','Vendida'];
const FM_FASES = ['Em planejamento','Em andamento','Parada','Concluída'];
const FM_AREAS = ['Terreno','Projetos e aprovações','Fundação','Estrutura e alvenaria','Instalações','Esquadrias','Acabamentos','Área externa','Outros da construção'];

function fmPortfolioCriarCadastro(estado,key,nome,somenteCaixa=false) {
  (estado.empreend??=[]).push({id:key.slice(4),nome});
  if(!somenteCaixa)estado.fortemaisExecutivo.portfolio?.push(key);
}

function fmPortfolioGravarFicha(ex,key,valor) {
  ex.fichas??={};
  const anterior=ex.fichas[key], agora=new Date().toISOString();
  const historico=[...(anterior?.historico||[])];
  if(anterior)historico.push({...anterior,historico:undefined,arquivadoEm:agora});
  ex.fichas[key]={...valor,historico,atualizadaEm:agora};
}

function fmPortfolioSoma(lista) {
  const valores=lista.filter(v=>v!=null);
  return valores.length ? valores.reduce((s,v)=>s+Math.round(v*100),0)/100 : null;
}
function fmPortfolioTotais(areas) {
  const soma=(k,linhas=areas)=>fmPortfolioSoma(linhas.map(x=>x[k]));
  const orcado=soma('orcado'), realizado=soma('realizado');
  return {orcado,realizado,saldo:orcado==null||realizado==null?null:orcado-realizado,
    terreno:soma('orcado',areas.filter(x=>x.terreno)),obra:soma('orcado',areas.filter(x=>!x.terreno))};
}
function fmPortfolioDados(p) {
  const M=fmExecM(), f=M.ficha(E,p), origem=p.obra||p.emp||{};
  const situacao=f.status||p.status;
  const comercial=f.comercial??(situacao==='Disponível'?'À venda':FM_COMERCIAL.includes(situacao)?situacao:'Fora de venda');
  const fase=['Disponível',...FM_COMERCIAL].includes(situacao)?'A confirmar':situacao;
  const endereco=f.endereco??[origem.endereco,origem.lote?'Lote '+origem.lote:'',origem.quadra?'Quadra '+origem.quadra:''].filter(Boolean).join(' · ');
  const area=M.n(f.area??origem.area), terreno=M.n(f.areaTerreno??origem.areaTerreno), lote=f.tipoImovel==='Lote';
  const preco=M.n(f.precoAnuncio)??M.n(f.vgv);
  const custos=M.custos(f), orc=fmPortfolioTotais(f.areas||[]);
  const valor=k=>custos.find(x=>x.id===k)?.dinheiro;
  const baseTerreno=valor('terreno'),baseObra=valor('obra');
  const orcado=f.areas?.length?orc.orcado:fmPortfolioSoma([baseTerreno,baseObra]);
  const parcial=orc.orcado==null?(baseTerreno==null||baseObra==null):(orc.terreno==null||orc.obra==null);
  const realizado=M.n(f.realizado);
  const leads=(E.fortemaisExecutivo?.leads||[]).filter(l=>l.projeto===p.key||(p.emp&&l.projeto==='emp:'+p.emp.id));
  return {...p,f,comercial,fase,endereco,area,terreno,lote,preco,orcado,parcial,realizado,leads};
}

// O endereço só sai do aplicativo por uma ação explícita, sem nome interno ou valores.
function fmPortfolioEndereco(d){
  const faixa=el('<div class="fmp-local"><div><strong></strong><small></small></div></div>');
  const referencia=d.endereco||'Preencha o endereço abaixo';
  faixa.querySelector('strong').textContent=referencia;
  faixa.querySelector('small').textContent=fmPortfolioMedidas(d);
  if(!d.endereco)return faixa;
  const mapa=el('<a class="btn ghost" target="_blank" rel="noopener noreferrer">Ver no mapa ↗</a>');
  mapa.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(d.endereco);
  const copiar=fmExecBotao('Copiar endereço',async()=>{
    try{
      await navigator.clipboard.writeText(d.endereco);
      copiar.textContent='Copiado';
      setTimeout(()=>copiar.textContent='Copiar endereço',2000);
    }catch{
      const texto=el('<input readonly aria-label="Endereço para copiar">');
      texto.value=d.endereco;copiar.replaceWith(texto);texto.select();
    }
  });
  faixa.append(copiar,mapa);return faixa;
}
function fmPortfolioMedidas(d){
  const im=d.obra?.fmImovel||d.f;
  return [d.area>0&&!d.lote?fmExecNum(d.area)+' m² construídos':'',d.terreno>0?fmExecNum(d.terreno)+' m² de terreno':'',
    im?.quartos?im.quartos+' quartos':'',im?.suites?im.suites+(im.suites===1?' suíte':' suítes'):'',im?.vagas?im.vagas+' vagas':''].filter(Boolean).join(' · ');
}
function fmPortfolioVoltar(aba){
  const b=fmExecBotao('← '+(aba==='vendas'?'Vendas':'Obras'),()=>fmExecIr(aba));
  b.classList.add('fmp-voltar');return b;
}
function fmPortfolioLicitacoes(host){
  const pane=el('<div data-fm-pagina="licitacoes"></div>');host.appendChild(pane);
  const projetos=fmExecM().projetos(E);
  const obras=projetos.map(p=>({id:p.key,nome:p.nome}));
  for(const p of projetos)if(p.obra&&p.emp&&(E.fortemaisExecutivo?.licitacoes||[]).some(x=>x.obraId==='emp:'+p.emp.id))
    obras.push({id:'emp:'+p.emp.id,nome:p.nome+' (vínculo anterior)'});
  let estado=E, assinatura=fmExecAssinatura();
  return FortemaisLicitacoes.render(pane,{
    obras,dados:()=>E.fortemaisExecutivo?.licitacoes||[],
    sujo:v=>pane._fmDirty=v,
    salvar(antes,lista){
      if(JSON.stringify(antes)!==JSON.stringify(E.fortemaisExecutivo?.licitacoes||[]))return false;
      FortemaisLicitacoes.validar(lista);
      fmExecGravar(estado,assinatura,novo=>{novo.fortemaisExecutivo.licitacoes=structuredClone(lista)});
      estado=E;assinatura=fmExecAssinatura();return true;
    }
  });
}

// O servidor assina por 5 minutos. Reutilize por 90 s apenas no mesmo
// estado da Central, sem gravar links no cadastro nem compartilhar blobs.
const fmPortfolioCapas=new WeakMap();
async function fmPortfolioUrlCapa(ref,registro,agora=Date.now()){
  if(registro.blob)return URL.createObjectURL(registro.blob);
  const estado=E, chave=JSON.stringify([ref,registro.id]);
  let cache=fmPortfolioCapas.get(estado);
  if(!cache){cache=new Map();fmPortfolioCapas.set(estado,cache)}
  const atual=cache.get(chave);
  if(atual?.ate>agora)return atual.url;
  const url=fmImovelUrl(await arqUrlDe(registro.id,false));
  if(!url.startsWith('blob:')){
    for(const [k,v] of cache)if(v.ate<=agora)cache.delete(k);
    cache.set(chave,{url,ate:agora+90000});
  }
  return url;
}

// A capa privada precisa constar no índice do próprio projeto. URLs temporárias
// são liberadas ao carregar a imagem, inclusive se a navegação for interrompida.
function fmPortfolioCapa(d,rotulo=''){
  const fig=el('<figure class="fmp-capa"><div class="fmp-desenho" aria-hidden="true"></div></figure>');
  const ref3d=d.f.imagens3d?.[0]?.id, antiga=d.obra?.fmImovel?.capaId;
  const id=ref3d||antiga;
  if(rotulo){
    const chip=el('<span class="fmp-fase"></span>');
    chip.textContent=rotulo;chip.dataset.fase=rotulo;fig.appendChild(chip);
  }
  if(!id)return fig;
  async function carregar(){
    try{
      const ref=ref3d?'fm3d:'+d.key:'obra:'+d.obra.id, estado=E;
      const registro=(await arqPor(ref)).find(x=>x.id===id);
      if(!registro||!fig.isConnected||estado!==E)return;
      const url=await fmPortfolioUrlCapa(ref,registro);
      const limpar=()=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url)};
      if(!fig.isConnected){limpar();return}
      const foto=el('<img decoding="async" referrerpolicy="no-referrer">');
      foto.alt='Capa de '+d.nome;
      if(d.lote)foto.style.objectPosition='center 35%';
      if(ref3d&&d.f.imagens3d[0].ampliar===true)foto.classList.add('fmp-ampliada');
      foto.onload=()=>{
        if(fig.isConnected&&estado===E)fig.firstChild.replaceWith(foto);
        limpar();
      };
      foto.onerror=()=>{
        limpar();fmPortfolioCapas.get(estado)?.delete(JSON.stringify([ref,id]));
        fig.title='Capa indisponível. Confira a conexão.';
      };
      foto.src=fmImovelUrl(url);
    }catch{fig.title='Capa indisponível. Confira a conexão.'}
  }
  if(typeof IntersectionObserver==='function'){
    const io=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){io.disconnect();carregar()}
    },{rootMargin:'240px'});
    io.observe(fig);fig._fmDispose=()=>io.disconnect();fig.dataset.fmPagina='capa';
  }else carregar();
  return fig;
}
function fmPortfolioResumoEstimativa(host,p){
  const faixa=el('<div class="fmp-resumo"></div>');
  if(p){
    const d=fmPortfolioDados(p);
    faixa.append(fmPortfolioCapa(d),el('<div><h3>'+esc(d.nome)+'</h3><small>'+esc(d.endereco||d.fase)+'</small></div>'),
      fmExecBotao('Abrir obra',()=>fmExecIr('obra',p.key)));
  }
  faixa.appendChild(fmExecBotao('Comparar obras',()=>fmExecIr('carteira')));
  host.appendChild(faixa);
}
function fmPortfolioIndicadores(itens){
  const grupo=el('<div class="fmp-indicadores"></div>');
  for(const [titulo,valor,nota] of itens)grupo.appendChild(el('<div><small>'+esc(titulo)+'</small><b>'+esc(valor)+'</b>'+(nota?'<small>'+esc(nota)+'</small>':'')+'</div>'));
  return grupo;
}

function fmPortfolioCartao(d,vendas){
  const card=el('<article class="fmp-cartao"></article>'), corpo=el('<div class="fmp-corpo"></div>');
  const abrir=()=>fmExecIr(vendas?'kit':'obra',d.key);
  card.dataset.projeto=d.key;
  const capa=fmPortfolioCapa(d,vendas?d.comercial:d.fase);
  capa.onclick=abrir;
  card.append(capa,corpo);
  const nome=el('<h2></h2>'),titulo=fmExecBotao(d.nome,abrir);
  nome.appendChild(titulo);
  corpo.append(nome,el('<p class="fmp-endereco">'+esc(d.endereco||'Endereço não informado')+'</p>'));
  const dados=el('<div class="fmp-dados"></div>'),acoes=el('<div class="fmp-botoes"></div>');
  const linha=(t,v)=>dados.appendChild(el('<div class="fmp-par"><small>'+esc(t)+'</small><strong>'+esc(v)+'</strong></div>'));
  if(vendas){
    dados.appendChild(el('<small>'+esc(fmPortfolioMedidas(d)||'Área não informada')+'</small>'));
    linha(d.f.precoAnuncio==null?'VGV previsto':'Preço anunciado',fmExecDin(d.preco));
    acoes.append(fmExecBotao(d.leads.length+' lead'+(d.leads.length===1?'':'s'),()=>fmExecIr('leads',d.key)),
      fmExecBotao('Kit comercial',abrir));
    acoes.lastChild.classList.add('fmp-escuro');
    const editar=fmExecBotao('Editar venda',()=>fmExecIr('obra',d.key));
    editar.classList.add('fmp-link');dados.appendChild(editar);
  }else{
    if(d.lote){
      linha('Terreno',d.terreno>0?fmExecNum(d.terreno)+' m²':'Não informado');
      linha('Situação',d.comercial);
    }else{
    linha('Execução',d.f.executado==null?'Não informada':fmExecPct(d.f.executado));
    const barra=el('<div class="fmp-trilha"><i></i></div>');
    barra.firstChild.style.width=(d.f.executado??0)+'%';dados.appendChild(barra);
    }
    linha('Investido',fmExecDin(d.realizado));
    linha(d.orcado!=null&&d.parcial?'Orçamento parcial':'Orçamento',fmExecDin(d.orcado));
    acoes.appendChild(fmExecBotao('Abrir obra   →',abrir));
  }
  corpo.append(dados,acoes);
  return card;
}

function fmPortfolioLista(host,vendas){
  const todos=fmExecM().projetos(E).map(fmPortfolioDados);
  const ordem=vendas?[...FM_COMERCIAL.slice(1),FM_COMERCIAL[0]]:['Em andamento','Parada','Concluída','Em planejamento'];
  const campo=vendas?'comercial':'fase';
  const pos=x=>{const i=ordem.indexOf(x[campo]);return i<0?ordem.length:i};
  const oferta=x=>['À venda','Em negociação'].includes(x.comercial);
  todos.sort((a,b)=>Number(oferta(b))-Number(oferta(a))||Number(a.lote)-Number(b.lote)||pos(a)-pos(b)||Number(!!b.f.imagens3d?.length)-Number(!!a.f.imagens3d?.length));
  const cab=el('<div class="fme-cab"><h1>'+(vendas?'Vendas':'Minhas obras')+'</h1><div class="fmp-acoes"></div></div>');
  const controle=cab.lastChild;
  if(vendas){
    controle.append(fmExecBotao('Todos os leads',()=>fmExecIr('leads','todos')),fmExecBotao('Gerenciar imóveis',()=>fmExecIr('obras'),false));
  }else{
    controle.append(fmExecBotao('Demandas',()=>fmExecIr('demandas')),fmExecBotao('Ferramentas',()=>fmExecIr('ferramentas')),
      fmExecBotao('+ Nova obra',()=>fmExecIr('obra','novo'),false));
  }
  const soma=(arr,k)=>fmExecDin(fmPortfolioSoma(arr.map(d=>d[k])));
  const qtd=t=>todos.filter(d=>d[campo]===t).length;
  const ativas=todos.filter(oferta);
  const pares=todos.filter(d=>!d.parcial&&d.orcado!=null&&d.realizado!=null);
  const cobertura=(l,k)=>l.filter(d=>d[k]!=null).length+' de '+l.length+' com valor';
  const leads=E.fortemaisExecutivo?.leads||[];
  host.append(cab,fmPortfolioIndicadores(vendas?[
    ['À venda',ativas.length,'Inclui negociações'],['VGV disponível',soma(ativas,'preco'),cobertura(ativas,'preco')],
    ['Reservadas',qtd('Reservada')],['Leads ativos',leads.filter(l=>!['Fechado','Perdido'].includes(l.etapa)).length]
  ]:[
    ['Em andamento',qtd('Em andamento')],['Concluídas',qtd('Concluída')],['Total investido',soma(todos,'realizado'),cobertura(todos,'realizado')],
    ['A investir',fmExecDin(fmPortfolioSoma(pares.map(x=>Math.max(0,x.orcado-x.realizado)))),pares.length+' de '+todos.length+' com orçamento e gasto']
  ]));
  const filtros=el('<div class="fmp-filtros"><h3></h3><div class="fmp-acoes"></div></div>');
  const estado=vendas?'fmFiltroVendas':'fmFiltroObras';
  const opcoes=vendas?[['ativas','Em oferta'],['','Todos os imóveis'],...FM_COMERCIAL.map(x=>[x,x])]:
    [['','Todas as obras'],...[...new Set(todos.map(x=>x.fase))].map(x=>[x,x])];
  const inicial=vendas&&ativas.length?'ativas':'';
  const sel=fmExecCampo('situacaoPortfolio','Situação',opcoes.some(x=>x[0]===filtro[estado])?filtro[estado]:inicial,null,opcoes);
  const busca=fmExecCampo('buscaPortfolio','Buscar',filtro[estado+'Busca']||'','search');
  const input=busca.lastChild;
  input.placeholder='Nome ou endereço';
  const grade=el('<div class="fmp-grade"></div>');
  const alternar=fmExecBotao('Lista',()=>{filtro.fmPortfolioLista=!filtro.fmPortfolioLista;modo()});
  function modo(){
    grade.classList.toggle('fmp-lista',!!filtro.fmPortfolioLista);
    alternar.textContent=filtro.fmPortfolioLista?'Galeria':'Lista';
  }
  function desenhar(){
    const valor=sel.lastChild.value,termo=normaliza(input.value);
    const lista=todos.filter(x=>(!valor||(valor==='ativas'?ativas.includes(x):x[campo]===valor))&&normaliza(x.nome+' '+x.endereco).includes(termo));
    filtros.firstChild.textContent=(vendas?'Imóveis':'Portfólio')+' · '+lista.length;
    grade.querySelectorAll('.fmp-capa').forEach(n=>n._fmDispose?.());
    grade.replaceChildren(...lista.map(x=>fmPortfolioCartao(x,vendas)));
    if(!lista.length)grade.appendChild(el('<p class="fme-vazio fme-amplo">'+(todos.length?'Nenhum resultado para estes filtros.':'Cadastre uma obra para começar.')+'</p>'));
  }
  sel.lastChild.onchange=()=>{filtro[estado]=sel.lastChild.value;desenhar()};
  input.oninput=()=>{filtro[estado+'Busca']=input.value;desenhar()};
  filtros.lastChild.append(busca,sel,alternar);
  if(vendas&&!ativas.length)host.appendChild(el('<p class="fme-nota">Nenhum imóvel em oferta. Em Editar venda, marque a situação comercial como À venda.</p>'));
  host.append(filtros,grade);modo();desenhar();
}

function fmPortfolioObra(host,key){
  const M=fmExecM(),estado=E,assinatura=fmExecAssinatura();
  const p=M.projetos(E).find(x=>x.key===key);
  if(!p&&key!=='novo'){
    host.append(fmPortfolioVoltar('obras'),el('<p class="fme-vazio">Obra não localizada.</p>'));return;
  }
  const destino=p?.key||'emp:'+uid();
  const d=p?fmPortfolioDados(p):fmPortfolioDados({key:destino,nome:'',status:'Em planejamento'});
  const f=d.f;
  const cab=el('<div class="fme-cab"><div class="fmp-acoes"></div><div class="fmp-acoes"></div></div>');
  cab.firstChild.append(fmPortfolioVoltar('obras'),el('<h1>'+esc(p?p.nome:'Nova obra')+'</h1>'));
  if(p)cab.lastChild.append(fmExecBotao('Leads',()=>fmExecIr('leads',key)),fmExecBotao('Kit comercial',()=>fmExecIr('kit',key)),fmExecBotao('Estimativas →',()=>fmExecIr('ficha',key)));
  const form=el('<form class="fmp-form" data-fm-pagina="obra"></form>');
  host.appendChild(cab);
  if(p)host.appendChild(fmPortfolioEndereco(d));
  host.appendChild(form);
  const info=el('<div class="fmp-info"></div>'),dados=el('<div class="fme-form-grid"></div>');
  const galeria=fmExecGaleria(f,p?.key,alterado);
  galeria.abrir.textContent='Adicionar foto ou 3D';
  const visual=el('<div class="fmp-visual"></div>');
  visual.append(fmPortfolioCapa(d),galeria.abrir);
  info.append(visual,dados);
  const op=lista=>lista.map(v=>[v,v]);
  dados.append(fmExecCampo('nome','Nome da obra',d.nome,'text'),fmExecCampo('status','Etapa da obra',d.fase,null,op([...new Set([...FM_FASES,d.fase])])),
    fmExecCampo('endereco','Endereço e condomínio',d.endereco,'text'),fmExecCampo('area','Área construída (m²)',d.area),
    fmExecValorCampo('executado','Execução física (%)',f.executado,'pct'),fmExecCampo('vobi','Link da obra no Vobi',f.vobi||'','text'),
    fmExecCampo('comercial','Situação comercial',d.comercial,null,op(FM_COMERCIAL)),fmExecValorCampo('precoAnuncio','Preço anunciado (R$)',f.precoAnuncio));
  dados.append(fmExecCampo('tipoImovel','Tipo de imóvel',f.tipoImovel||'Imóvel',null,op(['Imóvel','Casa','Lote'])),
    fmExecCampo('areaTerreno','Área do terreno (m²)',d.terreno));
  const get=k=>dados.querySelector('[name='+k+']');
  get('nome').required=true;
  const tipo=()=>{for(const k of ['area','executado'])get(k).closest('label').hidden=get('tipoImovel').value==='Lote'};
  get('tipoImovel').onchange=tipo;tipo();
  get('precoAnuncio').placeholder=f.vgv!=null?'VGV previsto '+fmExecDin(f.vgv):'Opcional';
  if(f.vobi){
    try{
      const link=el('<a class="btn ghost" target="_blank" rel="noopener noreferrer">Abrir no Vobi ↗</a>');
      link.href=fmLinkUrl(f.vobi);visual.appendChild(link);
    }catch{get('vobi').setAttribute('aria-invalid','true')}
  }
  const custos=el('<section class="fmp-custos"><h2>Custos por área</h2><p class="fme-nota">Lance os totais acumulados do Vobi em reais. Deixe em branco o que ainda não souber. Comissão, impostos e despesas de venda ficam em Estimativas.</p></section>');
  const total=el('<div aria-live="polite"></div>'),lista=el('<div class="fmp-linhas"></div>');
  const erro=el('<p hidden class="fme-erro" role="alert"></p>');
  const salvarObra=el('<button type="submit" class="btn">Salvar obra</button>');
  const cancelar=fmExecBotao('Cancelar',()=>{form._fmDirty=false;fmExecIr('obras')});
  const acoes=el('<div class="fmp-acoes fmp-gravar"><small role="status"></small></div>');
  acoes.append(cancelar,salvarObra);
  form.append(info,galeria.sec,custos,erro,acoes);
  // O botão no cabeçalho usa o mesmo formulário e a mesma validação.
  const salvarTopo=fmExecBotao('Salvar obra',()=>salvarObra.click(),false);
  cab.lastChild.appendChild(salvarTopo);
  salvarObra.textContent='Salvar alterações';
  custos.append(total,el('<div class="fmp-linha fmp-titulos"><span>Área</span><span>Orçado</span><span>Realizado</span><span>Saldo</span></div>'),lista);
  let revisao=0;
  function linha(a){
    const row=el('<div class="fmp-linha"></div>');
    row.dataset.terreno=String(!!a.terreno);
    const nome=fmExecCampo('categoria','Área',a.nome,'text');
    if(a.distribuir)row.dataset.distribuir=a.distribuir;
    nome.lastChild.readOnly=!!(a.terreno||a.distribuir);
    nome.lastChild.placeholder='Nome da área';
    row.append(nome,fmExecValorCampo('orcado','Orçado',a.orcado),fmExecValorCampo('realizado','Realizado',a.realizado),el('<output></output>'));
    for(const c of row.querySelectorAll('[data-financeiro]'))c.placeholder='—';
    lista.appendChild(row);
    return row;
  }
  const iniciais=FM_AREAS.map((nome,i)=>({nome,terreno:i===0}));
  const areas=f.areas?.length?structuredClone(f.areas):iniciais;
  // Totais trazidos da ficha antiga são saldos a distribuir. Detalhar esses
  // valores não aumenta o total. Editar o saldo diretamente altera a base.
  if(d.orcado!=null&&fmPortfolioTotais(areas).orcado==null){
    const baseCustos=M.custos(f), terreno=baseCustos.find(x=>x.id==='terreno').dinheiro, obra=baseCustos.find(x=>x.id==='obra').dinheiro;
    const base=areas.find(x=>x.terreno);
    if(base)base.orcado=terreno;
    if(obra!=null)areas.push({nome:'Construção a distribuir',orcado:obra,distribuir:'orcado'});
  }
  if(f.realizado!=null&&fmPortfolioTotais(areas).realizado==null)
    areas.push({nome:'Realizado a distribuir',realizado:f.realizado,distribuir:'realizado'});
  areas.forEach(linha);
  const saldos=[...lista.querySelectorAll('[data-distribuir]')].map(row=>{
    const k=row.dataset.distribuir, campo=row.querySelector('[name='+k+']');
    row.querySelector('[name='+(k==='orcado'?'realizado':'orcado')+']').disabled=true;
    const detalhado=()=>fmPortfolioSoma([...lista.children]
      .filter(r=>r!==row&&(k==='realizado'||r.dataset.terreno!=='true'))
      .map(r=>fmExecValor(r.querySelector('[name='+k+']'))))??0;
    let base=detalhado()+(fmExecValor(campo)??0);
    return evento=>{
      if(evento?.target?.name!==k)return;
      const total=detalhado();
      if(evento.target===campo)base=total+(fmExecValor(campo)??0);
      else campo.value=fmExecFormatar(Math.max(0,base-total),'valor');
    };
  });
  if(saldos.length)custos.insertBefore(el('<p class="fme-nota">Valores anteriores ficam nas linhas a distribuir. Ao detalhar os gastos, o saldo cai automaticamente. Edite o saldo para corrigir o total.</p>'),total);
  custos.appendChild(fmExecBotao('+ Adicionar área',()=>{linha({nome:''}).querySelector('input').focus();alterado()}));
  if(p?.obra){
    const historico=el('<p class="fme-nota"></p>');
    custos.appendChild(historico);
    fmResumo().then(r=>{
      if(!historico.isConnected||r?.[p.obra.id]?.total==null)return;
      historico.textContent='Livro-caixa anterior · '+fmExecDin(contasObra(p.obra,r[p.obra.id]).custo)+' em custos. Referência separada dos totais manuais.';
    }).catch(()=>{historico.textContent='Livro-caixa anterior indisponível.'});
  }
  const antigos=(f.historico||[]).filter(x=>x.areas?.length||x.realizado!=null);
  if(antigos.length){
    const hist=el('<details><summary>Histórico de custos</summary></details>');
    for(const x of antigos.reverse()){
      const resumo=el('<details><summary>'+esc(fmtDataAno(x.arquivadoEm?.slice(0,10)||''))+' · '+esc(fmExecDin(x.realizado))+'</summary></details>');
      for(const a of x.areas||[])if(a.realizado!=null||a.orcado!=null)resumo.appendChild(el('<p>'+esc(a.nome)+' · orçado '+fmExecDin(a.orcado)+' · realizado '+fmExecDin(a.realizado)+'</p>'));
      hist.appendChild(resumo);
    }
    custos.appendChild(hist);
  }
  function ler(){
    return [...lista.children].map(row=>{
      const [nome,orcado,realizado]=row.querySelectorAll('input');
      const a={nome:nome.value.trim(),terreno:row.dataset.terreno==='true',orcado:fmExecValor(orcado),realizado:fmExecValor(realizado)};
      if(row.dataset.distribuir)a.distribuir=row.dataset.distribuir;
      row.lastChild.textContent=fmExecDin(a.orcado==null||a.realizado==null?null:a.orcado-a.realizado);
      return a;
    }).filter(a=>a.distribuir?a[a.distribuir]!=null:a.nome||a.orcado!=null||a.realizado!=null);
  }
  function atualizar(){
    const t=fmPortfolioTotais(ler());
    total.replaceChildren(fmPortfolioIndicadores([['Orçado',fmExecDin(t.orcado)],['Realizado',fmExecDin(t.realizado)],['Saldo',fmExecDin(t.saldo)],
      ['Realizado / m²',fmExecDin(t.realizado!=null&&+get('area').value>0?t.realizado/+get('area').value:null)]]));
  }
  function alterado(evento){
    for(const ajustar of saldos)ajustar(evento);
    revisao++;form._fmDirty=true;erro.hidden=true;acoes.firstChild.textContent='Alterações não salvas';atualizar();
  }
  form.oninput=form.onchange=alterado;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(salvarObra.disabled)return;
    try{
      if(galeria.ocupado)throw Error('Aguarde o preparo da imagem.');
      const linhas=ler(),t=fmPortfolioTotais(linhas);
      const valor={...f,nome:get('nome').value.trim(),status:get('status').value,endereco:get('endereco').value.trim(),
        tipoImovel:get('tipoImovel').value,areaTerreno:M.n(get('areaTerreno').value),
        area:M.n(get('area').value),executado:fmExecValor(get('executado')),comercial:get('comercial').value,
        precoAnuncio:fmExecValor(get('precoAnuncio')),vobi:get('vobi').value.trim()?fmLinkUrl(get('vobi').value):'',
        realizado:t.realizado,areas:linhas};
      if(form.querySelector('[aria-invalid=true]'))throw Error('Confira os valores destacados. Use valores positivos em reais ou zero.');
      if(!p){
        valor.terreno=t.terreno;valor.obra=t.obra;valor.vgv=valor.precoAnuncio;
      }else if(valor.vgv==null&&valor.precoAnuncio!=null){
        valor.vgv=valor.precoAnuncio;
      }
      M.validar(valor);
      if(galeria.pendente){
        if(E!==estado||assinatura!==fmExecAssinatura())throw Error('A obra foi alterada. Confira antes de gravar.');
        const versao=revisao;
        form._fmDirty=true;salvarTopo.disabled=salvarObra.disabled=cancelar.disabled=true;galeria.travar(true);
        acoes.firstChild.textContent='Salvando imagens…';
        await galeria.anexar(destino);
        if(versao!==revisao||!form.isConnected)throw Error('A ficha mudou. Confira as alterações e salve novamente.');
      }
      valor.imagens3d=galeria.refs();
      fmExecGravar(estado,assinatura,novo=>{
        if(!p)fmPortfolioCriarCadastro(novo,destino,valor.nome);
        fmPortfolioGravarFicha(novo.fortemaisExecutivo,destino,valor);
      });
      form._fmDirty=false;
      filtro.fmFiltroObras='';filtro.fmFiltroObrasBusca='';
      fmExecIr('obras',destino);
    }catch(e){
      erro.hidden=false;erro.textContent=e.message;acoes.firstChild.textContent='Não salvo';
      erro.scrollIntoView?.({block:'center'});
    }finally{salvarTopo.disabled=salvarObra.disabled=cancelar.disabled=false;galeria.travar(false)}
  };
  atualizar();
}
