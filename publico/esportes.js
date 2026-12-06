/* Ponto de entrada em Vida. A rota #strava também atende o retorno da autorização. */
var EsportesUI = (function () {
  'use strict';
  const secoes = [
    ['resumo', 'Resumo'], ['corrida', 'Corrida'], ['mtb', 'Mountain Bike'],
    ['hyrox', 'HYROX'], ['musculacao', 'Musculação'], ['strava', 'Strava']
  ];
  const modalidades=secoes.slice(1,5);
  const acoesRapidas = {
    corrida:['Registrar corrida já feita','Tênis e equipamentos','equipamentos'],
    mtb:['Registrar pedal','Minha bicicleta','bicicleta'],
    hyrox:['Registrar HYROX','Aquecimentos','aquecimentos'],
    musculacao:['Registrar musculação','Objetivo e esforço','objetivos']
  };
  const enfoques={corrida:'Passada, ritmo e resistência',mtb:'Trilhas e pedais de e-bike',hyrox:'Corrida, estações e transições',musculacao:'Força, execução e aparelhos'};
  const rota = id => id === 'resumo' ? 'esportes' : id === 'strava' ? id : 'esportes-' + id;
  function link(id) {
    const a=document.createElement('a');a.href='#'+rota(id);a.dataset.esporte=id;
    a.onclick=e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      e.preventDefault();irTela(rota(id));
    };
    return a;
  }
  function navegacao(secao) {
    const nav=el('<nav class="esportes-nav" aria-label="Seções de Esportes"></nav>');
    for(const [id,nome] of secoes){
      const a=link(id);
      if(id===secao)a.setAttribute('aria-current','page');
      a.append(esportesIcone(id),document.createTextNode(nome));nav.append(a);
    }
    return nav;
  }
  function fotoCapa(foto){
    const img=document.createElement('img');
    img.src=foto.src;
    img.alt='';
    img.width=foto.largura;
    img.height=foto.altura;
    img.decoding='async';
    return img;
  }
  function botao(titulo,icone,clique){
    const b=document.createElement('button');b.type='button';b.append(esportesIcone(icone),document.createTextNode(titulo));b.onclick=clique;return b;
  }
  function hero(id,titulo){
    const head=el('<header class="ec-hero"><div class="ec-hero-copy"><small></small><h1></h1><p></p></div></header>');
    const capa=fotoCapa(id==='resumo' ? EsportesImagens.corrida.abertura : EsportesImagens[id].capa);capa.className='ec-hero-img';head.prepend(capa);
    head.querySelector('small').append(esportesIcone(id),document.createTextNode(id==='resumo'?'Vida / Esportes':'Central de Esportes'));
    head.querySelector('h1').textContent=titulo;
    head.querySelector('p').textContent=id==='resumo'?'Seus treinos da semana e a biblioteca das quatro modalidades.':enfoques[id];
    return head;
  }
  function capaCentral(pagina){
    const head=hero('resumo','Central de Esportes'),acoes=el('<div class="ec-hero-acoes"></div>');
    const semana=EsportesAtividades.painel({calendario:EsportesCalendario.render,somenteCache:pagina.dataset.baseRemota==='true'});
    function revelar(no){no.scrollIntoView({block:'start'});no.focus({preventScroll:true});}
    semana.tabIndex=-1;
    const areaGlossario=el('<section class="ec-glossario-geral" aria-label="Glossário dos esportes" hidden></section>');
    const abrirGlossario=botao('Glossário geral','busca',()=>{
      const aberto=areaGlossario.hidden;
      areaGlossario.hidden=!aberto;abrirGlossario.setAttribute('aria-expanded',String(aberto));
      if(aberto){
        if(!areaGlossario.childElementCount)areaGlossario.append(el('<h2>Glossário dos esportes</h2>'),EsportesGuia.glossario(modalidades.map(([id])=>id)));
        areaGlossario.scrollIntoView({block:'start'});areaGlossario.querySelector('input').focus({preventScroll:true});
      }
    });
    abrirGlossario.setAttribute('aria-expanded','false');
    acoes.append(botao('Abrir calendário','rotina',()=>revelar(semana)),abrirGlossario);
    head.querySelector('.ec-hero-copy').append(acoes);
    const sec=el('<section class="ec-modalidades"><header><h2>Modalidades</h2></header><nav class="ec-cartoes" aria-label="Abrir modalidade"></nav></section>');
    const strava=link('strava');strava.className='ec-strava';strava.append(esportesIcone('strava'),document.createTextNode('Strava'),esportesIcone('seta'));sec.querySelector('header').append(strava);
    for(const [id,nome] of modalidades){
      const a=link(id);a.className='ec-cartao';const img=fotoCapa(EsportesImagens[id].capa);img.loading='lazy';
      const rodape=el('<span class="ec-cartao-nome"></span>');rodape.append(document.createTextNode(nome),esportesIcone('seta'));
      a.append(img,esportesIcone(id),rodape);sec.querySelector('nav').append(a);
    }
    pagina.append(head,areaGlossario,sec,semana);
  }
  function render(pagina, secao='resumo') {
    pagina.classList.add('esp-pagina','workspace-layout');
    if(secao==='resumo'){capaCentral(pagina);return;}
    if(secao==='strava'){pagina.appendChild(navegacao(secao));vStrava(pagina);return;}
    const nome=secoes.find(([id])=>id===secao)[1];
    const parametros=new URLSearchParams(location.search);
    const abrirHistorico=parametros.get(secao)==='historico' && EsportesAtividades.permiteTodoHistorico(secao);
    let preferenciaPeriodo=null;
    if(abrirHistorico){
      filtro.esportesPeriodos ||= {};
      preferenciaPeriodo = filtro.esportesPeriodos[secao] ||= {unidade:'tudo'};
    }
    const cabecalho = hero(secao,nome);
    const [rotuloRegistrar,rotuloGuia,assuntoGuia] = acoesRapidas[secao];
    const acoes = el('<div class="ec-hero-acoes"></div>');
    acoes.append(
      botao(rotuloRegistrar,'adicionar',()=>selecionar('atividades',true,undefined,true)),
      botao(rotuloGuia,assuntoGuia,()=>abrirAba(assuntoGuia==='aquecimentos'?'aquecimentos':'manual',assuntoGuia))
    );
    cabecalho.querySelector('.ec-hero-copy').append(acoes);
    pagina.append(navegacao(secao),cabecalho);
    const opcoes=[['exercicios',secao==='corrida'?'Treinos e exercícios':'Exercícios'],['planilha','Planilha de treino'],['manual','Guia técnico'],['rotina','Minha rotina'],['atividades','Treinos realizados']];
    if(secao==='hyrox')opcoes.splice(1,0,['aquecimentos','Aquecimentos']);
    const botoes=el('<nav class="esp-opcoes" aria-label="Conteúdo da modalidade"></nav>');
    const conteudo=el('<section class="esp-conteudo"></section>');pagina.append(botoes,conteudo);
    function abrirAba(id, assunto) {
      selecionar(id,true,assunto);
      const destino = assunto==='glossario' ? conteudo.querySelector('.ec-glossario input') : botoes.querySelector('[data-aba="'+id+'"]');
      destino?.focus();
    }
    function selecionar(id,salvarEscolha,assunto,registrarAoAbrir=false){
      if(salvarEscolha)filtro.esportesDetalhe={modalidade:secao,aba:id};
      for(const b of botoes.children)b.setAttribute('aria-pressed',String(b.dataset.aba===id));
      conteudo.setAttribute('aria-label',nome+' · '+opcoes.find(([k])=>k===id)[1]);
      conteudo.querySelectorAll('.esp-movimento').forEach(n=>n.espDispose?.());
      conteudo.replaceChildren();
      if(id==='exercicios'||id==='aquecimentos'){
        conteudo.append(EsportesCatalogo.render(secao,()=>abrirAba('planilha'),{
          aquecimento:id==='aquecimentos', abrirGlossario:()=>abrirAba('manual','glossario')
        }));
      }
      else if(id==='planilha')conteudo.append(EsportesPlanilha.render(secao));
      else if(id==='rotina')EsportesRotina.render(conteudo,secao);
      else if(id==='manual')conteudo.append(EsportesGuia.guia(secao,assunto));
      else {
        const painel = EsportesAtividades.painel({modalidade:secao,registrarAoAbrir,preferenciaPeriodo,
          calendario:EsportesCalendario.render, somenteCache:!salvarEscolha&&pagina.dataset.baseRemota==='true'});
        conteudo.append(painel);
        if(registrarAoAbrir){
          const form=painel.querySelector('form');
          form?.scrollIntoView({block:'start'});
          form?.querySelector('input[type=date]')?.focus({preventScroll:true});
        }
      }
    }
    for(const [id,titulo] of opcoes){const b=botao(titulo,id,()=>selecionar(id,true));b.dataset.aba=id;botoes.append(b);}
    const anterior=filtro.esportesDetalhe;
    const abaInicial = abrirHistorico ? 'atividades' : secao==='hyrox' && parametros.get('hyrox')==='aquecimentos'
      ? 'aquecimentos' : 'exercicios';
    selecionar(anterior?.modalidade===secao&&opcoes.some(([id])=>id===anterior.aba)?anterior.aba:abaInicial,false);
  }
  function semanaNoInicio(somenteCache=false){
    return EsportesAtividades.inicio(()=>{irTela('esportes');const semana=document.querySelector('.esp-pagina .eativ-painel');semana?.scrollIntoView({block:'start'});semana?.focus({preventScroll:true})},somenteCache);
  }
  return {render,semanaNoInicio};
})();
