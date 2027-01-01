/* O CRM usa a chave da obra ou do empreendimento. Os bytes continuam no
   acervo privado. Só as autorizações de PDFs específicos viajam no estado. */
(function(root){
  'use strict';
  const etapas=['Novo','Em contato','Visita','Proposta','Negociação','Fechado','Perdido'];
  const ativo=l=>!['Fechado','Perdido'].includes(l.etapa);
  const limites={nome:140,telefone:35,email:254,origem:100,responsavel:140,observacoes:3000};
  const texto=(s,max)=>typeof s==='string'&&s.length<=max;
  const id=s=>texto(s,200)&&s.trim()&&!/[\x00-\x1f/\\]/.test(s);
  const projeto=s=>id(s)&&/^(obra|emp):.+/.test(s);
  const pdf=a=>a&&id(a.id)&&texto(a.nome,300)&&/\.pdf$/i.test(a.nome)&&a.tipo==='application/pdf'&&Number.isSafeInteger(a.tam)&&a.tam>0&&a.tam<=25*1024*1024;
  const chaves=p=>[...new Set([p.key,...(p.emp?['emp:'+p.emp.id]:[])])];
  const encontrar=(lista,key)=>lista.find(p=>chaves(p).includes(key));
  const opcoes=projetos=>projetos.map(p=>[p.key,p.nome]);
  function numero(telefone){
    if(!telefone||!/^[+ .()\d-]+$/.test(telefone))return '';
    const n=telefone.replace(/\D/g,'');
    if(telefone.startsWith('+'))return /^[1-9]\d{9,14}$/.test(n)?n:'';
    return /^(?:55)?[1-9]\d{9,10}$/.test(n)?(n.length>11?n:'55'+n):'';
  }
  function validar(x){
    if(x.leads!==undefined){
      if(!Array.isArray(x.leads))throw Error('Confira a lista de interessados.');
      const ids=new Set();
      for(const l of x.leads){
        if(!l||!id(l.id)||ids.has(l.id)||!projeto(l.projeto)||!etapas.includes(l.etapa))throw Error('Confira o imóvel e a etapa do interessado.');
        ids.add(l.id);
        if(Object.entries(limites).some(([k,max])=>!texto(l[k]??'',max))||!l.nome?.trim())throw Error('Confira os dados do interessado.');
        if(l.telefone&&!numero(l.telefone))throw Error('Informe o telefone com DDD ou o número internacional com +.');
        if(l.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.email))throw Error('Confira o e-mail.');
        if(l.retorno&&!FortemaisFinance.data(l.retorno))throw Error('Confira a data do retorno.');
        if(l.proposta!=null&&(!Number.isFinite(l.proposta)||l.proposta<0))throw Error('Confira o valor da proposta.');
      }
    }
    if(x.kits!==undefined){
      if(!x.kits||typeof x.kits!=='object'||Array.isArray(x.kits))throw Error('Confira os kits comerciais.');
      const ids=new Set();
      for(const [key,lista] of Object.entries(x.kits)){
        if(!projeto(key)||!Array.isArray(lista))throw Error('Confira o imóvel do kit comercial.');
        for(const a of lista){
          if(!pdf(a)||ids.has(a.id))throw Error('PDF comercial inválido ou repetido.');
          ids.add(a.id);
        }
      }
    }
  }
  function iniciar(host,titulo,nota){
    const sec=el('<section class="fmco" data-fm-pagina="comercial"></section>');
    const linha=el('<div class="fmco-linha"></div>');
    linha.appendChild(fmExecBotao('← Vendas',()=>fmExecIr('vendas')));
    const cab=fmExecCab(titulo,nota);
    const erro=el('<p class="fme-erro" role="alert" hidden></p>');
    const falha=e=>{erro.hidden=false;erro.textContent=e.message||'Confira os dados.'};
    sec.append(linha,cab,erro);host.appendChild(sec);
    const estado=E,assinatura=fmExecAssinatura();
    const conferir=()=>{if(estado!==E||assinatura!==fmExecAssinatura())throw Error('Os dados mudaram. Reabra a tela para conferir as alterações.')};
    const salvarDados=fn=>fmExecGravar(estado,assinatura,novo=>{
      const x=novo.fortemaisExecutivo;fn(x);validar(x);
    });
    return {sec,linha,cab,erro,falha,salvarDados,conferir};
  }
  function whatsapp(fone,mensagem,rotulo){
    const link=el('<a class="btn ghost" rel="noopener noreferrer" target="_blank"></a>');
    link.href='https://wa.me/'+numero(fone)+(mensagem?'?text='+encodeURIComponent(mensagem):'');
    link.textContent=rotulo;return link;
  }
  function urlPrivada(url){
    const u=new URL(url);
    if(!['https:','blob:'].includes(u.protocol)||u.username||u.password)throw Error('Endereço do PDF inválido.');
    return u;
  }
  // O seletor nativo exige um gesto recente. A preparação dos arquivos
  // ocorre antes do toque que abre o seletor, inclusive em conexões lentas.
  function prepararArquivos(caixa,lista,conferir,falha){
    if(!root.navigator?.share||!root.navigator.canShare||!root.File)return;
    let arquivos;
    const botao=fmExecBotao('Preparar PDFs para compartilhar',async()=>{
      try{
        conferir();
        if(arquivos){
          await root.navigator.share({files:arquivos});
          return;
        }
        botao.disabled=true;botao.textContent='Preparando PDFs…';
        const files=[];
        for(const a of lista){
          if(!botao.isConnected)return;
          let blob=a.blob;
          if(!blob){
            const u=urlPrivada(await arqUrlDe(a.id,false));
            try{
              const resp=await fetch(u.href,{referrerPolicy:'no-referrer'});
              if(!resp.ok)throw Error();
              blob=await resp.blob();
            }finally{if(u.protocol==='blob:')URL.revokeObjectURL(u.href)}
          }
          if(blob.size!==a.tam||await blob.slice(0,5).text()!=='%PDF-')throw Error();
          files.push(new File([blob],a.nome,{type:'application/pdf'}));
        }
        conferir();
        if(!root.navigator.canShare({files}))throw Error();
        arquivos=files;botao.textContent='Compartilhar PDFs…';botao.disabled=false;
      }catch(e){
        if(e.name==='AbortError')return;
        botao.remove();
        falha(Error('Não foi possível compartilhar os PDFs neste aparelho. Confira o kit ou baixe os arquivos para anexar na conversa.'));
      }
    });
    caixa.appendChild(botao);
  }
  function leads(host,key){
    const projetos=fmExecM().projetos(E),origem=encontrar(projetos,key);
    const pessoas=E.fortemaisExecutivo?.leads||[];
    const {sec,cab,erro,falha,salvarDados}=iniciar(host,'Interessados','Acompanhe os contatos, as visitas e as propostas por imóvel.');
    const filtros=el('<div class="fmco-linha fmco-filtros"></div>');
    const porImovel=fmExecCampo('filtroImovel','Imóvel',origem?.key||'',null,[['','Todos os imóveis'],...opcoes(projetos)]).querySelector('select');
    const porEtapa=fmExecCampo('filtroEtapa','Etapa','',null,[['','Todas as etapas'],...etapas.map(x=>[x,x])]).querySelector('select');
    const busca=fmExecCampo('filtroContato','Buscar contato','','search').querySelector('input');
    const kit=fmExecBotao('Kit comercial',()=>fmExecIr('kit',porImovel.value));
    filtros.append(porImovel.parentElement,porEtapa.parentElement,busca.parentElement,kit);
    const editor=el('<div hidden></div>'),grade=el('<div class="fmco-grade"></div>');
    const resumo=el('<p class="fme-nota" role="status"></p>');
    const novo=fmExecBotao('+ Novo lead',()=>editar(),false);novo.disabled=!projetos.length;
    cab.appendChild(novo);
    sec.append(editor,filtros,resumo,grade);
    function editar(atual){
      const sel=encontrar(projetos,atual?.projeto||porImovel.value);
      const form=el('<form class="fmco-card"><h3></h3><div class="fmco-form"></div><label class="fme-campo">Histórico e observações<textarea name="observacoes" rows="3" maxlength="3000"></textarea></label><div class="fmco-linha"><button type="submit" class="btn">Salvar lead</button></div></form>');
      form.querySelector('h3').textContent=atual?'Editar interessado':'Novo interessado';
      form.querySelector('textarea').value=atual?.observacoes||'';
      form.querySelector('.fmco-form').append(
        fmExecCampo('nome','Nome',atual?.nome,'text'),
        fmExecCampo('projeto','Imóvel de interesse',sel?.key||'',null,[['','Selecione o imóvel'],...opcoes(projetos)]),
        fmExecCampo('etapa','Etapa',atual?.etapa||etapas[0],null,etapas.map(x=>[x,x])),
        fmExecCampo('telefone','WhatsApp com DDD',atual?.telefone,'tel'),
        fmExecCampo('email','E-mail',atual?.email,'email'),
        fmExecCampo('origem','Origem do contato',atual?.origem,'text'),
        fmExecCampo('responsavel','Corretor responsável',atual?.responsavel,'text'),
        fmExecCampo('retorno','Próximo retorno',atual?.retorno,'date'),
        fmExecValorCampo('proposta','Proposta (R$)',atual?.proposta)
      );
      const campo=k=>form.querySelector('[name='+k+']');
      for(const [k,max] of Object.entries(limites))campo(k).maxLength=max;
      campo('nome').required=campo('projeto').required=true;
      form.oninput=form.onchange=()=>{sec._fmDirty=true;erro.hidden=true};
      form.querySelector('.fmco-linha').appendChild(fmExecBotao('Cancelar',()=>{
        if(sec._fmDirty&&!confirm('Descartar as alterações deste contato?'))return;
        sec._fmDirty=false;editor.replaceChildren();editor.hidden=true;novo.hidden=filtros.hidden=grade.hidden=resumo.hidden=false;
        erro.hidden=true;novo.focus();
      }));
      form.onsubmit=e=>{
        e.preventDefault();sec._fmDirty=true;
        try{
          const v=Object.fromEntries([...form.querySelectorAll('[name]')].map(c=>[c.name,String(c.value||'').trim()]));
          if(!v.nome||!encontrar(projetos,v.projeto))throw Error('Informe o nome e selecione o imóvel.');
          const valor=fmExecValor(campo('proposta'));
          if(v.proposta&&valor===null)throw Error('Confira o valor da proposta.');
          v.proposta=valor;v.atualizadoEm=new Date().toISOString();
          if(atual&&sel?.key===v.projeto)v.projeto=atual.projeto;
          salvarDados(x=>{
            x.leads??=[];
            if(atual)Object.assign(x.leads.find(l=>l.id===atual.id),v);
            else x.leads.push({...v,id:uid()});
          });
          sec._fmDirty=false;sec.remove();
          filtro.fmExecProjeto=encontrar(projetos,v.projeto).key;
          leads(host,filtro.fmExecProjeto);
        }catch(e){falha(e)}
      };
      erro.hidden=novo.hidden=filtros.hidden=grade.hidden=resumo.hidden=true;
      editor.replaceChildren(form);editor.hidden=false;campo('nome').focus();
      form.scrollIntoView?.({block:'nearest'});
    }
    function desenhar(){
      const projeto=encontrar(projetos,porImovel.value),termo=busca.value.trim().toLowerCase();
      kit.hidden=!projeto;grade.replaceChildren();
      const visiveis=pessoas.filter(l=>(!projeto||chaves(projeto).includes(l.projeto))&&(!porEtapa.value||porEtapa.value===l.etapa)&&[l.nome,l.telefone,l.email].join(' ').toLowerCase().includes(termo));
      const hojeISO=hoje(),pendente=l=>ativo(l)&&l.retorno&&l.retorno<=hojeISO;
      visiveis.sort((a,b)=>(ativo(a)&&a.retorno||'9999').localeCompare(ativo(b)&&b.retorno||'9999'));
      resumo.textContent=visiveis.length+' contatos · '+visiveis.filter(pendente).length+' retornos até hoje';
      if(!visiveis.length)grade.appendChild(el('<p class="fme-vazio">'+(projetos.length?'Nenhum interessado nesta seleção.':'Cadastre uma obra para vincular os interessados.')+'</p>'));
      for(const l of visiveis){
        const p=encontrar(projetos,l.projeto);
        const item=el('<article class="fmco-card"><div class="fmco-linha"><h3></h3><span class="fmco-tag"></span></div><p></p><small></small><div class="fmco-linha"></div></article>');
        item.querySelector('h3').textContent=l.nome;
        item.querySelector('.fmco-tag').textContent=l.etapa;
        item.querySelector('p').textContent=p?.nome||'Cadastro sem vínculo';
        item.querySelector('small').textContent=[l.telefone,l.email,l.origem,l.responsavel].filter(Boolean).join(' · ');
        const acoes=item.lastElementChild;
        if(l.proposta!=null){const valor=el('<strong></strong>');valor.textContent='Proposta de '+fmExecDin(l.proposta);item.insertBefore(valor,acoes)}
        if(ativo(l)&&l.retorno){
          const retorno=el('<small></small>');retorno.textContent='Retorno em '+fmtDataAno(l.retorno);
          if(pendente(l))retorno.className='fmco-hoje';item.insertBefore(retorno,acoes);
        }
        if(l.observacoes){const obs=el('<details><summary>Histórico</summary><p></p></details>');obs.lastChild.textContent=l.observacoes;item.insertBefore(obs,acoes)}
        acoes.appendChild(fmExecBotao('Editar lead',()=>editar(l)));
        if(numero(l.telefone))acoes.appendChild(whatsapp(l.telefone,'','WhatsApp'));
        if(p)acoes.appendChild(fmExecBotao('Ver kit',()=>fmExecIr('kit',p.key)));
        grade.appendChild(item);
      }
    }
    porImovel.onchange=()=>{filtro.fmExecProjeto=porImovel.value||'todos';desenhar()};
    porEtapa.onchange=busca.oninput=desenhar;desenhar();
  }

  async function kit(host,key){
    const projetos=fmExecM().projetos(E),p=key?encontrar(projetos,key):projetos[0];
    const dados=p&&fmPortfolioDados(p);
    const {sec,linha,cab,falha,erro,salvarDados,conferir}=iniciar(host,'Kit comercial',dados?.endereco||p?.nome||'Imóvel indisponível.');
    if(!p)return;
    linha.appendChild(fmExecBotao('Interessados',()=>fmExecIr('leads',p.key)));
    const seletor=fmExecCampo('imovelKit','Imóvel',p.key,null,opcoes(projetos));
    seletor.querySelector('select').onchange=e=>{
      const destino=e.target.value;e.target.value=p.key;
      fmExecIr('kit',destino);
    };
    cab.appendChild(seletor);
    const paineis=el('<div class="fmco-kit"></div>');
    const painel=el('<section class="fmco-card"><div class="fmco-linha"><h3>Materiais do imóvel</h3><input type="file" name="pdfKit" accept="application/pdf,.pdf" hidden></div><small>Até 25 MB por PDF. Confira cada arquivo antes de liberá-lo para clientes.</small><p role="status">Consultando arquivos…</p><div class="fmco-arquivos"></div></section>');
    const envio=el('<section class="fmco-card"><h3>Preparar WhatsApp</h3><small>Selecione os PDFs autorizados. O WhatsApp abre com o texto pronto. Baixe e anexe os arquivos na conversa antes de enviar.</small><div class="fmco-mensagem"></div></section>');
    const referencia=el('<div class="fmco-linha"><strong></strong><small></small></div>');
    referencia.firstElementChild.textContent=dados.nome;
    referencia.lastElementChild.textContent=dados.f.precoAnuncio==null?'Preço sob consulta':fmExecDin(dados.preco);
    envio.prepend(fmPortfolioCapa(dados,dados.comercial),referencia);
    paineis.append(painel,envio);sec.appendChild(paineis);
    const avisos=painel.querySelector('[role=status]'),arquivos=painel.lastElementChild,entrada=painel.querySelector('input');
    const adicionar=fmExecBotao('+ Adicionar PDF',()=>entrada.click(),false);adicionar.disabled=true;
    painel.firstElementChild.appendChild(adicionar);
    const contatos=(E.fortemaisExecutivo?.leads||[]).filter(l=>chaves(p).includes(l.projeto)&&numero(l.telefone));
    const lead=fmExecCampo('contatoKit','Destinatário','',null,[['','Escolher no WhatsApp'],...contatos.map(l=>[l.id,l.nome+' · '+l.telefone])]);
    envio.insertBefore(lead,envio.lastElementChild);
    const selecionados=new Map(),autorizados=E.fortemaisExecutivo?.kits||{};
    function preparar(){
      const caixa=envio.lastElementChild;
      caixa.replaceChildren();
      if(!selecionados.size){caixa.appendChild(el('<p>Nenhum PDF selecionado.</p>'));return}
      const l=contatos.find(x=>x.id===lead.querySelector('select').value);
      // Nunca interpolar dados financeiros, observações, nomes internos ou URLs assinadas.
      const mensagem='Olá! Seguem os materiais da Fortemais que separei para você.\n\n'+[...selecionados.values()].map(a=>'• '+a.nome).join('\n');
      const previa=el('<p></p>');previa.textContent=mensagem;
      const link=whatsapp(l?.telefone||'',mensagem,'Abrir WhatsApp');
      link.onclick=e=>{try{conferir()}catch(ex){e.preventDefault();falha(ex)}};
      caixa.append(previa,link);
      prepararArquivos(caixa,[...selecionados.values()],conferir,falha);
    }
    lead.querySelector('select').onchange=preparar;preparar();
    async function abrir(a,baixar){
      let janela;
      try{
        conferir();
        if(!baixar){
          janela=window.open('','_blank');
          if(!janela)throw Error('Permita a abertura da nova aba para visualizar o PDF.');
          janela.opener=null;
        }
        const u=urlPrivada(await arqUrlDe(a.id,baixar));
        if(baixar){
          const link=el('<a target="_blank" rel="noopener noreferrer"></a>');
          link.href=u.href;link.download=a.nome;document.body.appendChild(link);link.click();link.remove();
        }else janela.location=u.href;
        if(u.protocol==='blob:')setTimeout(()=>URL.revokeObjectURL(u.href),60000);
      }catch(e){janela?.close();falha(e)}
    }
    function mostrar(a,k,liberado,disponivel=true){
      const art=el('<article><div class="fmco-linha"><strong></strong><small></small></div><div class="fmco-linha"></div></article>');
      art.querySelector('strong').textContent=a.nome;
      art.querySelector('small').textContent=!disponivel?'Indisponível neste aparelho':a.pendente?'Neste aparelho · pendente':a.nuvem?'Na nuvem':'Aguardando conferência';
      const acoes=art.lastElementChild;
      if(disponivel){
        if(liberado){
          const marcar=el('<label class="fmco-check"><input type="checkbox"> Incluir na mensagem</label>');
          marcar.querySelector('input').onchange=e=>{
            if(e.target.checked)selecionados.set(a.id,a);else selecionados.delete(a.id);
            preparar();
          };
          acoes.appendChild(marcar);
        }
        acoes.append(fmExecBotao('Visualizar',()=>abrir(a,false)),fmExecBotao('Baixar',()=>abrir(a,true)));
      }
      acoes.appendChild(fmExecBotao(liberado?'Retirar do kit':'Autorizar PDF',()=>{
        if(sec._fmDirty)return;
        if(!liberado&&!confirm('Você conferiu “'+a.nome+'” e autoriza seu uso com clientes deste imóvel?'))return;
        try{
          salvarDados(x=>{
            x.kits??={};x.kits[k]??=[];
            if(liberado)x.kits[k]=x.kits[k].filter(x=>x.id!==a.id);
            else x.kits[k]=[...x.kits[k].filter(x=>x.id!==a.id),{id:a.id,nome:a.nome,tipo:a.tipo,tam:a.tam}];
          });
          sec.remove();kit(host,p.key);
        }catch(e){falha(e)}
      }));
      arquivos.appendChild(art);
    }
    const vistos=new Set();
    try{
      for(const k of chaves(p)){
        const ref='fmkit:'+k,lista=autorizados[k]||[];
        const disponiveis=await arqPor(ref);
        for(const a of disponiveis){
          if(a.ref!==ref||!pdf(a)||vistos.has(a.id))continue;
          vistos.add(a.id);mostrar(a,k,lista.some(d=>d.id===a.id&&d.nome===a.nome&&d.tam===a.tam));
        }
        for(const a of lista)if(!vistos.has(a.id))mostrar(a,k,true,false);
      }
      avisos.textContent=arquivos.children.length?'':'Adicione uma apresentação, planta ou memorial comercial.';
    }catch{falha(Error('Não foi possível consultar todos os arquivos. Reabra o kit para tentar novamente.'));avisos.textContent=''}
    adicionar.disabled=false;
    entrada.onchange=async()=>{
      const file=entrada.files[0];entrada.value='';
      if(!file||sec._fmDirty)return;
      try{
        conferir();sec._fmDirty=true;adicionar.disabled=true;erro.hidden=true;
        avisos.textContent='Adicionando PDF…';
        if(file.size>LIMITE_ARQ)throw Error('O limite é de 25 MB por PDF.');
        if(!pdf({id:'novo',nome:file.name,tipo:file.type,tam:file.size})||await file.slice(0,5).text()!=='%PDF-')throw Error('Selecione um PDF válido.');
        conferir();
        const a=await arqAdd('fmkit:'+p.key,file);
        const registro=await arqPor(a.ref).then(itens=>itens.find(x=>x.id===a.id&&x.ref===a.ref)).catch(()=>null);
        mostrar(registro||a,p.key,false);
        avisos.textContent='Arquivo privado adicionado. Confira o PDF e autorize o uso com clientes.';
      }catch(e){avisos.textContent='';falha(e)}
      finally{sec._fmDirty=false;adicionar.disabled=false}
    };
  }
  root.fmComercialValidar=validar;
  root.fmComercialLeads=leads;
  root.fmComercialKit=kit;
})(globalThis);
