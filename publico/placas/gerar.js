/* Pré-cadastro de modelos NOVOS no painel brasileiro da Nuvemshop. */
(() => {
  'use strict';
  const campos = [
    'Identificador URL', 'Nome', 'Categorias', 'Nome da variação 1',
    'Valor da variação 1', 'Preço', 'Preço promocional', 'Estoque', 'SKU',
    'Exibir na loja', 'Frete grátis', 'Descrição', 'Tags', 'Título para SEO',
    'Descrição para SEO', 'Marca', 'Produto físico'
  ];

  const uso = {
    'Pisos e Revestimentos': 'Na loja, use a cena para mostrar como o acabamento conversa com os outros elementos do ambiente.',
    'Enxoval': 'Ao apresentar a coleção, ajude o cliente a combinar as estampas e cores do enxoval com a decoração.',
    'Fachadas': 'Ao apresentar um projeto, compare as opções de acabamento com as formas e as proporções da fachada.',
    'Tintas': 'Use a cena para discutir a paleta do ambiente. Confira a cor final em uma amostra com a iluminação real do local.',
    'Cortinas': 'Mostre ao cliente como a cortina participa da composição da sala e ajude a comparar tecidos e cores.',
    'Mesas e Bancadas': 'Na escolha do tampo, mostre ao cliente como cada acabamento se relaciona com o mobiliário ao redor.',
    'Armários': 'Durante o atendimento, explore com o cliente como a escolha das portas muda a aparência do conjunto.',
    'Decks': 'Ao planejar a área externa, compare o aspecto das opções de piso junto à piscina e ao paisagismo.'
  };
  const medida = lado => `${lado} x ${lado} cm`;
  function validarTexto(valor) {
    if (typeof valor !== 'string' || !valor.trim() || /^[\s]*[=+@-]|[\u0000-\u001f<>]/u.test(valor)) {
      throw new Error('Campo inválido no cadastro de produtos.');
    }
    return valor.normalize('NFC').trim();
  }
  function celula(valor) {
    return /[",\n\r]/u.test(valor) ? '"' + valor.replace(/"/g, '""') + '"' : valor;
  }
  function gerarCsvNuvemshop(modelos) {
    if (!Array.isArray(modelos) || !modelos.length) throw new Error('Escolha pelo menos um modelo.');
    const tabela = [campos];
    const codigos = new Set(), skus = new Set();
    for (const modelo of modelos) {
      const codigo = validarTexto(modelo.codigo);
      const ambiente = validarTexto(modelo.ambiente);
      const categoria = validarTexto(modelo.categoria);
      const descricao = validarTexto(modelo.descricao);
      if (!/^PD[A-Z]{1,2}\d{2}$/.test(codigo) || codigos.has(codigo)) {
        throw new Error('Código de modelo inválido ou duplicado.');
      }
      codigos.add(codigo);
      if (!Object.prototype.hasOwnProperty.call(uso, categoria)) throw new Error('Confira a categoria de ' + codigo);
      if (!Array.isArray(modelo.variantes) || modelo.variantes.length !== 3 ||
          [15, 30, 40].some(lado => !modelo.variantes.some(v => v.ladoCm === lado))) {
        throw new Error('Confira as medidas de ' + codigo);
      }
      const nome = `Placa demonstrativa ${codigo} | ${ambiente}`;
      const seo = nome.length <= 56 ? nome : `Placa ${codigo} | ${ambiente}`;
      const resumo = `${descricao} Peça uma cotação da placa ${codigo}.`;
      if (seo.length > 56 || resumo.length > 156) throw new Error('Revise o texto para buscadores de ' + codigo);
      const tags = ['placa demonstrativa', 'simulador de ambientes', categoria, ambiente, codigo]
        .map(s => s.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase()).join(',');
      const html = [
        `<p>${descricao}</p>`,
        `<p>${uso[categoria]}</p>`,
        '<p><strong>Medidas para cotação</strong> · 15 x 15 cm, 30 x 30 cm ou 40 x 40 cm.</p>',
        `<p>Para consultar valor, disponibilidade e prazo, informe o modelo ${codigo}, a medida, a quantidade e o CEP de entrega.</p>`
      ].join('').replace(/&/g, '&amp;');
      for (const {sku, ladoCm} of modelo.variantes) {
        if (sku !== codigo + '-' + ladoCm || skus.has(sku)) throw new Error('Confira o SKU de ' + codigo);
        skus.add(sku);
        // URL vazia = item novo. Dois preços zerados = sob consulta. Estoque
        // vendável bloqueado para o piloto, sem indicar saldo físico da fábrica.
        tabela.push([
          '', nome, categoria, 'Tamanho', medida(ladoCm), '0.00', '0.00', '0', sku,
          'NÃO', 'NÃO', html, tags, seo, resumo, 'Placas Demonstrativas', 'SIM'
        ]);
      }
    }
    return '\uFEFF' + tabela.map(linha => linha.map(celula).join(',')).join('\r\n') + '\r\n';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = gerarCsvNuvemshop;
  else globalThis.gerarCsvNuvemshop = gerarCsvNuvemshop;
})();
