const phases = [
  {
    name: 'Clareza', days: 'Dias 1 a 30', title: 'Escolha uma situação que merece mudar.',
    objective: 'Entender como o trabalho acontece hoje e combinar uma prioridade de desenvolvimento com a pessoa.',
    questions: ['Qual entrega recente exigiu que você voltasse e fizesse parte do trabalho de novo?', 'Em que ponto faltou informação, decisão ou apoio?', 'O que você quer conseguir fazer com mais autonomia até a próxima conversa?'],
    practice: 'Acompanhem uma passagem de serviço, por exemplo, do comercial para a produção. Peçam às duas pontas que descrevam o que precisam receber. Escolham uma informação a conferir e combinem quem fará isso.',
    evidence: 'Anotem um exemplo de como a entrega acontece hoje, a mudança escolhida, o apoio do líder e a data para rever o combinado.',
    terms: ['Escuta ativa', 'Competência', 'Plano de Desenvolvimento Individual (PDI)'], action: 'Abrir fichas de pessoas', target: 'people'
  },
  {
    name: 'Prática', days: 'Dias 31 a 60', title: 'Experimente o combinado em uma entrega real.',
    objective: 'Exercitar a competência escolhida, observar o resultado e ajustar o que travou a execução.',
    questions: ['Em qual entrega você conseguiu experimentar o que combinamos?', 'O que aconteceu quando você tentou? Mostre um registro ou conte a situação.', 'O que precisa mudar no próximo teste e que apoio depende de mim?'],
    practice: 'Em uma ordem de serviço, testem uma conferência antes de liberar a produção. Se a revisão encontrar uma medida faltando, registrem quem resolveu a falta e em qual etapa.',
    evidence: 'Guardem a versão da ordem usada no teste e registrem se a equipe pôde avançar. Se ainda houve retrabalho, descrevam onde ele aconteceu.',
    terms: ['Missão', 'Critério de conclusão', 'Evidência'], action: 'Abrir missões', target: 'tasks'
  },
  {
    name: 'Evolução', days: 'Dias 61 a 90', title: 'Verifique se a melhoria se sustenta.',
    objective: 'Comparar a entrega com o ponto de partida, reconhecer o que se consolidou e escolher o próximo compromisso.',
    questions: ['O que você já consegue fazer com menos intervenção minha?', 'Em quais entregas essa mudança se repetiu? Em qual ainda falhou?', 'Que prática vale ensinar à equipe e qual será seu próximo desafio?'],
    practice: 'Escolham duas entregas parecidas. A pessoa conduz a conferência e explica o critério a um colega. Na revisão, comparem as duas situações com o exemplo que abriram no primeiro mês.',
    evidence: 'Registrem o que a pessoa decidiu por conta própria, a qualidade das entregas e qual apoio ainda fez diferença. Combinem a próxima revisão.',
    terms: ['Autonomia combinada', 'Feedback', 'Validação e XP'], action: 'Rever plano individual', target: 'people'
  }
];

