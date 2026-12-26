(() => {
  'use strict';
  const h = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const brl = n=>n==null?'A definir':(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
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
  const abas = ['Comando','Catálogo','CRM e pedidos','Atendimento IA','Canais','Marca','Kits','Histórico','Instagram','Mercado','Comercial','Vendas e previsão'];
  const icones={
    0:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
    1:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    2:'M3 4h18v16H3zM9 4v16M15 4v16M3 9h6m0 5h6m0-4h6',
    3:'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M7 9h10M7 13h5',
    4:'M6 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6M18 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6M18 16a3 3 0 1 1 0 6 3 3 0 0 1 0-6M8.6 10.5l6.8-4M8.6 13.5l6.8 4',
    5:'M3 5h18v14H3zM3 16l6-6 5 5 3-3 4 4M15 8h.01',
    6:'m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
    7:'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2',
    8:'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17.4 6.7h.01',
    9:'M3 19h18M3 14l6-6 4 4 7-7M14 5h6v6',
    10:'M4 4h16v16H4zM4 10h16M9 10v10m5-10v10M4 15h16',
    11:'M3 3v18h18M8 16v-4m5 4V5m5 11V9',
    busca:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
    mais:'M5 12h14M12 5v14',abrir:'M5 12h14m-6-6 6 6-6 6',ir:'M6 18 18 6M7 6h11v11',
    voltar:'M19 12H5l6-6M5 12l6 6',menu:'M3 6h18M3 12h18M3 18h18',fechar:'m6 6 12 12M6 18 18 6',
    tempo:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
    atualizar:'M21 4v6h-6M3 20v-6h6M3 10a9 9 0 0 1 17-1M21 14a9 9 0 0 1-17 1',
    revisar:'M12 3 2 20h20zM12 9v4m0 3v.2',confirmar:'M20 12a8 8 0 1 1-7-8M9 11l3 3 9-10',
    caixa:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',
    loja:'M4 11v10h16V11M3 7l2-4h14l2 4v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM9 21v-6h6v6',
    wa:'M7 20l-5 2 1.5-5A10 10 0 1 1 7 20M9 7l1.4 3-1.1 1.2a9 9 0 0 0 3.6 3.3l1.2-1.1 3 1.4q-.3 2.7-3.2 2.2a11 11 0 0 1-7-7.5Q6.7 7 9 7Z',
    sacola:'M4 7h16l1 14H3zM8 10V6a4 4 0 0 1 8 0v4',
    calendario:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2'
  };
  const ico=(id,n=18)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icones[id]}"/></svg>`;
  const atalho=(acao,valor,icone,texto,classe='')=>`<button type="button" data-acao="${acao}" data-valor="${h(valor)}" class="${classe}">${ico(icone)}${h(texto)}</button>`;
  const principais=[0,2,3], abasExtras=[1,6,11,10,9,4,8,5,7];
  const canaisEntrada=[['WhatsApp','wa'],['Instagram Direct',8],['Nuvemshop','loja'],['Mercado Livre','sacola']];
  const dataSP=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
  const dataBR=v=>v.split('-').reverse().join('/');
  function filas(estado,dia){
    const abertas=estado.crm_oportunidades.filter(o=>!['Fechado','Perdido','Cancelado'].includes(o.fase));
    const revisar=o=>!!(o.bloqueio||o.pendentes.length||o.fase==='Atendimento humano');
    const ranking=o=>revisar(o)?0:o.retorno&&o.retorno<dia?1:o.retorno===dia?2:3;
    abertas.sort((a,b)=>ranking(a)-ranking(b)||(a.retorno||'9999').localeCompare(b.retorno||'9999')||a.entrada.localeCompare(b.entrada)||a.ref.localeCompare(b.ref));
    const comSaldo=new Set(estado.itens_por_pedido.filter(i=>i.pagas>i.devolvidas).map(i=>i.ref));
    return {abertas,retornos:abertas.filter(o=>o.retorno&&o.retorno<=dia),revisao:abertas.filter(revisar),
      pagos:estado.crm_oportunidades.filter(o=>comSaldo.has(o.ref)).sort((a,b)=>b.entrada.localeCompare(a.entrada))};
  }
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
    const local=!!op.local;
    let aba=op.abrirCRM?2:op.abrirComercial?10:op.abrirPla?3:op.abrirVendas?11:0, busca='', grupo='', timer, relogio;
    const host=document.createElement('div');
    host.id='pd-painel';
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`${op.css?'<style>'+op.css+'</style>':'<link rel="stylesheet" href="'+op.base+'estilo.css?v=5aaba79d8ad7">'}
      <dialog class="painel" aria-label="Placas Demonstrativas">
        <header class="barra" id="areas">
          <div class="pd-logo"><img src="${h(img('logo.svg'))}" alt="Placas Demonstrativas">${atalho('menu','','fechar','','pd-alterna')}</div>
          <nav aria-label="Áreas da operação">
            <div class="pd-grupo"><div>Operação</div>${principais.map(i=>atalho('aba',i,i,abas[i])).join('')}</div>
            <details class="pd-mais"><summary>Mais / Referência</summary>
              ${abasExtras.map(i=>atalho('aba',i,i,abas[i])).join('')}
            </details>
          </nav>
          <div class="pd-origem">${!local?atalho('sair','','voltar','Central do Léo','voltar'):'Prévia de treinamento'}</div>
        </header>
        <button type="button" class="pd-velar" data-acao="menu" aria-label="Fechar menu" tabindex="-1"></button>
        <div class="faixa">
          <button type="button" class="pd-alterna" data-acao="menu" aria-label="Abrir menu" aria-controls="areas" aria-expanded="false">${ico('menu',21)}</button>
          <div class="pd-local"><strong>Impresilk</strong><span>/</span><span id="pd-atual"></span></div>
          <div class="pd-pesq">${ico('busca',17)}
            <input type="search" autocomplete="off" name="atalhoBusca" aria-label="Buscar atendimento, pedido ou produto" aria-controls="pd-encontrados" aria-expanded="false" placeholder="Buscar pedido, SKU ou ficha">
            <kbd>⌘ K</kbd>
            <div id="pd-encontrados" hidden></div>
          </div>
          <a class="dourado" href="${h(loja())}" target="_blank" rel="noopener noreferrer">${ico('loja',16)} Loja ${ico('ir',14)}</a>
          <button type="button" data-acao="novo" class="primario pd-novo" aria-label="Novo atendimento">${ico('mais')}<span>Atendimento</span></button>
        </div>
        <main class="largura"></main>
        <footer class="largura"><span>Placas Demonstrativas · Impresilk</span>${btn('backup','Cópia do histórico e ajustes','texto')}</footer>
        <div class="pd-mobile">${[[0,'Comando'],[2,'CRM'],[3,'Plá']].map(([i,nome])=>atalho('aba',i,i,nome)).join('')}${atalho('menu','','menu','Mais')}</div>
        <dialog class="editor"></dialog>
        <div class="aviso" role="status" aria-live="polite" hidden></div>
      </dialog>`;
    const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
    const tela=$('.painel'), main=$('main'), modal=$('.editor');
    const overflow=document.body.style.overflow;
    document.body.append(host);
    document.body.style.overflow='hidden';
    function sair(){ ultimaLeitura=null;clearInterval(relogio);clearTimeout(timer);modal.close();tela.close();host.remove();document.body.style.overflow=overflow; }
    tela.addEventListener('cancel',e=>{
      e.preventDefault();
      if(tela.classList.contains('menu-aberto'))alternar(false);
      else if(!resultados.hidden)ocultarBusca();
      else if(!local)sair();
    });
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
    function editar(titulo,html){
      tela.append($('.aviso'));
      modal.setAttribute('aria-label',titulo);
      modal.innerHTML=`<div class="cab"><h2>${h(titulo)}</h2>${btn('fechar','Fechar','texto')}</div>${html}`;
      if(!modal.open)modal.showModal();
      modal.scrollTop=0;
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
    let ultimaLeitura=null;
    const entrada=$('[name="atalhoBusca"]'), resultados=$('#pd-encontrados');
    const alternar=abrir=>{
      tela.classList.toggle('menu-aberto',abrir);
      $('.faixa .pd-alterna').setAttribute('aria-expanded',String(abrir));
      (abrir?$('.barra .pd-alterna'):$('.faixa .pd-alterna')).focus();
    };
    $('.barra .pd-alterna').setAttribute('aria-label','Fechar menu');
    function ocultarBusca(){
      resultados.hidden=true;
      entrada.setAttribute('aria-expanded','false');
      resultados.replaceChildren();
    }
    function buscar(){
      if(!op.autorizado())return ocultarBusca();
      const q=norm(entrada.value.trim());
      const resultadosBusca=[];
      if(q){
        const refs=new Set(ultimaLeitura?.eventos.filter(v=>[v.referenciaCanal,v.id].some(t=>norm(t).includes(q))).map(x=>x.ref));
        for(const o of ultimaLeitura?.crm_oportunidades||[]){
          if(resultadosBusca.length>=6)break;
          if(!refs.has(o.ref)&&![o.pedido,o.ref,o.os,...o.linhas.map(x=>x.sku)].some(t=>norm(t||'').includes(q)))continue;
          resultadosBusca.push(`<button type="button" data-acao="retomar" data-valor="${h(o.ref)}">${ico(3)}<span>${h(o.ref)} · ${h(o.canal)}<small>${h(o.proximo)}</small></span>${ico('abrir',15)}</button>`);
        }
        const skuExato=produtos.flatMap(p=>p.variantes).find(v=>norm(v.sku)===q);
        const correspondencias=produtos.filter(p=>norm([p.codigo,p.nome,p.categoria,...p.variantes.map(v=>v.sku)].join(' ')).includes(q));
        for(const p of correspondencias.slice(0,6)){
          const sku=skuExato?.sku||p.codigo;
          resultadosBusca.push(`<button type="button" data-acao="novo" data-valor="${h(sku)}">${ico(p.codigos?6:1)}<span>${h(sku)} · ${h(p.nome)}<small>Cotar ${skuExato?skuExato.ladoCm+' × '+skuExato.ladoCm+' cm':'e escolher medida'}</small></span>${ico('mais',15)}</button>`);
        }
      }
      if(!q)return ocultarBusca();
      resultados.innerHTML=(resultadosBusca.join('')||'<p>Nenhum resultado. Confira o código ou procure pelo modelo.</p>')+
        (ultimaLeitura?'':'<small>Consultando só o catálogo. Abra o CRM para consultar os atendimentos.</small>');
      resultados.hidden=false;
      entrada.setAttribute('aria-expanded','true');
    }
    async function consultar(comando,rev){
      const resposta=await op.transacao(comando,rev);
      if(host.isConnected&&op.autorizado()){
        if(!ultimaLeitura||resposta.revisao>=ultimaLeitura.revisao)ultimaLeitura=resposta;
        if(!resultados.hidden)buscar();
      }
      return resposta;
    }
    entrada.oninput=entrada.onfocus=buscar;
    const dentroBusca=el=>el?.closest?.('.pd-pesq');
    root.addEventListener('focusin',e=>{if(!dentroBusca(e.target))ocultarBusca()});
    root.addEventListener('pointerdown',e=>{if(!dentroBusca(e.target))ocultarBusca()});
    root.addEventListener('keydown',e=>{
      if(modal.open||e.target.closest?.('[data-pd-crm]')?.shadowRoot?.querySelector('dialog')?.open)return;
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();entrada.focus();entrada.select();return;
      }
      if(e.key==='Escape'&&!resultados.hidden){e.preventDefault();ocultarBusca();entrada.focus();ocultarBusca();return}
      if(!dentroBusca(e.target)||resultados.hidden)return;
      const opcoes=[entrada,...resultados.querySelectorAll('button')],idx=opcoes.indexOf(e.target);
      if(e.key==='Enter'&&idx===0&&opcoes.length===2){e.preventDefault();opcoes[1].click()}
      if(['ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();opcoes[(idx+(e.key==='ArrowUp'?-1:1)+opcoes.length)%opcoes.length].focus();
      }
    });
    function render(codigo,extra={}){
      $$('.barra nav button,.pd-mobile button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.acao==='aba'?Number(b.dataset.valor)===aba:abasExtras.includes(aba))));
      $('.pd-mais').open=abasExtras.includes(aba);
      $('#pd-atual').textContent=abas[aba];
      [inicio,catalogo,()=>crm(codigo,extra),atendimento,canais,identidade,combinacoes,historico,instagram,mercado,comercial,vendas][aba]();
    }
    function crm(codigo,extra){
      const elemento=document.createElement('section');
      elemento.setAttribute('data-pd-crm','');
      elemento.setAttribute('aria-label','CRM e pedidos');
      main.replaceChildren(elemento);
      import('./crm-ui.mjs?v=9f8bf0575608').then(m=>{
        if(!elemento.isConnected||!op.autorizado())return;
        if(typeof op.transacao!=='function')throw Error('Sessão indisponível.');
        return m.montar(elemento,{transacao:consultar,pla:op.pla,codigo,autorizado:op.autorizado,...extra});
      }).catch(()=>{
        if(elemento.isConnected)elemento.innerHTML='<div role="alert" class="cartao bloco">CRM indisponível. Verifique a sessão e reabra a aba CRM e pedidos.</div>';
      });
    }
    function historico(){
      PDDesempenho.render(main,d,C.historico,M);
      const cab=main.querySelector('.pd-vendas .cab');
      cab.querySelector('h2').textContent='Histórico de vendas';
      cab.querySelector('p').textContent='Registros anteriores ao CRM de 3 mm, somente para consulta. Novos pedidos e devoluções ficam em CRM e pedidos.';
      const atalho=cab.querySelector('button');
      atalho.dataset.acao='aba';
      atalho.dataset.valor='2';
      atalho.textContent='CRM e pedidos';
    }
    const indicador=(titulo,valor,nota)=>`<article class="kpi"><small>${titulo}</small><b>${valor}</b><span>${nota}</span></article>`;
    const O=PDOperacao;
    const regras=O.prompt+'\n\nAtalhos do Instagram\n'+O.temas.map(([pal,c,g])=>pal+' • '+g+' • '+c).join('\n')+'\n\nCatálogo • 30 × 30 e 40 × 40 cm • acrílico transparente de 3 mm\n'+produtos.map(m=>m.codigo+' • '+m.ambiente+(m.codigos?' • '+m.codigos.join(', '):'')).join('\n');
    const whats=()=>'https://wa.me/55'+(d.canais.telefone||O.linha);
    const rede=()=>'https://www.instagram.com/'+(d.canais.instagram||O.perfil)+'/';
    const drive='https://drive.google.com/drive/folders/1sKh8ajBVAG0wxV3vppnlynPqAKnBrgI6';
    let documentoComercial;
    async function vendas(){
      const el=document.createElement('section');
      el.className='pd-va';
      el.setAttribute('aria-label','Vendas e previsão');
      el.innerHTML='<p role="status">Consultando vendas validadas no CRM…</p>';
      main.replaceChildren(el);
      const vigente=()=>op.autorizado()&&el.isConnected&&aba===11;
      try{
        const [{montarVendas},estado,plano]=await Promise.all([
          import('./vendas-painel.mjs?v=ea2ead8bdbba'),consultar(),
          (documentoComercial??=op.comercial()).catch(()=>{documentoComercial=undefined;return null})
        ]);
        if(!vigente())return;
        const imagens=Object.fromEntries(produtos.map(p=>[p.codigo,img(p.imagem)]));
        montarVendas(el,{estado,metas:plano?.metas,hoje:dataSP(),imagens,baixar,vigente});
      }catch{
        if(vigente())el.innerHTML='<p role="alert">Não foi possível ler as vendas. Confira a conexão e a sessão.</p>'+btn('aba','Tentar novamente','',11);
      }
    }
    async function comercial(){
      main.innerHTML='<div role="status" class="cartao bloco">Carregando o plano comercial…</div>';
      const aviso=main.firstElementChild;
      try {
        documentoComercial??=op.comercial();
        const plano=await documentoComercial;
        if(!op.autorizado()||!host.isConnected||aba!==10||aviso!==main.firstElementChild)return;
        const {montarComercial}=await import('./crm-comercial.mjs');
        if(!op.autorizado()||!host.isConnected||aba!==10||aviso!==main.firstElementChild)return;
        const area=document.createElement('section');
        montarComercial(area,plano,{autorizado:op.autorizado});
        main.innerHTML=tit('Plano comercial','Acrílico de 3 mm · preços sob consulta · cenários internos',btn('aba','CRM e pedidos','primario',2))+
          '<div class="acoes">'+link('https://www.mercadolivre.com.br/simulador-de-custos','Simulador oficial do Mercado Livre')+'</div>';
        main.append(area);
      } catch {
        documentoComercial=undefined;
        if(aba===10&&aviso===main.firstElementChild)aviso.innerHTML='Não foi possível abrir o plano comercial. Confira a conexão e a sessão. '+btn('aba','Tentar novamente','',10);
      }
    }
    let filaAtual='abertas',limite=5;
    const tiposFila=[
      ['abertas','Em aberto',3,'Atendimentos ativos'],
      ['retornos','Retornos','tempo','Hoje ou em atraso'],
      ['revisao','Revisão humana','revisar','Aguardando a equipe'],
      ['pagos','Pedidos pagos','caixa','Com saldo de peças']
    ];
    function comando(){
      const data=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'long',day:'numeric',month:'long'}).format(new Date());
      return `<section class="pd-comando">
        <div class="pd-titulo"><div><h2>Painel de comando</h2><span>${data}</span></div>
          <div class="pd-sinc">${atalho('aba',11,11,'Vendas e previsão')}<small id="hora-pd"></small><button type="button" class="pd-giro" data-acao="sincronizar" title="Atualizar atendimentos" aria-label="Atualizar atendimentos">${ico('atualizar',16)}</button></div>
        </div>
        <section data-canais aria-label="Atendimento nos canais"></section>
        <section data-equipe aria-label="Fila da equipe"></section>
        <div data-resumo-crm role="status">Consultando o CRM…</div>
        <div class="pd-centro">
          <section class="pd-quadro"><div class="pd-sub"><h3>Fila de trabalho</h3>${btn('aba','Abrir CRM','texto',2)}</div>
            <div class="pd-lista" aria-live="polite"><p>Buscando atendimentos…</p></div>
          </section>
          <section class="pd-quadro"><div class="pd-sub"><h3>Iniciar atendimento</h3>${btn('novo','Outros canais','texto')}</div>
            <div class="pd-entradas">${canaisEntrada.map(([nome,id],i)=>`<button type="button" data-acao="entrada" data-valor="${nome}"><span class="rede cor${i}">${ico(id,20)}</span>${nome}${ico('abrir',16)}</button>`).join('')}</div>
            <div class="pd-pla-atalho">${atalho('aba',3,3,'Acompanhar o Plá')}</div>
          </section>
        </div>
        <div data-acompanhamento></div>
        <section class="pd-pilotos">
          <div class="pd-sub"><h3>Cotação rápida</h3>${btn('aba','Todos os kits','texto',6)}</div>
          <div class="pd-rapidos">${['KIT09','KIT10','KIT06'].map(c=>C.kits.find(p=>p.codigo===c)).map(p=>
            `<article><button class="pd-mini" type="button" data-acao="produto" data-valor="${p.codigo}"><img src="${h(img(p.imagem))}" alt=""><span><small>${p.codigo} · ${p.codigos.length} placas</small><strong>${h(p.nome)}</strong></span></button>${cotarMedida(p)}</article>`).join('')}</div>
          <small class="pd-nota">${O.material} · Preço e frete sob consulta</small>
        </section>
        <div class="pd-links">${link(loja(),'Vitrine')}${link(admin,'Nuvemshop')}${link(rede(),'Instagram')}${link(whats(),'WhatsApp da loja')}${link(drive,'Google Drive')}</div>
      </section>`;
    }
    function mostrarFila(){
      const area=$('[data-resumo-crm]'), lista=$('.pd-lista');
      if(!area||!ultimaLeitura||!op.autorizado())return;
      const hoje=dataSP(),porGrupo=filas(ultimaLeitura,hoje);
      area.innerHTML=`<div class="pd-medidas">${tiposFila.map(([id,titulo,icone,nota])=>
        `<button type="button" class="pd-resumo" data-acao="fila" data-valor="${id}" aria-pressed="${filaAtual===id}"><span>${titulo}${ico(icone,17)}</span><b>${porGrupo[id].length}</b><small>${nota}</small></button>`).join('')}</div>`;
      const linhas=porGrupo[filaAtual];
      const grupo=tiposFila.find(([id])=>id===filaAtual)[1];
      const vazio={abertas:'Nenhum atendimento em aberto',retornos:'Nenhum retorno pendente para hoje',revisao:'Nenhuma revisão pendente',pagos:'Nenhum pedido pago com saldo'};
      const dica={abertas:'Escolha um canal para começar ou abra uma cotação pelo catálogo.',retornos:'Os retornos agendados para hoje e os atrasados aparecem aqui.',revisao:'Fichas com divergências ou pedidos de ajuda aparecem aqui.',pagos:'Os pedidos entram aqui após a conferência do financeiro.'};
      lista.innerHTML=linhas.length?`<div class="pd-colunas"><span>${grupo}</span><span>Próximo passo</span><span>Retorno</span></div>`+
        linhas.slice(0,limite).map(o=>{
          const atraso=filaAtual!=='pagos'&&o.retorno&&o.retorno<hoje;
          const retorno=o.retorno===hoje?'Hoje':o.retorno?dataBR(o.retorno):'Sem data';
          return `<button type="button" class="pd-reg" data-acao="retomar" data-valor="${h(o.ref)}">
            <span><strong>${h(o.ref)}</strong><small>${h(o.canal)}</small></span>
            <span>${h(o.proximo)}<small>${h(o.segmento||o.fase)}</small></span>
            <span class="pd-data ${atraso?'pd-atraso':''}">${h(retorno)}</span>${ico('abrir',15)}</button>`;
        }).join('')+(linhas.length>limite?btn('maisFila','Ver mais atendimentos','texto'):''):
        `<div class="pd-vazia"><span>${ico(filaAtual==='pagos'?'caixa':'confirmar',26)}</span><strong>${vazio[filaAtual]}</strong><small>${dica[filaAtual]}</small></div>`;
    }
    const horario=v=>Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'Sem registro';
    function semaforo(s,rel){
      const canais=Array.isArray(s?.canais)?s.canais:[];
      const wa=canais.find(c=>c.id==='wa');
      const saldo=Number.isSafeInteger(wa?.limite)&&wa.limite>0&&Number.isSafeInteger(wa.reservadas)&&wa.reservadas>=0?Math.max(wa.limite-wa.reservadas,0):null;
      return `<div class="pd-semaforo pd-quadro">${['wa','ig'].map(id=>{
        const c=canais.find(x=>x.id===id);
        const info=typeof c?.habilitado==='boolean'&&typeof c?.pausado==='boolean'&&Array.isArray(c.pendencias)&&
          (!c.habilitado||!c.pendencias.length)&&(id!=='wa'||saldo!==null)&&
          (c.ultima===null||Number.isFinite(Date.parse(c.ultima)));
        const status=!info?'Sem confirmação':!c.habilitado?'Configuração pendente':c.pausado||id==='wa'&&saldo===0?'Pausado':'Ativo';
        const data=rel?.webhooks?.[id];
        return `<button type="button" data-acao="aba" data-valor="3"><span><b>${id==='wa'?'WhatsApp':'Instagram'}</b><em class="${status==='Ativo'?'pd-ativo':info?'pd-pausado':''}">${status}</em></span>
          <small>${data?'Última entrada':c?.ultima?'Última mensagem':'Última entrada'} · ${horario(data||c?.ultima)}</small></button>`
      }).join('')}
      <div><span>Saldo do Plá · WhatsApp <b>${saldo===null?'—':saldo.toLocaleString('pt-BR')}</b></span>
      <small>${saldo===null?'Limite não confirmado':'Tentativas disponíveis em 32 dias'}</small></div></div>`;
    }
    function linhasEquipe(itens,acao){
      return `<div class="pd-espera">${itens.map(({o,minutos,meta,passou,texto,horas},i)=>`<article>
        <div><button type="button" class="texto" data-acao="retomar" data-valor="${h(o.ref)}">${h(o.canal)} · ${h(o.segmento||o.responsavel)}</button>
        <small>${h(o.ref)} · ${h(o.proximo)}</small></div>
        <span class="${passou?'pd-atraso':''}">${horas?horas+'h':(minutos==null?'Sem horário':minutos+' min')+(meta?' / '+meta+' min':'')}</span>
        <button type="button" class="${acao==='assumir'?'primario':''}" data-operar="${acao}" data-indice="${i}">${acao==='assumir'?'Assumir e copiar':'Copiar rascunho'}</button>
        <details><summary>Revisar rascunho</summary><p>${h(texto)}</p></details></article>`).join('')}</div>`;
    }
    async function atualizarOperacao(ativa){
      const equipe=$('[data-equipe]'),visao=$('[data-acompanhamento]');
      const [status,relatorio]=await Promise.allSettled([op.pla('status'),op.pla('painel')]);
      if(!ativa())return;
      const rel=relatorio.value;
      $('[data-canais]').innerHTML=semaforo(status.value,rel);
      let grupos;
      try{grupos=O.painel(ultimaLeitura,rel)}
      catch{
        equipe.innerHTML='<p role="alert">Fila da equipe sem confirmação. Atualize os atendimentos.</p>';
        visao.replaceChildren();return;
      }
      const {fila,assumidas,retornos,ranking}=grupos;
      equipe.innerHTML=`<div class="pd-quadro"><div class="pd-sub"><h3>Aguardando equipe · ${fila.length}</h3>
        <small>Espera / meta · seg a sex, 8h às 18h de Brasília, sem ajuste de feriados</small></div>
        ${fila.length?linhasEquipe(fila,'assumir'):'<small class="pd-sem-fila">Nenhuma ficha aguardando a equipe.</small>'}
        ${assumidas.length?`<details class="pd-assumidas"><summary>Em atendimento · ${assumidas.length}</summary>${linhasEquipe(assumidas,'assumidas')}</details>`:''}
        </div>`;
      visao.innerHTML=`<div class="pd-centro pd-acompanhar">
        <section class="pd-quadro"><div class="pd-sub"><h3>Retornos para revisar · ${retornos.length}</h3><small>24h e 72h · Envio manual</small></div>
        ${retornos.length?linhasEquipe(retornos,'retornos'):'<small class="pd-sem-fila">Sem retornos vencidos. O relógio começa quando a ficha passa a aguardar o cliente.</small>'}</section>
        <section class="pd-quadro"><div class="pd-sub"><h3>Palavra e segmento</h3></div>
        ${ranking.length?`<div class="pd-ranking"><div><b>Origem da demanda</b><span>Cotações abertas</span><span>Pedidos fechados</span></div>${ranking.map(g=>`<div><strong>${h(g.chave)}</strong><span>${g.abertas}</span><span>${g.fechados}</span></div>`).join('')}</div>`:'<small class="pd-sem-fila">O ranking começa com a primeira cotação ou venda encerrada com saldo pago.</small>'}</section></div>`;
      equipe.onclick=visao.onclick=async e=>{
        const b=e.target.closest('button[data-operar]');
        if(!b||b.disabled||!ativa())return;
        const assumir=b.dataset.operar==='assumir';
        const {texto,o}=(assumir?fila:grupos[b.dataset.operar])[Number(b.dataset.indice)];
        b.disabled=true;
        try{
          if(assumir){
            const {ref,versao,evento,fase}=o;
            const resposta=await op.pla('assumir',{ref,versao,evento,fase,revisao:rel.revisao});
            if(!ativa())return;
            if(resposta?.ok!==true)throw Error();
          }else{
            const atual=await op.pla('painel');
            if(!ativa())return;
            if(atual.revisao!==rel.revisao)throw Error();
          }
          try{
            await navigator.clipboard.writeText(texto);
            if(ativa())avisar((assumir?'Atendimento assumido. ':'')+'Rascunho copiado. Revise antes de enviar.');
          }catch{
            if(ativa())editar(assumir?'Atendimento assumido':'Rascunho para revisão',`<label>Copie o texto e revise no canal privado<textarea readonly rows="5">${h(texto)}</textarea></label>`);
          }
        }catch{if(ativa())avisar('A ficha mudou ou não foi possível confirmar. Confira a fila antes de copiar.',true)}
        finally{b.disabled=false;if(ativa()&&assumir)situacaoCRM($('[data-resumo-crm]'))}
      };
    }
    let consulta=0;
    async function situacaoCRM(area){
      const numero=++consulta;
      const ativa=()=>area.isConnected&&aba===0&&op.autorizado()&&numero===consulta;
      $('.pd-giro').disabled=true;
      try{
        await consultar();
        if(!ativa())return;
        mostrarFila();
        if(typeof op.pla==='function')await atualizarOperacao(ativa);
        if(!ativa())return;
        $('#hora-pd').textContent='Atualizado às '+new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date());
      }catch{
        if(!ativa())return;
        ultimaLeitura=null;ocultarBusca();
        for(const alvo of ['[data-equipe]','[data-canais]','[data-acompanhamento]'])$(alvo).replaceChildren();
        area.innerHTML='<p role="alert">Não foi possível consultar o CRM. Confira a sessão e a conexão.</p>';
        $('.pd-lista').innerHTML=btn('sincronizar','Tentar novamente');
        $('#hora-pd').textContent='Sem atualização';
      }finally{if(ativa())$('.pd-giro').disabled=false}
    }
    function inicio(){
      const publicado=k=>k==='conta'||k==='importar';
      const concluida=k=>publicado(k)||d.tarefas[k];
      const marcadas=M.tarefas.filter(t=>concluida(t[0])).length;
      const prox=M.tarefas.find(t=>!concluida(t[0]));
      const ajudaTarefa=(k,texto)=>k==='importar'?'Confira as 22 avulsas e os 12 kits em 30 × 30 e 40 × 40 cm. Mantenha os preços sob consulta.':texto;
      const abertos=new Set($$('details[open]').map(e=>e.id));
      const ativo=M.fases.find(f=>f[3].includes(prox));
      main.innerHTML=comando()+`<details class="pd-implantacao" id="implantacao" ${abertos.has('implantacao')?'open':''}><summary>Plano de abertura e dados da marca <small>${marcadas} de ${M.tarefas.length} tarefas</small></summary><div class="resumo"><div class="intro">
        <div class="rotulo">PLACAS DEMONSTRATIVAS</div>
        <h1>${slogan}</h1>
        <p>Consulte modelos e kits, prepare orçamentos e acompanhe os pedidos da Impresilk.</p>
        <div class="acoes">${btn('aba','Ver catálogo','primario',1)}${btn('aba','Ver kits','',6)}${btn('aba','Instagram','',8)}</div>
        <div class="pd-loja">Catálogo sob consulta · Mensalidade do plano da loja Começo · R$ 0/mês ${link(loja(),'Abrir loja')} ${link(admin,'Painel da loja')}</div></div>
        <figure class="mosaico"><img class="pd-capa" alt="Caixa e placa de sala de estar sobre uma amostra de piso" src="${h(C.capa)}"><figcaption>Imagem ilustrativa</figcaption></figure></div>
        <div class="grade indicadores">${indicador('Catálogo',produtos.length+' produtos',C.modelos.length+' avulsas · '+C.kits.length+' kits')}${indicador('Variações',todos.length+' SKUs','Preço sob consulta')}${indicador('Histórico',d.pedidos.length,'Registros anteriores ao CRM de 3 mm')}${indicador('Plano de abertura',marcadas+' / '+M.tarefas.length,'Tarefas concluídas')}</div>
        <section class="dupla"><div>
        ${tit('Plano de 30 dias','Prazos e responsáveis sugeridos a partir do início da operação.')}
        <div class="cartao plano">${M.fases.map(([id,nome,prazo,lista])=>{
          const feitas=lista.filter(t=>concluida(t[0])).length;
          return `<details id="fase${id}" ${abertos.has('fase'+id)||(!abertos.size&&ativo?.[0]===id)?'open':''}><summary><span class="numero">${id}</span><span>${nome}<small>${prazo}</small></span><span class="contagem">${feitas}/${lista.length}</span></summary>
          ${lista.map(([k,t,r,ajuda])=>`<label class="tarefa"><input type="checkbox" data-tarefa="${k}" ${concluida(k)?'checked':''} ${publicado(k)?'disabled':''}><span><b>${t}</b> <em>${r}</em><small>${ajudaTarefa(k,ajuda)}</small></span></label>`).join('')}</details>`;
        }).join('')}</div></div>
        <aside><article class="escuro cartao"><div class="rotulo">${prox?'PRÓXIMA AÇÃO':'REVISÃO'}</div>
        <h3>${prox?.[1]||'Revisar a operação'}</h3><p>${prox?ajudaTarefa(prox[0],prox[3]):'Confira os indicadores e revise os pontos de melhoria.'}</p>
        <progress max="${M.tarefas.length}" value="${marcadas}" aria-label="Progresso"></progress></article>
        <article class="cartao bloco"><h3>Da consulta à entrega</h3><ol><li><b>Instagram e loja</b><br>Apresentar os ambientes e captar o interesse.</li><li><b>WhatsApp Business · DDD ${h((d.canais.telefone||O.linha).slice(0,2))}</b><br>Identificar modelo, medida e quantidade. Passar a cotação para a equipe.</li><li><b>Comercial e financeiro</b><br>Validar frete, proposta, pagamento e nota pela Impresilk.</li><li><b>Produção e expedição</b><br>Conferir a peça, embalar, registrar rastreio e acompanhar a entrega.</li></ol>${btn('aba','Configurar canais','',4)}</article></aside></section></details>`;
      situacaoCRM($('[data-resumo-crm]'));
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
        '<div class="acoes">'+['DhDzsXaPUt6','DhDz2KPOWaQ','DhDz5tfBY_z','DhDz-_rB0-C','DhD0ENSvQXS','DhD0G3Ch7LT','DhD0PdtOlhz','DhD0U6ps3HW'].map((id,i)=>link(rede()+'p/'+id+'/',O.temas[i][2])).join('')+'</div>'+
        C.posts.map((p,i)=>`<article class="cartao bloco pd-post">
          <div class="cab"><div><div class="rotulo">CARROSSEL 0${i+1} · ${p.slides.length} TELAS</div><h3>${h(p.titulo)}</h3></div>
          <div class="acoes">${i===0?link(loja(),'Abrir loja'):i===1?pagina('KIT01','Abrir KIT01'):i===2?pagina('KIT07','Abrir KIT07'):''}${p.desatualizado?'<b>Arquivo desatualizado · Não publicar</b>':btn('legenda','Baixar legenda','primario',i)}</div></div>
          <div class="pd-social"><div class="pd-telas">${p.slides.map((s,j)=>`
            <figure class="pd-slide"><img src="${h(s.url)}" alt="${h(s.alt)}" width="1080" height="1350" loading="lazy">
            <figcaption>${p.desatualizado?'':btn('slide','Baixar tela '+(j+1),'',i+'-'+j)}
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
    function combinacoes(){vitrine(true)}
    function catalogo(){vitrine(false)}
    function composicao(k){
      return `<div class="pd-componentes">${k.codigos.map(c=>{
        const m=C.modelos.find(p=>p.codigo===c);
        return `<figure title="${h(m.ambiente)}"><img loading="lazy" src="${h(img(m.imagem))}" alt="${h(m.ambiente)}"><figcaption>${h(m.codigo)}</figcaption></figure>`;
      }).join('')}</div>`;
    }
    function cotarMedida(p){
      // Cada atalho carrega o SKU da base oficial. Não há tamanho pré-selecionado.
      const acao=(titulo,sku,descricao)=>`<button type="button" data-acao="novo" data-valor="${h(sku)}" aria-label="Cotar ${h(p.codigo)} ${h(descricao)}">${h(titulo)}</button>`;
      const tamanhos=p.variantes.map(({sku,ladoCm:n})=>acao(n+' × '+n,sku,'de '+n+' × '+n+' cm'));
      const indefinido=acao('A definir',p.codigo,'com medida a definir');
      tamanhos.unshift(indefinido);
      return `<div class="pd-cotar"><div>Cotar <small>cm</small></div>${tamanhos.join('')}</div>`;
    }
    function oferta(p){
      const kit=!!p.codigos;
      return `<article class="pd-oferta">
        <button type="button" class="produto" data-acao="produto" data-valor="${h(p.codigo)}" aria-label="Detalhes de ${h(p.codigo)} · ${h(p.ambiente)}">
          <img loading="lazy" src="${h(img(p.imagem))}" alt="">
          <span><span class="pd-cod"><strong>${h(p.codigo)}</strong>${kit?h(p.codigos.length)+' placas':'Avulsa'}</span>
          <b>${h(p.ambiente)}</b><small>${h(p.categoria)}</small></span>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path fill="none" stroke="currentColor" stroke-width="1.7" d="m6 3 5 5-5 5"/></svg>
        </button>
        ${kit?composicao(p):''}
        ${cotarMedida(p)}</article>`;
    }
    function vitrine(kits){
      const produtosDaAba=kits?C.kits:C.modelos;
      const cabecalho=tit(kits?'Kits':'Catálogo','Acrílico transparente de 3 mm · Preço sob consulta',
        `<div class="acoes">${kits?btn('kitsCSV','Referência em CSV'):btn('csv','Cadastro na Nuvemshop')}${btn('aba',kits?'Ver avulsas':'Ver kits','',kits?1:6)}</div>`);
      main.innerHTML=`<section class="pd-vitrine">${cabecalho}
        <div class="pd-pesquisa">
          ${campo('busca','Buscar por nome, SKU ou palavra-chave',busca,'search',kits?'placeholder="KIT09, pisos ou PDP12"':'placeholder="PDP12, sofá ou MDF"')}
          ${selecao('categoria','Segmento','<option value="">Todos os segmentos</option>'+opts(grupos,grupo))}
          <button type="button" class="pd-limpar">Limpar</button>
        </div>
        <div class="pd-achados"><span class="resultado" role="status"></span><small>${kits?'Uma medida para todas as placas do kit.':'Escolha a medida para abrir a cotação.'}</small></div>
        <div class="pd-ofertas"></div>
        ${kits?`<details class="pd-manual"><summary>Teste comercial e cadastro na loja</summary>
          <article class="pd-piloto"><div><img loading="lazy" src="${h(C.conceito)}" alt="Ilustração de quatro placas de mostruário de armários"><small>Conceito ilustrativo gerado com IA.</small></div>
          <div><h3>Armários e pisos</h3><p>Compare o KIT07 com as placas de armários avulsas. Teste o KIT01 com lojas de pisos pelo mesmo período. Acompanhe consultas, pedidos pagos e placas por pedido.</p>
          <div class="acoes">${btn('produto','Ver KIT07','','KIT07')}${btn('aba','Histórico de vendas','',7)}${btn('aba','Ver mercado','',9)}</div></div></article>
          <p>Use o CSV como referência no plano Começo. Confira o saldo de cada placa na medida escolhida e registre o SKU do kit.</p>${link(admin,'Painel da loja')}</details>`:''}
        </section>`;
      const pesquisa=$('[name=busca]'),categoria=$('[name=categoria]'),limpar=$('.pd-limpar');
      const chave=p=>O.temas.find(([,codigo])=>C.modelos.some(m=>m.codigo===codigo&&m.categoria===p.categoria))?.[0]||'';
      const indice=produtosDaAba.map(p=>{
        const componentes=p.codigos?.map(c=>C.modelos.find(m=>m.codigo===c))||[];
        const partes=[p,...componentes].flatMap(i=>[i.codigo,i.ambiente,i.categoria,chave(i),...i.variantes.map(v=>v.sku)]);
        return {p,texto:norm(partes.join(' '))};
      });
      function lista(){
        const termos=norm(busca.trim()).split(/\s+/);
        const visiveis=indice.filter(({p,texto})=>(!grupo||p.categoria===grupo)&&termos.every(t=>texto.includes(t)));
        $('.resultado').textContent=visiveis.length+' de '+indice.length+(kits?' kits':' avulsas');
        limpar.disabled=!busca&&!grupo;
        $('.pd-ofertas').innerHTML=visiveis.map(({p})=>oferta(p)).join('')||
          '<p>Nenhum resultado. Confira o código, o segmento ou limpe os filtros.</p>';
      }
      pesquisa.oninput=()=>{busca=pesquisa.value;lista()};
      categoria.onchange=()=>{grupo=categoria.value;lista()};
      limpar.onclick=()=>{busca=grupo=pesquisa.value='';categoria.selectedIndex=0;lista();pesquisa.focus()};
      lista();
    }
    function produto(codigo) {
      const p=produtos.find(x=>x.codigo===codigo);
      editar(codigo+' · '+p.ambiente,`<div class="ficha"><img src="${img(p.imagem)}" alt="${h(p.ambiente)}"><div><b>${h(p.categoria)} · ${p.codigos?p.codigos.length+' placas por kit':'pág. '+p.pagina}</b><p>${h(p.descricao)}</p>
        <p>${O.material} · 30 × 30 ou 40 × 40 cm · Preço sob consulta</p><div class="acoes">${pagina(codigo)}${p.codigos?'':btn('foto','Baixar imagem','',codigo)}</div></div></div>${p.codigos?composicao(p):''}
        ${cotarMedida(p)}
        ${p.codigos?`<details class="pd-perfil-venda"><summary>Perfil de venda</summary><b>${h(p.publico)}</b><p>${h(p.hipotese)}</p></details>`:''}
        <details class="pd-manual"><summary>Cadastro manual · Plano Começo</summary>
        <p>Identificação</p><b>${h(p.codigos?'Kit '+codigo+' | '+p.nome:'Placa demonstrativa '+codigo+' | '+p.ambiente)}</b>
        <p>Variação por tamanho</p>${p.variantes.map(({sku,ladoCm:n})=>`<div>${n} × ${n} cm · <b>${h(sku)}</b></div>`).join('')}
        <p>Página publicada com preço sob consulta. Confirme estoque, preço e frete antes de fechar a venda. ${link(admin,'Painel da loja')}</p>
        ${p.codigos?'<div class="acoes">'+p.codigos.map(c=>btn('foto','Baixar '+c,'',c)).join('')+'</div>':''}</details>
        <small>Imagens para apresentação. A criação da Impresilk deve conferir a arte antes da impressão.</small>`);
    }
    function arquivos(){
      const [piloto,...resto]=C.modelos;
      editar('Cadastro manual na Nuvemshop',`<p>Plano Começo · ${produtos.length} produtos sob consulta. Use apenas 30 × 30 e 40 × 40 cm em acrílico transparente de 3 mm.</p>
        <div class="acoes">${link(admin,'Painel da loja')}${link(loja(),'Abrir loja')}</div>
        <h3>1. Conferir ${h(piloto.codigo)}</h3><p>Confira foto e descrição. Cada tamanho tem seu próprio SKU. ${pagina(piloto.codigo)}</p>
        ${btn('lote','Baixar '+piloto.codigo+' · '+piloto.variantes.length+' SKUs','',1)}
        <h3>2. Demais fichas</h3><p>Os arquivos são para consulta manual e não enviam dados à loja. Preço e frete dependem de confirmação.</p>
        <div class="acoes">${btn('lote','Outros '+resto.length+' modelos · '+resto.flatMap(m=>m.variantes).length+' SKUs','',2)}${btn('kitsCSV','Referência de '+C.kits.length+' kits')}</div>`);
    }
    function referencia(produtos,nome){
      const linhas=[['SKU','Produto','Medida (cm)','Material','Peças por unidade']];
      for(const p of produtos)for(const {sku,ladoCm:n} of p.variantes){
        linhas.push([sku,p.nome,n+' × '+n,O.material,(p.codigos||[p.codigo]).map(c=>c+'-'+n).join(' + ')]);
      }
      const csv=linhas.map(l=>l.map(v=>'"'+v.replaceAll('"','""')+'"').join(';')).join('\r\n');
      baixar('Referencia-3mm-'+nome+'.csv','\uFEFF'+csv,'text/csv;charset=utf-8');
    }
    function atendimento(){
      const canaisPla={wa:'WhatsApp',ig:'Instagram Direct'};
      const exemplos={pisos:'Pisos',kit:'Kit de placas',financeiro:'Cliente disse “paguei”',espessura:'Espessura diferente'};
      main.innerHTML=tit('Plá · Atendimento IA','Acompanhe as conversas recebidas, as respostas e o encaminhamento ao CRM.',btn('aba','Abrir CRM','',2))+`
        <div class="pd-pla">
          <div class="pd-sub"><h3>Canais de atendimento</h3><button type="button" data-pla-atualizar>${ico('atualizar',15)} Atualizar</button></div>
          <div id="pla-status" aria-live="polite"></div>
          <section class="cartao pd-pla-teste">
            <div class="pd-sub"><div><h3>Simular conversa</h3><small>Exemplos fictícios. Nenhuma mensagem é enviada e a ficha de teste não é salva.</small></div>
              ${selecao('plaCanal','Canal de teste','<option value="wa" selected>WhatsApp</option><option value="ig">Instagram Direct</option>')}</div>
            <div class="acoes">${Object.entries(exemplos).map(([id,rotulo])=>`<button type="button" data-pla-exemplo="${id}" aria-pressed="false">${rotulo}</button>`).join('')}</div>
            <div id="pla-resultado" aria-live="polite"></div>
            <div class="pd-regressao">
              <div class="pd-sub"><div><h3>Conferência do Plá</h3><small>36 situações do roteiro de 25/12. Só rascunhos, sem contato, cobrança ou gravação.</small></div>
                <button type="button" class="primario" data-testar-pla>Rodar 36 testes</button></div>
              <div id="pla-testes" aria-live="polite"></div>
            </div>
          </section>
          <small>Preço e frete sob consulta. A equipe confere o pagamento na origem e autoriza cada OS.</small>
        </div>
        <details class="cartao pd-pla-apoio"><summary>Treinamento, instruções e custos do Nuvem Chat</summary>
        <div class="pd-pla-treino">
        <article class="cartao bloco"><h3>Respostas de treinamento no navegador</h3>
        ${campo('pergunta','Mensagem fictícia, sem dados de clientes','','text','maxlength="240" placeholder="Ex.: MDF ou KIT01 30 x 30 cm"')}<p id="resposta" aria-live="polite"></p>
        <div class="acoes">${O.temas.map(([pal,k])=>btn('produto',pal,'',k)).join('')}</div></article>
        <div class="dupla"><div><article class="cartao bloco">
        <div class="rotulo">01 / CONFIGURAÇÃO</div><h3>Assistente de vendas</h3>
        <p>Use as orientações para treinar a equipe e conferir a linguagem do Plá.</p>
        <blockquote>Oi! Sou o Plá, assistente virtual da Placas Demonstrativas. Que material você mostra no balcão?</blockquote>
        <div class="acoes">${btn('texto','Ler orientações','primario','atendimento')}${btn('baixar','Baixar instruções','','atendimento')}</div></article>
        <article class="cartao bloco"><div class="rotulo">02 / VALIDAÇÃO</div><h3>15 conversas complementares</h3>
        <p>Confira se o Plá identifica modelo, medida e quantidade. A equipe assume preço, prazo, frete, personalização, pagamento e pós-venda. Se a transferência não funcionar, mantenha atendimento manual.</p>
        <div class="acoes">${btn('texto','Ver casos','','testes')}${btn('baixar','Baixar roteiro','','testes')}</div></article>
        <article class="cartao bloco"><div class="rotulo">03 / REFERÊNCIA</div><h3>Nuvem Chat e WhatsApp</h3>
        <p>O Nuvem Chat é uma opção separada da loja. Confira se já existe outro robô ativo no número para evitar respostas em duplicidade.</p>
        ${link('https://atendimento.nuvemshop.com.br/pt_BR/configure-seu-assistente/como-conectar-meu-assistente-virtual-do-nuvem-chat-ao-whatsapp','Ver instruções oficiais')}</article></div>
        <aside><article class="cartao bloco"><h3>Simulador mensal do Nuvem Chat</h3>
        <p>Mensalidade do plano da loja Começo · R$ 0/mês. Compare o custo de respostas pagas. Esta simulação não ativa mensagens, altera o plano nem contrata serviços.</p>
        ${selecao('plano','Plano para simular',opts(M.planos,'Começo'))}
        ${campo('mensagens','Respostas cobradas no mês',0,'number','min="0" max="1000000" required')}
        <div class="nota" id="custo" role="status"></div>
        <div id="comparativo" aria-live="polite"></div>
        <p>Estimativa de 17/12/2026. Confira as tarifas antes de ativar. Linha, Meta, domínio, aplicativos e taxas de venda ficam à parte.</p>
        ${link('https://www.nuvemshop.com.br/planos-e-precos','Planos da Nuvemshop')}<br>${link('https://atendimento.nuvemshop.com.br/pt_BR/ativar-nuvem-chat/qual-o-custo-do-nuvem-chat','Tarifas do Nuvem Chat')}</article></aside></div></div></details>`;
      const status=$('#pla-status'),resultado=$('#pla-resultado'),atualizar=$('[data-pla-atualizar]');
      const valido=()=>aba===3&&status.isConnected&&op.autorizado();
      const testar=$('[data-testar-pla]'),caixa=$('#pla-testes');
      testar.onclick=async()=>{
        if(testar.disabled||!valido())return;
        testar.disabled=true;caixa.textContent='Conferindo o roteiro…';
        try{
          const {casos}=await op.pla('regressao');
          if(!valido())return;
          if(!Array.isArray(casos)||casos.length!==36||!casos.every((x,i)=>x.id===i+1&&Array.isArray(x.erros)&&typeof x.entrada==='string'&&typeof x.resposta==='string'))throw Error();
          const falhas=casos.filter(x=>x.erros.length||!x.resposta);
          caixa.innerHTML=`<p class="${falhas.length?'pd-atraso':'pd-aprovado'}"><strong>${36-falhas.length} de 36 aprovados</strong> · Simulações internas, sem testar a entrega nos canais.</p>
            <details ${falhas.length?'open':''}><summary>Conferir respostas e motivos</summary>
              <div class="pd-roteiro">${casos.map(x=>`<details ${falhas.includes(x)?'open':''}><summary>${falhas.includes(x)?'Rever':'OK'} · ${x.id} · ${h(x.entrada)}</summary>
                <strong class="pd-atraso">${h(x.erros.join(' · '))}</strong><p>${h(x.resposta||'Sem resposta')}</p></details>`).join('')}</div></details>`;
        }catch{if(valido())caixa.textContent='Não foi possível conferir os 36 testes. Tente novamente.'}
        finally{if(valido())testar.disabled=false}
      };
      const controles=$$('[data-pla-exemplo]'),canalTeste=$('[name=plaCanal]');
      const inteiro=n=>Number.isSafeInteger(n)&&n>=0;
      function cartao(c){
        if(!c||!Object.hasOwn(canaisPla,c.id)||typeof c.habilitado!=='boolean'||typeof c.pausado!=='boolean'
          ||![c.recebidas,c.enviadas,c.pendentes].every(inteiro)||!Array.isArray(c.pendencias)
          ||!c.pendencias.every(p=>typeof p==='string')||(c.ultima!==null&&
          (typeof c.ultima!=='string'||!Number.isFinite(Date.parse(c.ultima)))))throw Error('Canal inválido.');
        const wa=c.id==='wa',nome=canaisPla[c.id];
        const conta=wa?O.linha.replace(/^(\d{2})(\d{5})(\d{4})$/,'($1) $2-$3'):'@'+O.perfil;
        const pronto=c.habilitado&&!c.pendencias.length;
        const saldoOK=inteiro(c.reservadas)&&inteiro(c.limite)&&c.limite>0&&c.limite<=1000;
        const restante=saldoOK?Math.max(0,c.limite-c.reservadas):0;
        const cheio=wa&&saldoOK&&!restante;
        const bloqueado=wa&&(!saldoOK||cheio);
        const numero=n=>n.toLocaleString('pt-BR');
        const titulo=!saldoOK?'Saldo indisponível':cheio?'Limite atingido':restante===1?'Resta 1 tentativa':'Restam '+numero(restante)+' tentativas';
        const saldo=wa?`<div data-pla-saldo class="pd-orcamento ${bloqueado?'parar':restante<=c.limite/10?'alerta':''}">
          <div><strong>${titulo}</strong><span>${saldoOK?numero(c.reservadas)+' / '+numero(c.limite):'Verifique a conexão'}</span></div>
          ${saldoOK?`<progress aria-label="Tentativas de resposta nos últimos 32 dias" value="${Math.min(c.limite,c.reservadas)}" max="${c.limite}"></progress>`:''}
          <small>${bloqueado?'Atenda pelo celular. ':restante<=c.limite/10?'Próximo da pausa automática. ':''}O Plá conta todas as tentativas em 32 dias, inclusive falhas. Créditos do Make e uso de outros apps ficam fora desta contagem.</small>
        </div>`:'';
        const [situacao,classe]=cheio?['Limite atingido','atencao']:!pronto?['Configuração pendente','atencao']:c.pausado?['Pausado','espera']:
          !c.recebidas?['Aguardando mensagem','espera']:c.enviadas?['Respostas registradas','ok']:['Entrada registrada','espera'];
        const ultima=c.ultima?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(c.ultima)):'Sem registro';
        const detalhe=!pronto?`<div class="pd-pla-falta"><strong>${wa?'Autorize o número comercial na Meta.':'Autorize as mensagens do perfil profissional na Meta.'}</strong>
          ${c.pendencias.length?`<ul>${c.pendencias.map(p=>`<li>${h(p)}</li>`).join('')}</ul>`:''}</div>`:
          c.pausado&&!bloqueado?'<small>Retome para permitir novas respostas automáticas.</small>':
          !c.recebidas&&!bloqueado?'<small>Faça um teste a partir de outra conta para verificar a entrada.</small>':'';
        return `<article class="cartao" data-pla-canal="${c.id}">
          <div class="pd-pla-topo"><span class="rede cor${wa?0:1}">${ico(wa?'wa':8,20)}</span>
            <div><strong>${nome}</strong><small>${h(conta)}</small></div>
            <span class="pd-pla-chip ${classe}">${situacao}</span></div>
          <dl>${[['Recebidas',c.recebidas],['Enviadas',c.enviadas],['Pendentes',c.pendentes]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v.toLocaleString('pt-BR')}</dd></div>`).join('')}</dl>
          ${saldo}${detalhe}
          <small>Última entrada · ${h(ultima)}</small>
          <div class="pd-sub"><button type="button" class="pd-cotacoes" data-acao="cotacoes" data-valor="${nome}" aria-label="Ver cotações de ${nome}">Ver cotações ${ico('abrir',15)}</button>
          ${pronto&&(!c.pausado||!bloqueado)?`<button type="button" data-pla-alterar="${c.pausado?'retomar':'pausar'}" aria-label="${c.pausado?'Retomar':'Pausar'} o Plá no ${nome}">${c.pausado?'Retomar':'Pausar'}</button>`:''}</div></article>`;
      }
      async function consultar(acao='status',canal){
        if(!valido()||atualizar.disabled)return;
        atualizar.disabled=true;
        status.innerHTML='<p role="status">Consultando os canais…</p>';
        try{
          const dados=await op.pla(acao,canal?{canal}:{});
          if(!valido())return;
          if(typeof dados?.motor!=='string'||!Array.isArray(dados.canais)||dados.canais.length!==2)throw Error('Status inválido.');
          const cards=['wa','ig'].map(id=>cartao(dados.canais.find(c=>c.id===id))).join('');
          status.innerHTML=`<div class="pd-pla-cards">${cards}</div><small>${h(dados.motor)} · Horários de Brasília</small>`;
        }catch{
          if(valido())status.innerHTML='<p role="alert">Sem confirmação dos canais. Confira o acesso à Central e clique em Atualizar antes de tentar de novo.</p>';
        }finally{if(valido())atualizar.disabled=false}
      }
      atualizar.onclick=()=>consultar();
      status.onclick=e=>{
        const b=e.target.closest('[data-pla-alterar]');
        if(b)consultar(b.dataset.plaAlterar,b.closest('[data-pla-canal]').dataset.plaCanal);
      };
      canalTeste.onchange=()=>{
        resultado.replaceChildren();
        for(const b of controles)b.setAttribute('aria-pressed','false');
      };
      for(const botao of controles)botao.onclick=async()=>{
        if(!valido()||canalTeste.disabled)return;
        for(const b of controles){b.disabled=true;b.setAttribute('aria-pressed',String(b===botao))}
        canalTeste.disabled=true;
        resultado.innerHTML='<p>Montando a conversa de teste…</p>';
        try{
          const {turnos,ficha,humano}=await op.pla('simular',{canal:canalTeste.value,exemplo:botao.dataset.plaExemplo});
          if(!valido())return;
          if(!Array.isArray(turnos)||!turnos.length||typeof humano!=='boolean'||!Array.isArray(ficha?.linhas)
            ||ficha.linhas.some(l=>!todos.includes(l.sku)||!inteiro(l.qtd)||!l.qtd))throw Error('Simulação incompleta.');
          const itens=ficha.linhas.map(l=>l.qtd+' × '+l.sku).join(' · ');
          const pecas=new Map();
          for(const {sku,qtd} of ficha.linhas){
            const [modelo,lado]=sku.split('-');
            for(const codigo of produtos.find(p=>p.codigo===modelo).codigos||[modelo]){
              const item=codigo+'-'+lado;
              pecas.set(item,(pecas.get(item)||0)+qtd);
            }
          }
          const total=[...pecas.values()].reduce((a,b)=>a+b,0);
          const dados=[['Canal',ficha.canal],['Segmento',ficha.segmento],['Fase',ficha.fase],
            ['Próximo passo',ficha.proximo],['Responsável',ficha.responsavel],['Itens',itens]];
          if(total)dados.push([total===1?'1 placa':total+' placas',[...pecas].map(([sku,qtd])=>qtd+' × '+sku).join(' · ')]);
          resultado.innerHTML=`<div class="pd-pla-resultado"><div class="pd-pla-dialogo">
            ${turnos.map(t=>`<div><strong>Cliente</strong>${h(t.entrada)}</div><div><strong>Plá</strong>${h(t.resposta||'Sem resposta automática.')}</div>`).join('')}</div>
            <div><h3>Prévia da ficha</h3>${humano?'<span class="pd-pla-chip atencao">Revisão humana</span>':''}
            <dl>${dados.map(([k,v])=>`<div><dt>${k}</dt><dd>${h(v||'A definir')}</dd></div>`).join('')}</dl></div></div>`;
        }catch{
          if(valido())resultado.innerHTML='<p role="alert">Não foi possível simular esta conversa. Confira a conexão e tente novamente.</p>';
        }finally{
          if(valido()){for(const b of controles)b.disabled=false;canalTeste.disabled=false}
        }
      };
      consultar();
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
      main.innerHTML=tit('Canais de venda','Salve os destinos já confirmados. Os atalhos abrem a página oficial de cada canal.',btn('aba','Acompanhar o Plá','primario',3))+`
        <div class="dupla"><div>
        <article class="cartao bloco"><div class="rotulo">LOJA PUBLICADA</div><h3>Nuvemshop · Mensalidade do plano da loja Começo · R$ 0/mês</h3>
        <p>${produtos.length} produtos sob consulta. Use a aba CRM e pedidos para acompanhar as vendas de 3 mm. Revise com a Impresilk os dados fiscais, o recebimento, a nota e o frete antes de vender.</p>
        <div class="acoes">${link(loja(),'Abrir loja')}${link(admin,'Painel da loja')}${btn('csv','Cadastro manual')}</div></article>
        <article class="cartao bloco"><h3>WhatsApp Business · DDD ${h((d.canais.telefone||O.linha).slice(0,2))}</h3><p>Botão publicado no site. Confira o recebimento e as respostas do Plá em Atendimento IA.</p>
        <div class="acoes">${c.telefone?link(whats(),'Abrir WhatsApp'):''}${link('https://flexempresas.claro.com.br/','Claro Empresas')}${link('https://vivo.com.br/para-empresas/produtos-e-servicos/servicos-essenciais/movel/planos-lite','Vivo Empresas')}</div></article>
        <article class="cartao bloco"><h3>Instagram</h3><p>Oito segmentos publicados com o Plá. Acompanhe a configuração das mensagens privadas em Atendimento IA.</p>
        <div class="acoes">${btn('aba','Ver carrosséis','primario',8)}${btn('texto','Bio e calendário','','instagram')}${link(rede(),'Abrir perfil')}</div></article>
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
          $('.faixa a.dourado').href=loja();render();avisar('Atalhos salvos na ficha.');
        }catch(err){avisar(err.message,true)}
      };
    }
    root.addEventListener('click',e=>{
      const b=e.target.closest('button[data-acao]');if(!b||b.closest('[data-pd-crm]'))return;
      const {acao:a,valor:v}=b.dataset;
      try{
        if(a==='sair')return sair();
        if(!op.autorizado())throw Error('A sessão mudou. Reabra o painel.');
        if(a==='fechar')fechar();
        if(a==='menu'){
          if(b.closest('.pd-mobile'))$('.pd-mais').open=true;
          return alternar(!tela.classList.contains('menu-aberto'));
        }
        if(a==='sincronizar')return situacaoCRM($('[data-resumo-crm]'));
        if(a==='fila'||a==='maisFila'){
          if(a==='fila'){filaAtual=v;limite=5}else limite+=10;
          mostrarFila();
          if(a==='fila')$('[data-acao="fila"][aria-pressed="true"]').focus({preventScroll:true});
          return;
        }
        if(['aba','novo','entrada','retomar','cotacoes'].includes(a)){
          ocultarBusca();entrada.value='';
          if(tela.classList.contains('menu-aberto'))alternar(false);
          if(modal.open)fechar();
          aba=a==='aba'?Number(v):2;
          render(a==='novo'?(v||''):undefined,a==='entrada'?{canal:v}:a==='retomar'?{referencia:v}:a==='cotacoes'?{cotacoesCanal:v}:{});
          tela.scrollTop=0;
          if(!$('.faixa .pd-alterna').offsetWidth)
            $('.barra nav button[aria-pressed="true"]').scrollIntoView({block:'nearest',inline:'nearest'});
          return;
        }
        if(a==='produto')produto(v);
        if(a==='csv')arquivos();
        if(a==='lote')referencia(v==='1'?C.modelos.slice(0,1):C.modelos.slice(1),v==='1'?'piloto':'modelos');
        if(a==='kitsCSV')referencia(C.kits,'kits');
        if(a==='backup')baixar('Historico-Placas-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(d,null,2),'application/json');
        if(a==='arte')baixarImagem('Placas-Demonstrativas-'+artes[v].arquivo,artes[v].url);
        if(a==='foto')baixarImagem(v,img(produtos.find(p=>p.codigo===v).imagem));
        if(a==='slide'){
          const [i,j]=v.split('-'),slide=C.posts[i].slides[j];
          if(C.posts[i].desatualizado)throw Error('Estudo desatualizado.');
          baixarImagem(slide.arquivo.replace(/\.jpg$/i,''),slide.url);
        }
        if(a==='legenda'){
          const post=C.posts[v];
          if(post.desatualizado)throw Error('Estudo desatualizado.');
          const textos=post.slides.map((s,j)=>`${j+1}. ${s.arquivo}\n${s.alt}`).join('\n\n');
          baixar('0'+(Number(v)+1)+'-legenda.txt',post.legenda+'\n\nORDEM E TEXTOS ALTERNATIVOS\n\n'+textos);
        }
        if((a==='texto'||a==='baixar')&&!['instagram','testes','atendimento'].includes(v))return;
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
