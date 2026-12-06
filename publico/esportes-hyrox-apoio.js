/* Exercícios publicados pela HYROX. Cada ficha identifica a edição ou o teste de origem. */
var EsportesHyroxApoio = (() => {
  'use strict';

  function manual(secao, pagina) {
    return {
      nome: 'HYROX Training Manual · out/2020 · ' + secao + ' · p. ' + pagina,
      url: 'https://cdn.fitr.training/uploads/media/file/1692846/HYROX_ENG_Manual_10_2020-2.pdf#page=' + pagina
    };
  }

  return [
    {
      id: 'hyrox-apoio-slam-balls', nome: 'Slam Balls', nomePt: 'Arremesso de bola contra o chão',
      aliases: ['Ball slam', 'Medicine ball slam', 'Arremesso de slam ball'],
      definicao: 'Arremesso com as duas mãos, de cima da cabeça em direção ao piso.',
      objetivo: 'O manual propõe este exercício para o SkiErg. Quadris e braços participam juntos da aplicação de força para baixo.',
      equipamento: 'Slam ball de baixo quique e piso próprio para impacto.',
      passos: ['Comece em pé com a bola nas duas mãos e os pés firmes no chão.',
        'Eleve a bola acima da cabeça, estendendo joelhos e quadris.',
        'Leve o quadril para trás enquanto arremessa a bola no chão, um pouco à frente dos pés.',
        'Espere a bola assentar, agache e segure-a com as duas mãos antes de subir.'],
      dica: 'Escolha um ponto no piso que mantenha a bola ao alcance das mãos e livre dos dedos dos pés.',
      imagem: 'assets/esportes/apoio-hyrox/slam-balls.webp',
      imagemAlt: 'Após o arremesso, o atleta está com as mãos abertas e a bola suspensa perto do piso à sua frente.',
      estacoes: ['hyrox-skierg'], fonte: manual('§4.1 · SkiErg', 16)
    },
    {
      id: 'hyrox-apoio-wall-sprint', nome: 'Wall Sprint', nomePt: 'Corrida no lugar com apoio na parede',
      aliases: ['Wall sprint drill', 'Sprint na parede', 'Corrida na parede'],
      definicao: 'Alternância rápida das pernas com as mãos apoiadas na parede e o corpo inclinado.',
      objetivo: 'Na preparação para o Sled Push, ensina a empurrar o piso com uma perna enquanto a outra avança, mantendo o tronco firme.',
      equipamento: 'Parede firme e piso com boa aderência.',
      passos: ['Apoie as duas mãos na parede à altura dos ombros. Afaste os pés até o corpo se inclinar a partir dos tornozelos.',
        'Mantenha os braços estendidos e eleve um joelho à frente do quadril.',
        'Troque as pernas empurrando o chão. Preserve a inclinação do corpo a cada troca.'],
      dica: 'Observe a cintura de perfil. Se o quadril começar a subir e descer a cada troca, retome o controle em ritmo mais lento.',
      imagem: 'assets/esportes/apoio-hyrox/wall-sprint.webp',
      imagemAlt: 'Atleta inclinada com as mãos na parede e um joelho elevado à frente do quadril.',
      estacoes: ['hyrox-sled-push'], fonte: manual('§4.2 · Sled Push', 16)
    },
    {
      id: 'hyrox-apoio-tug-of-war', nome: 'Tug of War', nomePt: 'Cabo de guerra',
      aliases: ['Tug-of-war', 'Tração da corda em dupla', 'Puxada de corda em pé'],
      definicao: 'Tração horizontal de uma corda em pé, aqui demonstrada em dupla.',
      objetivo: 'O manual usa a resistência da corda para praticar a coordenação entre pernas, quadris e braços do Sled Pull.',
      equipamento: 'Corda comprida, parceiro e piso com aderência.',
      passos: ['Posicionem-se frente a frente com espaço livre atrás de cada pessoa. Combinem como iniciar e encerrar a tração.',
        'Segure a corda com as duas mãos, um pé um pouco à frente do outro e joelhos flexíveis.',
        'Apoie os pés no chão e traga as mãos em direção ao tronco. Mantenha tensão contínua enquanto o parceiro oferece resistência.',
        'Ao terminar, aproximem-se um do outro para aliviar a tensão antes de soltar.'],
      dica: 'Segure a corda com as mãos livres de voltas. Isso permite ajustar a pegada e soltá-la quando a tensão diminuir.',
      imagem: 'assets/esportes/apoio-hyrox/tug-of-war.webp',
      imagemAlt: 'Duas pessoas frente a frente, com os pés escalonados, puxam a mesma corda horizontal com as duas mãos.',
      estacoes: ['hyrox-sled-pull'], fonte: manual('§4.3 · Sled Pull', 17)
    },
    {
      id: 'hyrox-apoio-plate-pull', nome: 'Sandbag-, Plate-, Object-Pull', nomePt: 'Arrasto em prancha com anilha',
      aliases: ['Plate Pull', 'Sandbag Pull', 'Object Pull', 'Plank plate pull', 'Puxada com anilha', 'Arrasto com saco de areia'],
      definicao: 'Em prancha alta, um braço sustenta o corpo enquanto o outro arrasta uma carga colocada à frente. A variante ilustrada usa uma anilha.',
      objetivo: 'A segunda alternativa do manual para o Sled Pull permite praticar uma puxada longa enquanto o tronco resiste à rotação.',
      equipamento: 'Anilha com abertura para a mão e piso apropriado para arrasto.',
      passos: ['Apoie as mãos no piso sob os ombros e afaste os pés. Coloque a anilha à frente de uma das mãos.',
        'Transfira o apoio para a mão oposta. Segure a anilha pela abertura e arraste-a em direção ao ombro do mesmo lado.',
        'Volte a apoiar as duas mãos. Recue em pequenos passos com mãos e pés para ganhar espaço e faça a próxima puxada com o outro braço.'],
      dica: 'Observe a linha do cós. Se o quadril girar para levantar a carga, separe mais os pés ou escolha uma anilha que deslize com mais facilidade.',
      imagem: 'assets/esportes/apoio-hyrox/plate-pull.webp',
      imagemAlt: 'Atleta em prancha alta, apoiada em uma mão, alcança uma anilha à frente com a outra mão.',
      estacoes: ['hyrox-sled-pull'], fonte: manual('§4.3 · Sled Pull', 17)
    },
    {
      id: 'hyrox-apoio-burpee-box-jump', nome: 'Burpee Box Jump', nomePt: 'Burpee com salto na caixa',
      aliases: ['Burpee box jumps', 'Burpee com salto sobre a caixa'],
      definicao: 'Burpee no chão seguido de um salto para aterrissar em cima de uma caixa.',
      objetivo: 'Alternativa do manual ao Burpee Broad Jump. Treina a passagem do chão para o salto e a capacidade de estabilizar a aterrissagem.',
      equipamento: 'Caixa de salto estável, de altura adequada para aterrissar com o pé inteiro, e piso livre.',
      passos: ['De frente para a caixa, apoie as mãos no piso e leve os pés para trás até a posição de prancha.',
        'Desça o peito ao solo, empurre o chão e aproxime novamente os pés das mãos.',
        'Olhe para o topo da caixa e salte com os dois pés. Aterrisse com os pés inteiros apoiados e absorva o impacto dobrando joelhos e quadris.',
        'Equilibre-se em cima da caixa e desça dando um passo de cada vez.'],
      dica: 'Antes da primeira repetição, confira se a caixa fica imóvel quando você pressiona o topo com as mãos.',
      imagem: 'assets/esportes/apoio-hyrox/burpee-box-jump.webp',
      imagemAlt: 'Atleta sobre a caixa após a aterrissagem, com os dois pés apoiados, joelhos flexionados e braços à frente.',
      estacoes: ['hyrox-burpee-salto-horizontal'], fonte: manual('§4.4 · Burpee Broad Jump', 17)
    },
    {
      id: 'hyrox-apoio-squat-row-with-band', nome: 'Squat Row with Band', nomePt: 'Agachamento com remada elástica',
      aliases: ['Banded squat row', 'Squat row', 'Agachamento e remada com elástico'],
      definicao: 'Agachamento seguido de uma remada em pé com faixa elástica ancorada à frente.',
      objetivo: 'O manual associa o exercício ao remo. A subida inicia o esforço das pernas, e a puxada dos braços completa o gesto.',
      equipamento: 'Faixa elástica de resistência e ponto de ancoragem firme à altura do peito.',
      passos: ['Segure a faixa com as duas mãos e recue até sentir leve tensão com os braços à frente.',
        'Agache mantendo toda a sola dos pés apoiada e a faixa sob tensão.',
        'Empurre o chão para subir. Durante a subida, leve os cotovelos para trás e aproxime as mãos das costelas.',
        'Estenda os braços com controle para recomeçar.'],
      dica: 'Mantenha os ombros afastados das orelhas. Se os punhos chegarem ao peito antes de as pernas começarem a estender, reinicie a sequência mais devagar.',
      imagem: 'assets/esportes/apoio-hyrox/squat-row-with-band.webp',
      imagemAlt: 'À esquerda, atleta agachada com os braços estendidos. À direita, em pé, puxa o elástico ancorado à frente até as costelas.',
      estacoes: ['hyrox-remo-ergometro'], fonte: manual('§4.5 · Rowing', 18)
    },
    {
      id: 'hyrox-apoio-weighted-carry', nome: 'Weighted Carry', nomePt: 'Caminhada com cargas nas mãos',
      aliases: ['Dumbbell carry', 'Farmer walk with dumbbells', 'Caminhada do fazendeiro com halteres'],
      definicao: 'Caminhada sustentando uma carga em cada mão, aqui demonstrada com halteres.',
      objetivo: 'Alternativa do manual ao Farmers Carry com kettlebells. Trabalha a pegada e o controle da inclinação do tronco a cada passo.',
      equipamento: 'Dois halteres de mesmo peso e um corredor desobstruído.',
      passos: ['Posicione um halter de cada lado dos pés. Dobre joelhos e quadris para segurar as alças.',
        'Fique em pé deixando os braços ao lado das coxas. Comece a caminhar com passos controlados.',
        'Ao terminar o trajeto, pare com os pés firmes e flexione novamente quadris e joelhos para pousar os halteres.'],
      dica: 'Mantenha espaço suficiente ao virar para que o halter do lado de fora acompanhe a curva sem bater na perna.',
      imagem: 'assets/esportes/unicos/musculacao-training-5.webp',
      imagemAlt: 'Atleta caminhando com um halter em cada mão e os braços ao lado das coxas.',
      estacoes: ['hyrox-farmers-carry'], fonte: manual('§4.6 · Farmers Carry', 18)
    },
    {
      id: 'hyrox-apoio-weighted-lunge', nome: 'Weighted Lunge', nomePt: 'Avanço com carga',
      aliases: ['Weighted lunges', 'Dumbbell lunge', 'Walking lunges with dumbbells', 'Afundo com halteres', 'Passada com halteres'],
      definicao: 'Passada à frente dobrando os dois joelhos, com carga adicional. Esta variante usa um halter em cada mão.',
      objetivo: 'O manual usa a variação com outras cargas para praticar os passos alternados e o equilíbrio dos Sandbag Lunges.',
      equipamento: 'Dois halteres de mesmo peso e espaço para caminhar.',
      passos: ['Fique em pé segurando os halteres ao lado do corpo e dê um passo à frente.',
        'Flexione os dois joelhos, deixando o de trás descer em direção ao chão. Mantenha o pé dianteiro inteiro apoiado.',
        'Empurre o chão com a perna da frente para subir. Avance com a outra perna e repita.'],
      dica: 'Imagine um trilho para cada pé. Manter essa distância lateral ao avançar ajuda a equilibrar as cargas.',
      imagem: 'assets/esportes/apoio-hyrox/weighted-lunge.webp',
      imagemAlt: 'Dois atletas em posição de avanço com o joelho traseiro próximo ao chão, cada um segurando um halter em cada mão.',
      estacoes: ['hyrox-avanco-saco'], fonte: manual('§4.7 · Sandbag Lunges', 18)
    },
    {
      id: 'hyrox-apoio-weighted-thrusters', nome: 'Weighted Thrusters', nomePt: 'Agachamento com desenvolvimento acima da cabeça',
      aliases: ['DB Thrusters', 'Dumbbell thruster', 'Thruster', 'Thruster com halteres'],
      definicao: 'Agachamento cuja subida continua em um empurrão das cargas acima da cabeça em um único movimento.',
      objetivo: 'Alternativa do manual para os Wall Balls. Ensina a aproveitar a força das pernas para levar a carga para cima.',
      equipamento: 'Dois halteres e espaço livre acima da cabeça.',
      passos: ['Apoie as extremidades dos halteres junto aos ombros e direcione os cotovelos ligeiramente à frente.',
        'Agache mantendo os pés apoiados. Comece a subir empurrando o chão.',
        'Aproveite o impulso da subida para estender os braços, até os halteres ficarem acima dos ombros.',
        'Traga os halteres de volta aos ombros com controle antes da próxima descida.'],
      dica: 'Mantenha os halteres junto dos ombros ao iniciar a subida. Afastá-los cedo transfere o esforço para os braços.',
      imagem: 'assets/esportes/apoio-hyrox/db-thrusters.webp',
      imagemAlt: 'Atleta demonstra o agachamento com dois halteres junto aos ombros e a extensão dos braços acima da cabeça.',
      estacoes: ['hyrox-wall-balls'], fonte: manual('§4.8 · Wall Balls', 19)
    },
    {
      id: 'hyrox-apoio-hand-release-push-up', nome: 'Push Up (hand release)', nomePt: 'Flexão de braços com retirada das mãos',
      aliases: ['Hand Release Push Ups', 'Hand-release push-up', 'Flexão com soltura das mãos'],
      definicao: 'Flexão em que o peito chega ao chão e as duas mãos perdem o contato com o piso antes da subida.',
      objetivo: 'Integra o teste físico da HYROX. Na preparação para o burpee, permite isolar a fase de empurrar o corpo para longe do chão.',
      equipamento: 'Piso firme com espaço para estender o corpo.',
      passos: ['Em prancha alta, posicione as mãos pouco mais afastadas que os ombros e apoie os pés.',
        'Flexione os cotovelos e desça até apoiar o peito. Eleve brevemente as mãos do chão.',
        'Recoloque as palmas no piso e empurre até estender os braços, subindo com peito e quadril juntos.'],
      dica: 'Imagine uma linha reta entre ombros, quadris e tornozelos quando o corpo deixa o chão.',
      imagem: 'assets/esportes/apoio-hyrox/hand-release-push-up.webp',
      imagemAlt: 'Atleta demonstra a retirada das mãos junto ao peito no chão e a posição alta da flexão.',
      estacoes: ['hyrox-burpee-salto-horizontal'],
      fonte: {nome: 'HYROX Brasil · The Physical Fitness Test (PFT) · 5º movimento', url: 'https://hyroxbrazil.com/test-your-fitness/'}
    },
    {
      id: 'hyrox-apoio-benchpress', nome: 'Benchpress', nomePt: 'Supino reto',
      aliases: ['Bench press', 'Dumbbell bench press', 'Supino com halteres'],
      definicao: 'Empurrão de cargas deitado em um banco horizontal. A demonstração usa dois halteres.',
      objetivo: 'O supino integra o bloco de força do treino Marley da HYROX. Como preparação para o burpee, trabalha a força de peito e braços usada para empurrar o chão.',
      equipamento: 'Banco reto estável e dois halteres.',
      passos: ['Deite-se com os pés firmes no chão, apoie as costas no banco e posicione os halteres ao lado do peito.',
        'Empurre os halteres para cima mantendo os punhos alinhados aos cotovelos.',
        'Flexione os cotovelos para voltar ao lado do peito até uma amplitude controlada e repita.'],
      dica: 'Observe os antebraços de frente. Mantê-los próximos da vertical no trecho inferior ajuda a sustentar o peso sobre os cotovelos.',
      imagem: 'assets/esportes/praticas/peito-supino.webp',
      imagemAlt: 'Atleta deitado em banco reto com os pés no chão e os dois halteres acima do peito.',
      estacoes: ['hyrox-burpee-salto-horizontal'], fonte: manual('§5.2 · treino Marley', 25)
    }
  ];
})();
