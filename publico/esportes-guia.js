var EsportesGuia = (function () {
  'use strict';
  const titulos = {corrida:'Corrida',mtb:'Mountain Bike',hyrox:'HYROX',musculacao:'Musculação'};
  const temas = {fundamentos:'Fundamentos',origem:'História',equipamentos:'Aparelhos e equipamentos',glossario:'Glossário',dicas:'Dicas de treino',fichas:'Exercícios e fichas'};
  const material = id => EsportesCoachEndurance[id] || EsportesCoachForca[id];
  function elemento(tag, classe, texto) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto != null) n.textContent = texto;
    return n;
  }
  const textoBusca = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const posesEstacoes = {
    'hyrox-skierg':'Atleta de perfil no SkiErg, com o quadril flexionado e as mãos ao lado das coxas no final da puxada.',
    'hyrox-sled-push':'Atleta inclinado à frente, com as mãos nas hastes do trenó e uma perna estendida atrás.',
    'hyrox-sled-pull':'Atleta em pé, com os pés afastados, recolhendo a corda presa ao trenó.',
    'hyrox-burpee-salto-horizontal':'Fase de salto do burpee. O atleta está no ar com os joelhos flexionados e os braços à frente.',
    'hyrox-remo-ergometro':'Remadora de perfil no ergômetro, com as pernas estendidas e o puxador próximo ao tronco.',
    'hyrox-farmers-carry':'Atleta caminhando em pé com um kettlebell em cada mão e os braços junto ao corpo.',
    'hyrox-avanco-saco':'Atleta com um saco de areia nos ombros, um pé à frente e o joelho de trás próximo ao piso.',
    'hyrox-wall-balls':'Atleta de frente para a parede, com os braços estendidos e a bola no ar perto do alvo.'
  };
  function fotografia(foto) {
    const fig = elemento('figure','ec-fig');
    const acao = elemento('button','ec-foto-abrir'); acao.type='button';
    acao.setAttribute('aria-label','Ampliar imagem: '+foto.alt);
    const imagem = elemento('img'); imagem.src=foto.src; imagem.alt=foto.alt; imagem.loading='lazy';
    if (foto.largura && foto.altura) {
      imagem.width = foto.largura;
      imagem.height = foto.altura;
    }
    const ampliar = elemento('span','ec-ampliar'); ampliar.append(esportesIcone('ampliar'));
    acao.append(imagem,ampliar); fig.append(acao);
    if (foto.legenda) fig.append(elemento('figcaption','',foto.legenda));
    acao.onclick=()=>{
      const d=elemento('dialog','ec-zoom'); d.setAttribute('aria-label','Imagem ampliada');
      const fechar=elemento('button','ec-zoom-fechar','Fechar');fechar.type='button';fechar.prepend(esportesIcone('fechar'));
      const grande=elemento('img');grande.src=foto.src;grande.alt=foto.alt;
      d.append(fechar,grande,elemento('p','',foto.legenda || foto.alt));
      document.body.append(d);
      fechar.onclick=()=>d.close();
      d.onclick=e=>{if(e.target===d)d.close()};
      d.addEventListener('close',()=>{d.remove();if(acao.isConnected)acao.focus()},{once:true});
      d.showModal();fechar.focus();
    };
    return fig;
  }
  function verbetes(id) {
    const tecnicos = material(id).glossario.map(termo => ({...termo, modalidade:titulos[id]}));
    if (id !== 'hyrox' && id !== 'corrida') return tecnicos;
    const catalogo = EsportesExercicios.listar(id);
    const grupos = id === 'corrida' ? [
      ['Treino de corrida', catalogo.filter(ex => ex.grupo === EsportesCorrida.grupos.treinos)],
      ['Aquecimento', EsportesExercicios.aquecimentos(id)],
      ['Fortalecimento', catalogo.filter(ex => ex.grupo === EsportesCorrida.grupos.fortalecimento)]
    ] : [
      ['Estação', catalogo],
      ['Aquecimento', EsportesExercicios.aquecimentos(id)],
      ['Exercício de apoio', EsportesExercicios.apoio(id)]
    ];
    const movimentos = grupos.flatMap(([grupo, exercicios]) => exercicios.map(ex => ({
      termo:ex.termo || ex.nome, traducao:ex.nomePt, definicao:ex.definicao || ex.objetivo,
      modalidade:titulos[id], aliases:ex.aliases || [], grupo, id:ex.id, fonte:ex.fonte,
      foto:{src:ex.imagem, alt:ex.imagemAlt || posesEstacoes[ex.id] || ex.nomePt || ex.nome}
    })));
    const nomes = new Set(movimentos.flatMap(v => [v.termo, v.traducao, ...v.aliases]).filter(Boolean).map(textoBusca));
    return [...tecnicos.filter(v => !nomes.has(textoBusca(v.termo))), ...movimentos];
  }

  function linhaGlossario(termo, geral) {
    const linha = elemento('div');
    const dt = elemento('dt');
    const titulo = elemento('span', '', termo.termo);
    if (termo.traducao) titulo.lang = 'en';
    dt.append(titulo);
    if (geral) dt.append(elemento('small', 'ec-modalidade', termo.modalidade));
    if (termo.traducao) dt.append(elemento('span', 'ec-verbete-traducao', termo.traducao));
    const dd = elemento('dd');
    if (termo.id) {
      linha.dataset.movimento = termo.id;
      const descricao = elemento('div');
      descricao.append(elemento('small','ec-verbete-tipo',termo.grupo),
        elemento('p','',termo.definicao));
      if (termo.grupo === 'Exercício de apoio' && termo.fonte) {
        const fonte = elemento('a', 'ec-verbete-fonte', termo.fonte.nome);
        fonte.href = termo.fonte.url;
        fonte.target = '_blank';
        fonte.rel = 'noopener noreferrer';
        descricao.append(fonte);
      }
      dd.append(fotografia(termo.foto), descricao);
    } else dd.textContent = termo.definicao;
    linha.append(dt, dd);
    return linha;
  }

  function glossario(ids) {
    const sec = elemento('section','ec-glossario');
    const campo = elemento('label','ec-busca');
    campo.append(esportesIcone('busca'));
    const input = elemento('input');
    input.type = 'search';
    input.placeholder = 'Buscar termo ou significado';
    input.setAttribute('aria-label', 'Buscar no glossário');
    campo.append(input);
    const cont = elemento('small','ec-contagem');
    cont.setAttribute('role','status');
    const lista = elemento('dl','ec-definicoes');
    const credito = elemento('small', 'ec-verbete-credito', 'Imagens ilustrativas dos movimentos, geradas por IA.');
    sec.append(campo,cont,lista,credito);
    const buscaGrupos = {
      'Estação':'estação estações station stations',
      'Aquecimento':'aquecimento aquecimentos warmup warm up',
      'Treino de corrida':'treino de corrida treinos de corrida',
      'Fortalecimento':'fortalecimento força strength treino de força',
      'Exercício de apoio':'exercício de apoio exercícios de apoio complementares'
    };
    const termos = ids.flatMap(verbetes).sort((a,b) => a.termo.localeCompare(b.termo,'pt-BR')).map(termo => {
      const nomes = [termo.termo, termo.traducao, ...(termo.aliases || [])].filter(Boolean).map(textoBusca);
      const indice = textoBusca([...nomes, termo.definicao, termo.modalidade, buscaGrupos[termo.grupo]].join(' '));
      return {termo, nomes, indice};
    });
    function filtrar() {
      const busca = textoBusca(input.value || '');
      const palavras = busca.split(' ');
      const encontrados = termos.filter(v => palavras.every(p => v.indice.includes(p)));
      if (busca) {
        // Um nome em português ou inglês vem antes de um termo que apenas cita o movimento.
        encontrados.sort((a,b) => Number(b.nomes.includes(busca)) - Number(a.nomes.includes(busca)));
      }
      credito.hidden = !encontrados.some(v => v.termo.foto);
      cont.textContent = encontrados.length === 1 ? '1 termo' : encontrados.length + ' termos';
      if (encontrados.length) lista.replaceChildren(...encontrados.map(v => linhaGlossario(v.termo, ids.length > 1)));
      else {
        const linha = elemento('div');
        linha.append(elemento('dt','','Nenhum termo encontrado'),
          elemento('dd','','Tente uma palavra mais curta ou procure pela modalidade.'));
        lista.replaceChildren(linha);
      }
    }
    input.oninput = filtrar;
    filtrar();
    return sec;
  }

  function praticas(itens, campos) {
    const grade=elemento('div','ec-praticas');
    for(const item of itens){
      const card=elemento('article','ec-pratica');
      if(campos.tipo)card.append(elemento('small','ec-tipo',item[campos.tipo]));
      card.append(elemento('h4','',item[campos.titulo]),elemento('p','',item[campos.texto]));
      const observar=elemento('div','ec-aplicar');
      observar.append(elemento('strong','',campos.rotulo),elemento('p','',item[campos.aplicar]));card.append(observar);grade.append(card);
    }
    return grade;
  }
  function dicasGarmin(id) {
    const dicas = {
      hyrox: [
        ['Preparar os blocos', 'Em START → Adicionar → Multiesporte, crie um perfil chamado HYROX. Inclua corrida e cardio na ordem do seu treino. Para simular uma prova, comece pela corrida.','89CDBACD-34A6-40E4-BE62-50BE269E9A64'],
        ['Trocar de estação', 'Desative as transições se quiser trocar de modalidade com um toque em LAP. Para alternar várias vezes, confira a opção de repetição no perfil e ensaie dois ciclos antes da aula. No fim, pressione STOP e salve.','E03FFCFD-15AD-401E-A15D-715629C6DBF0']
      ],
      corrida: [
        ['Preparar o ritmo de prova', 'Envie um plano PacePro do Garmin Connect ao relógio. Abra a corrida ao ar livre, segure MENU e entre em Treino → Planos do PacePro. Confira as parciais e a altimetria, aceite o plano e pressione START para começar a gravar.','47D0D0FB-F4E5-4217-B223-861518049BBA'],
        ['Ler o ritmo durante a corrida', 'Na tela PacePro, compare o ritmo da parcial com a meta daquele trecho. Use o saldo de tempo para saber quanto está adiantado ou atrasado no total. Para seguir livre, segure MENU e encerre apenas o PacePro. A corrida continua gravando.','47D0D0FB-F4E5-4217-B223-861518049BBA']
      ],
      mtb: [
        ['Ver a bateria da e-bike no pulso', 'Com a Turbo Levo SL ligada e próxima, procure a bicicleta em Sensores e acessórios no relógio. Se ela for reconhecida como eBike, adicione a bateria à tela do pedal. A autonomia só aparece quando a bicicleta transmite esse dado.','1E3CECCF-0343-431C-95F0-5716E0341C75'],
        ['Refazer a trilha de volta', 'Durante um pedal gravado com GPS, pare em um ponto seguro e pressione STOP. Em De volta ao início, escolha TracBack. O mapa mostra o caminho já percorrido para você voltar pelos mesmos trechos.','CF774818-0C30-4992-962C-DDA9EA00E8C6']
      ],
      musculacao: [
        ['Separar as séries', 'Abra Força em START e inicie o treino. Faça um movimento por série. A contagem automática aparece a partir da quarta repetição. Ao terminar, toque em LAP para conferir o total.','573EC4B6-D45B-46E7-BE37-FB542CBB4FC1'],
        ['Registrar carga e descanso', 'No intervalo, ajuste a contagem com UP ou DOWN e informe a carga usada. Pressione LAP ao começar a próxima série. Depois da última, encerre e salve para consultar as séries no histórico.','573EC4B6-D45B-46E7-BE37-FB542CBB4FC1']
      ]
    };
    const sec=elemento('section');
    sec.append(elemento('h4','','Garmin epix Pro (Gen 2) · 51 mm'));
    if(id==='hyrox')sec.append(fotografia({src:'./assets/esportes/garmin-hyrox-multiesporte.jpg',
      alt:'Cartaz de HYROX com configuração multiesporte e troca entre cardio e corrida pelo botão LAP.',legenda:'Cardio e corrida no mesmo treino. Toque no cartaz para ampliar.',largura:2752,altura:1536}));
    for(const [titulo,orientacao,fonte] of dicas[id]){
      const detalhe=elemento('details','ec-fontes');
      const link=elemento('a','','Consultar o manual Garmin');
      link.href='https://www8.garmin.com/manuals/webhelp/GUID-E5C62F3F-DCE3-4197-8CA5-E419B2A55D12/PT-BR/GUID-'+fonte+'.html';
      link.target='_blank';link.rel='noopener noreferrer';
      detalhe.append(elemento('summary','',titulo),elemento('p','',orientacao),link);sec.append(detalhe);
    }
    return sec;
  }
  function guia(id, assuntoInicial='fundamentos') {
    const raiz=elemento('section','ec-guia'),dados=material(id),fotos=EsportesImagens[id];
    const extras = EsportesGuiasPraticos.temas(id);
    const assuntosDaModalidade = {...temas, ...extras};
    if (id === 'corrida') assuntosDaModalidade.equipamentos = 'Tênis e equipamentos';
    raiz.setAttribute('aria-label','Guia técnico de '+titulos[id]);
    const assuntos=elemento('nav','ec-assuntos');assuntos.setAttribute('aria-label','Assuntos do guia técnico');
    const painel=elemento('div','ec-materia');
    const fontes=elemento('details','ec-fontes');fontes.append(elemento('summary','','Fontes e leituras'));
    const ul=elemento('ul');for(const fonte of dados.fontes){
      const li=elemento('li'),a=elemento('a','',fonte.nome);a.href=fonte.url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);ul.append(li);
    }
    fontes.append(ul);raiz.append(assuntos,painel,fontes);
    function escolher(chave) {
      for(const b of assuntos.children)b.setAttribute('aria-pressed',String(b.dataset.assunto===chave));
      painel.querySelectorAll('.esp-movimento').forEach(n=>n.espDispose?.());
      painel.replaceChildren();painel.append(elemento('h3','ec-titulo-materia',assuntosDaModalidade[chave]));
      if (Object.hasOwn(extras, chave)) painel.append(EsportesGuiasPraticos.render(id, chave));
      else if(chave==='fundamentos'){
        const conjunto=elemento('div','ec-destaque-tecnico');conjunto.append(fotografia(fotos.tecnica));
        const fichas=praticas(dados.fundamentos,{titulo:'titulo',texto:'texto',aplicar:'aplicar',rotulo:'Na prática'});
        const primeiro=fichas.firstElementChild;if(primeiro)conjunto.append(primeiro);
        painel.append(conjunto,fichas);
      } else if(chave==='origem'){
        const linha=elemento('ol','ec-tempo');
        for(const fato of dados.origem){const li=elemento('li');li.append(elemento('strong','',fato.marco),elemento('p','',fato.texto));linha.append(li);}
        painel.append(linha);
      } else if(chave==='equipamentos'){
        if(fotos.equipamento)painel.append(fotografia(fotos.equipamento));
        painel.append(praticas(dados.equipamentos,{tipo:'tipo',titulo:'nome',texto:'uso',aplicar:'ajuste',rotulo:'Como ajustar ou conferir'}));
      } else if(chave==='glossario')painel.append(glossario([id]));
      else if(chave==='dicas'){
        painel.append(dicasGarmin(id));
        painel.append(praticas(dados.dicas,{titulo:'situacao',texto:'acao',aplicar:'sinal',rotulo:'O que observar'}));
        if(fotos.galeria?.length){const g=elemento('div','ec-fotos');for(const foto of fotos.galeria)g.append(fotografia(foto));painel.append(g);}
      } else painel.append(esportesManual(id));
    }
    for(const [chave,titulo] of Object.entries(assuntosDaModalidade)){
      const b=elemento('button','ec-pill',titulo);b.type='button';b.dataset.assunto=chave;b.prepend(esportesIcone(({bicicleta:'mtb',objetivos:'atividades'})[chave] || chave));b.onclick=()=>escolher(chave);assuntos.append(b);
    }
    escolher(Object.hasOwn(assuntosDaModalidade, assuntoInicial) ? assuntoInicial : 'fundamentos');return raiz;
  }
  return {guia,glossario,titulos,fotografia};
})();
