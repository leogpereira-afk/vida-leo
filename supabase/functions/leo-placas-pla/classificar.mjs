// Triagem supervisionada local, sem geração de texto. O único resultado é uma classe.
// Exemplos sintéticos. Não há retreinamento, histórico de conversas ou acesso à rede.
const treino={
  consulta:[
    'oi boa tarde','Olá, gostaria de informações','Olá, estou olhando as amostras','olá bom dia','oi gostaria de conhecer as opções','boa noite, tudo bem',
    'como funciona a placa','mostre como funciona','como usar a amostra','qual tamanho da amostra',
    'quais os modelos do catálogo','me envie o catálogo','quero o catálogo de modelos',
    'modelos para comparar acabamentos','quais acabamentos posso usar','como demonstrar acabamentos',
    'posso demonstrar no showroom','como apresentar o produto','o acrílico é transparente',
    'avulsas ou kits de demonstração','como comparar as cores','quais as medidas disponíveis',
    'quero informações sobre medidas','quais tamanhos podem mostrar','qual o tamanho de cada modelo',
    'como mostrar amostras','me explica como funciona o modelo','opções de acabamento','comparar a cor da minha amostra',
    'catálogo de pisos para o balcão','mostrar amostras de MDF','qual modelo vai na cozinha',
    'acabamento da bancada','modelo de tinta','escolher o enxoval','como mostrar deck e fachada',
    'me mostre a cortina e a pedra','fiquei interessado nas opções',
    'mais informações sobre a placa','tenho interesse em uma demonstração',
    'tenho interesse no produto','muito interesse em conhecer a marca',
    'quero informações dos produtos','tenho interesse em conhecer as peças'
  ],
  preco:[
    'qual o preço unitário','o preço da dupla','quanto fica','quanto custa cada peça',
    'quanto vocês cobram','valor total','qual o valor unitário','me fala o valor',
    'ver tabela de preços','quanto sai o kit','vocês têm tabela de valores',
    'custo da entrega','preço com frete','quanto fica com o frete','qual o custo por unidade',
    'tem custo de frete','valores dos conjuntos','manda os preços','frete para entregar','sai por quanto'
  ],
  cotacao:[
    'faça uma cotação','cotação de produtos','montar orçamento','preciso de uma proposta',
    'pode orçar as peças','quero um orçamento','orçamento para revenda','envie proposta comercial',
    'como faço para cotar','cotação para compra','quero cotar','preciso orçar','cotar em conjunto',
    'gostaria de receber uma proposta','pode montar proposta','enviar cotação formal',
    'preparar orçamento da loja','pode cotar essa referência','uma cotação para eventos','orçar para minha empresa'
  ],
  humano:[
    'preciso de atendimento humano','me transfira para um humano','quero falar com gente',
    'chame um atendente','atendente por favor','conversar com uma pessoa','preciso falar com uma pessoa',
    'quero um vendedor','quero conversar com seu vendedor','atendimento de verdade',
    'transfira para a equipe','chama a equipe comercial','pode passar para o comercial',
    'preciso de ajuda do atendente','falar com a gerência','me coloque com uma vendedora',
    'me liga um consultor','passa para o responsável','me dá suporte humano','chama alguém da equipe'
  ],
  pagamento:[
    'já paguei','paguei o boleto','pagamento feito','fiz a transferência','confirmar a transferência',
    'pagamento via pix','envia a chave pix','meu pix caiu','banco debitou duas vezes','já transferi',
    'está no débito','houve débito na conta','foi debitado','meu cartão foi cobrado',
    'enviei comprovante','comprovante da transferência','pagamento no cartão','banco fez a cobrança',
    'conferir o depósito','caiu o depósito','como pagar o boleto','meu pagamento no banco'
  ],
  reclamacao:[
    'chegou quebrada','produto quebrado','a peça está trincada','minha placa veio trincada',
    'veio com defeito','chegou com avaria','veio errado','quero devolver a mercadoria',
    'devolver a compra','comprei errado','não recebi o produto','não recebi a compra',
    'o pedido não chegou','favor cancelar','quero cancelar o pedido','quero meu dinheiro de volta',
    'estorno do pagamento','preciso do estorno','pedido de reembolso','reclamação da entrega',
    'quero registrar uma reclamação','recebi danificado','houve atraso','tive um problema com o pedido'
  ]
};
const ignorar=new Set('a agora algo aqui as ate avulsa avulsas banco bem chame cliente com comercial como compra conjunto conjuntos consegue da das de do dos dupla e em entrega envie equipe errada essa essas esse esta este eu falar favor fazer foi gostaria hoje isso kit kits ligar loja manda mandar me meu minha na nada nas no nos o os para peca pecas pedido placa placas pode por posso pra preciso produto produtos quais qual queria quero receber recebi se seria seu seus sim sua tambem tem tenho tinha tudo um uma unidade unidades ver vezes voce voces'.split(' '));
function palavras(texto){
  const normal=texto.normalize('NFKD').replace(/\p{M}|\p{Cf}/gu,'').toLowerCase()
    .replace(/\bnao (?:recebi|chegou|veio)\b/g,'naoentregue')
    .replace(/\bquanto(?:s|as)\b/g,'quantidade')
    .replace(/\b(?:oi|ola|opa)\b/g,'saudacao')
    .replace(/\binteressad[ao]s?\b/g,'interesse')
    .replace(/\b(?:pisos?|mdf|cozinha|tintas?|cortinas?|enxoval|pedras?|bancadas?|fachadas?|decks?)\b/g,'material')
    .replace(/\b(modelo|amostra|acabamento|tamanho|medida)s\b/g,'$1');
  const termos=normal.match(/[a-z]+/g)||[];
  // Uma ocorrência por termo limita o peso de repetições, inclusive em spam.
  return new Set(termos.filter(w=>w.length>1&&!ignorar.has(w)));
}

