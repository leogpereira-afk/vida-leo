/* O mesmo acervo da biblioteca, em resolução original, para consulta e ampliação. */
var EsportesImagens = (() => {
  function imagem(arquivo, alt, legenda, largura = 1672, altura = 941) {
    return {src: './assets/esportes/' + arquivo, alt, legenda, largura, altura};
  }

  return {
    corrida: {
      abertura: imagem('corrida.webp',
        'Corredor em um caminho arborizado no parque.',
        'Treino de corrida ao ar livre.'),
      capa: imagem('unicos/corrida-training-1.webp',
        'Corredor em uma pista à margem de um lago, ao pôr do sol.',
        'Corrida contínua em terreno plano.'),
      tecnica: imagem('praticas/corrida-subida.webp',
        'Vista lateral de um corredor subindo uma ladeira arborizada, com braços flexionados.',
        'Subida. Encurte a passada para sustentar o esforço enquanto a inclinação aumenta.'),
      equipamento: imagem('unicos/corrida-gear-5.webp',
        'Tênis de trilha com a sola voltada para a câmera, mostrando os cravos.',
        'Tênis de trilha. Observe o relevo e os espaços entre os cravos da sola.'),
      galeria: [
        imagem('praticas/corrida-pista.webp',
          'Corredora de perfil em uma pista de atletismo com cones ao fundo.',
          'Pista. Use as marcações para comparar o tempo de voltas de igual distância.'),
        imagem('unicos/corrida-training-7.webp',
          'Atleta com um pé sobre uma caixa baixa e um halter em cada mão.',
          'Subida na caixa. O apoio do pé sobre o degrau é a referência para iniciar a repetição.')
      ]
    },
    mtb: {
      capa: imagem('unicos/mtb-training-1.webp',
        'Ciclista de capacete em uma trilha de terra de montanha com árvores e lago ao fundo.',
        'Mountain bike em trilha de terra.'),
      tecnica: imagem('praticas/mtb-curva.webp',
        'Ciclista inclina a bicicleta e olha para a saída de uma curva em trilha.',
        'Curva. Procure a saída com os olhos antes de chegar ao meio da trajetória.'),
      equipamento: imagem('unicos/mtb-gear-2.webp',
        'Solados de sapatilhas ao lado de um pedal de plataforma e outro de encaixe.',
        'Pedais. Compare a superfície de apoio da plataforma com o mecanismo que prende o taco da sapatilha.'),
      galeria: [
        imagem('unicos/mtb-gear-4.webp',
          'Ciclista inspeciona a roda traseira de uma mountain bike montada em um suporte.',
          'Antes da trilha. Gire a roda e observe se o pneu ou o disco raspa durante a volta.'),
        imagem('praticas/mtb-controle.webp',
          'Ciclista de capacete segura o guidão com as duas mãos em uma trilha larga.',
          'Controle. Pratique a modulação dos freios em espaço aberto antes de entrar em uma descida.')
      ]
    },
    hyrox: {
      capa: imagem('hyrox.webp',
        'Atleta empurra um trenó carregado com anilhas sobre uma faixa de piso de treino.',
        'Sled push. A sequência de corrida e estações exige controlar o esforço na transição.'),
      tecnica: imagem('hyrox/remo.jpg',
        'Vista lateral de uma atleta sentada no remo ergômetro com as pernas estendidas e o puxador próximo ao tronco.',
        'Remo. A imagem mostra o final da remada. Na volta, estenda os braços antes de dobrar os joelhos.', 1254, 623),
      equipamento: imagem('unicos/hyrox-gear-4.webp',
        'Trenó com anilhas, corda enrolada e dois kettlebells sobre a faixa de treino.',
        'Reconheça os implementos. A corda permite puxar o trenó, e os kettlebells são usados no farmers carry.'),
      galeria: [
        imagem('hyrox/farmers-carry.jpg',
          'Atleta caminha com um kettlebell em cada mão e os braços ao lado do corpo.',
          'Farmers carry. Mantenha as cargas próximas das laterais do corpo durante a caminhada.', 1254, 623),
        imagem('hyrox/lunge.jpg',
          'Atleta executa uma passada com um saco de areia apoiado sobre os ombros.',
          'Passada com sandbag. Observe a base aberta entre os pés, que facilita o equilíbrio.', 1254, 623)
      ]
    },
    musculacao: {
      capa: imagem('musculacao.webp',
        'Atleta agachada segura um peso junto ao peito em uma academia.',
        'Agachamento com carga à frente do tronco.'),
      tecnica: imagem('praticas/costas-remada.webp',
        'Vista lateral de um atleta com joelho e mão apoiados no banco, puxando um halter com o braço oposto.',
        'Remada unilateral. Puxe o cotovelo para trás e mantenha o apoio no banco durante a descida do halter.'),
      equipamento: imagem('unicos/musculacao-gear-1.webp',
        'Estação de musculação guiada ao lado de banco e suporte para halteres.',
        'Máquina e pesos livres. Identifique o ajuste do assento da máquina e o espaço para posicionar o banco.'),
      galeria: [
        imagem('praticas/peito-supino.webp',
          'Atleta deitado em um banco plano com um halter em cada mão e pés apoiados no chão.',
          'Supino com halteres. Organize os apoios dos pés, do quadril e das costas antes de mover as cargas.'),
        imagem('praticas/posteriores-romeno.webp',
          'Atleta de perfil inclina o tronco com o quadril para trás e dois halteres próximos às pernas.',
          'Levantamento romeno. Observe a relação entre o recuo do quadril e a trajetória dos halteres junto às pernas.')
      ]
    }
  };
})();