const terms = [
  {name:'Autonomia combinada', group:'Pessoas e conversas', definition:'Acordo sobre quais decisões uma pessoa pode tomar, quando deve consultar alguém e quando precisa comunicar o que decidiu.', example:'Na obra, quem acompanha o serviço resolve a sequência da equipe e consulta a engenharia antes de alterar uma especificação.', question:'O que você pode decidir sozinho na próxima entrega e em que situação vai me chamar?'},
  {name:'Competência', group:'Desenvolvimento', definition:'Capacidade demonstrada ao aplicar conhecimento, habilidade e atitude em uma situação de trabalho.', example:'Conferir medidas antes de liberar uma arte é um comportamento que ajuda a observar atenção aos detalhes.', question:'Em qual entrega conseguimos observar essa competência em ação?'},
  {name:'Conversa individual (1:1)', group:'Pessoas e conversas', definition:'Encontro entre líder e pessoa da equipe para ouvir sua experiência, discutir desenvolvimento e combinar apoio.', example:'Reservem parte da conversa para a pessoa escolher um assunto e terminem com um próximo passo de cada lado.', question:'O que vale conversar hoje que costuma ficar de fora das reuniões de operação?'},
  {name:'Critério de conclusão', group:'Operação e missões', definition:'Condição observável que as pessoas combinam antes de executar uma missão para saber quando a entrega está pronta.', example:'O desenho chega à instalação com a revisão aprovada, as medidas conferidas e o responsável identificado.', question:'O que você e quem recebe a entrega precisam conseguir verificar?'},
  {name:'Delegação', group:'Pessoas e conversas', definition:'Transferência de uma responsabilidade com resultado esperado, espaço para decidir, recursos e um momento de acompanhamento.', example:'Uma pessoa assume a conferência de uma entrega e combina com a liderança o que fazer se o material chegar diferente do pedido.', question:'Você tem as informações e a autoridade necessárias para assumir esta entrega?'},
  {name:'Diário de bordo', group:'Desenvolvimento', definition:'Registro curto da situação vivida, da decisão tomada e do resultado que vale levar à próxima conversa.', example:'Ao final do turno, anote onde a instalação travou, o que a equipe tentou e o que será conferido amanhã.', question:'Qual situação de hoje merece ser lembrada na revisão?'},
  {name:'Escuta ativa', group:'Pessoas e conversas', definition:'Ouvir o relato, esclarecer dúvidas e devolver o que se entendeu antes de sugerir uma ação.', example:'Ao ouvir “faltou material”, peça à pessoa que descreva quando percebeu a falta e confirme com ela sua leitura da situação.', question:'Entendi corretamente o ponto em que você precisou de ajuda?'},
  {name:'Evidência', group:'Operação e missões', definition:'Registro que permite a outra pessoa verificar o que foi feito e o que aconteceu depois.', example:'Uma foto acompanhada da ordem de serviço e de uma nota sobre a correção ajuda a conferir uma etapa da instalação.', question:'O que outra pessoa conseguiria confirmar olhando esse registro?'},
  {name:'Feedback', group:'Pessoas e conversas', definition:'Conversa sobre um comportamento específico, seu efeito no trabalho e o ajuste ou a prática a repetir.', example:'Na revisão do orçamento, a especificação anexada permitiu que compras cotasse o material certo. Pergunte o que ajudou a pessoa a lembrar desse passo.', question:'Como você percebeu o efeito dessa decisão? O que vale repetir?'},
  {name:'Missão', group:'Operação e missões', definition:'Compromisso de aplicar uma ação do plano individual em uma situação real, com responsável, prazo e critério de conclusão.', example:'Testar a conferência das medidas em uma ordem e levar o resultado ao próximo encontro.', question:'Qual entrega vai permitir que você pratique o que combinamos?'},
  {name:'Ordem de serviço (O.S.)', group:'Operação e missões', definition:'Registro que orienta a execução de um serviço e reúne as informações de que as próximas etapas precisam.', example:'Antes do corte de uma peça, a equipe pode conferir medidas, material e a versão da arte na O.S.', question:'Se outra equipe recebesse esta ordem agora, conseguiria começar o trabalho?'},
  {name:'Planejamento e Controle da Produção (PCP)', group:'Operação e missões', definition:'Função que organiza a sequência da produção e acompanha capacidade, materiais, prazos e desvios.', example:'Se uma peça precisar voltar para correção, o PCP pode avaliar o impacto nos próximos serviços e atualizar a sequência.', question:'Quem precisa saber dessa mudança para ajustar a programação?'},
  {name:'Plano de Desenvolvimento Individual (PDI)', group:'Desenvolvimento', definition:'Acordo entre a pessoa e a liderança sobre uma competência a praticar, a ação, o apoio oferecido e como rever o progresso.', example:'Para desenvolver delegação, o líder pode combinar a passagem de uma conferência a um colega e revisar com ele a primeira execução.', question:'Que mudança concreta vamos procurar na próxima revisão?'},
  {name:'Revisão do ciclo', group:'Desenvolvimento', definition:'Conversa para comparar ponto de partida e situação atual, reconhecer avanços observados e escolher o que vem depois.', example:'Voltem à primeira entrega registrada e comparem com uma recente. Anotem onde a pessoa já decide com autonomia e onde ainda pede apoio.', question:'Qual avanço conseguimos demonstrar e qual merece mais um ciclo de prática?'},
  {name:'Validação e XP', group:'Operação e missões', definition:'Na Virada, o mentor ou a direção confere o critério, a evidência e o resultado. Cada missão validada vale 10 pontos de experiência (XP).', example:'Ao reabrir a missão, os 10 XP são estornados. Uma nova validação devolve os mesmos 10 pontos ao histórico.', question:'Qual evidência permite confirmar que a missão cumpriu o combinado?'}
];

function element(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
}

function button(text, className, click) {
  const item = element('button', className, text);
  item.type = 'button';
  item.addEventListener('click', click);
  return item;
}

