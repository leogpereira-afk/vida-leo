// Inteligência da marca de 25/12/2026. Atualize pelo gerador scripts/gerar-placas-crm.mjs.
const ofertas = [
  // Início dos dados públicos
  ["PDP04","Banheiro com box dourado","Pisos e revestimentos",["PDP04"]],
  ["PDP05","Banheiro com banheira","Pisos e revestimentos",["PDP05"]],
  ["PDP09","Piscina com jardim","Pisos e revestimentos",["PDP09"]],
  ["PDP12","Sala com sofá claro","Pisos e revestimentos",["PDP12"]],
  ["PDP13","Sala de jantar integrada","Pisos e revestimentos",["PDP13"]],
  ["KIT01","Pisos em cinco ambientes","Pisos e revestimentos",["PDP12","PDP13","PDP04","PDP05","PDP09"]],
  ["KIT09","Dupla de pisos para o balcão","Pisos e revestimentos",["PDP12","PDP04"]],
  ["PDA01","Cozinha em L","Marcenarias e planejados",["PDA01"]],
  ["PDA02","Cozinha com nichos","Marcenarias e planejados",["PDA02"]],
  ["PDA03","Cozinha com bancada de madeira","Marcenarias e planejados",["PDA03"]],
  ["PDA04","Guarda-roupa espelhado","Marcenarias e planejados",["PDA04"]],
  ["KIT07","Armários de cozinha e quarto","Marcenarias e planejados",["PDA01","PDA02","PDA03","PDA04"]],
  ["KIT10","Dupla de armários para marcenaria","Marcenarias e planejados",["PDA01","PDA04"]],
  ["PDM01","Área gourmet","Marmorarias e bancadas",["PDM01"]],
  ["PDM02","Ilha com duas banquetas","Marmorarias e bancadas",["PDM02"]],
  ["PDM03","Ilha com pendentes pretos","Marmorarias e bancadas",["PDM03"]],
  ["PDM04","Mesa de jantar retangular","Marmorarias e bancadas",["PDM04"]],
  ["KIT06","Mesas e bancadas","Marmorarias e bancadas",["PDM01","PDM02","PDM03","PDM04"]],
  ["KIT11","Cozinha planejada","Marmorarias e bancadas",["PDA02","PDM02"]],
  ["PDTI01","Sala de estar","Tintas",["PDTI01"]],
  ["PDTI02","Banheiro com espelho","Tintas",["PDTI02"]],
  ["KIT04","Tintas para sala e banheiro","Tintas",["PDTI01","PDTI02"]],
  ["PDC01","Janela com cortinas","Cortinas e tecidos",["PDC01"]],
  ["KIT05","Cortinas e roupa de cama","Cortinas e tecidos",["PDC01","PDE01"]],
  ["PDE01","Cama de casal","Enxoval de cama e mesa",["PDE01"]],
  ["PDE02","Mesa com toalha","Enxoval de cama e mesa",["PDE02"]],
  ["KIT02","Enxoval de cama e mesa","Enxoval de cama e mesa",["PDE01","PDE02"]],
  ["PDF01","Casa com piscina","Fachadas",["PDF01"]],
  ["PDF02","Sobrado com jardim","Fachadas",["PDF02"]],
  ["KIT03","Fachadas residenciais","Fachadas",["PDF02","PDF01"]],
  ["PDDO01","Piscina residencial","Decks e áreas de piscina",["PDDO01"]],
  ["PDDO02","Deck com guarda-sóis","Decks e áreas de piscina",["PDDO02"]],
  ["KIT08","Decks de piscina","Decks e áreas de piscina",["PDDO01","PDDO02"]],
  ["KIT12","Piscina e área gourmet","Decks e áreas de piscina",["PDDO01","PDP09","PDM01"]],
  // Fim dos dados públicos
];

