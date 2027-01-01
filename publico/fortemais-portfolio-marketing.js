/* O painel geral conserva a própria rota e a empresa selecionada. O vínculo
   pertence ao estado da construtora, fora do conteúdo compartilhado das marcas. */
function fmPortfolioMarketing(host){
  const doc=host.ownerDocument;
  const pagina=doc.createElement('section');
  pagina.dataset.fmPagina='marketing';
  pagina.className='fm-mkt';
  pagina.setAttribute('aria-label','Marketing da Fortemais');
  host.replaceChildren(pagina);
  const projetos=()=>fmExecM().projetos(E);
  function ler(chave){
    const mapa=E.fortemaisExecutivo?.marketingObras;
    if(mapa===undefined)return '';
    if(!mapa||typeof mapa!=='object'||Array.isArray(mapa))return null;
    if(!Object.hasOwn(mapa,chave))return '';
    const valor=mapa[chave];
    return typeof valor==='string'&&/^(obra|emp):.+$/.test(valor)?valor:null;
  }
  function vinculo(tipo,item){
    const chave=tipo+':'+item.id;
    const bloco=doc.createElement('div'),campo=doc.createElement('select'),aviso=doc.createElement('span');
    bloco.className='fm-mkt-obra';
    campo.setAttribute('aria-label','Obra de '+(item.titulo||item.nome));
    aviso.setAttribute('role','status');
    bloco.append(campo,aviso);
    let original=ler(chave);
    if(original===null){
      aviso.textContent='Confira o vínculo de obra no cadastro.';
      campo.hidden=true;return bloco;
    }
    const lista=projetos();
    const atual=lista.find(p=>p.key===original||p.emp&&'emp:'+p.emp.id===original);
    let anterior=atual?.key||original;
    function opcao(id,texto){
      const o=doc.createElement('option');
      o.value=id;o.textContent=texto;
      if(id===anterior)o.setAttribute('selected','');
      campo.append(o);
    }
    opcao('','Sem obra vinculada');
    if(original&&!atual)opcao(original,'Obra não localizada');
    for(const p of lista)opcao(p.key,p.nome);
    campo.onchange=()=>{
      const escolha=campo.value;
      aviso.classList.remove('erro');
      try{
        if(ler(chave)!==original)throw Error('Vínculo alterado. Releia os dados.');
        if(escolha&&!projetos().some(p=>p.key===escolha))throw Error('Obra indisponível. Releia os dados.');
        fmExecGravar(E,fmExecAssinatura(),novo=>{
          const mapa=novo.fortemaisExecutivo.marketingObras??={};
          if(escolha)mapa[chave]=escolha;
          else delete mapa[chave];
        });
        original=anterior=escolha;
        aviso.textContent=escolha?'Obra vinculada.':'Vínculo removido.';
      }catch(e){
        [...campo.options].find(o=>o.value===anterior).selected=true;
        aviso.classList.add('erro');aviso.textContent=e.message;
      }
    };
    return bloco;
  }
  const painel=LeoMarketing.montar(pagina,{api:apiSync,empresa:'fortemais',integracao:{vinculo}});
  Object.defineProperty(pagina,'_fmDirty',{get:painel.emEdicao});
  return painel;
}
