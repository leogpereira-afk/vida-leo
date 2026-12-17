(() => {
  'use strict';
  const h = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const brl = n=>n==null?'A definir':(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const decimal = n=>n==null?'':(n/100).toFixed(2).replace('.',',');
  const data = t=>new Date(t).toLocaleDateString('pt-BR');
  const norm = s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const opts = (lista,sel)=>lista.map(x=>`<option value="${h(x)}" ${x===sel?'selected':''}>${h(x)}</option>`).join('');
  function https(valor) {
    try {
      const u=new URL(valor);
      if(u.protocol==='https:' && !u.username && !u.password && !u.port && u.hostname.includes('.'))return u.href;
    } catch {}
    return '';
  }
  const link = (url,texto)=>https(url)?`<a href="${h(https(url))}" target="_blank" rel="noopener noreferrer">${h(texto)} ↗</a>`:'';
  const btn = (act,txt,classe='',valor='')=>`<button type="button" data-acao="${act}" data-valor="${h(valor)}" class="${classe}">${h(txt)}</button>`;
  const tit = (a,b,c='')=>`<div class="cab"><div><h2>${a}</h2><p>${b}</p></div>${c}</div>`;
  const campo = (nome,rotulo,valor='',tipo='text',attrs='')=>`<label>${h(rotulo)}<input type="${tipo}" name="${nome}" value="${h(valor)}" ${attrs}></label>`;
  const selecao = (nome,rotulo,opcoes)=>`<label>${rotulo}<select name="${nome}">${opcoes}</select></label>`;
  const abas = ['Comando','Catálogo','CRM e pedidos','Atendimento IA','Canais','Marca','Kits','Mais vendidos','Instagram','Mercado','Comercial'];
  function abrir(op) {
    if(!op.autorizado())throw Error('Acesso expirado.');
    const M=globalThis.PDModelo, C=op.conteudo;
    let d=M.validar(structuredClone(op.inicial===undefined?M.inicial():op.inicial));
    const produtos=[...C.modelos,...(C.kits||[])], grupos=[...new Set(C.modelos.map(p=>p.categoria))];
    const todos=produtos.flatMap(m=>m.variantes.map(v=>v.sku));
    const loja=()=>d.canais.loja||C.lojaUrl;
    const admin=new URL('admin/dashboard',C.lojaUrl).href;
    // Caminhos públicos da vitrine. O domínio da Nuvemshop vem da configuração da operação.
    const rotasPublicas={
      "PDP04": "placa-demonstrativa-pdp04-banheiro-com-box-dourado-1gi2k",
      "PDP05": "placa-demonstrativa-pdp05-banheiro-com-banheira-48yzg",
      "PDP09": "placa-demonstrativa-pdp09-piscina-com-jardim-oim6d",
      "PDP12": "placa-demonstrativa-pdp12-sala-com-sofa-claro-1rlud",
      "PDP13": "placa-demonstrativa-pdp13-sala-de-jantar-integrada-1mu0l",
      "PDE01": "placa-demonstrativa-pde01-cama-de-casal-1bus4",
      "PDE02": "placa-demonstrativa-pde02-mesa-com-toalha-q55kc",
      "PDF01": "placa-demonstrativa-pdf01-casa-com-piscina-4n31t",
      "PDF02": "placa-demonstrativa-pdf02-sobrado-com-jardim-1gks1",
      "PDTI01": "placa-demonstrativa-pdti01-sala-de-estar-1hhnw",
      "PDTI02": "placa-demonstrativa-pdti02-banheiro-com-espelho-pus56",
      "PDC01": "placa-demonstrativa-pdc01-janela-com-cortinas-u5bfp",
      "PDM01": "placa-demonstrativa-pdm01-area-gourmet-26pvo",
      "PDM02": "placa-demonstrativa-pdm02-ilha-com-duas-banquetas-1pk4v",
      "PDM03": "placa-demonstrativa-pdm03-ilha-com-pendentes-pretos-yswkl",
      "PDM04": "placa-demonstrativa-pdm04-mesa-de-jantar-retangular-1gm87",
      "PDA01": "placa-demonstrativa-pda01-cozinha-em-l-dj3f7",
      "PDA02": "placa-demonstrativa-pda02-cozinha-com-nichos-1hr89",
      "PDA03": "placa-demonstrativa-pda03-cozinha-com-bancada-de-madeira-emjdn",
      "PDA04": "placa-demonstrativa-pda04-guarda-roupa-espelhado-ldcwh",
      "PDDO01": "placa-demonstrativa-pddo01-piscina-residencial-1d7vr",
      "PDDO02": "placa-demonstrativa-pddo02-deck-com-guarda-sois-et7zx",
      "KIT01": "kit-de-5-placas-demonstrativas-kit01-pisos-em-cinco-ambientes-r8p9f",
      "KIT02": "kit-de-2-placas-demonstrativas-kit02-enxoval-de-cama-e-mesa-1lhqk",
      "KIT03": "kit-de-2-placas-demonstrativas-kit03-fachadas-residenciais-a3pdr",
      "KIT04": "kit-de-2-placas-demonstrativas-kit04-tintas-para-sala-e-banheiro-14ir4",
      "KIT05": "kit-de-2-placas-demonstrativas-kit05-cortinas-e-roupa-de-cama-t7chh",
      "KIT06": "kit-de-4-placas-demonstrativas-kit06-mesas-e-bancadas-lmevp",
      "KIT07": "kit-de-4-placas-demonstrativas-kit07-armarios-de-cozinha-e-quarto-17fyd",
      "KIT08": "kit-de-2-placas-demonstrativas-kit08-decks-de-piscina-18fz6",
      "KIT09": "kit-de-2-placas-demonstrativas-kit09-dupla-de-pisos-para-o-balcao-1rvep",
      "KIT10": "kit-de-2-placas-demonstrativas-kit10-dupla-de-armarios-para-marcenaria-pup2t",
      "KIT11": "kit-de-2-placas-demonstrativas-kit11-cozinha-planejada-c90bq",
      "KIT12": "kit-de-3-placas-demonstrativas-kit12-piscina-e-area-gourmet-1r3t2"
    };
    const pagina=(codigo,rotulo='Ver na loja')=>Object.hasOwn(rotasPublicas,codigo)
      ?link(new URL('produtos/'+rotasPublicas[codigo]+'/',C.lojaUrl).href,rotulo):'';
    const slogan='Da amostra ao ambiente.';
    const artes={
      assinatura:{nome:'Fundo escuro',arquivo:'fundo-escuro',url:C.identidade.assinatura},
      clara:{nome:'Fundo claro',arquivo:'fundo-claro',url:C.identidade.clara},
      perfil:{nome:'Foto de perfil',arquivo:'perfil',url:C.identidade.perfil},
      capa:{nome:'Embalagem ilustrativa',arquivo:'embalagem',url:C.capa}
    };
    const img=p=>C.imagens?.[p] || op.base+p;
    const vitrine=op.local||!C.loja?'./Loja.html':URL.createObjectURL(new Blob([C.loja],{type:'text/html;charset=utf-8'}));
    const local=!!op.local;
    let aba=op.abrirComercial?10:0, busca='', grupo='', filtro='', timer, relogio;
    const host=document.createElement('div');
    host.id='pd-painel';
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`${op.css?'<style>'+op.css+'</style>':'<link rel="stylesheet" href="'+op.base+'estilo.css?v=bb159f03eff9">'}
      <dialog class="painel" aria-label="Placas Demonstrativas">
        <header><div class="largura faixa">
          ${!local?btn('sair','‹ Central','voltar'):''}
          <img src="${img('logo.svg')}" alt="Placas Demonstrativas">
          <span class="entidade">Impresilk <small>Gestão comercial</small></span>
          <div class="acoes"><a class="dourado" href="${h(vitrine)}" target="_blank" rel="noopener noreferrer">Prévia ↗</a></div>
        </div></header>
        <div class="barra"><nav class="largura" aria-label="Áreas da operação">${abas.map((a,i)=>btn('aba',a,'',i)).join('')}</nav></div>
        <main class="largura"></main>
        <footer class="largura"><span>${local?'Prévia local · Os dados ficam neste navegador. Use referências de teste.':'Empresas / Impresilk · Verifique a sincronização na Central.'}</span>
        <div class="acoes">${btn('backup','Baixar cópia','texto')}${local?btn('restaurar','Restaurar','texto'):''}</div></footer>
        <dialog class="editor"></dialog>
        <div class="aviso" role="status" aria-live="polite" hidden></div>
      </dialog>`;
    const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
    const tela=$('.painel'), main=$('main'), modal=$('.editor');
    const overflow=document.body.style.overflow;
    document.body.append(host);
    document.body.style.overflow='hidden';
    function sair(){ if(vitrine.startsWith('blob:'))URL.revokeObjectURL(vitrine);clearInterval(relogio);clearTimeout(timer);modal.close();tela.close();host.remove();document.body.style.overflow=overflow; }
    tela.addEventListener('cancel',e=>{e.preventDefault();if(!local)sair()});
    tela.showModal();
    if(!local)relogio=setInterval(()=>{if(!op.autorizado())sair()},1200);
    function avisar(msg,err=false){
      const a=$('.aviso');(modal.open?modal:tela).append(a);
      a.hidden=false;a.textContent=msg;a.classList.toggle('erro',err);
      clearTimeout(timer);timer=setTimeout(()=>a.hidden=true,5200);
    }
    function atualizar(fn){
      const novo=structuredClone(d);
      fn(novo);
      M.validar(novo);
      op.salvar(novo);
      d=novo;
    }
    function fechar(){tela.append($('.aviso'));modal.close()}
    modal.addEventListener('cancel',e=>{e.preventDefault();fechar()});
    function editar(titulo,html,ok,submit) {
      tela.append($('.aviso'));
      modal.setAttribute('aria-label',titulo);
      modal.innerHTML=`<div class="cab"><h2>${h(titulo)}</h2>${btn('fechar','Fechar','texto')}</div>
        <form>${html}${ok?`<div class="acoes fim">${btn('fechar','Cancelar')}<button type="submit" class="primario">${ok}</button></div>`:''}</form>`;
      if(!modal.open)modal.showModal();
      modal.scrollTop=0;
      modal.querySelector('form').onsubmit=e=>{
        e.preventDefault();
        try{if(submit){submit(new FormData(e.target));fechar();render();avisar('Salvo neste aparelho.')}}catch(err){avisar(err.message,true)}
      };
    }
    function baixar(nome,dados,tipo='text/plain;charset=utf-8'){
      const a=document.createElement('a'),url=URL.createObjectURL(new Blob([dados],{type:tipo}));
      a.href=url;a.download=nome;root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
    }
    // Os arquivos vêm do pacote privado, sem consultar servidores de terceiros.
    function baixarImagem(nome,url) {
      const formato=/^data:(image\/(?:jpeg|png|webp|svg\+xml))(?:;charset=[\w-]+)?;base64,/i.exec(url);
      if(!formato)throw Error('A imagem está indisponível. Atualize o painel.');
      const tipo=formato[1],extensao=tipo==='image/svg+xml'?'svg':tipo==='image/jpeg'?'jpg':tipo.slice(6);
      const bytes=Uint8Array.from(atob(url.slice(formato[0].length)),c=>c.charCodeAt(0));
      baixar(nome+'.'+extensao,bytes,tipo);
    }
    function render(){
      $$('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===aba)));
      [inicio,catalogo,pedidos,atendimento,canais,identidade,combinacoes,()=>PDDesempenho.render(main,d,produtos,M),instagram,mercado,comercial][aba]();
    }
    const indicador=(titulo,valor,nota)=>`<article class="kpi"><small>${titulo}</small><b>${valor}</b><span>${nota}</span></article>`;
    const O=PDOperacao;
    const regras=O.prompt+'\n\nAtalhos do Instagram\n'+O.temas.map(([pal,c,g])=>pal+' • '+g+' • '+c).join('\n')+'\n\nCatálogo • 15, 30 e 40 cm de lado\n'+produtos.map(m=>m.codigo+' • '+m.ambiente+(m.codigos?' • '+m.codigos.join(', '):'')).join('\n');
    const whats='https://wa.me/55'+O.linha;
    const rede='https://www.instagram.com/'+O.perfil+'/';
    const drive='https://drive.google.com/drive/folders/1sKh8ajBVAG0wxV3vppnlynPqAKnBrgI6';
    let documentoComercial;
    async function comercial(){
      main.innerHTML='<div role="status" class="cartao bloco">Carregando o plano, os anúncios e o simulador…</div>';
      const aviso=main.firstElementChild;
      try {
        documentoComercial??=op.comercial();
        const html=await documentoComercial;
        if(!op.autorizado()||!host.isConnected||aba!==10||aviso!==main.firstElementChild)return;
        const quadro=document.createElement('iframe');
        quadro.title='Plano comercial, Mercado Livre e simulador';
        quadro.setAttribute('sandbox','allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox');
        quadro.setAttribute('referrerpolicy','no-referrer');
        quadro.style.cssText='display:block;width:100%;height:76vh;height:76dvh;min-height:440px;border:0;border-radius:12px;background:#fff';
        quadro.srcdoc=html;
        main.replaceChildren(quadro);
      } catch {
        documentoComercial=undefined;
        if(aba===10&&aviso===main.firstElementChild)aviso.innerHTML='Não foi possível abrir o plano comercial. Confira a conexão e a sessão. '+btn('aba','Tentar novamente','',10);
      }
    }
    function comando(){
      const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
      const abertos=d.pedidos.filter(p=>!M.etapas.slice(-2).includes(p.etapa));
      const vencidos=abertos.filter(p=>p.retorno&&p.retorno<=hoje);
      const fabricar=abertos.filter(p=>['Pagamento conferido','Produção'].includes(p.etapa));
      const pecas=fabricar.reduce((s,p)=>s+O.montar(p.linhas,produtos).total,0);
      const fila=[...abertos].sort((a,b)=>(a.retorno||'9999').localeCompare(b.retorno||'9999'));
      return `<section class="pd-comando"><div class="pd-assinatura cartao"><div><div class="rotulo">IMPRESILK / PLACAS DEMONSTRATIVAS</div><h2>Painel de comando</h2><p>${O.material} · 15 × 15, 30 × 30 e 40 × 40 cm</p></div><div class="acoes">${btn('novo','+ Atendimento','primario')}${btn('aba','CRM e pedidos','',2)}${btn('aba','Plano • Mercado Livre • Simulador','',10)}</div></div>
      <div class="grade pd-numeros">${indicador('Retornos até hoje',vencidos.length,'Inclui atrasados')}${indicador('Consultas',fila.filter(p=>p.etapa==='Consulta').length,'A orçar')}${indicador('Placas a produzir',pecas,'Pagas ou em produção')}${indicador('Expedição',fila.filter(p=>p.etapa==='Expedição').length,'Pedidos a acompanhar')}</div>
      <div class="dupla"><section class="cartao bloco"><div class="cab"><h3>Próximos atendimentos</h3>${btn('aba','Ver todos','texto',2)}</div>
      ${fila.slice(0,5).map(p=>`<div class="pd-fila"><div><b>${h(p.ref)}</b><small>${h(p.crm?.responsavel||'Equipe')} · ${p.origem} · ${p.etapa} · ${p.retorno?p.retorno.split('-').reverse().join('/'):'Sem retorno marcado'}</small><small>${h(p.crm?.nota)}</small></div>${btn('ficha',p.linhas.length?'Conferir':'Qualificar','',p.id)}</div>`).join('')||'<p>Sem atendimentos em aberto no CRM. Registre a primeira consulta com a referência da conversa.</p>'}
      <small>Indicadores dos registros da Central. Sem importação automática de mensagens ou vendas.</small></section>
      <aside class="cartao bloco"><h3>Canais da marca</h3><div class="pd-canais">${link(loja(),'Vitrine')}${link(rede,'Instagram')}${link(whats,'WhatsApp da loja')}${link(drive,'Google Drive')}</div><p>WhatsApp no site · (38) 99864-7971<br>Plá em simulação · Mubi por conferência</p>
      <div class="acoes">${btn('aba','Testar atendimento','',3)}${btn('aba','Mais vendidos','',7)}</div></aside></div></section>`;
    }
    function conferirPedido(id){
      const p=d.pedidos.find(p=>p.id===id);
      if(!p)throw Error('Pedido não localizado.');
      if(!p.linhas.length)return pedido(id);
      const pacote=O.pedido(p,produtos);
      const apto=p.crm?.aprovado&&M.etapas.slice(3,6).includes(p.etapa);
      editar('Conferência · '+p.ref,`<p>${apto?'Pagamento e especificação registrados. Confira a OS na Impresilk.':'Prévia comercial. Produção bloqueada até conferir medidas e pagamento.'}</p>
      <pre>${h(pacote.ficha)}</pre>
      <div class="acoes">${btn('pedido','Editar pedido','primario',id)}${apto?btn('exportar','Ficha para Mubi','',''+id):''}</div>
      <p>${p.crm?.os?'OS informada pela equipe · '+h(p.crm.os):'Sem OS vinculada'} · Exportar não grava no ERP.</p>
      <h3>Conferência por WhatsApp</h3><pre>${h(pacote.mensagem)}</pre>
      ${campo('destino','Celular do cliente com DDD · não será salvo','','tel','maxlength="16" placeholder="DDD + número"')}
      <div class="acoes">${btn('conversar','Preparar conversa','',id)}<span id="abrir-conversa"></span></div><small>Confira o destinatário e a conta de envio no WhatsApp antes de enviar.</small>`);
      modal.querySelector('[name=destino]').oninput=()=>$('#abrir-conversa').textContent='';
    }
    function inicio(){
      const publicado=k=>k==='conta'||k==='importar';
      const concluida=k=>publicado(k)||d.tarefas[k];
      const marcadas=M.tarefas.filter(t=>concluida(t[0])).length;
      const prox=M.tarefas.find(t=>!concluida(t[0]));
      const emAberto=d.pedidos.filter(p=>!M.etapas.slice(-2).includes(p.etapa));
      const precos=Object.values(d.itens).filter(x=>x.preco>0).length;
      const abertos=new Set($$('details[open]').map(e=>e.id));
      const ativo=M.fases.find(f=>f[3].includes(prox));
      main.innerHTML=comando()+`<div class="resumo"><div class="intro">
        <div class="rotulo">PLACAS DEMONSTRATIVAS</div>
        <h1>${slogan}</h1>
        <p>Consulte modelos e kits, prepare orçamentos e acompanhe os pedidos da Impresilk.</p>
        <div class="acoes">${btn('aba','Ver catálogo','primario',1)}${btn('aba','Ver kits','',6)}${btn('aba','Instagram','',8)}</div>
        <div class="pd-loja">Catálogo publicado sob consulta · Começo · R$ 0/mês ${link(loja(),'Abrir loja')} ${link(admin,'Painel da loja')}</div></div>
        <figure class="mosaico"><img class="pd-capa" alt="Caixa e placa de sala de estar sobre uma amostra de piso" src="${h(C.capa)}"><figcaption>Imagem ilustrativa</figcaption></figure></div>
        <div class="grade indicadores">${indicador('Catálogo',produtos.length+' produtos',C.modelos.length+' avulsas · '+C.kits.length+' kits')}${indicador('Preços preenchidos',precos+' / '+todos.length,'Variações do catálogo')}${indicador('Em andamento',emAberto.length,'Consultas e pedidos registrados')}${indicador('Plano de abertura',marcadas+' / '+M.tarefas.length,'Tarefas concluídas')}</div>
        <section class="dupla"><div>
        ${tit('Plano de 30 dias','Prazos e responsáveis sugeridos a partir do início da operação.')}
        <div class="cartao plano">${M.fases.map(([id,nome,prazo,lista])=>{
          const feitas=lista.filter(t=>concluida(t[0])).length;
          return `<details id="fase${id}" ${abertos.has('fase'+id)||(!abertos.size&&ativo?.[0]===id)?'open':''}><summary><span class="numero">${id}</span><span>${nome}<small>${prazo}</small></span><span class="contagem">${feitas}/${lista.length}</span></summary>
          ${lista.map(([k,t,r,ajuda])=>`<label class="tarefa"><input type="checkbox" data-tarefa="${k}" ${concluida(k)?'checked':''} ${publicado(k)?'disabled':''}><span><b>${t}</b> <em>${r}</em><small>${ajuda}</small></span></label>`).join('')}</details>`;
        }).join('')}</div></div>
        <aside><article class="escuro cartao"><div class="rotulo">${prox?'PRÓXIMA AÇÃO':'REVISÃO'}</div>
        <h3>${prox?.[1]||'Revisar a operação'}</h3><p>${prox?.[3]||'Confira os indicadores e revise os pontos de melhoria.'}</p>
        <progress max="${M.tarefas.length}" value="${marcadas}" aria-label="Progresso"></progress></article>
        <article class="cartao bloco"><h3>Da consulta à entrega</h3><ol><li><b>Instagram e loja</b><br>Apresentar os ambientes e captar o interesse.</li><li><b>WhatsApp Business · DDD 38</b><br>Identificar modelo, medida e quantidade. Passar a cotação para a equipe.</li><li><b>Comercial e financeiro</b><br>Validar frete, proposta, pagamento e nota pela Impresilk.</li><li><b>Produção e expedição</b><br>Conferir a peça, embalar, registrar rastreio e acompanhar a entrega.</li></ol>${btn('aba','Configurar canais','',4)}</article></aside></section>`;
      $$('[data-tarefa]').forEach(c=>c.onchange=()=>{
        try{atualizar(x=>x.tarefas[c.dataset.tarefa]=c.checked);inicio();$('[data-tarefa="'+c.dataset.tarefa+'"]').focus({preventScroll:true})}
        catch(e){c.checked=!c.checked;avisar(e.message,true)}
      });
    }
    function identidade() {
      main.innerHTML=tit('Marca','Placas Demonstrativas · Identidade aprovada',btn('aba','Ver carrosséis','primario',8))+
        `<article class="pd-assinatura cartao"><div><div class="rotulo">SLOGAN</div><h2>${slogan}</h2></div>
          <div class="pd-paleta"><span>Preto #141516</span><span>Amarelo #FFCB26</span><span>Poppins</span></div>
        </article>
        <div class="pd-duas">${Object.entries(artes).map(([id,a])=>{
          const tipo=a.url.startsWith('data:image/svg+xml')?'SVG':a.url.slice(11,a.url.indexOf(';')).toUpperCase();
          return `<article class="cartao pd-arte"><div class="pd-amostra ${id}"><img src="${h(a.url)}" alt="${id==='capa'?'Imagem ilustrativa da embalagem':'Placas Demonstrativas · '+a.nome}"></div>
          <div class="pd-legenda"><h3>${a.nome}</h3>${btn('arte','Baixar '+tipo,'',id)}</div></article>`;
        }).join('')}</div>`;
    }
    function instagram(){
      main.innerHTML=tit('Instagram','Série do Plá publicada. Abaixo, arquivos dos primeiros estudos.',
        `<div class="acoes">${btn('texto','Bio e calendário','','instagram')}${btn('arte','Foto de perfil','','perfil')}</div>`)+
        '<div class="acoes">'+['DhDzsXaPUt6','DhDz2KPOWaQ','DhDz5tfBY_z','DhDz-_rB0-C','DhD0ENSvQXS','DhD0G3Ch7LT','DhD0PdtOlhz','DhD0U6ps3HW'].map((id,i)=>link(rede+'p/'+id+'/',O.temas[i][2])).join('')+'</div>'+
        C.posts.map((p,i)=>`<article class="cartao bloco pd-post">
          <div class="cab"><div><div class="rotulo">CARROSSEL 0${i+1} · ${p.slides.length} TELAS</div><h3>${h(p.titulo)}</h3></div>
          <div class="acoes">${i===0?link(loja(),'Abrir loja'):i===1?pagina('KIT01','Abrir KIT01'):i===2?pagina('KIT07','Abrir KIT07'):''}${btn('legenda','Baixar legenda','primario',i)}</div></div>
          <div class="pd-social"><div class="pd-telas">${p.slides.map((s,j)=>`
            <figure class="pd-slide"><img src="${h(s.url)}" alt="${h(s.alt)}" width="1080" height="1350" loading="lazy">
            <figcaption>${btn('slide','Baixar tela '+(j+1),'',i+'-'+j)}
            <details><summary>Texto alternativo</summary><p>${h(s.alt)}</p></details></figcaption></figure>`).join('')}</div>
            <div class="pd-texto"><b>Legenda</b><p>${h(p.legenda)}</p></div></div></article>`).join('');
    }
    function mercado(){
      const lista=C.concorrentes.map(c=>{
        const url=https(c.instagram),fonte=https(c.fonteInstagram);
        const perfil=fonte&&url.match(/^https:\/\/(?:www\.)?instagram\.com\/([a-z0-9._]{1,30})\/?$/i)?.[1];
        return {nome:c.nome,tipo:c.tipo,produto:c.produto,preco:c.preco,nota:c.nota,site:https(c.site),fonte,url,perfil,
          responsavel:c.responsavel,registro:/^https:\/\/www\.econodata\.com\.br\/consulta-empresa\/\d{14}-[a-z\d-]+$/.test(c.fonteResponsavel)?https(c.fonteResponsavel):''};
      });
      const tipos=[...new Set(lista.map(c=>c.tipo))];
      main.innerHTML=tit('Mercado','Referências de produtos e perfis comerciais. Os preços observados podem mudar e não indicam volume de vendas.')+
        `<div class="filtros">
          ${campo('buscaMercado','Buscar empresa, produto ou perfil','','search','placeholder="Ex.: MDF ou pisos"')}
          ${selecao('tipoMercado','Concorrência','<option value="" selected>Todos os tipos</option>'+tipos.map(t=>`<option value="${h(t)}">${h(t)}</option>`).join(''))}
          <label class="pd-filtro-perfil"><input type="checkbox" name="comPerfil">Com Instagram confirmado</label>
          <span class="resultado" aria-live="polite"></span></div>
          <div class="pd-duas pd-mercado"></div>`;
      const busca=$('[name=buscaMercado]'),tipo=$('[name=tipoMercado]'),comPerfil=$('[name=comPerfil]');
      function filtrar(){
        const termo=norm(busca.value.trim());
        const visiveis=lista.filter(c=>(!tipo.value||c.tipo===tipo.value)&&(!comPerfil.checked||c.perfil)
          &&norm([c.nome,c.produto,c.perfil?'@'+c.perfil:''].join(' ')).includes(termo));
        $('.resultado').textContent=visiveis.length+' de '+lista.length+' empresas';
        $('.pd-mercado').innerHTML=visiveis.map(c=>`<article class="cartao bloco pd-concorrente">
          <div class="rotulo">${h(c.tipo)}</div><h3>${h(c.nome)}</h3>
          <p>${h(c.produto)}</p><b>${h(c.preco)}</b><p>${h(c.nota)}</p>
          ${c.responsavel&&c.registro?`<p>${h(c.responsavel)} · ${link(c.registro,'Fonte societária')}</p>`:''}
          <div class="acoes">${link(c.site,'Fonte do produto')}
          ${c.perfil?link(c.url,'@'+c.perfil)+link(c.fonte,'Fonte do perfil'):'<small>Instagram sem confirmação</small>'}</div>
        </article>`).join('')||'<p>Nenhuma empresa encontrada. Revise os filtros.</p>';
      }
      busca.oninput=tipo.onchange=comPerfil.onchange=filtrar;
      filtrar();
    }
    function combinacoes(){
      main.innerHTML=tit('Kits',`${C.kits.length} opções · ${C.kits.flatMap(k=>k.variantes).length} variações. Escolha uma medida para todas as placas de cada kit.`,btn('kitsCSV','Referência em CSV'))+
        `<article class="cartao pd-piloto"><div><img src="${C.conceito}" alt="Ilustração de quatro placas de mostruário de armários"><small>Conceito ilustrativo gerado com IA. As artes do catálogo estão abaixo.</small></div>
        <div class="bloco"><div class="rotulo">PRIMEIRO TESTE SUGERIDO</div><h3>Armários e pisos</h3>
        <p>Compare o KIT07 com as placas de armários avulsas. Em paralelo, teste o KIT01 com lojas de pisos. Use a mesma duração e acompanhe o número de consultas, pedidos pagos e placas por pedido.</p>
        <div class="acoes">${btn('produto','Ver KIT07','primario','KIT07')}${btn('aba','Mais vendidos','',7)}${btn('aba','Ver mercado','',9)}</div></div></article>
        <div class="pd-marcas">${C.kits.map(k=>`<section class="cartao bloco"><div class="rotulo">${k.codigo} · ${k.codigos.length} PLACAS</div>
          <h3>${h(k.nome)}</h3><b>${h(k.publico)}</b><p>${h(k.descricao)}</p>${composicao(k)}
          <p>${h(k.hipotese)}</p><div class="acoes">${pagina(k.codigo)}${btn('produto','Ficha e preço','',k.codigo)}${btn('novo','+ Orçamento','primario',k.codigo)}</div></section>`).join('')}</div>
        <div class="nota"><b>Cadastro manual no plano Começo</b><p>Use o CSV como referência. Antes de confirmar um kit, confira o saldo de cada placa na medida escolhida. Registre o SKU do conjunto no orçamento.</p>
        ${link(admin,'Painel da loja')}</div>`;
    }
    function composicao(k){
      return `<div class="pd-componentes">${k.codigos.map(c=>{
        const m=C.modelos.find(p=>p.codigo===c);
        return `<figure><img src="${img(m.imagem)}" alt="${h(m.ambiente)}"><figcaption>${m.codigo}</figcaption></figure>`;
      }).join('')}</div>`;
    }
    function catalogo(){
      main.innerHTML=tit('Catálogo',`${C.modelos.length} modelos publicados sob consulta no plano Começo. Abra uma placa para ver a foto, a descrição e os códigos de cada medida.`,btn('csv','Cadastro na Nuvemshop','primario'))+
        `<div class="filtros">${campo('busca','Buscar por código ou ambiente',busca,'search','placeholder="Ex.: bancada ou PDM02"')}
          ${selecao('categoria','Categoria',opts(['Todas as categorias',...grupos],grupo))}<span class="resultado" aria-live="polite"></span></div>
          <div class="produtos grade"></div>`;
      function lista(){
        const visiveis=C.modelos.filter(p=>(!grupo||p.categoria===grupo)&&norm([p.codigo,p.ambiente,p.categoria].join(' ')).includes(norm(busca.trim())));
        $('.resultado').textContent=visiveis.length+' de '+C.modelos.length+' modelos';
        $('.produtos').innerHTML=visiveis.map(p=>`<button class="produto cartao" data-acao="produto" data-valor="${p.codigo}">
        <img src="${img(p.imagem)}" alt=""><span class="conteudo"><small>${h(p.codigo)} · ${h(p.categoria)}</small><b>${h(p.ambiente)}</b><span>${p.variantes.filter(v=>d.itens[v.sku]?.preco).length}/${p.variantes.length} preços definidos  ↗</span></span></button>`).join('')||'<p>Nenhum modelo encontrado. Confira o código ou a categoria.</p>';
      }
      $('[name=busca]').oninput=e=>{busca=e.target.value;lista()};
      $('[name=categoria]').onchange=e=>{grupo=e.target.selectedIndex?e.target.value:'';lista()};lista();
    }
    function produto(codigo) {
      const p=produtos.find(x=>x.codigo===codigo);
      editar(codigo+' · '+p.ambiente,`<div class="ficha"><img src="${img(p.imagem)}" alt="${h(p.ambiente)}"><div><b>${h(p.categoria)} · ${p.codigos?p.codigos.length+' placas por kit':'pág. '+p.pagina}</b><p>${h(p.descricao)}</p>
        <div class="acoes">${pagina(codigo)}${btn('novo','+ Orçamento','',codigo)}${p.codigos?'':btn('foto','Baixar imagem','',codigo)}</div></div></div>${p.codigos?composicao(p):''}
        <details class="pd-manual"><summary>Cadastro manual · Plano Começo</summary>
        <p>Identificação</p><b>${h(p.codigos?'Kit '+codigo+' | '+p.nome:'Placa demonstrativa '+codigo+' | '+p.ambiente)}</b>
        <p>Variação por tamanho</p>${p.variantes.map(({sku,ladoCm:n})=>`<div>${n} × ${n} cm · <b>${h(sku)}</b></div>`).join('')}
        <p>Página publicada com preço sob consulta. Confirme estoque, preço e frete antes de fechar a venda. ${link(admin,'Painel da loja')}</p>
        ${p.codigos?'<div class="acoes">'+p.codigos.map(c=>btn('foto','Baixar '+c,'',c)).join('')+'</div>':''}</details>
        <p>Os valores abaixo ficam na Central. Atualize a loja manualmente se decidir liberar a compra direta.</p>
        ${p.variantes.map(({sku,ladoCm:n},i)=>{
          const v=d.itens[sku]||{};
          return `<details class="variante" data-sku="${sku}" ${i===0?'open':''}><summary>${n} × ${n} cm · ${sku}<span class="contagem">${brl(v.preco)}</span></summary>
            <div class="grade campos">
              ${campo(sku+'c','Custo com embalagem (R$)',decimal(v.custo),'text','inputmode="decimal"')}
              ${campo(sku+'p','Preço unitário (R$)',decimal(v.preco),'text','inputmode="decimal"')}
              ${campo(sku+'t','Taxas e impostos (%)',decimal(v.taxas),'text','inputmode="decimal"')}
              ${campo(sku+'g','Peso embalado (g)',v.peso,'number','min="1" max="999999"')}
              ${campo(sku+'e','Pacote em cm (A × L × C)',v.embalagem,'text','maxlength="60"')}
              ${campo(sku+'d','Produção (dias úteis)',v.prazo,'number','min="0" max="365"')}
              ${campo(sku+'m','Material e acabamento',v.material||O.material,'text','maxlength="110"')}
            </div><p class="saldo"></p></details>`;
        }).join('')}`,'Salvar fichas',f=>{
          atualizar(x=>{
            for(const {sku:s} of p.variantes){
              const val=k=>f.get(s+k).trim(), num=k=>val(k)===''?null:Number(val(k));
              const item={custo:M.centavos(val('c')),preco:M.centavos(val('p')),taxas:M.centavos(val('t')),peso:num('g'),embalagem:val('e'),prazo:num('d'),material:val('m')};
              if(item.preco===0||item.taxas>10000)throw Error('Use preço maior que zero e taxas entre 0 e 100%.');
              if(Object.values(item).some(v=>v!==null&&v!=='')) x.itens[s]=item;
              else delete x.itens[s];
            }
          });
        });
      $$('[data-sku]').forEach(el=>{
        function saldo(){
          const out=el.querySelector('.saldo');
          try{
            const [c,preco,t]=['c','p','t'].map(k=>M.centavos(el.querySelector('[name="'+el.dataset.sku+k+'"]').value));
            const sobra=Math.round(preco*(1-t/10000))-c;
            out.textContent=c!=null&&preco>0&&t!=null&&t<=10000?`Após custo e taxas, sobram ${brl(sobra)} por ${p.codigos?'kit':'peça'} (${(100*sobra/preco).toFixed(1).replace('.',',')}%). Frete e demais despesas à parte.`:'Preencha custo, preço e taxas para simular a margem.';
          }catch{out.textContent='Confira os valores informados.'}
        }
        el.oninput=saldo;saldo();
      });
    }
    function arquivos(){
      const [piloto,...resto]=C.modelos;
      editar('Cadastro manual na Nuvemshop',`<p>Catálogo publicado no plano Começo, R$ 0 por mês. Os ${produtos.length} produtos já estão na loja em três medidas, sob consulta. Para fazer alterações, procure cada cadastro pelo código.</p>
        <div class="acoes">${link(admin,'Painel da loja')}${link(loja(),'Abrir loja')}</div>
        <h3>1. Conferir ${h(piloto.codigo)}</h3><p>Confira foto e descrição. Cada tamanho tem seu próprio SKU. ${pagina(piloto.codigo)}</p>
        ${btn('lote','Baixar '+piloto.codigo+' · '+piloto.variantes.length+' SKUs','',1)}
        <h3>2. Demais fichas</h3><p>Consulte os códigos antes de preparar o orçamento. As planilhas de referência trazem produtos ocultos e não enviam dados à loja.</p>
        <div class="acoes">${btn('lote','Outros '+resto.length+' modelos · '+resto.flatMap(m=>m.variantes).length+' SKUs','',2)}${btn('kitsCSV','Referência de '+C.kits.length+' kits')}</div>`);
    }
    function pedidos(){
      const pagos=d.pedidos.filter(p=>M.etapas.slice(3,7).includes(p.etapa));
      const ativos=d.pedidos.filter(p=>!M.etapas.slice(-2).includes(p.etapa));
      const soma=pagos.reduce((v,p)=>v+p.total,0);
      main.innerHTML=tit('Orçamentos e pedidos','Registre a consulta e use Conferir para abrir a mensagem ou a ficha de produção. O pagamento deve ser conferido no canal de recebimento.',btn('novo','+ Orçamento','primario'))+
        `<div class="grade indicadores">${indicador('Em andamento',ativos.length,'Até a expedição')}${indicador('Pagamento conferido',pagos.length,'Inclui os entregues')}${indicador('Valor dos pagos',pagos.length?brl(soma):'Sem dados','Total registrado')}${indicador('Ticket médio',pagos.length?brl(soma/pagos.length):'Sem dados','Por pedido pago')}</div>
        <div class="filtros">${selecao('status','Filtrar por etapa',opts(['Todas as etapas',...M.etapas],filtro))}</div><div class="cartao lista"></div>`;
      function lista(){
        const ps=d.pedidos.filter(p=>!filtro||p.etapa===filtro);
        $('.lista').innerHTML=ps.map(p=>`<div class="pd-fila"><button class="linha" data-acao="pedido" data-valor="${p.id}"><span><b>${h(p.ref)}</b><small>${data(p.criado)} · ${p.origem}${p.retorno?' · Retorno '+p.retorno.split('-').reverse().join('/'):''}</small></span><span>${p.linhas.map(l=>l.qtd+' × '+l.sku).join(' · ')}</span><em>${p.etapa}</em><b>${brl(p.total)} ›</b></button>${btn('ficha',p.linhas.length?'Conferir':'Qualificar','',p.id)}</div>`).join('')||
        `<div class="vazio"><b>${filtro?'Nenhum registro nesta etapa':'O primeiro pedido começa com uma consulta.'}</b><p>Registre uma referência interna, o canal de origem, os modelos e as quantidades.</p>${btn('novo','Registrar orçamento')}</div>`;
      }
      $('[name=status]').onchange=e=>{filtro=e.target.selectedIndex?e.target.value:'';lista()};lista();
    }
    function pedido(id,codigo){
      const p=d.pedidos.find(x=>x.id===id);
      function linha(l) {
        return `<div class="item">${selecao('sku','Modelo e tamanho','<option value="" disabled '+(!l?.sku?'selected':'')+'>Selecione a medida</option>'+produtos.map(m=>`<optgroup label="${h(m.ambiente)}">${m.variantes.map(v=>`<option value="${v.sku}" ${v.sku===l?.sku?'selected':''}>${m.codigo} · ${v.ladoCm} × ${v.ladoCm} cm</option>`).join('')}</optgroup>`).join(''))}
          ${campo('qtd','Qtd.',l?.qtd??1,'number','min="1" max="99999" required')}${btn('retirar','Retirar','texto')}</div>`;
      }
      editar(p?'Editar orçamento':'Novo orçamento',`<p>Use um código de atendimento ou de pedido. Guarde dados pessoais apenas nos canais próprios da loja.</p>
        <div class="grade campos">${campo('ref','Referência interna',p?.ref,'text','required maxlength="70" placeholder="Ex.: COT-001"')}
          ${selecao('origem','Origem',opts(M.origens,p?.origem))}${selecao('etapa','Etapa',opts(M.etapas,p?.etapa))}
          ${campo('retorno','Próximo contato',p?.retorno,'date')}</div>
        <div class="grade campos">${campo('responsavel','Responsável',p?.crm?.responsavel,'text','maxlength="45"')}${campo('os','Número da OS no Mubi',p?.crm?.os,'text','maxlength="20" inputmode="numeric"')}</div>
        ${campo('nota','Próxima ação · sem dados pessoais',p?.crm?.nota,'text','maxlength="240"')}
        <label class="confirmacao"><input type="checkbox" name="pendente" ${p&&!p.linhas.length?'checked':''}>Consulta sem modelo ou medida. Registrar só o atendimento.</label>
        <small>${codigo?'Modelo sugerido · '+h(codigo)+' · ':''}${O.material}</small><div id="linhas">${(p?.linhas?.length?p.linhas:[{sku:''}]).map(linha).join('')}</div>
        ${btn('somar','+ Outro modelo ou medida','texto')}
        <div class="nota" id="estimativa"></div>
        ${campo('total','Total da proposta com frete (R$)',decimal(p?.total),'text','inputmode="decimal" placeholder="Pendente"')}
        <div id="corte" class="nota" aria-live="polite"></div>
        <label class="confirmacao aceite"><input type="checkbox" name="aprovado" ${p?.crm?.aprovado?'checked':''}>Cliente confirmou modelos, medidas, quantidades e composição.</label>
        <label class="confirmacao pgto" hidden><input type="checkbox" name="conferido">Conferi o recebimento diretamente na plataforma.</label>`,
        'Salvar orçamento',f=>{
          const etapa=f.get('etapa'), precisa=M.etapas.slice(3,7).includes(etapa);
          if(precisa&&!f.has('conferido'))throw Error('Confira o pagamento antes de registrar a etapa.');
          if(precisa&&!f.has('aprovado'))throw Error('Confirme a medida e a composição com o cliente.');
          const ref=f.get('ref').trim();
          if(!ref||d.pedidos.some(x=>x.id!==id&&norm(x.ref)===norm(ref)))throw Error('Use uma referência única para este atendimento.');
          const registro={id:p?.id||crypto.randomUUID(),criado:p?.criado||Date.now(),ref,origem:f.get('origem'),etapa,retorno:f.get('retorno'),total:M.centavos(f.get('total')),
            crm:{aprovado:f.has('aprovado'),os:(f.get('os')||'').trim(),responsavel:(f.get('responsavel')||'').trim(),nota:(f.get('nota')||'').trim()},
            linhas:f.getAll('sku').map((sku,i)=>({sku,qtd:Number(f.getAll('qtd')[i])}))};
          if(f.has('pendente')){
            if(p?.linhas.length||registro.linhas.some(l=>l.sku)||registro.total!==null||registro.crm.os||registro.crm.aprovado||!['Consulta','Cancelado'].includes(etapa))throw Error('Para salvar itens ou valores, desmarque a consulta sem medida.');
            registro.linhas=[];
          }else{
            if(f.getAll('qtd').length!==registro.linhas.length)throw Error('Selecione a medida de todas as linhas.');
            O.montar(registro.linhas,produtos);
          }
          if(p?.crm?.os&&JSON.stringify(p.linhas)!==JSON.stringify(registro.linhas))throw Error('Pedido vinculado. Confira e desvincule a OS antes de mudar os itens.');
          atualizar(x=>{if(p)x.pedidos[x.pedidos.findIndex(r=>r.id===id)]=registro;else x.pedidos.unshift(registro)});
          aba=2;filtro='';tela.scrollTop=0;
        });
      function redefinir(){ $('[name=aprovado]').checked=false; $('[name=conferido]').checked=false; calcular() }
      function calcular(){
        let certo=true, t=0;
        const pendente=$('[name=pendente]').checked;
        $('#linhas').hidden=!!pendente;
        $('#estimativa').hidden=!!pendente;
        $('#corte').hidden=!!pendente;
        $('[data-acao=somar]').hidden=!!pendente;
        $$('.item').forEach(l=>{const valor=d.itens[l.querySelector('select').value]?.preco, qtd=Number(l.querySelector('input').value);if(!valor||qtd<1||!Number.isInteger(qtd))certo=false;else t+=valor*qtd});
        $('#estimativa').textContent=certo?'Soma dos produtos pelas fichas, sem frete • '+brl(t):'Estimativa indisponível. Confira preços e quantidades.';
        try{
          const corte=O.montar($$('.item').map(l=>({sku:l.querySelector('select').value,qtd:Number(l.querySelector('input').value)})),produtos);
          $('#corte').textContent=corte.total+' peça(s) • '+corte.pecas.map(x=>x.quantidade+' × '+x.sku+' ('+x.largura_mm+' × '+x.altura_mm+' × 2 mm)').join(' • ');
        }catch{$('#corte').textContent='Escolha o tamanho de cada item e confira as quantidades.'}
        $('.pgto').hidden=!M.etapas.slice(3,7).includes($('[name=etapa]').value);
        const totalLinhas=$$('.item').length;
        $$('[data-acao=retirar]').forEach(b=>b.disabled=totalLinhas===1);
        $('[data-acao=somar]').disabled=totalLinhas>=todos.length;
      }
      $('[data-acao=somar]').onclick=()=>{
        const usados=new Set($$('#linhas select').map(s=>s.value));
        const sku=todos.find(c=>!usados.has(c));
        if(sku&&$$('.item').length<todos.length)$('#linhas').insertAdjacentHTML('beforeend',linha({sku:''}));
        redefinir();
      };
      $('#linhas').onclick=e=>{if(e.target.dataset.acao==='retirar'&&$$('.item').length>1){e.target.closest('.item').remove();redefinir()}};
      modal.querySelector('form').oninput=e=>{if(['sku','qtd','ref','pendente'].includes(e.target.name))redefinir();else calcular()};calcular();
    }
    function atendimento(){
      main.innerHTML=tit('Atendimento com IA','Comece com atendimento humano e zero respostas cobradas. A IA está em estudo. Nenhum serviço de IA contratado por este painel.')+`
        <article class="cartao bloco"><h3>Plá · Simulação por regras</h3>
        ${campo('pergunta','Mensagem de teste','','text','maxlength="240" placeholder="Ex.: MDF ou KIT01 30 x 30 cm"')}<p id="resposta" aria-live="polite"></p>
        <div class="acoes">${O.temas.map(([pal,k])=>btn('produto',pal,'',k)).join('')}</div></article>
        <div class="dupla"><div><article class="cartao bloco">
        <div class="rotulo">01 / CONFIGURAÇÃO</div><h3>Assistente de vendas</h3>
        <p>Revise os blocos de Preferências, Biblioteca e Atendimento humano. Use apenas o simulador enquanto a operação não aprovar a ativação e os custos.</p>
        <blockquote>Olá! Sou o assistente virtual da Placas Demonstrativas. Qual produto você quer mostrar aos clientes da sua loja?</blockquote>
        <div class="acoes">${btn('texto','Ler orientações','primario','atendimento')}${btn('baixar','Baixar instruções','','atendimento')}</div></article>
        <article class="cartao bloco"><div class="rotulo">02 / VALIDAÇÃO</div><h3>15 conversas para testar</h3>
        <p>Abra Chat › Configurações › Testar. A IA deve identificar modelo, medida e quantidade. A equipe assume preço, prazo, frete, personalização, pagamento e pós-venda. Se a transferência não funcionar, mantenha atendimento manual.</p>
        <div class="acoes">${btn('texto','Ver casos','','testes')}${btn('baixar','Baixar roteiro','','testes')}</div></article>
        <article class="cartao bloco"><div class="rotulo">03 / APÓS APROVAÇÃO</div><h3>Automação do WhatsApp</h3>
        <p>Teste o recebimento no WhatsApp Business e valide o portfólio da Meta. Depois da aprovação do piloto, confira o catálogo visível e conecte o WhatsApp em Canais. Só anuncie resposta automática no Instagram após validar a opção na conta.</p>
        ${link('https://atendimento.nuvemshop.com.br/pt_BR/configure-seu-assistente/como-conectar-meu-assistente-virtual-do-nuvem-chat-ao-whatsapp','Ver instruções oficiais')}</article></div>
        <aside><article class="cartao bloco"><h3>Simulador de custo mensal</h3>
        <p>Plano atual · Começo, R$ 0/mês. Compare o custo de respostas pagas. Esta simulação não ativa mensagens, altera o plano nem contrata serviços.</p>
        ${selecao('plano','Plano para simular',opts(M.planos,'Começo'))}
        ${campo('mensagens','Respostas cobradas no mês',0,'number','min="0" max="1000000" required')}
        <div class="nota" id="custo" role="status"></div>
        <div id="comparativo" aria-live="polite"></div>
        <p>Estimativa de 17/12/2026. Confira as tarifas antes de ativar. Linha, Meta, domínio, aplicativos e taxas de venda ficam à parte.</p>
        ${link('https://www.nuvemshop.com.br/planos-e-precos','Planos da Nuvemshop')}<br>${link('https://atendimento.nuvemshop.com.br/pt_BR/ativar-nuvem-chat/qual-o-custo-do-nuvem-chat','Tarifas do Nuvem Chat')}</article></aside></div>`;
      $('[name=pergunta]').oninput=e=>$('#resposta').textContent=O.orientar(e.target.value,produtos);
      function simular(){
        const plano=$('[name=plano]').value, qtd=$('[name=mensagens]');
        const n=Number(qtd.value);
        if(!qtd.value.trim()||!Number.isInteger(n)||n<0||n>1000000||qtd.validity?.valid===false){
          $('#custo').textContent='Digite um número inteiro de 0 a 1.000.000.';
          $('#comparativo').textContent='';
          return;
        }
        $('#custo').innerHTML=`<strong>${brl(M.custos(plano,n))}</strong><br>${brl(M.custos(plano,0))} pela loja + ${brl(M.custos(plano,1)-M.custos(plano,0))} por resposta.`;
        $('#comparativo').innerHTML=M.planos.map(p=>`<div class="pd-custo"><span>${h(p)}${p==='Começo'?' · atual':''}</span><b>${brl(M.custos(p,n))}</b></div>`).join('');
      }
      $('[name=plano]').onchange=simular;$('[name=mensagens]').oninput=simular;simular();
    }
    function canais(){
      const c=d.canais;
      main.innerHTML=tit('Canais de venda','Salve os destinos já confirmados. Os atalhos abrem a página oficial de cada canal.')+`
        <div class="dupla"><div>
        <article class="cartao bloco"><div class="rotulo">LOJA PUBLICADA</div><h3>Nuvemshop · Começo · R$ 0/mês</h3>
        <p>${produtos.length} produtos sob consulta. Registre os pedidos na Central para atualizar o ranking de vendas. Revise com a Impresilk os dados fiscais, o recebimento, a nota e o frete antes de vender.</p>
        <div class="acoes">${link(loja(),'Abrir loja')}${link(admin,'Painel da loja')}${btn('csv','Cadastro manual')}</div></article>
        <article class="cartao bloco"><h3>WhatsApp Business · DDD 38</h3><p>Botão publicado no site. A automação de mensagens depende da integração da conta empresarial.</p>
        <div class="acoes">${c.telefone?link('https://wa.me/55'+c.telefone,'Abrir WhatsApp'):''}${link('https://flexempresas.claro.com.br/','Claro Empresas')}${link('https://vivo.com.br/para-empresas/produtos-e-servicos/servicos-essenciais/movel/planos-lite','Vivo Empresas')}</div></article>
        <article class="cartao bloco"><h3>Instagram</h3><p>Oito segmentos publicados com o Plá. Comece atendendo as mensagens do Direct manualmente.</p>
        <div class="acoes">${btn('aba','Ver carrosséis','primario',8)}${btn('texto','Bio e calendário','','instagram')}${link(rede,'Abrir perfil')}</div></article>
        </div><aside><form id="canais" class="cartao bloco"><h3>Atalhos da operação</h3>
        <p>Este registro não cria contas nem conecta a IA.</p>
        ${campo('loja','URL pública da loja',loja(),'url','placeholder="https://…" maxlength="250"')}
        ${campo('telefone','WhatsApp dedicado',c.telefone||O.linha,'tel','placeholder="(38) 9XXXX-XXXX" maxlength="15"')}
        ${campo('instagram','Usuário do Instagram',c.instagram||O.perfil,'text','placeholder="@perfil" maxlength="31"')}
        <button type="submit" class="primario">Salvar atalhos</button></form></aside></div>`;
      $('#canais').onsubmit=e=>{
        e.preventDefault();
        const f=new FormData(e.target);
        try{
          atualizar(x=>x.canais={instagram:f.get('instagram').trim().replace(/^@/,''),telefone:f.get('telefone').replace(/[()\s-]/g,''),loja:f.get('loja').trim()});
          render();avisar('Atalhos salvos neste aparelho.');
        }catch(err){avisar(err.message,true)}
      };
    }
    async function restaurar(){
      const input=document.createElement('input');input.type='file';input.accept='.json';
      input.onchange=async()=>{
        try{
          const f=input.files[0];if(!f)return;
          if(f.size>5000000)throw Error('Confira o tamanho da cópia.');
          const novo=M.validar(JSON.parse(await f.text()));
          if(!confirm('Substituir os dados locais por esta cópia com '+novo.pedidos.length+' orçamentos?'))return;
          op.salvar(novo);d=novo;render();avisar('Cópia restaurada.');
        }catch{avisar('Cópia inválida ou gravação indisponível. Os dados atuais foram preservados.',true)}
      };
      input.click();
    }
    root.addEventListener('click',e=>{
      const b=e.target.closest('button[data-acao]');if(!b)return;
      const {acao:a,valor:v}=b.dataset;
      try{
        if(a==='sair')return sair();
        if(!op.autorizado())throw Error('A sessão mudou. Reabra o painel.');
        if(a==='fechar')fechar();
        if(a==='aba'){
          aba=Number(v);render();tela.scrollTop=0;
          $('nav button[aria-pressed="true"]').scrollIntoView({block:'nearest',inline:'nearest'});
        }
        if(a==='produto')produto(v);
        if(a==='pedido')pedido(v);
        if(a==='ficha')conferirPedido(v);
        if(a==='exportar'){
          const p=d.pedidos.find(x=>x.id===v);
          if(!p?.crm?.aprovado||!M.etapas.slice(3,6).includes(p.etapa))throw Error('Confira o pedido antes de exportar.');
          baixar('Placas-'+p.id+'.json',JSON.stringify(O.pedido(p,produtos),null,2),'application/json');
        }
        if(a==='conversar'){
          const tel=modal.querySelector('[name=destino]').value.replace(/[() -]/g,'');
          if(!/^[1-9]\d9\d{8}$/.test(tel)||tel===O.linha)throw Error('Confira o celular do cliente com DDD.');
          const pacote=O.pedido(d.pedidos.find(x=>x.id===v),produtos);
          $('#abrir-conversa').innerHTML=link('https://wa.me/55'+tel+'?text='+encodeURIComponent(pacote.mensagem),'Abrir WhatsApp');
        }
        if(a==='novo')pedido(null,v);
        if(a==='csv')arquivos();
        if(a==='lote')baixar(v==='1'?'01-Piloto-PDP04.csv':'02-Outros-'+(C.modelos.length-1)+'-modelos.csv',globalThis.gerarCsvNuvemshop(v==='1'?C.modelos.slice(0,1):C.modelos.slice(1)),'text/csv;charset=utf-8');
        if(a==='backup')baixar('Placas-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(d,null,2),'application/json');
        if(a==='restaurar'&&local)restaurar();
        if(a==='kitsCSV')baixar('Kits-independentes-ocultos.csv',C.csvKits,'text/csv;charset=utf-8');
        if(a==='arte')baixarImagem('Placas-Demonstrativas-'+artes[v].arquivo,artes[v].url);
        if(a==='foto')baixarImagem(v,img(produtos.find(p=>p.codigo===v).imagem));
        if(a==='slide'){
          const [i,j]=v.split('-'),slide=C.posts[i].slides[j];
          baixarImagem(slide.arquivo.replace(/\.jpg$/i,''),slide.url);
        }
        if(a==='legenda'){
          const post=C.posts[v];
          const textos=post.slides.map((s,j)=>`${j+1}. ${s.arquivo}\n${s.alt}`).join('\n\n');
          baixar('0'+(Number(v)+1)+'-legenda.txt',post.legenda+'\n\nORDEM E TEXTOS ALTERNATIVOS\n\n'+textos);
        }
        if(a==='texto'){
          editar(({instagram:'Instagram',testes:'Roteiro de testes',atendimento:'Configuração da IA'})[v],`<pre>${h(v==='atendimento'?regras:C[v])}</pre>${btn('baixar','Baixar texto','primario',v)}`);
        }
        if(a==='baixar')baixar('Placas-'+v+'.txt',v==='atendimento'?regras:C[v]);
      }catch(err){avisar(err.message,true)}
    });
    render();
    return sair;
  }
  globalThis.PDApp={abrir};
})();