export const catalogo_skus = Object.freeze(ofertas.flatMap(([codigo, nome, segmento, pecas]) =>
  [30, 40].map(lado => Object.freeze({
    sku: codigo + '-' + lado, codigo, nome, segmento, lado, espessura: 3,
    componentes: Object.freeze(pecas.map(peca => peca + '-' + lado))
  }))
));
const indice = new Map(catalogo_skus.map(produto => [produto.sku, produto]));

export function obterSKU(sku) {
  const produto = indice.get(sku);
  if (!produto) throw new Error('SKU fora do catálogo oficial de 3 mm. Selecione 30 × 30 ou 40 × 40 cm.');
  return produto;
}

const positivo = valor => Number.isSafeInteger(valor) && valor > 0;

function conferir(linhas) {
  if (!Array.isArray(linhas)) throw new Error('Confira os itens da cotação.');
  const comerciais = new Set(), pecas = new Map();
  let total = 0;
  for (const linha of linhas) {
    const produto = obterSKU(linha?.sku);
    if (comerciais.has(produto.sku)) throw new Error('SKU repetido. Reúna as unidades em uma única linha.');
    comerciais.add(produto.sku);
    if (!positivo(linha.qtd)) throw new Error('Informe uma quantidade inteira e positiva para cada placa ou kit.');
    for (const campo of ['espessura', 'espessura_mm', 'espessuraMm']) {
      if (Object.hasOwn(linha, campo) && linha[campo] !== produto.espessura) {
        throw new Error('A espessura diverge de 3 mm. Produção bloqueada para revisão humana.');
      }
    }
    for (const campo of ['lado', 'lado_cm', 'ladoCm']) {
      if (Object.hasOwn(linha, campo) && linha[campo] !== produto.lado) {
        throw new Error('Medida diferente do SKU. Confira a linha antes de avançar.');
      }
    }
    total += linha.qtd * produto.componentes.length;
    if (!Number.isSafeInteger(total)) throw new Error('O total de peças ultrapassa o limite de contagem.');
    for (const sku of produto.componentes) pecas.set(sku, (pecas.get(sku) ?? 0) + linha.qtd);
  }
  return {pecas, total};
}

export function separar(linhas) {
  return Array.from(conferir(linhas).pecas, ([sku, qtd]) => ({sku, qtd}));
}

// Texto transitório para revisão no canal privado. O CEP não faz parte da ficha.
export function resumoPla(linhas, {entrega=false, cep='', versao=1}={}) {
  const {total} = conferir(linhas);
  if (!total) throw new Error('Inclua pelo menos uma placa ou kit para conferir a cotação.');
  if (!positivo(versao)) throw new Error('Confira a versão da cotação.');
  if (typeof entrega !== 'boolean') throw new Error('Confirme se haverá entrega.');
  const texto = [`Aqui é o Plá! Vamos conferir a versão ${versao} da sua cotação?`, ''];
  for (const {sku, qtd} of linhas) {
    const {lado, nome, componentes} = obterSKU(sku);
    texto.push(`• ${qtd} × ${sku} (${nome}) de ${lado} × ${lado} cm`);
    if (componentes.length > 1) {
      const lista = componentes.map(id => `1 ${id} (${obterSKU(id).nome})`);
      const ultima = lista.pop();
      texto.push(`  Cada kit inclui ${lista.join(', ')} e ${ultima}.`);
    }
  }
  texto.push('', `Ao todo, ${total} ${total === 1 ? 'placa' : 'placas'} de acrílico transparente de 3 mm.`);
  if (entrega) {
    if (typeof cep !== 'string' || !/^\d{5}-?\d{3}$/.test(cep) || /^00000-?000$/.test(cep)) {
      throw new Error('Confira o CEP de entrega no canal privado e informe os oito dígitos.');
    }
    texto.push(`Entrega no CEP ${cep.slice(0, 5)}-${cep.slice(-3)}. Preço, frete e prazo sob consulta.`);
  } else {
    texto.push('Preço e prazo sob consulta.');
  }
  texto.push('É isso que você quer cotar?');
  return texto.join('\n');
}
