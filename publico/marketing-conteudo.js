(function(root){
 'use strict';
 const MARCAS={leo:'Léo Gonçalves (Marca Pessoal)',impresilk:'Impresilk',fortemais:'Fortemais',domo:'Domo',minaslab:'MinasLab'};
 const CANAIS=['Instagram','LinkedIn','YouTube','Site'];
 const ESTADOS={posts:['Ideia','Produção','Publicado'],campanhas:['Planejada','Ativa','Pausada','Encerrada']};
 const data=s=>s.split('-').reverse().join('/');
 const moeda=n=>n==null?'A confirmar':n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const diaSemana=new Intl.DateTimeFormat('pt-BR',{weekday:'short',timeZone:'UTC'});
 const porData=(a,b)=>a.data.localeCompare(b.data);
 const filtrar=(lista,marca)=>lista.filter(item=>!marca||item.empresa===marca);
 function orcamento(s){
  if(!s)return null;
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)&&!/^\d+\.\d{1,2}$/.test(s))return NaN;
  const decimal=/^\d+\.\d{1,2}$/.test(s)?s:s.replace(/\./g,'').replace(',','.');
  const [reais,fracao='']=decimal.split('.');
  const centavos=Number(reais+fracao.padEnd(2,'0'));
  return Number.isSafeInteger(centavos)&&Math.round(centavos/100*100)===centavos?centavos/100:NaN;
 }

 // Os indicadores pertencem à marca do painel. O calendário pode abranger várias marcas.
 function resumoAurora({semana,empresa,marca,posts,hoje}){
  const linhas=['Aurora · '+(MARCAS[marca]||'Todas as marcas')];
  if((!marca||marca===empresa)&&semana?.numeros?.length){
   const periodo=semana.inicio&&semana.fim?' · '+data(semana.inicio)+' a '+data(semana.fim):'';
   linhas.push('',(semana.empresa||MARCAS[empresa])+' · Indicadores da semana'+periodo,...semana.numeros);
   if(semana.aviso)linhas.push(semana.aviso);
  }else linhas.push('Indicadores da semana indisponíveis para esta marca.');
  const agenda=filtrar(posts,marca).filter(p=>p.status!=='Publicado').sort(porData);
  linhas.push('','Posts pendentes e programados');
  if(!agenda.length)linhas.push('Nenhum post pendente ou programado.');
  for(const p of agenda){
   linhas.push('• '+data(p.data)+(p.data<hoje?' (em atraso)':'')+' · '+MARCAS[p.empresa]+' · '+p.canal+' · '+p.titulo+' · '+p.responsavel+' · '+p.status);
  }
  return linhas.join('\n');
 }

 function montar(container,{empresa,dados,salvar,semana,hoje,integracao}){
  const doc=container.ownerDocument;
  const no=(tag,classe='',texto)=>{
   const x=doc.createElement(tag);
   if(classe)x.className=classe;
   if(texto!=null)x.textContent=texto;
   return x;
  };
  function botao(rotulo,acao,classe=''){
   const b=no('button',classe,rotulo);
   b.type='button'; b.onclick=acao;
   return b;
  }
  function seletor(opcoes,valor,rotulo){
   const s=no('select');s.setAttribute('aria-label',rotulo);
   for(const item of opcoes){
    const [v,t]=Array.isArray(item)?item:[item,item];
    const o=no('option','',t);o.value=v;
    if(v===valor)o.setAttribute('selected','');
    s.append(o);
   }
   return s;
  }
  if(!Array.isArray(dados?.posts)||!Array.isArray(dados.campanhas))throw Error('Releia os dados de Conteúdo & Marca.');
  const bloco=no('section','mc-bloco');
  bloco.setAttribute('aria-label','Conteúdo & Marca');
  container.replaceChildren(bloco);
  let marca=Object.hasOwn(MARCAS,empresa)?empresa:'';
  let ocupado=false,edicao=null;
  const podeAtualizar=()=>!ocupado&&!edicao;
  const aviso=no('p','mc-aviso');aviso.setAttribute('role','status');
  const limites={};
  function avisar(mensagem,erro=false){
   aviso.textContent=mensagem;
   aviso.classList.toggle('mc-erro',erro);
  }
  function travar(valor){
   ocupado=valor;
   bloco.setAttribute('aria-busy',String(valor));
   for(const x of bloco.querySelectorAll('button,select,input'))x.disabled=valor;
  }
  async function gravar(tipo,item,alvo){
   if(ocupado)return;
   const existe=dados[tipo].some(x=>x.id===item.id);
   const lista=existe?dados[tipo].map(x=>x.id===item.id?item:x):[...dados[tipo],item];
   travar(true);
   alvo.textContent='Salvando…';
   try{
    const atualizado=await salvar({...dados,[tipo]:lista});
    if(!atualizado?.[tipo]?.some(x=>x.id===item.id))throw Error();
    dados=atualizado;
   }catch(falha){
    alvo.textContent=/conflito|releia|outra sess|versão/i.test(falha?.message||'')?
     'Outra alteração foi salva. Confira seu rascunho e releia os dados antes de tentar de novo.':
     'Não foi possível confirmar a gravação. Confira a conexão e releia os dados.';
    alvo.classList.add('mc-erro');alvo.focus?.();return false;
   }finally{travar(false)}
   if(!integracao&&marca&&marca!==item.empresa)marca=item.empresa;
   edicao=null;
   render();
   avisar(tipo==='posts'?'Post salvo.':'Campanha salva.');
   return true;
  }

  function cabecalho(){
   const topo=no('header','mc-topo');
   const filtro=seletor([['','Todas as marcas'],...Object.entries(MARCAS)],marca,'Filtrar por empresa ou marca');
   filtro.className='mc-marca';
   filtro.onchange=()=>{marca=filtro.value;render();bloco.querySelector('.mc-marca').focus()};
   const previa=no('details','mc-previa');
   const area=no('textarea');area.readOnly=true;area.rows=8;
   area.setAttribute('aria-label','Resumo para a Aurora');
   const texto=resumoAurora({semana,empresa,marca,posts:dados.posts,hoje});
   area.value=texto;
   previa.append(no('summary','','Ver resumo para a Aurora'),area);
   const copiar=botao('Copiar resumo',async()=>{
    try{
     await root.navigator.clipboard.writeText(texto);
     avisar('Resumo para a Aurora copiado.');
    }catch{
     previa.open=true;area.focus();area.select?.();
     avisar('Selecione o texto e copie manualmente.',true);
    }
   },'mc-primario mc-copiar');
   const acoes=no('div','mc-aurora');acoes.append(previa,copiar);
   if(!integracao)topo.append(filtro);
   topo.append(acoes);bloco.append(topo,aviso);
  }

  function formulario(tipo,item){
   const post=tipo==='posts',titulo=post?'titulo':'nome';
   const form=no('form','mc-form');
   const cab=no('header','mc-cab');
   cab.append(no('h3','',item?(post?'Editar post':'Editar campanha'):(post?'Novo post':'Nova campanha')));
   const campos={};
   function campo(k,rotulo,opcoes={},amplo=false){
    const label=no('label',amplo?'mc-amplo':'');
    const valor=item?.[k]??opcoes.padrao??'';
    const input=opcoes.lista?seletor(opcoes.lista,valor,rotulo):no('input');
    if(!opcoes.lista){
     input.type=opcoes.tipo||'text';
     input.value=opcoes.moeda&&valor!==''?valor.toFixed(2).replace('.',','):valor;
     if(opcoes.moeda)input.inputMode='decimal';
     if(opcoes.max)input.maxLength=opcoes.max;
     if(opcoes.opcional)input.placeholder='A confirmar';
    }
    input.name=k;input.required=!opcoes.opcional;
    label.append(no('span','',rotulo),input);form.append(label);campos[k]=input;
   }
   const alerta=no('p','mc-aviso mc-amplo');alerta.setAttribute('role','alert');alerta.tabIndex=-1;
   form.append(cab);
   campo(titulo,post?'Título ou tema':'Nome da campanha',{max:160},true);
   if(!integracao)campo('empresa','Empresa ou marca',{lista:[['','Selecione'],...Object.entries(MARCAS)],padrao:marca},true);
   campo('canal','Canal',{lista:[['','Selecione'],...CANAIS]});
   campo('status','Status',{lista:ESTADOS[tipo],padrao:ESTADOS[tipo][0]});
   if(post){
    campo('data','Data prevista',{tipo:'date',padrao:hoje});
    campo('responsavel','Responsável',{max:100});
   }else{
    campo('previsto','Previsto (R$)',{moeda:true,opcional:true});
    campo('real','Real (R$)',{moeda:true,opcional:true});
    campo('meta','Meta',{max:160,opcional:true},true);
   }
   const rodape=no('div','mc-acoes mc-amplo');
   const cancelar=botao('Cancelar',()=>{edicao=null;render();bloco.querySelector('[data-novo="'+tipo+'"]').focus()});
   const confirmar=no('button','mc-primario',post?'Salvar post':'Salvar campanha');confirmar.type='submit';
   rodape.append(cancelar,confirmar);form.append(alerta,rodape);
   form.onsubmit=async e=>{
    e.preventDefault();if(ocupado)return;
    const registro=integracao?{empresa}:{};
    for(const [k,c] of Object.entries(campos)){
     const v=(c.value||'').trim();
     const invalido=c.required&&!v;
     registro[k]=k==='previsto'||k==='real'?orcamento(v):v;
     if(invalido||Number.isNaN(registro[k])){
      alerta.classList.add('mc-erro');
      alerta.textContent=invalido?'Preencha o campo obrigatório.':'Informe um valor não negativo com até duas casas decimais.';
      c.focus();return;
     }
    }
    registro.id=item?.id||root.crypto.randomUUID();
    await gravar(tipo,registro,alerta);
   };
   return form;
  }
  function abrir(tipo,item){
   if(!podeAtualizar())return;
   if(!item&&dados[tipo].length>=(tipo==='posts'?2000:500)){
    avisar(tipo==='posts'?'O calendário atingiu o limite de posts.':'O cadastro atingiu o limite de campanhas.',true);
    return;
   }
   edicao={tipo,item};render();
   const campo=bloco.querySelector('form input');
   campo.focus?.();
   bloco.querySelector('form').scrollIntoView?.({block:'nearest'});
  }
  function linha(tipo,item){
   const post=tipo==='posts',nome=post?item.titulo:item.nome;
   const linha=no('article','mc-linha');
   if(post){
    const d=no('time','mc-dia');d.dateTime=item.data;
    d.append(no('b','',item.data.slice(8,10)+'/'+item.data.slice(5,7)),
     no('span','',diaSemana.format(new Date(item.data+'T12:00:00Z'))),no('small','',item.data.slice(0,4)));
    if(item.data===hoje)d.classList.add('mc-hoje');
    linha.append(d);
   }
   const corpo=no('div','mc-item');
   corpo.append(no('strong','',nome),no('span','',[MARCAS[item.empresa],item.canal,post?item.responsavel:''].filter(Boolean).join(' · ')));
   if(integracao?.vinculo)corpo.append(integracao.vinculo(tipo,item));
   if(post&&item.status!=='Publicado'&&item.data<hoje)corpo.append(no('small','mc-atraso','Em atraso'));
   if(!post){
    const orc=no('dl','mc-orc');
    for(const [chave,rotulo] of [['previsto','Previsto'],['real','Real'],['meta','Meta']]){
     const par=no('div');
     par.append(no('dt','',rotulo),no('dd','',chave==='meta'?item.meta||'A confirmar':moeda(item[chave])));
     orc.append(par);
    }
    corpo.append(orc);
   }
   const acoes=no('div','mc-acoes');
   const status=seletor(ESTADOS[tipo],item.status,'Status de '+nome);
   status.className='mc-status';status.dataset.estado=item.status;
   status.onchange=async()=>{
    const ok=await gravar(tipo,{...item,status:status.value},aviso);
    if(!ok)[...status.options].find(o=>o.value===item.status).selected=true;
   };
   const editar=botao('Editar',()=>abrir(tipo,item),'mc-editar');
   editar.setAttribute('aria-label','Editar '+nome);
   acoes.append(status,editar);linha.append(corpo,acoes);
   return linha;
  }
  function cartao(tipo){
   const post=tipo==='posts';
   const caixa=no('section','mc-caixa mc-'+tipo);
   const cab=no('header','mc-cab');
   cab.append(no('h3','',post?'Calendário de posts':'Campanhas'));
   const incluir=botao(post?'+ Post':'+ Campanha',()=>abrir(tipo),'mc-novo');
   incluir.dataset.novo=tipo;cab.append(incluir);
   caixa.append(cab);
   const itens=filtrar(dados[tipo],marca);
   if(post)itens.sort(porData);
   const atual=x=>post?x.status!=='Publicado':['Ativa','Planejada'].includes(x.status);
   const abertos=itens.filter(atual);
   const antigos=itens.filter(x=>!atual(x));
   if(post)antigos.reverse();
   else abertos.sort((a,b)=>Number(b.status==='Ativa')-Number(a.status==='Ativa'));
   function lista(destino,registros,id,anterior){
    const limite=limites[id]||8;
    const grupo=no('div','mc-lista');
    for(const x of registros.slice(0,limite))grupo.append(linha(tipo,x));
    if(registros.length>limite)grupo.append(botao('Mostrar mais',()=>{limites[id]=limite+8;lista(destino,registros,id,grupo)},'mc-mais'));
    if(anterior)anterior.replaceWith(grupo);else destino.append(grupo);
   }
   if(abertos.length)lista(caixa,abertos,tipo);
   else caixa.append(no('p','mc-vazio',post?'Nenhum post pendente ou programado.':'Nenhuma campanha ativa ou planejada.'));
   if(antigos.length){
    const arquivo=no('details','mc-historico');
    arquivo.append(no('summary','',(post?'Publicados':'Pausadas e encerradas')+' ('+antigos.length+')'));
    lista(arquivo,antigos,tipo+'-historico');caixa.append(arquivo);
   }
   return caixa;
  }
  function render(){
   bloco.replaceChildren();avisar('');
   if(edicao){bloco.append(formulario(edicao.tipo,edicao.item));return}
   cabecalho();
   const grade=no('div','mc-grade');grade.append(cartao('posts'),cartao('campanhas'));bloco.append(grade);
  }
  render();
  return {podeAtualizar};
 }
 root.LeoMarketingConteudo={montar,resumoAurora};
})(typeof window==='undefined'?globalThis:window);