// Naive Bayes multinomial. Prior uniforme por classe, suavização aditiva.
// Os pesos são calculados uma vez por instância, só com o corpus acima.
const vocabulario=new Set();
const classes=Object.entries(treino).map(([tipo,frases])=>{
  const contagem=new Map();
  let total=0;
  for(const frase of frases)for(const termo of palavras(frase)){
    vocabulario.add(termo);
    contagem.set(termo,(contagem.get(termo)||0)+1);
    total++;
  }
  return {tipo,contagem,total};
});
const alfa=0.25;
const pesos=new Map([...vocabulario].map(w=>[w,classes.map(({contagem,total})=>
  Math.log(((contagem.get(w)||0)+alfa)/(total+alfa*vocabulario.size)))]));
const saida=tipo=>({tipo});
export function classificar(texto){
  if(typeof texto!=='string'||!texto.trim()||texto.length>1500)return saida('humano');
  const termos=palavras(texto);
  if(termos.size>1)termos.delete('saudacao');
  // Nomes de materiais sozinhos indicam consulta. Dê prioridade ao pedido explícito.
  if(termos.size>1)termos.delete('material');
  const log=classes.map(()=>0);
  let usados=0;
  for(const w of termos){
    const vetor=pesos.get(w);
    if(!vetor)continue;
    usados++;
    for(let i=0;i<log.length;i++)log[i]+=vetor[i];
  }
  // Pendências de maior risco prevalecem quando uma mensagem tem mais de uma intenção.
  const tem=(...lista)=>lista.some(w=>termos.has(w));
  if(tem('estorno','reembolso','naoentregue','avaria','reclamacao','defeito','cancelar','devolver'))return saida('reclamacao');
  if(tem('comprovante','paguei','pix','debito','debitou','debitado','transferi','transferencia','boleto'))return saida('pagamento');
  if(tem('humano','atendente','vendedor','vendedora','gerencia','responsavel'))return saida('humano');
  if(!usados)return saida('outro');
  const ordem=log.map((p,i)=>({p,tipo:classes[i].tipo})).sort((a,b)=>b.p-a.p);
  const [primeiro,segundo]=ordem;
  const confianca=1/ordem.reduce((s,c)=>s+Math.exp(c.p-primeiro.p),0);
  // Os limiares são heurísticas de rejeição, não uma garantia de acerto.
  if(confianca<0.53||primeiro.p-segundo.p<Math.log(2)||usados*5<termos.size)return saida('outro');
  return saida(primeiro.tipo);
}
