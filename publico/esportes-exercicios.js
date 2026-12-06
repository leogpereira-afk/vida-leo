/* Nomes próprios para a planilha. As instruções e as fotos das fichas vêm da biblioteca de Saúde. */
var EsportesExercicios = (() => {
  'use strict';

  function ficha(chave, id, nome, equipamento) {
    return {chave, id, nome, equipamento};
  }

  const corrida = [
    ficha('Rodagem', 'rodagem-leve', 'Corrida contínua leve (rodagem)', 'Tênis de corrida'),
    ficha('Longo', 'corrida-longa', 'Corrida longa (longão)', 'Tênis de corrida'),
    ficha('Limiar', 'bloco-de-limiar', 'Corrida em ritmo de limiar', 'Tênis de corrida e cronômetro'),
    ficha('Intervalado', 'tiros-intervalados', 'Tiros de corrida com recuperação', 'Tênis de corrida e cronômetro'),
    ficha('Fartlek', 'fartlek', 'Fartlek (corrida com variações de ritmo)', 'Tênis de corrida'),
    ficha('Subidas', 'repeticoes-em-subida', 'Repetições de corrida em subida', 'Tênis de corrida e rampa conhecida'),
    ficha('Progressivo', 'corrida-progressiva', 'Corrida progressiva', 'Tênis de corrida')
  ];
  const mtb = [
    ficha('Base aeróbica', 'pedal-continuo', 'Pedal contínuo de base', 'Mountain bike e capacete'),
    ficha('Subidas', 'subida-sentada', 'Subida sentada com troca de marcha', 'Mountain bike e capacete'),
    ficha('Posição neutra', 'posicao-de-prontidao', 'Pedalada em posição de prontidão', 'Mountain bike e capacete'),
    ficha('Frenagem', 'frenagem-progressiva', 'Frenagem progressiva até um marco', 'Mountain bike, capacete e referência no chão'),
    ficha('Curvas e trajetória', 'curvas', 'Curvas com escolha de trajetória', 'Mountain bike e capacete'),
    ficha('Obstáculos', 'transposicao', 'Transposição de pequeno obstáculo no solo', 'Mountain bike e capacete')
  ];
  const hyrox = [
    ficha('SkiErg', 'skierg', 'Puxada no SkiErg', 'Ergômetro de esqui'),
    ficha('Sled Push', 'sled-push', 'Empurrar o trenó (sled push)', 'Trenó com hastes e pista'),
    ficha('Sled Pull', 'sled-pull', 'Puxar o trenó com corda (sled pull)', 'Trenó, corda e pista'),
    ficha('Burpee Broad Jump', 'burpee-salto-horizontal', 'Burpee com salto horizontal', 'Faixa de piso livre'),
    ficha('Remo', 'remo-ergometro', 'Remo no ergômetro', 'Ergômetro de remo'),
    ficha('Farmers Carry', 'farmers-carry', 'Caminhada com kettlebells (farmers carry)', 'Dois kettlebells'),
    ficha('Sandbag Lunge', 'avanco-saco', 'Avanço alternado com saco de areia', 'Saco de areia para treino'),
    ficha('Wall Balls', 'wall-balls', 'Agachamento e arremesso ao alvo (wall balls)', 'Bola de parede e alvo')
  ];
  const nomesEstacoes = {
    'skierg': ['SkiErg', 'Ski Erg', 'Ski Ergometer'],
    'sled-push': ['Sled Push'],
    'sled-pull': ['Sled Pull'],
    'burpee-salto-horizontal': ['Burpee Broad Jumps', 'Burpee Broad Jump'],
    'remo-ergometro': ['Rowing', 'RowErg', 'Indoor Row'],
    'farmers-carry': ['Farmers Carry', "Farmer's Carry", 'Farmers Walk'],
    'avanco-saco': ['Sandbag Lunges', 'Sandbag Lunge'],
    'wall-balls': ['Wall Balls', 'Wall Ball']
  };
  const musculacao = [
    ficha('peito', 'supino-halteres', 'Supino reto com halteres', 'Banco plano e dois halteres'),
    ficha('costas', 'remada-unilateral', 'Remada unilateral apoiada no banco', 'Banco e halter'),
    ficha('ombros', 'desenvolvimento-halteres', 'Desenvolvimento de ombros com halteres', 'Banco e dois halteres'),
    ficha('biceps', 'rosca-halteres', 'Rosca de bíceps com halteres', 'Dois halteres'),
    ficha('triceps', 'extensao-triceps', 'Extensão de tríceps na polia', 'Polia alta com corda ou barra'),
    ficha('antebracos', 'caminhada-com-pesos', 'Caminhada com pesos (farmer carry)', 'Dois halteres ou kettlebells'),
    ficha('quadriceps', 'agachamento-goblet', 'Agachamento goblet', 'Halter ou kettlebell'),
    ficha('posteriores', 'terra-romeno', 'Levantamento terra romeno', 'Barra ou par de halteres'),
    ficha('gluteos', 'elevacao-pelvica', 'Elevação pélvica', 'Colchonete ou banco estável'),
    ficha('panturrilhas', 'elevacao-calcanhares', 'Elevação de panturrilhas em pé', 'Apoio de mãos estável'),
    ficha('abdomen', 'prancha-frontal', 'Prancha frontal nos antebraços', 'Colchonete'),
    ficha('core-lateral', 'prancha-lateral', 'Prancha lateral no antebraço', 'Colchonete'),
    ficha('quadril', 'abducao-deitada', 'Abdução de quadril deitada de lado', 'Colchonete')
  ];

  function dasFichas(modalidade, definicoes, fonte = modalidade) {
    const guias = fonte === 'musculacao' ? SaudeEsportesForca : SaudeEsportesGuias[fonte];
    return definicoes.map(({chave, id, nome, equipamento}) => {
      const index = guias.findIndex(guia => {
        if (fonte === 'musculacao') return guia.id === chave;
        // A ficha da estação traz também o número de ordem e a distância de prova.
        if (fonte === 'hyrox') return guia.title.split(' · ')[1] === chave;
        return guia.title === chave;
      });
      const guia = guias[index];
      if (!guia) throw new Error('Ficha de exercício ausente: ' + fonte + '/' + chave);
      const visual = SaudeEsportesVisuais[fonte + '/training/' + index];
      return {
        id: modalidade + '-' + id, nome, equipamento, imagem:visual?.src, imagemAlt:visual?.alt,
        ...(fonte === 'corrida' ? {termo:chave, aliases:[nome]} : {}),
        ...(fonte === 'musculacao' ? {musculos:guia.muscles} : {}),
        ...(modalidade === 'hyrox' ? {
          nome: nomesEstacoes[id][0], nomePt: nome.replace(/\s*\(.*\)$/, ''),
          aliases: [nome, ...nomesEstacoes[id]],
          fonte:{nome:'HYROX · The 8 Workout Stations', url:'https://hyroxevents.zendesk.com/hc/en-gb/articles/38624619510941-Which-exercises-are-in-HYROX'}
        } : {}),
        objetivo: guia.text, passos: [...guia.setup, ...guia.steps], dica: guia.cue
      };
    });
  }

  // Complementos da ficha "Força complementar" e das práticas de ritmo, trilha e aparelhos.
  const complementos = {
    corrida: [
      {
        id:'subida-no-caixote', nome:'Subida no caixote (step-up)', equipamento:'Caixote baixo e firme',
        imagem:'assets/esportes/unicos/corrida-training-7.webp', imagemAlt:'Atleta subindo em um caixote com o peso sobre o pé de apoio.',
        objetivo:'Treinar o apoio em uma perna e controlar a subida e a descida de um degrau.',
        passos:['Fique de frente para um caixote estável. Posicione todo o pé de apoio sobre ele.',
          'Empurre o caixote com o pé apoiado para subir. Controle o alinhamento do joelho e mantenha o tronco equilibrado.',
          'Desça com controle, toque o piso e reorganize os apoios. Registre o trabalho de cada lado.'],
        dica:'Escolha uma altura que permita subir sem tomar impulso com a perna de trás.'
      },
      {
        id:'avanco-alternado', nome:'Avanço alternado (passada)', equipamento:'Peso corporal e piso livre',
        imagem:'assets/esportes/aquecimentos/avanco-alternado.webp', imagemAlt:'Atleta na passada à frente, com o tronco ereto e os dois joelhos flexionados.',
        objetivo:'Praticar a desaceleração e a retomada do apoio sobre uma perna.',
        passos:['Em pé, dê um passo para a frente mantendo espaço lateral entre os pés.',
          'Flexione joelhos e quadris em uma amplitude que permita controlar o tronco e o apoio da frente.',
          'Empurre o chão para voltar à posição inicial. Repita com a outra perna.'],
        dica:'Imagine que cada pé segue seu próprio trilho. Diminua o comprimento do passo se precisar girar o corpo para recuperar o equilíbrio.'
      }
    ],
    mtb: [
      {
        id:'curvas-em-oito', nome:'Curvas em oito entre duas marcas', equipamento:'Mountain bike, capacete e duas marcas',
        imagem:'assets/esportes/praticas/mtb-curva.webp',
        objetivo:'Praticar o olhar para a saída da curva e comparar a condução para os dois lados.',
        passos:['Em área plana e livre, coloque duas marcas com espaço para contornar cada uma em uma curva ampla.',
          'Desenhe um oito em baixa velocidade. Ajuste a velocidade antes de entrar na curva e procure a saída com o olhar.',
          'Repita nos dois sentidos. Amplie o espaço entre as marcas se precisar corrigir bruscamente o guidão.'],
        dica:'Compare os dois lados. Observe em qual deles você olha mais tarde para a saída.'
      },
      {
        id:'troca-marcha-aclive', nome:'Troca de marcha antes do aclive', equipamento:'Mountain bike, capacete e aclive suave',
        objetivo:'Encontrar uma marcha que mantenha a tração e a continuidade da pedalada na entrada da subida.',
        passos:['Reconheça a subida e escolha um ponto seguro para iniciar a troca antes de o terreno inclinar.',
          'Mantenha os pedais em movimento. Alivie brevemente a pressão enquanto troca para uma marcha mais leve.',
          'Retome a pressão progressivamente e observe a roda traseira. Compare em outra passagem pelo mesmo trecho.'],
        dica:'Se a troca exigir muita força na corrente, faça a redução mais cedo na próxima passagem.'
      }
    ],
    musculacao: [
      {
        id:'supino-barra', nome:'Supino reto com barra', equipamento:'Banco plano, barra e suporte com travas',
        objetivo:'Treinar o empurrar horizontal com os braços guiando uma barra em conjunto.',
        passos:['Regule o suporte e as travas de segurança com o professor. Deite com os pés e as costas apoiados e envolva a barra com os polegares.',
          'Retire a barra com controle e traga-a sobre o peito. Flexione os cotovelos para descer sem perder a base dos pés e do tronco.',
          'Empurre a barra mantendo os punhos alinhados. Estabilize-a antes de devolvê-la aos ganchos.'],
        dica:'Ensaie a retirada e a devolução com uma barra que você controle. Combine a ajuda antes da série.'
      },
      {
        id:'agachamento-barra', nome:'Agachamento com barra nas costas', equipamento:'Rack, barra e travas',
        objetivo:'Praticar o padrão de agachar com a carga apoiada na parte superior das costas.',
        passos:['Regule os ganchos e as travas com o professor. Posicione a barra apoiada na musculatura superior das costas e retire-a com os dois pés firmes.',
          'Afaste-se apenas o necessário. Flexione quadris e joelhos mantendo apoio pelos pés e a barra equilibrada sobre a base.',
          'Suba sem perder o apoio. Volte a encostar a barra nos dois lados do suporte antes de baixá-la nos ganchos.'],
        dica:'Comece com a barra que permita ensaiar o trajeto e a devolução sem pressa.'
      }
    ]
  };

  const maquinas = [
    {
      chave:'Leg press', id:'leg-press', nome:'Leg press',
      passos:['Comece na amplitude em que a pelve fica apoiada no encosto. Empurre a plataforma acompanhando a direção dos pés com os joelhos.',
        'Volte de forma controlada. No fim da série acione as travas conforme o modelo antes de retirar os pés.'],
      dica:'Observe se a pelve começa a levantar do encosto na descida. Ajuste a amplitude ou o banco.'
    },
    {
      chave:'Cadeira extensora', id:'cadeira-extensora', nome:'Extensão de joelhos na cadeira extensora',
      passos:['Com as costas e as coxas apoiadas, estenda os joelhos movendo o rolete com as canelas.',
        'Controle a descida até o ponto inicial e mantenha o quadril em contato com o banco.'],
      dica:'Quando a carga exigir balançar o tronco para iniciar a repetição, reveja-a com o professor.'
    },
    {
      chave:'Supino em máquina', id:'supino-maquina', nome:'Supino em máquina',
      passos:['Com as costas no encosto e os pés apoiados, empurre as manoplas à frente.',
        'Retorne os braços de forma controlada até uma posição confortável para o ombro.'],
      dica:'Ajuste o assento se tiver de elevar os ombros para alcançar as manoplas.'
    },
    {
      chave:'Puxador alto', id:'puxada-alta', nome:'Puxada alta à frente',
      passos:['Segure o acessório com os punhos alinhados. Sentado com as coxas apoiadas, conduza os cotovelos para baixo.',
        'Retorne o acessório de forma controlada sem deixar as placas baterem ou o tronco balançar.'],
      dica:'Observe o tronco de lado. Use uma resistência que permita manter a inclinação estável.'
    },
    {
      chave:'Remada baixa', id:'remada-baixa', nome:'Remada baixa na polia',
      passos:['Com os pés apoiados, traga o pegador em direção ao tronco conduzindo os cotovelos para trás.',
        'Devolva o pegador controlando a extensão dos braços. Mantenha os punhos alinhados e o apoio dos pés.'],
      dica:'Se precisar jogar o tronco para trás a cada puxada, reveja a carga e a distância ao pegador.'
    }
  ];

  function listar(modalidade) {
    const definicoes = {corrida, mtb, hyrox, musculacao};
    if (!Object.hasOwn(definicoes, modalidade)) return [];
    const exercicios = dasFichas(modalidade, definicoes[modalidade]);
    if (modalidade === 'corrida') {
      // Os movimentos também compõem a ficha de força do corredor.
      const chaves = ['quadriceps', 'posteriores', 'panturrilhas', 'quadril'];
      exercicios.push(...dasFichas(modalidade, musculacao.filter(item => chaves.includes(item.chave)), 'musculacao'));
    }
    for (const item of complementos[modalidade] || []) {
      exercicios.push({...item, id:modalidade + '-' + item.id, passos:[...item.passos]});
    }
    if (modalidade === 'musculacao') {
      for (const item of maquinas) {
        const guia = EsportesCoachForca.musculacao.equipamentos.find(e => e.nome === item.chave);
        exercicios.push({
          id:modalidade + '-' + item.id, nome:item.nome, equipamento:guia.nome,
          objetivo:guia.uso, passos:[guia.ajuste, ...item.passos], dica:item.dica
        });
      }
    }
    if (modalidade === 'corrida') return exercicios.map(EsportesCorrida.classificar);
    if (modalidade === 'musculacao') return exercicios.map(EsportesGuiasPraticos.completarForca);
    return exercicios;
  }
  function aquecimentos(modalidade) {
    if (modalidade === 'corrida') return EsportesCorrida.aquecimentos();
    if (modalidade !== 'hyrox') return [];
    return EsportesHyroxAquecimentos.map(item => ({
      ...item, grupo: 'Aquecimento geral', passos: [...item.passos], aliases: [...item.aliases],
      fonte:{nome:'HYROX Youngstars (14–15 anos) · W2.3, página 13', url:'https://hyrox.com/wp-content/uploads/2025/11/14_15-W2.pdf#page=13'}
    }));
  }

  function apoio(modalidade) {
    if (modalidade !== 'hyrox') return [];
    return EsportesHyroxApoio.map(item => ({
      ...item, grupo: 'Preparo para as estações', passos: [...item.passos],
      aliases: [...item.aliases], estacoes: [...item.estacoes],
      estacoesNomes: item.estacoes.map(id => nomesEstacoes[id.slice('hyrox-'.length)][0])
    }));
  }

  function todos(modalidade) {
    return listar(modalidade).concat(aquecimentos(modalidade), apoio(modalidade));
  }

  return {listar, aquecimentos, apoio, todos};
})();
