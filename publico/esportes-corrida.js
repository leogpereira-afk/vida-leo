/* Fichas editoriais de corrida. Os exemplos de aquecimento podem ser adaptados ao treino. */
var EsportesCorrida = (() => {
  'use strict';

  const fonteAquecimento = {
    nome: 'New York Road Runners · aquecimento e educativos',
    url: 'https://prod.nyrr.org/news/2021/09/02/new-runner-resource-training-terms'
  };
  const grupos = {
    treinos: 'Treinos de corrida',
    fortalecimento: 'Fortalecimento para corrida',
    aquecimento: 'Aquecimento para corrida'
  };

  // Cada entrada usa a demonstração do mesmo gesto já disponível na biblioteca.
  const educativos = [
    {id:'trote-leve', nome:'Easy Jog', nomePt:'Trote leve'},
    {id:'balanco-dos-bracos', nome:'Arm Swings', nomePt:'Balanço dos braços',
      objetivo:'Soltar os ombros e experimentar a amplitude dos braços antes de começar a correr.'},
    {id:'joelhos-altos', nome:'High Knees', nomePt:'Elevação alternada dos joelhos'},
    {id:'skipping-com-saltito', nome:'Skips', nomePt:'Passo saltitado'},
    {id:'corrida-progressiva', nome:'Strides', nomePt:'Acelerações progressivas curtas',
      objetivo:'Aproximar a passada do ritmo da sessão por alguns segundos, recuperando o fôlego antes da próxima repetição.'}
  ];

  function aquecimentos() {
    return educativos.map(({id, nome, nomePt, objetivo}) => {
      const ficha = EsportesHyroxAquecimentos.find(item => item.id === 'hyrox-aquec-' + id);
      return {...ficha, id:'corrida-aquec-' + id, nome, nomePt, objetivo:objetivo || ficha.objetivo,
        grupo:grupos.aquecimento, aliases:[ficha.nome, ficha.nomePt, ...ficha.aliases],
        passos:[...ficha.passos], fonte:fonteAquecimento};
    });
  }

  // Nomes estáveis das fichas da planilha; cada etapa conserva sua própria orientação de volume.
  const sequencias = [
    {nome:'Antes da rodagem leve', detalhe:'Comece em ritmo de conversa. Os primeiros minutos já podem fazer parte da rodagem.',
      etapas:[['balanco-dos-bracos','Faça algumas oscilações confortáveis, deixando os ombros soltos.'],
        ['trote-leve','Caminhe se preferir e passe ao trote. Reserve cerca de cinco minutos para encontrar o ritmo.']]},
    {nome:'Antes de um treino de tiros', detalhe:'Passe do trote aos educativos e chegue à primeira repetição com a passada coordenada.',
      etapas:[['trote-leve','Trote por cerca de cinco minutos e prolongue se o corpo ainda estiver rígido.'],
        ['joelhos-altos','Faça uma passagem curta; caminhe na volta para recuperar a respiração.'],
        ['skipping-com-saltito','Faça uma passagem curta, alternando os lados com saltitos baixos.'],
        ['corrida-progressiva','Experimente duas acelerações de 10 a 20 segundos. Volte caminhando ou trotando entre elas.']]},
    {nome:'Antes de uma prova', detalhe:'Use movimentos que já praticou. Ajuste a duração à distância, ao calor e ao tempo até a largada.',
      etapas:[['trote-leve','Trote leve e aumente o ritmo aos poucos. Em provas longas ou no calor, encurte esta etapa.'],
        ['skipping-com-saltito','Em um trecho livre, faça uma passagem curta do educativo que já conhece.'],
        ['corrida-progressiva','Se a prova pede uma largada rápida, ensaie uma ou duas acelerações breves. Recupere a respiração antes de alinhar.']]}
  ];

  const forca = {
    'agachamento-goblet':['Força das pernas','A extensão de joelho e quadril ajuda a sustentar o peso do corpo em cada apoio da passada.'],
    'terra-romeno':['Controle do quadril','Pratique deslocar o quadril para trás com o tronco estável. Os músculos do quadril e da parte posterior da coxa também atuam durante a passada.'],
    'elevacao-calcanhares':['Força de panturrilhas','Controlar a subida e a descida dos calcanhares exercita os músculos que sustentam e impulsionam o tornozelo na corrida.'],
    'abducao-deitada':['Estabilidade do quadril','Treine os músculos laterais do quadril que ajudam a manter a pelve nivelada quando o apoio passa para uma perna.'],
    'subida-no-caixote':['Controle em uma perna','A perna sobre o caixote sustenta e eleva o corpo. Observe o alinhamento do quadril, joelho e pé, como na subida de uma ladeira.'],
    'avanco-alternado':['Controle em uma perna','A desaceleração na passada à frente exercita o controle do apoio antes de empurrar o chão para voltar.']
  };

  function classificar(ficha) {
    const finalidade = forca[ficha.id.slice('corrida-'.length)];
    if (!finalidade) return {...ficha, grupo:grupos.treinos};
    return {...ficha, grupo:grupos.fortalecimento, finalidade:finalidade[0], objetivo:finalidade[1] + ' ' + ficha.objetivo};
  }
  return {grupos, aquecimentos, sequencias, classificar};
})();
