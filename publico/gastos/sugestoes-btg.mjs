// A fatura informa o estabelecimento. A finalidade pessoal, de obra ou da
// empresa só pode ser confirmada pelo item do pedido ou pelo responsável.
const pessoal = 'Compras e uso pessoal';
const operacao = 'Operação da empresa';
const casa = 'Casa e moradia';
const lazer = 'Lazer e entretenimento';

const regras = [
  [/\b(?:supermercados?|hipermercados?|sacolao|hortifruti)\b/, 'Alimentação', 'Supermercado', 'O estabelecimento se identifica como comércio de alimentos.'],
  [/\b(?:restaurantes?|pizzaria|churrascaria|lanchonete|padaria|confeitaria)\b/, 'Alimentação', '', 'A descrição indica um estabelecimento de alimentação.'],
  [/\b(?:farmacia|drogaria)\b/, 'Saúde e bem-estar', 'Farmácia', 'A descrição identifica uma farmácia ou drogaria.'],
  [/\b(?:academia|escola de natacao)\b/, 'Esporte e performance', '', 'A atividade esportiva aparece na descrição.'],
  [/\b(?:estacionamento|pedagio)\b/, 'Transporte e veículos', '', 'A descrição identifica a despesa de deslocamento.'],
  [/\b(?:posto de combustiveis|combustivel|abastecimento)\b/, 'Transporte e veículos', 'Combustível', 'O lançamento indica abastecimento.'],
  [/\b(?:livraria|curso|mentoria|congresso)\b/, 'Educação e desenvolvimento', '', 'O tipo de atividade educacional aparece na descrição.'],
  [/\b(?:hospedagem|pousada|hotel|hostel)\b/, 'Viagens', 'Hospedagem', 'O estabelecimento se apresenta como hospedagem.'],
  [/\b(?:passagem aerea|companhia aerea|linhas aereas)\b/, 'Viagens', 'Passagens', 'A descrição informa transporte aéreo.'],
  [/\b(?:moda (?:infantil|fitness|feminina|masculina)|vestuario|sportswear|calcados)\b/, pessoal, 'Vestuário', 'A descrição identifica vestuário ou calçados.'],
  [/\b(?:inteligencia artificial|assistente de ia|creditos de ia)\b/, 'Inteligência artificial', '', 'O serviço de inteligência artificial está identificado.'],
  [/\b(?:registro de dominio|armazenamento em nuvem)\b/, 'Software e tecnologia', '', 'A descrição identifica um serviço de tecnologia.']
];
const hipoteses = [
  [/\b(?:vidracaria|vidro temperado|ferragens|marmoraria|material de construcao)\b/, casa, [operacao], 'O estabelecimento vende materiais que podem ser usados em imóvel ou obra.', 'Foi manutenção de imóvel próprio ou insumo de uma obra da empresa?'],
  [/\b(?:eventos?|festas?|cenografia)\b/, lazer, ['Marketing e comercial', operacao], 'A descrição sugere um evento. A finalidade depende de quem o realizou.', 'Foi uma comemoração pessoal ou um evento de trabalho?'],
  [/\b(?:marketplace|ecommerce|loja virtual|outlet|shopping|magazine|loja de departamentos)\b/, pessoal, [casa, operacao], 'Este tipo de loja vende produtos de várias categorias.', 'Qual item aparece no pedido e para quem foi comprado?'],
  [/\b(?:locacao|aluguel)\b/, 'A classificar', ['Transporte e veículos', casa, operacao], 'A descrição informa uma locação, sem identificar o bem ou seu uso.', 'Foi locação de veículo, imóvel ou equipamento de trabalho?'],
  [/\b(?:feira|barraca)\b/, 'A classificar', ['Alimentação', pessoal], 'A descrição identifica um ponto de venda que pode oferecer vários produtos.', 'Foi uma refeição ou uma compra de mercadoria?']
];

export function sugerirCategoriaBtg(row) {
  if (!row || row.kind !== 'compra' || !row.desc || !(row.amount > 0)) return null;
  const descricao = String(row.desc).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  for (const [padrao,cat,sub,motivo] of regras) {
    if (padrao.test(descricao)) return {cat,sub,confianca:'alta',motivo};
  }
  for (const [padrao,cat,alternativas,motivo,pergunta] of hipoteses) {
    if (padrao.test(descricao)) return {cat,sub:'',confianca:'baixa',motivo,alternativas:[...alternativas],pergunta};
  }
  return {
    cat:'A classificar',sub:'',confianca:'insuficiente',
    motivo:'O nome no cartão, sozinho, não identifica o produto ou serviço.',
    alternativas:[pessoal,operacao],
    pergunta:'Qual foi o item adquirido e ele era de uso pessoal ou da empresa?'
  };
}
