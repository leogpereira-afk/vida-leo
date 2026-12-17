(() => {
  'use strict';
  const h = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const brl = n=>n==null?'A definir':(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const decimal = n=>n==null?'':(n/100).toFixed(2).replace('.',',');
  const data = t=>new Date(t).toLocaleDateString('pt-BR');
  const norm = s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const opts = (lista,sel)=>lista.map(x=>`<option ${x===sel?'selected':''}>${h(x)}</option>`).join('');
  const link = (url,texto)=>`<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(texto)} ↗</a>`;
  const btn = (act,txt,classe='',valor='')=>`<button type="button" data-acao="${act}" data-valor="${h(valor)}" class="${classe}">${h(txt)}</button>`;
  const tit = (a,b,c='')=>`<div class="cab"><div><h2>${a}</h2><p>${b}</p></div>${c}</div>`;
  const campo = (nome,rotulo,valor='',tipo='text',attrs='')=>`<label>${h(rotulo)}<input type="${tipo}" name="${nome}" value="${h(valor)}" ${attrs}></label>`;
  const selecao = (nome,rotulo,opcoes)=>`<label>${rotulo}<select name="${nome}">${opcoes}</select></label>`;
  const abas = ['Lançamento','Catálogo','Orçamentos','Atendimento IA','Canais','Marcas','Kits','Mais vendidos'];
  function abrir(op) {
    if(!op.autorizado())throw Error('Acesso expirado.');
    const M=globalThis.PDModelo, C=op.conteudo;
    let d=M.validar(structuredClone(op.inicial===undefined?M.inicial():op.inicial));
    const produtos=[...C.modelos,...(C.kits||[])], grupos=[...new Set(C.modelos.map(p=>p.categoria))];
    const todos=produtos.flatMap(m=>m.variantes.map(v=>v.sku));
    const img=p=>C.imagens?.[p] || op.base+p;
    const vitrine=op.local||!C.loja?'./Loja.html':URL.createObjectURL(new Blob([C.loja],{type:'text/html;charset=utf-8'}));
    const local=!!op.local;
    let aba=0, busca='', grupo='', filtro='', timer, relogio;
    const host=document.createElement('div');
    host.id='pd-painel';
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`${op.css?'<style>'+op.css+'</style>':'<link rel="stylesheet" href="'+op.base+'estilo.css?v=889c51053c26">'}
      <dialog class="painel" aria-label="Placas Demonstrativas">
        <header><div class="largura faixa">
          ${!local?btn('sair','‹ Central','voltar'):''}
          <img src="${img('logo.svg')}" alt="Placas Demonstrativas">
          <span class="entidade">Impresilk <small>Gestão comercial</small></span>
          <div class="acoes"><a class="dourado" href="${h(vitrine)}" target="_blank" rel="noopener noreferrer">Ver vitrine ↗</a></div>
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
    function render(){
      $$('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===aba)));
      [inicio,catalogo,pedidos,atendimento,canais,identidade,combinacoes,()=>PDDesempenho.render(main,d,produtos,M)][aba]();
      const favorita=C.marcas?.find(m=>m.id===d.marca);
      const logo=$('header img');
      logo.src=favorita?.negativo||img('logo.svg');
      logo.alt=favorita?.nome||'Placas Demonstrativas';
    }
    const indicador=(titulo,valor,nota)=>`<article class="kpi"><small>${titulo}</small><b>${valor}</b><span>${nota}</span></article>`;
    function inicio(){
      const marcadas=M.tarefas.filter(t=>d.tarefas[t[0]]).length;
      const prox=M.tarefas.find(t=>!d.tarefas[t[0]]);
      const emAberto=d.pedidos.filter(p=>!M.etapas.slice(-2).includes(p.etapa));
      const precos=Object.values(d.itens).filter(x=>x.preco>0).length;
      const abertos=new Set($$('details[open]').map(e=>e.id));
      const ativo=M.fases.find(f=>f[3].includes(prox));
      main.innerHTML=`<div class="resumo"><div class="intro">
        <div class="rotulo">PLANO DE ABERTURA <span>•</span> LOJA ONLINE</div>
        <h1>${h(C.marcas?.find(m=>m.id===d.marca)?.nome||'Placas Demonstrativas')}</h1>
        <p>22 placas avulsas e 8 kits para apresentar acabamentos na loja. Compare marcas, monte orçamentos e descubra o que mais vende.</p>
        <div class="acoes">${btn('aba','Ver marcas','primario',5)}${btn('aba','Ver kits','',6)}${btn('aba','Ver catálogo','',1)}</div></div>
        <div class="mosaico" aria-hidden="true">${C.conceito?'<img class="pd-capa" alt="Ilustração conceitual" src="'+C.conceito+'">':[3,14,8].map(i=>`<img alt="" src="${img(produtos[i].imagem)}">`).join('')}</div></div>
        <div class="grade indicadores">${indicador('Catálogo','30 produtos','22 avulsas · 8 kits')}${indicador('Preços preenchidos',precos+' / 90','Variações do catálogo')}${indicador('Em andamento',emAberto.length,'Consultas e pedidos registrados')}${indicador('Plano de abertura',marcadas+' / '+M.tarefas.length,'Tarefas concluídas')}</div>
        <section class="dupla"><div>
        ${tit('Plano de 30 dias','Prazos e responsáveis sugeridos a partir do início da operação.')}
        <div class="cartao plano">${M.fases.map(([id,nome,prazo,lista])=>{
          const feitas=lista.filter(t=>d.tarefas[t[0]]).length;
          return `<details id="fase${id}" ${abertos.has('fase'+id)||(!abertos.size&&ativo?.[0]===id)?'open':''}><summary><span class="numero">${id}</span><span>${nome}<small>${prazo}</small></span><span class="contagem">${feitas}/${lista.length}</span></summary>
          ${lista.map(([k,t,r,ajuda])=>`<label class="tarefa"><input type="checkbox" data-tarefa="${k}" ${d.tarefas[k]?'checked':''}><span><b>${t}</b> <em>${r}</em><small>${ajuda}</small></span></label>`).join('')}</details>`;
        }).join('')}</div></div>
        <aside><article class="escuro cartao"><div class="rotulo">${prox?'PRÓXIMA AÇÃO':'REVISÃO'}</div>
        <h3>${prox?.[1]||'Revisar a operação'}</h3><p>${prox?.[3]||'Confira os indicadores e revise os pontos de melhoria.'}</p>
        <progress max="${M.tarefas.length}" value="${marcadas}" aria-label="Progresso"></progress></article>
        <article class="cartao bloco"><h3>Da consulta à entrega</h3><ol><li><b>Instagram e loja</b><br>Apresentar os ambientes e captar o interesse.</li><li><b>WhatsApp Business · DDD 11</b><br>Identificar modelo, medida e quantidade. Passar a cotação para a equipe.</li><li><b>Comercial e financeiro</b><br>Validar frete, proposta, pagamento e nota pela Impresilk.</li><li><b>Produção e expedição</b><br>Conferir a peça, embalar, registrar rastreio e acompanhar a entrega.</li></ol>${btn('aba','Configurar canais','',4)}</article></aside></section>`;
      $$('[data-tarefa]').forEach(c=>c.onchange=()=>{
        try{atualizar(x=>x.tarefas[c.dataset.tarefa]=c.checked);inicio();$('[data-tarefa="'+c.dataset.tarefa+'"]').focus({preventScroll:true})}
        catch(e){c.checked=!c.checked;avisar(e.message,true)}
      });
    }
    function identidade() {
      const atual=d.marca||'original';
      const opcoes=C.marcas;
      main.innerHTML=tit('Nome e logomarca','Compare as quatro propostas com a marca do catálogo. A escolha fica registrada como preferência interna.')+
        `<article class="pd-atual cartao"><span><img alt="Marca atual do catálogo" src="${img('logo.svg')}"></span>
        <div><div class="rotulo">PONTO DE PARTIDA</div><h3>Placas Demonstrativas</h3>
        <p>O nome original funciona bem como descrição do produto. Pode acompanhar a marca escolhida na loja e no perfil do Instagram.</p>
        ${btn('favorita',atual==='original'?'✓ Em uso no estudo':'Usar a marca original',atual==='original'?'primario':'','original')}</div></article>
        <div class="pd-marcas">${opcoes.map((m,i)=>`<section class="cartao pd-marca">
          <div class="pd-logotipo" style="background:${m.fundo}"><img src="${m.logo}" alt="${h(m.nome)}"><strong style="color:${m.cor}">${h(m.frase)}</strong></div>
          <div class="bloco"><div class="rotulo">${i===0?'MINHA RECOMENDAÇÃO':'PROPOSTA 0'+(i+1)}</div>
          <h3>${h(m.nome)}</h3><p>${h(m.ideia)}</p>
          <b>${h(m.publico)}</b>
          <div class="pd-avatar"><img src="${m.icone}" alt="" style="background:${m.fundo}"><div>${h(m.perfil)}<small>Sugestão de perfil</small></div></div>
          <div class="acoes">${btn('favorita',atual===m.id?'✓ Minha preferida':'Marcar preferência',atual===m.id?'primario':'',m.id)}${btn('svg','Baixar SVG','texto',m.id)}</div></div>
        </section>`).join('')}</div>
        <p>As opções são propostas de identidade. Antes de usar, conferir registro de marca no INPI, domínio, disponibilidade do perfil e direitos de uso da arte. O botão de preferência não altera contas, vitrine, cadastros ou redes sociais.</p>`;
    }
    function combinacoes(){
      main.innerHTML=tit('Kits para testar','8 opções · 24 variações. Escolha um tamanho para todas as placas de cada kit.',btn('kitsCSV','CSV dos kits'))+
        `<article class="cartao pd-piloto"><div><img src="${C.conceito}" alt="Ilustração de quatro placas de mostruário de armários"><small>Conceito ilustrativo gerado com IA. As artes do catálogo estão abaixo.</small></div>
        <div class="bloco"><div class="rotulo">PRIMEIRO TESTE SUGERIDO</div><h3>Armários e pisos</h3>
        <p>Compare o KIT07 com as placas de armários avulsas. Em paralelo, teste o KIT01 com lojas de pisos. Use a mesma duração e acompanhe o número de consultas, pedidos pagos e placas por pedido.</p>
        <p>${link('https://torkstoree.com.br/products/catalogo-de-projetos-para-amostras-de-mdf','A Tork Store')} declara mais de 99 vendas de um catálogo para MDF. É um produto diferente, com 20 folhas. A demanda pelos nossos modelos ainda precisa ser medida.</p>
        <div class="acoes">${btn('produto','Ver KIT07','primario','KIT07')}${btn('aba','Mais vendidos','',7)}</div></div></article>
        <div class="pd-marcas">${C.kits.map(k=>`<section class="cartao bloco"><div class="rotulo">${k.codigo} · ${k.codigos.length} PLACAS</div>
          <h3>${h(k.nome)}</h3><b>${h(k.publico)}</b><p>${h(k.descricao)}</p>${composicao(k)}
          <p>${h(k.hipotese)}</p><div class="acoes">${btn('produto','Ficha e preço','',k.codigo)}${btn('novo','+ Orçamento','primario',k.codigo)}</div></section>`).join('')}</div>
        <div class="nota"><b>Na Nuvemshop</b><p>O CSV prepara produtos independentes e ocultos. Se o conjunto compartilhar o saldo com as placas avulsas, use a função de kits nativos no painel, quando disponível. Não cadastre o mesmo conjunto das duas formas.</p>
        ${link('https://atendimento.nuvemshop.com.br/pt_BR/vendas/como-criar-e-vender-kits-de-produtos-na-minha-loja-nuvemshop','Ver guia de kits')}</div>`;
    }
    function composicao(k){
      return `<div class="pd-componentes">${k.codigos.map(c=>{
        const m=C.modelos.find(p=>p.codigo===c);
        return `<figure><img src="${img(m.imagem)}" alt="${h(m.ambiente)}"><figcaption>${m.codigo}</figcaption></figure>`;
      }).join('')}</div>`;
    }
    function catalogo(){
      main.innerHTML=tit('Catálogo','22 modelos do PDF. Abra uma placa para preencher a ficha de cada medida.',btn('csv','Arquivos Nuvemshop','primario'))+
        `<div class="filtros">${campo('busca','Buscar por código ou ambiente',busca,'search','placeholder="Ex.: bancada ou PDM02"')}
          ${selecao('categoria','Categoria',opts(['Todas as categorias',...grupos],grupo))}<span class="resultado" aria-live="polite"></span></div>
          <div class="produtos grade"></div>`;
      function lista(){
        const visiveis=C.modelos.filter(p=>(!grupo||p.categoria===grupo)&&norm([p.codigo,p.ambiente,p.categoria].join(' ')).includes(norm(busca.trim())));
        $('.resultado').textContent=visiveis.length+' de 22 modelos';
        $('.produtos').innerHTML=visiveis.map(p=>`<button class="produto cartao" data-acao="produto" data-valor="${p.codigo}">
        <img src="${img(p.imagem)}" alt=""><span class="conteudo"><small>${p.codigo} · ${p.categoria}</small><b>${p.ambiente}</b><span>${p.variantes.filter(v=>d.itens[v.sku]?.preco).length}/3 preços definidos  ↗</span></span></button>`).join('')||'<p>Nenhum modelo encontrado. Confira o código ou a categoria.</p>';
      }
      $('[name=busca]').oninput=e=>{busca=e.target.value;lista()};
      $('[name=categoria]').onchange=e=>{grupo=e.target.selectedIndex?e.target.value:'';lista()};lista();
    }
    function produto(codigo) {
      const p=produtos.find(x=>x.codigo===codigo);
      editar(codigo+' · '+p.ambiente,`<div class="ficha"><img src="${img(p.imagem)}" alt="${h(p.ambiente)}"><div><b>${h(p.categoria)} · ${p.codigos?p.codigos.length+' placas por kit':'pág. '+p.pagina}</b><p>${p.descricao}</p>
        ${btn('novo','+ Orçamento','',codigo)}</div></div>${p.codigos?composicao(p):''}
        <p>Os valores ficam no controle interno. O arquivo de pré-cadastro mantém os itens ocultos e sob consulta. Campos vazios indicam dados a confirmar.</p>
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
              ${campo(sku+'m','Material e acabamento',v.material,'text','maxlength="110"')}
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
            const [c,p,t]=['c','p','t'].map(k=>M.centavos(el.querySelector('[name="'+el.dataset.sku+k+'"]').value));
            const sobra=Math.round(p*(1-t/10000))-c;
            out.textContent=c!=null&&p>0&&t!=null&&t<=10000?`Após custo e taxas, sobram ${brl(sobra)} por ${p.codigos?'kit':'peça'} (${(100*sobra/p).toFixed(1).replace('.',',')}%). Frete e demais despesas à parte.`:'Preencha custo, preço e taxas para simular a margem.';
          }catch{out.textContent='Confira os valores informados.'}
        }
        el.oninput=saldo;saldo();
      });
    }
    function arquivos(){
      editar('Pré-cadastro na Nuvemshop',`<p>Crie as oito categorias e confira a função de importação no seu plano. Os arquivos abaixo criam produtos novos com saldo de venda bloqueado em zero. As imagens são anexadas separadamente.</p>
        <h3>1. Validar o PDP04</h3><p>Em uma loja vazia, use o primeiro arquivo como referência para cadastrar o modelo manualmente. Confira as três variações, o agrupamento, a visibilidade e a opção sob consulta.</p>
        ${btn('lote','Baixar piloto · 3 SKUs','',1)}
        <h3>2. Completar o catálogo</h3><p>Compare as colunas com a exportação da loja. Importe o restante apenas uma vez, sem atualizar itens existentes. Confira o resultado antes de repetir qualquer carga.</p>
        ${btn('lote','Baixar outros 21 · 63 SKUs','',2)}
        <p>${link('https://atendimento.nuvemshop.com.br/pt_BR/importar-e-exportar-produtos/como-cadastrar-produtos-de-forma-massiva','Guia de importação')}</p>`);
    }
    function pedidos(){
      const pagos=d.pedidos.filter(p=>M.etapas.slice(3,7).includes(p.etapa));
      const ativos=d.pedidos.filter(p=>!M.etapas.slice(-2).includes(p.etapa));
      const soma=pagos.reduce((v,p)=>v+p.total,0);
      main.innerHTML=tit('Orçamentos e pedidos','Controle manual de oportunidades. O pagamento deve ser conferido no canal de recebimento.',btn('novo','+ Orçamento','primario'))+
        `<div class="grade indicadores">${indicador('Em andamento',ativos.length,'Até a expedição')}${indicador('Pagamento conferido',pagos.length,'Inclui os entregues')}${indicador('Valor dos pagos',pagos.length?brl(soma):'Sem dados','Total registrado')}${indicador('Ticket médio',pagos.length?brl(soma/pagos.length):'Sem dados','Por pedido pago')}</div>
        <div class="filtros">${selecao('status','Filtrar por etapa',opts(['Todas as etapas',...M.etapas],filtro))}</div><div class="cartao lista"></div>`;
      function lista(){
        const ps=d.pedidos.filter(p=>!filtro||p.etapa===filtro);
        $('.lista').innerHTML=ps.map(p=>`<button class="linha" data-acao="pedido" data-valor="${p.id}"><span><b>${h(p.ref)}</b><small>${data(p.criado)} · ${p.origem}${p.retorno?' · Retorno '+p.retorno.split('-').reverse().join('/'):''}</small></span><span>${p.linhas.map(l=>l.qtd+' × '+l.sku).join(' · ')}</span><em>${p.etapa}</em><b>${brl(p.total)} ›</b></button>`).join('')||
        `<div class="vazio"><b>${filtro?'Nenhum registro nesta etapa':'O primeiro pedido começa com uma consulta.'}</b><p>Registre uma referência interna, o canal de origem, os modelos e as quantidades.</p>${btn('novo','Registrar orçamento')}</div>`;
      }
      $('[name=status]').onchange=e=>{filtro=e.target.selectedIndex?e.target.value:'';lista()};lista();
    }
    function pedido(id,codigo){
      const p=d.pedidos.find(x=>x.id===id);
      function linha(l) {
        return `<div class="item">${selecao('sku','Modelo e tamanho',produtos.map(m=>`<optgroup label="${m.ambiente}">${m.variantes.map(v=>`<option value="${v.sku}" ${v.sku===l?.sku?'selected':''}>${m.codigo} · ${v.ladoCm} × ${v.ladoCm} cm</option>`).join('')}</optgroup>`).join(''))}
          ${campo('qtd','Qtd.',l?.qtd??1,'number','min="1" max="99999" required')}${btn('retirar','Retirar','texto')}</div>`;
      }
      editar(p?'Editar orçamento':'Novo orçamento',`<p>Use um código de atendimento ou de pedido. Guarde dados pessoais apenas nos canais próprios da loja.</p>
        <div class="grade campos">${campo('ref','Referência interna',p?.ref,'text','required maxlength="70" placeholder="Ex.: COT-001"')}
          ${selecao('origem','Origem',opts(M.origens,p?.origem))}${selecao('etapa','Etapa',opts(M.etapas,p?.etapa))}
          ${campo('retorno','Próximo contato',p?.retorno,'date')}</div>
        <div id="linhas">${(p?.linhas||[{sku:codigo?codigo+'-15':todos[0]}]).map(linha).join('')}</div>
        ${btn('somar','+ Outro modelo ou medida','texto')}
        <div class="nota" id="estimativa"></div>
        ${campo('total','Total da proposta com frete (R$)',decimal(p?.total),'text','inputmode="decimal" placeholder="Pendente"')}
        <label class="confirmacao" hidden><input type="checkbox" name="conferido">Conferi o recebimento diretamente na plataforma.</label>`,
        'Salvar orçamento',f=>{
          const etapa=f.get('etapa'), precisa=M.etapas.slice(3,7).includes(etapa);
          if(precisa&&!f.has('conferido'))throw Error('Confira o pagamento antes de registrar a etapa.');
          const ref=f.get('ref').trim();
          if(!ref||d.pedidos.some(x=>x.id!==id&&norm(x.ref)===norm(ref)))throw Error('Use uma referência única para este atendimento.');
          const registro={id:p?.id||crypto.randomUUID(),criado:p?.criado||Date.now(),ref,origem:f.get('origem'),etapa,retorno:f.get('retorno'),total:M.centavos(f.get('total')),
            linhas:f.getAll('sku').map((sku,i)=>({sku,qtd:Number(f.getAll('qtd')[i])}))};
          atualizar(x=>{if(p)x.pedidos[x.pedidos.findIndex(r=>r.id===id)]=registro;else x.pedidos.unshift(registro)});
          aba=2;filtro='';tela.scrollTop=0;
        });
      function calcular(){
        let certo=true, t=0;
        $$('.item').forEach(l=>{const valor=d.itens[l.querySelector('select').value]?.preco, qtd=Number(l.querySelector('input').value);if(!valor||qtd<1||!Number.isInteger(qtd))certo=false;else t+=valor*qtd});
        $('#estimativa').textContent=certo?'Soma dos produtos pelas fichas, sem frete • '+brl(t):'Estimativa indisponível. Confira preços e quantidades.';
        $('.confirmacao').hidden=!M.etapas.slice(3,7).includes($('[name=etapa]').value);
        $$('[data-acao=retirar]').forEach(b=>b.disabled=$$('.item').length===1);
      }
      $('[data-acao=somar]').onclick=()=>{if($$('.item').length<90)$('#linhas').insertAdjacentHTML('beforeend',linha());calcular()};
      $('#linhas').onclick=e=>{if(e.target.dataset.acao==='retirar'&&$$('.item').length>1){e.target.closest('.item').remove();calcular()}};
      modal.querySelector('form').oninput=calcular;calcular();
    }
    function atendimento(){
      main.innerHTML=tit('Atendimento com IA','Configuração proposta para o Nuvem Chat. Nenhum canal conectado por este painel.')+`
        <div class="dupla"><div><article class="cartao bloco">
        <div class="rotulo">01 / CONFIGURAÇÃO</div><h3>Assistente de vendas</h3>
        <p>Em Chat › Configurações, aplique os blocos de Preferências, Biblioteca e Atendimento humano. Se o Lumi estiver disponível, use a instrução inicial. Confira os requisitos da conta e as políticas da Impresilk.</p>
        <blockquote>Olá! Sou o assistente virtual da Placas Demonstrativas. Qual produto você quer mostrar aos clientes da sua loja?</blockquote>
        <div class="acoes">${btn('texto','Ler orientações','primario','atendimento')}${btn('baixar','Baixar instruções','','atendimento')}</div></article>
        <article class="cartao bloco"><div class="rotulo">02 / VALIDAÇÃO</div><h3>15 conversas para testar</h3>
        <p>Abra Chat › Configurações › Testar. A IA deve identificar modelo, medida e quantidade. A equipe assume preço, prazo, frete, personalização, pagamento e pós-venda. Se a transferência não funcionar, mantenha atendimento manual.</p>
        <div class="acoes">${btn('texto','Ver casos','','testes')}${btn('baixar','Baixar roteiro','','testes')}</div></article>
        <article class="cartao bloco"><div class="rotulo">03 / ATIVAÇÃO</div><h3>Conectar a linha DDD 11</h3>
        <p>Teste a nova linha no WhatsApp Business e valide o portfólio da Meta. Depois da aprovação do piloto, confira o catálogo visível e conecte o WhatsApp em Canais. Só anuncie resposta automática no Instagram após validar a opção na conta.</p>
        ${link('https://atendimento.nuvemshop.com.br/pt_BR/configure-seu-assistente/como-conectar-meu-assistente-virtual-do-nuvem-chat-ao-whatsapp','Ver instruções oficiais')}</article></div>
        <aside><article class="cartao bloco"><h3>Simulador de custo mensal</h3>
        <p>Exemplo editável com mensalidade da loja e mensagens enviadas pela IA.</p>
        ${selecao('plano','Plano mensal',opts(['Começo','Essencial','Impulso','Escala'],'Começo'))}
        ${campo('mensagens','Respostas da IA no mês',100,'number','min="0" max="1000000" required')}
        <div class="nota" id="custo" role="status"></div>
        <p>Estimativa de 17/12/2026. Some as tarifas aplicáveis da Meta, a linha, o domínio, os aplicativos e as taxas de venda. Confira no painel se o plano inclui importação por CSV.</p>
        ${link('https://www.nuvemshop.com.br/planos-e-precos','Planos da Nuvemshop')}<br>${link('https://atendimento.nuvemshop.com.br/pt_BR/ativar-nuvem-chat/qual-o-custo-do-nuvem-chat','Tarifas do Nuvem Chat')}</article></aside></div>`;
      function simular(){
        const plano=$('[name=plano]').value, qtd=$('[name=mensagens]');
        $('#custo').innerHTML=qtd.validity.valid?`<strong>${brl(M.custos(plano,+qtd.value))}</strong><br>${brl(M.custos(plano,0))} pela loja + ${brl(M.custos(plano,1)-M.custos(plano,0))} por resposta.`:'Digite um número inteiro de 0 a 1.000.000.';
      }
      $('[name=plano]').onchange=simular;$('[name=mensagens]').oninput=simular;simular();
    }
    function canais(){
      const c=d.canais;
      main.innerHTML=tit('Canais de venda','Salve os destinos já confirmados. Os atalhos abrem a página oficial de cada canal.')+`
        <div class="dupla"><div>
        <article class="cartao bloco"><h3>Loja nova na Nuvemshop</h3>
        <p>Usar o cadastro da Impresilk Comunicação Visual Ltda. Confira o CNPJ com o financeiro e valide recebimento, nota e frete antes de vender. Mantenha a loja em preparação até avaliar o piloto.</p>
        <div class="acoes">${c.loja?link(c.loja,'Abrir loja'):link('https://www.nuvemshop.com.br/monte-sua-loja-virtual','Criar loja')}${link('https://www.nuvemshop.com.br/login','Painel da loja')}${btn('csv','Pré-cadastro')}</div></article>
        <article class="cartao bloco"><h3>WhatsApp Business · DDD 11</h3><p>Solicite linha nova no CNPJ da Impresilk com SMS, chamadas e chip ou eSIM. Peça confirmação do DDD 11 para a sede em Minas, preço final, cobertura, fidelidade e recuperação do número.</p>
        <div class="acoes">${c.telefone?link('https://wa.me/55'+c.telefone,'Abrir WhatsApp'):''}${link('https://flexempresas.claro.com.br/','Claro Empresas')}${link('https://vivo.com.br/para-empresas/produtos-e-servicos/servicos-essenciais/movel/planos-lite','Vivo Empresas')}</div></article>
        <article class="cartao bloco"><h3>Instagram</h3><p>Comece com três publicações fixadas. Demonstre um piso, compare três escolhas na cozinha e mostre como pedir uma cotação.</p>
        <div class="acoes">${btn('texto','Bio e calendário','','instagram')}${btn('baixar','Baixar textos','','instagram')}${link('https://www.instagram.com/'+(c.instagram?c.instagram+'/':'accounts/emailsignup/'),c.instagram?'Abrir perfil':'Criar perfil')}</div></article>
        </div><aside><form id="canais" class="cartao bloco"><h3>Atalhos da operação</h3>
        <p>Este registro não cria contas nem conecta a IA.</p>
        ${campo('loja','URL pública da loja',c.loja,'url','placeholder="https://…" maxlength="250"')}
        ${campo('telefone','WhatsApp dedicado',c.telefone,'tel','placeholder="(11) 9XXXX-XXXX" maxlength="15"')}
        ${campo('instagram','Usuário do Instagram',c.instagram,'text','placeholder="@perfil" maxlength="31"')}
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
        if(a==='novo')pedido(null,v);
        if(a==='csv')arquivos();
        if(a==='lote')baixar(v==='1'?'01-Piloto-PDP04.csv':'02-Outros-21-modelos.csv',globalThis.gerarCsvNuvemshop(v==='1'?C.modelos.slice(0,1):C.modelos.slice(1)),'text/csv;charset=utf-8');
        if(a==='backup')baixar('Placas-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(d,null,2),'application/json');
        if(a==='restaurar'&&local)restaurar();
        if(a==='kitsCSV')baixar('Kits-independentes-ocultos.csv',C.csvKits,'text/csv;charset=utf-8');
        if(a==='favorita'){
          atualizar(x=>x.marca=v);render();avisar('Preferência interna registrada. A loja permanece igual.');
          $('[data-acao=favorita][data-valor="'+v+'"]').focus({preventScroll:true});
        }
        if(a==='svg'){
          const marca=C.marcas.find(m=>m.id===v);
          baixar(marca.id+'.svg',Uint8Array.from(atob(marca.logo.split(',')[1]),c=>c.charCodeAt(0)),'image/svg+xml');
        }
        if(a==='texto'){
          editar(({instagram:'Instagram',testes:'Roteiro de testes',atendimento:'Configuração da IA'})[v],`<pre>${h(C[v])}</pre>${btn('baixar','Baixar texto','primario',v)}`);
        }
        if(a==='baixar')baixar('Placas-'+v+'.txt',C[v]);
      }catch(err){avisar(err.message,true)}
    });
    render();
    return sair;
  }
  globalThis.PDApp={abrir};
})();
