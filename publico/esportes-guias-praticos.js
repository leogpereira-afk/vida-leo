/* Guias de consulta. Só os componentes editados pelo usuário entram no estado privado. */
var EsportesGuiasPraticos = (() => {
  'use strict';

  const fontes = {
    modelo: ['Ficha e fotos oficiais do modelo 2021', 'https://www.specialized.com/br/pt/bicicleta-turbo-levo-sl-comp-carbon/p/175134?color=293233-175134'],
    manual: ['Manual da Turbo Levo SL, com versão em português (PDF)', 'https://media.specialized.com/support/collateral/0000141761.pdf#page=98'],
    limpeza: ['Specialized · Limpeza e cuidados das bicicletas Turbo', 'https://support.specialized.com/kb/sp_en-us/content/ECV3-4451'],
    bateria: ['Specialized · Baterias do sistema SL', 'https://support.specialized.com/kb/sp_pt-br/content/ECV3-5126/SL-Batteries'],
    forca: ['ACSM · Treinamento de força em adultos (2026)', 'https://acsm.org/science-spotlight-acsm-releases-new-position-stand-on-resistance-training/'],
    rir: ['Zourdos e colaboradores · Escala de esforço e repetições em reserva', 'https://doi.org/10.1519/JSC.0000000000001049'],
    peso: ['CDC · Atividade física e controle de peso', 'https://www.cdc.gov/healthy-weight-growth/physical-activity/index.html']
  };
  const componentes = {
    quadro: ['Quadro', 'Carbono FACT 11m, rodas de 29″ e suspensão traseira de 150 mm'],
    motor: ['Motor', 'Specialized SL 1.1'],
    bateria: ['Bateria', 'Specialized SL1-320 integrada, 320 Wh'],
    painel: ['Painel e comando', 'Turbo Connect Unit (TCU) e controle no guidão'],
    garfo: ['Garfo', 'FOX FLOAT 34 Rhythm, 150 mm'],
    amortecedor: ['Amortecedor traseiro', 'FOX FLOAT DPS Performance, três posições'],
    freios: ['Freios', 'SRAM Guide RE, discos hidráulicos'],
    transmissao: ['Transmissão', 'SRAM NX Eagle de 12 velocidades, cassete 11–50 dentes'],
    pneus: ['Pneus', 'Butcher na frente e Eliminator atrás, ambos 29 × 2,3″'],
    acessorios: ['Acessórios instalados', '']
  };

  const preparacao = [
    ['Bateria e assistência', 'Confira no painel a carga disponível. Considere a subida, o modo de assistência e o trecho de volta ao planejar o pedal.'],
    ['Pneus e rodas', 'Observe cortes, travamento dos eixos e calibragem a frio. Use os limites do pneu e do aro instalados.'],
    ['Freios', 'Acione cada manete, empurre a bike e confirme que cada freio segura a roda.'],
    ['Suspensão', 'Comprima garfo e amortecedor. Confira resposta, vazamentos e posição das alavancas para a trilha.'],
    ['Capacete e proteção', 'Ajuste a cinta do capacete e confira o solado do calçado. Escolha luvas, óculos e proteções conforme o percurso.'],
    ['Água e reparo', 'Leve água, bomba que sirva na válvula, câmara compatível ou reparo de tubeless e ferramenta adequada às peças da bicicleta.']
  ];

  const objetivos = {
    hipertrofia: {
      nome:'Ganho de massa muscular', resumo:'Acumule séries de boa qualidade para os grupos musculares que deseja desenvolver. Compare repetições e carga mantendo a amplitude e o controle.',
      exemplo:'Supino com halteres · 3 séries de 8–12 repetições, com cerca de 2 minutos de intervalo. Escolha uma carga que permita executar a faixa combinada.',
      progressao:'Quando alcançar o topo da faixa em todas as séries com a reserva combinada, experimente o menor aumento de carga disponível.'
    },
    forca: {
      nome:'Força', resumo:'Pratique o mesmo exercício em condições comparáveis e acompanhe a carga que consegue mover com técnica consistente.',
      exemplo:'Agachamento com barra · 3 séries de 4–6 repetições e 2–4 minutos entre séries. Combine a carga e as travas de segurança com o professor.',
      progressao:'Se as séries mantiverem profundidade, controle e esforço previstos, aumente a carga em um pequeno passo na próxima sessão.'
    },
    resistencia: {
      nome:'Resistência muscular', resumo:'Acompanhe a capacidade de repetir o movimento ao longo da série. Uma contagem maior só é comparável quando a amplitude e o ritmo se conservam.',
      exemplo:'Remada baixa · 2 séries de 12–18 repetições com uma carga que permita manter o tronco estável. Experimente intervalos de 60–90 segundos e ajuste conforme a recuperação.',
      progressao:'Comece acrescentando uma repetição por série. Só altere a carga ou o intervalo depois de conseguir repetir o desempenho.'
    },
    emagrecimento: {
      nome:'Apoio ao emagrecimento', resumo:'O treino de força ajuda a preservar a massa muscular enquanto você cuida do peso. O resultado também depende da alimentação, da atividade ao longo do dia e da continuidade.',
      exemplo:'Um treino de corpo inteiro pode reunir agachamento goblet, remada e supino. Experimente 2 séries de 8–12 por exercício, com 1–2 minutos entre séries, ajustando a carga à técnica.',
      progressao:'Acompanhe a frequência semanal e a evolução de cargas e repetições. Combine a musculação com a atividade aeróbica que consegue manter.'
    }
  };
  const esforcos = {
    leve:['Leve', 'Uma série leve deixa várias repetições disponíveis. Ao parar após 10 repetições em uma máquina, por exemplo, você estima que faria pelo menos mais 5 com a mesma amplitude. Útil ao ensaiar um exercício.'],
    moderado:['Moderado', 'Você ainda controla bem a trajetória. Se termina a remada e estima que faria mais 3 repetições de qualidade, registre RIR 3, aproximadamente RPE 7/10 nessa série.'],
    alto:['Alto', 'As últimas repetições exigem concentração e podem ficar mais lentas. Se faria apenas mais uma com a mesma técnica, registre RIR 1, aproximadamente RPE 9/10 nessa série.']
  };

  const extrasForca = {
    'supino-barra':['Peitoral maior, tríceps e porção anterior do deltoide.', 'Deitado no banco, o praticante traz a barra à frente do peito com os pés apoiados.'],
    'agachamento-barra':['Quadríceps e glúteos estendem joelhos e quadris. O tronco estabiliza a barra.', 'O praticante está agachado no rack, com a barra apoiada nas costas e os dois pés inteiros no piso.'],
    'leg-press':['Quadríceps e glúteos. A participação varia com a amplitude e a posição dos pés.', 'No leg press inclinado, o praticante tem os joelhos flexionados e os pés apoiados na plataforma.'],
    'cadeira-extensora':['Quadríceps, na parte anterior da coxa.', 'O praticante sentado estende os joelhos empurrando o rolete da máquina com as canelas.'],
    'supino-maquina':['Peitoral maior, tríceps e porção anterior do deltoide.', 'Sentado com as costas apoiadas, o praticante empurra as duas manoplas à frente do peito.'],
    'puxada-alta':['Latíssimo do dorso e flexores do cotovelo, com participação dos músculos das escápulas.', 'O praticante sentado puxa a barra superior em direção à parte alta do peito com os cotovelos apontados para baixo.'],
    'remada-baixa':['Latíssimo do dorso, romboides, trapézio médio e flexores do cotovelo.', 'O praticante mantém o tronco firme e aproxima do abdome o pegador ligado à polia baixa.']
  };
  function completarForca(ex) {
    const chave = ex.id.replace(/^musculacao-/, '');
    const extra = extrasForca[chave];
    if (!extra) return ex;
    return {...ex, musculos:extra[0], imagemAlt:extra[1], imagem:'assets/esportes/forca-aparelhos/' + chave + '.jpg',
      fonte:{nome:'Free Exercise DB · Fotografia de execução',url:'https://github.com/yuhonas/free-exercise-db'}};
  }

  function criar(tag, texto, classe) {
    const n = document.createElement(tag);
    if (texto) n.textContent = texto;
    if (classe) n.className = classe;
    return n;
  }
  function link(chave) {
    const [nome, url] = fontes[chave];
    const a = criar('a', nome); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function leituras(...chaves) {
    const links = criar('div', '', 'egp-links');
    links.append(...chaves.map(link)); return links;
  }
  function detalhes(titulo) {
    const item = criar('details', '', 'egp-detalhes');
    item.append(criar('summary', titulo));
    return item;
  }
  function opcoes(lista, rotulo, padrao) {
    const label = criar('label', '', 'egp-campo');
    const select = criar('select');
    for (const [id, nome] of lista) {
      const opcao = criar('option', nome); opcao.value = id; opcao.selected = id === padrao;
      select.append(opcao);
    }
    label.append(criar('span', rotulo), select);
    return {label, select};
  }
  function validarBicicleta(dados) {
    if (dados === undefined) return;
    if (!dados || typeof dados !== 'object' || Array.isArray(dados) ||
        Object.entries(dados).some(([k,v]) => !Object.hasOwn(componentes,k) || typeof v !== 'string' || v.length > 180)) {
      throw new Error('Ficha inválida em esportes.bicicleta.');
    }
  }
  function gravarBicicleta(novos, abertura) {
    validarBicicleta(novos);
    const antes = E.esportes, atual = antes?.bicicleta || {};
    const mesclados = {...atual};
    for (const k of Object.keys(componentes)) {
      if (novos[k] === abertura[k]) continue;
      if (atual[k] !== abertura[k] && atual[k] !== novos[k]) throw new Error('Este componente foi atualizado em outro acesso. Feche e abra a ficha para conferir.');
      if (novos[k]) mesclados[k] = novos[k];
      else delete mesclados[k];
    }
    const estado = Object.getOwnPropertyDescriptor(E, 'esportes'), marca = Object.getOwnPropertyDescriptor(E, '_mt');
    E.esportes = {...antes, bicicleta:mesclados};
    try { salvar(); }
    catch (erro) {
      if (estado) Object.defineProperty(E,'esportes',estado); else delete E.esportes;
      if (marca) Object.defineProperty(E,'_mt',marca); else delete E._mt;
      throw erro;
    }
  }
  function tabelaComponentes() {
    const dl = criar('dl', '', 'egp-especificacoes'), atuais = E.esportes?.bicicleta || {};
    for (const [chave, [nome, padrao]] of Object.entries(componentes)) {
      const linha = criar('div'), termo = criar('dt', nome), valor = criar('dd', atuais[chave] || padrao || 'Nenhum informado');
      if (atuais[chave]) {
        valor.append(criar('small', padrao ? 'Original de fábrica · ' + padrao : 'Adicionado à bicicleta', 'egp-origem'));
      }
      linha.append(termo,valor); dl.append(linha);
    }
    return dl;
  }
  function editarBicicleta(atualizar) {
    const abertura = {...E.esportes?.bicicleta};
    abrirModal('Editar componentes','Turbo Levo SL Comp Carbon · 2021', (corpo,fechar) => {
      const form = criar('form', '', 'egp-form'), grade = criar('div','','egp-grade-campos');
      form.append(criar('p','Preencha apenas as peças que trocou. Apague uma alteração para voltar à referência de fábrica.'), grade);
      for (const [chave, [nome,padrao]] of Object.entries(componentes)) {
        const label = criar('label','','egp-campo'), input = criar('input');
        input.name = chave; input.maxLength = 180; input.value = abertura[chave] || ''; input.placeholder = padrao || 'Ex.: luz dianteira';
        label.append(criar('span',nome), input); grade.append(label);
      }
      const aviso = criar('p','','egp-erro'); aviso.setAttribute('role','alert');
      const acoes = criar('div','','egp-acoes'), cancelar = criar('button','Cancelar','btn ghost'), salvarBtn = criar('button','Salvar componentes','btn');
      cancelar.type = 'button'; cancelar.onclick = fechar; salvarBtn.type = 'submit';
      acoes.append(cancelar,salvarBtn); form.append(aviso,acoes); corpo.append(form);
      form.onsubmit = evento => {
        evento.preventDefault();
        const dados = {};
        for (const campo of grade.querySelectorAll('input')) {
          const novo = campo.value.trim();
          if (novo && novo !== componentes[campo.name][1]) dados[campo.name] = novo;
        }
        try { gravarBicicleta(dados, abertura); fechar(); atualizar(); }
        catch (erro) { aviso.textContent = erro.message; }
      };
    },null,{recarregar:false});
  }
  function listaPrePedal() {
    const bloco = criar('section','','egp-checklist'), cab = criar('div','','egp-linha-titulo'), status = criar('span','','egp-andamento');
    status.setAttribute('role','status');
    cab.append(criar('h4','Antes do pedal'),status);
    const grupo = criar('fieldset'); grupo.append(criar('legend','Conferência desta saída'));
    const checks = preparacao.map(([titulo,descricao]) => {
      const linha = criar('label'), input = criar('input'); input.type='checkbox'; input.setAttribute('aria-label',titulo);
      const textos = criar('span'); textos.append(criar('strong',titulo),criar('span',descricao));
      linha.append(input,textos); grupo.append(linha);
      return input;
    });
    function contar() { status.textContent = checks.filter(c=>c.checked).length + ' de ' + checks.length + ' conferidos'; }
    checks.forEach(c=>{ c.onchange = contar; }); contar();
    const limpar = criar('button','Recomeçar conferência','btn mini ghost'); limpar.type='button'; limpar.onclick=()=>{checks.forEach(c=>{c.checked=false;});contar();};
    bloco.append(cab,grupo,limpar);
    return bloco;
  }
  function bicicleta() {
    const bloco = criar('div','','egp-guia');
    const cab = criar('section','','egp-modelo');
    cab.append(criar('small','Modelo de referência · 2021','ec-tipo'),criar('h4','Specialized Turbo Levo SL Comp Carbon'),
      criar('p','E-MTB de trilha equipada de fábrica com motor SL 1.1, bateria integrada de 320 Wh e suspensão de 150 mm. Veja as peças instaladas em Componentes da minha bicicleta.'),leituras('modelo','manual'));
    const ficha = detalhes('Componentes da minha bicicleta');
    const corpo = criar('div','','egp-config'), editar = criar('button','Editar componentes','btn mini ghost');
    const status = criar('span','','egp-andamento'); status.setAttribute('role','status');
    editar.type = 'button';
    editar.onclick = () => editarBicicleta(() => {corpo.replaceChildren(tabelaComponentes()); status.textContent='Componentes salvos.'; editar.focus();});
    corpo.append(tabelaComponentes());
    const acoes = criar('div','','egp-acoes'); acoes.append(editar,status); ficha.append(acoes,corpo);
    const cuidado = detalhes('Carregamento, limpeza e manutenção');
    const topicos = [
      ['Para carregar','Desligue a bicicleta e confira se a porta e os contatos estão secos e limpos. Use o carregador original compatível com o sistema SL em local seco e ventilado. Feche a tampa da porta ao retirar o conector.'],
      ['Depois da trilha','Desligue o sistema, solte o carregador e feche a tampa antes de limpar. Use pano úmido ou água em baixa pressão, evitando direcioná-la aos rolamentos, à suspensão, ao motor e aos contatos. Se usar bateria extensora, remova-a antes da limpeza.'],
      ['Entre revisões','Inspecione a corrente, as pastilhas e os pneus. Limpe a transmissão e lubrifique a corrente de acordo com as condições de uso. Mantenha lubrificante longe dos discos e das pastilhas. Consulte o manual da peça instalada para as revisões da suspensão.']
    ];
    for (const [titulo,texto] of topicos) cuidado.append(criar('h5',titulo),criar('p',texto));
    cuidado.append(leituras('limpeza','bateria'));
    bloco.append(cab,ficha,listaPrePedal(),cuidado);
    return bloco;
  }

  function forca() {
    const bloco = criar('div','','egp-guia'), filtros = criar('div','','egp-grade-campos');
    const objetivo = opcoes(Object.entries(objetivos).map(([k,v])=>[k,v.nome]),'Meu objetivo','hipertrofia');
    const esforco = opcoes(Object.entries(esforcos).map(([k,v])=>[k,v[0]]),'Esforço da série','moderado');
    filtros.append(objetivo.label,esforco.label);
    const exemplo = criar('section','','egp-forca-exemplo'), percepcao = criar('section','','egp-forca-esforco');
    exemplo.setAttribute('aria-live','polite'); percepcao.setAttribute('aria-live','polite');
    function atualizarObjetivo() {
      const v = objetivos[objetivo.select.value];
      exemplo.replaceChildren(criar('h4',v.nome),criar('p',v.resumo),criar('h5','Exemplo de sessão'),criar('p',v.exemplo),criar('h5','Quando progredir'),criar('p',v.progressao));
    }
    function atualizarEsforco() {
      const [nome,descricao] = esforcos[esforco.select.value];
      percepcao.replaceChildren(criar('h4','Esforço ' + nome.toLowerCase()),criar('p',descricao));
    }
    objetivo.select.onchange=atualizarObjetivo; esforco.select.onchange=atualizarEsforco;
    atualizarObjetivo(); atualizarEsforco();
    const explicar = detalhes('Entender RIR e RPE');
    explicar.append(criar('p','Ao terminar uma série, estime quantas repetições completas ainda conseguiria fazer com a mesma técnica. Esse número é o RIR. Na escala de esforço percebido da série (RPE), RIR 2 equivale aproximadamente a 8 em 10. Anote a estimativa enquanto lembra das últimas repetições.'),
      criar('p','Compare sempre o mesmo exercício, a mesma máquina e uma amplitude parecida. Registre o esforço da sessão separadamente se o treino completo tiver sido mais fácil ou mais difícil que uma série isolada.'),
      leituras('rir'));
    bloco.append(filtros,exemplo,percepcao,explicar,leituras('forca','peso'));
    return bloco;
  }

  function temas(id) {
    if (id === 'mtb') return {bicicleta:'Minha bicicleta'};
    if (id === 'musculacao') return {objetivos:'Objetivo e esforço'};
    return {};
  }
  function render(id,assunto) {
    if (id === 'mtb' && assunto === 'bicicleta') return bicicleta();
    if (id === 'musculacao' && assunto === 'objetivos') return forca();
    return null;
  }
  return {temas,render,validarBicicleta,completarForca};
})();