function normalize(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchesTerm(item, query) {
  const indexed = normalize([item.name, item.group, item.definition, item.example].join(' '));
  const q = normalize(query);
  if (q === 'os' || q === 'o s') return item.name.includes('O.S.');
  return q.split(/\s+/).every(word => indexed.includes(word));
}

export function mountJourney(root, {art = {}, onPeople, onTasks, initialSection = 'jornada'} = {}) {
  let phase = Math.max(0, ['clareza','pratica','evolucao'].indexOf(normalize(initialSection)));
  let query = '';
  let group = '';
  let expanded = new Set();
  const view = element('section', 'jl');
  root.replaceChildren(view);
  const hero = element('header', 'jl-hero');
  if (art.conferencia) {
    const image = element('img', 'jl-photo');
    image.alt = '';
    image.src = art.conferencia;
    hero.append(image);
  }
  const headline = element('div', 'jl-headline');
  headline.append(element('span','jl-kicker','A Virada · 90 dias'),element('h2','','Jornada do Líder'),
    element('p','','Prepare as conversas de desenvolvimento e acompanhe o que muda no trabalho de cada pessoa.'));
  hero.append(headline);

  const nav = element('nav', 'jl-nav');
  nav.setAttribute('aria-label', 'Conteúdo da Jornada do Líder');
  const body = element('div', 'jl-body');
  const navButtons = new Map();
  for (const [key, label] of [['jornada','Etapas do ciclo'],['glossario','Glossário']]) {
    const control = button(label,'',()=>openSection(key));
    navButtons.set(key,control);
    nav.append(control);
  }
  view.append(hero,nav,body);

  function openSection(key) {
    for (const [id, control] of navButtons) control.setAttribute('aria-pressed',String(id===key));
    if (key === 'glossario') drawGlossary();
    else drawJourney();
  }

  function goToTerm(name) {
    query = name;
    group = '';
    expanded = new Set([name]);
    openSection('glossario');
    body.querySelector('details summary')?.focus();
  }

  function drawJourney() {
    const selector=element('div','jl-phases');
    selector.setAttribute('role','group');
    selector.setAttribute('aria-label','Etapa do ciclo');
    const detail = element('article','jl-phase-detail');
    const phaseButtons = phases.map((item,index)=>{
      const pick=button('','jl-phase',()=>{
        phase=index;
        displayPhase();
      });
      pick.append(element('span','jl-period',item.days),element('strong','',item.name));
      selector.append(pick);
      return pick;
    });
    function displayPhase(){
      const item = phases[phase];
      phaseButtons.forEach((control,index)=>control.setAttribute('aria-pressed',String(index===phase)));
      const intro=element('header','jl-phase-head');
      intro.append(element('h3','',item.title),element('p','',item.objective));
      const grid=element('div','jl-grid');
      const conversation=element('section','jl-conversation');
      const questions=element('ol','jl-questions');
      for(const question of item.questions) questions.append(element('li','',question));
      conversation.append(element('h4','','Roteiro da conversa'),questions);
      const exercise=element('section','jl-practice');
      exercise.append(element('h4','','Prática sugerida'),element('p','',item.practice),
        element('h4','','Evidência para a revisão'),element('p','',item.evidence));
      grid.append(conversation,exercise);
      const footer=element('footer','jl-phase-footer');
      const tags=element('div','jl-related');
      tags.append(element('span','','No glossário'));
      for(const term of item.terms) tags.append(button(term,'jl-chip',()=>goToTerm(term)));
      footer.append(tags);
      const action = item.target==='people' ? onPeople : onTasks;
      if (typeof action === 'function') footer.append(button(item.action,'jl-action',()=>action()));
      detail.replaceChildren(intro,grid,footer);
    }
    body.replaceChildren(selector,detail);
    displayPhase();
  }

  function drawGlossary() {
    const block=element('section','jl-glossary');
    const title=element('h3','','Glossário da liderança');
    const filters=element('div','jl-filters');
    const label=element('label','','Buscar termo');
    const search=element('input');
    search.type='search';search.placeholder='Ex.: feedback, PDI ou O.S.';search.value=query;
    label.append(search);
    const groupLabel=element('label','','Tema');
    const select=element('select');
    for(const category of ['', 'Pessoas e conversas','Desenvolvimento','Operação e missões']){
      const opt=element('option','', category || 'Todos os temas');
      opt.value=category;
      select.append(opt);
    }
    select.value=group;
    groupLabel.append(select);
    filters.append(label,groupLabel);
    const count=element('p','jl-count');
    count.setAttribute('role','status');
    const list=element('div','jl-terms');
    block.append(title,filters,count,list);
    body.replaceChildren(block);
    function renderTerms(){
      const filtered=terms.filter(item=>(!group||group===item.group)&&matchesTerm(item,query));
      count.textContent=filtered.length===1?'1 termo encontrado':filtered.length+' termos encontrados';
      list.replaceChildren();
      if(!filtered.length){
        const reset=button('Limpar busca e tema','jl-chip',()=>{
          query='';group='';search.value='';select.value='';renderTerms();search.focus();
        });
        list.append(reset);
      }
      for(const item of filtered){
        const line=element('details','jl-term');
        line.open=expanded.has(item.name);
        const summary=element('summary');
        summary.append(element('span','jl-term-name',item.name),element('span','jl-term-group',item.group));
        const definition=element('p','jl-definition',item.definition);
        const dl=element('dl','jl-example');
        dl.append(element('dt','','Exemplo de aplicação'),element('dd','',item.example),
          element('dt','','Pergunta para a conversa'),element('dd','',item.question));
        line.append(summary,definition,dl);
        line.addEventListener('toggle',()=>{
          if (!line.isConnected) return;
          if(line.open)expanded.add(item.name);
          else expanded.delete(item.name);
        });
        list.append(line);
      }
    }
    search.addEventListener('input',()=>{query=search.value;renderTerms();});
    select.addEventListener('change',()=>{group=select.value;renderTerms();});
    renderTerms();
  }
  openSection(initialSection === 'glossario' ? 'glossario' : 'jornada');
  return ()=>view.remove();
}
