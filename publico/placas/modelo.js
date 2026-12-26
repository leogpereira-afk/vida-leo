// O catálogo é estático. Somente o andamento da operação fica na ficha da empresa.
(() => {
  'use strict';
  const fases = [
    ['01', 'Base da operação', 'Dias 1 e 2', [
      ['catalogo','Conferir modelos e medidas','Comercial','Os códigos das placas vêm do catálogo. O sufixo de cada SKU identifica a medida em centímetros. Cada kit reúne placas de uma única medida.'],
      ['conta','Loja cadastrada na Nuvemshop','Direção','Plano Começo confirmado. Mensalidade da loja de R$ 0. Os produtos têm preço sob consulta. O cadastro manual dos produtos mantém o plano atual.'],
      ['fiscal','Validar a emissão pela Impresilk','Financeiro','Conferir a razão social, o CNPJ, os dados de recebimento e a emissão de uma nota de teste com a contabilidade. Separar o canal Placas Demonstrativas no controle da Impresilk.'],
      ['marca','Revisar fotos e aplicação da marca','Direção','Confira a aplicação da identidade escolhida, as autorizações de uso e as fotos dos produtos antes da publicação. Identifique as imagens ilustrativas.'],
      ['linha','Verificar o WhatsApp comercial','Direção','Abra o botão da loja e confira o recebimento no DDD 38. A automação depende de conexão empresarial e teste de transferência.']
    ]],
    ['02','Produto e preço','Dias 2 a 4',[
      ['amostra','Produzir e conferir uma amostra por medida','Produção','Testar o uso com uma amostra real de acabamento. Registrar material, espessura, áreas de demonstração, acabamento, capacidade, lote mínimo e prazo. Fotografar as peças em uso.'],
      ['custos','Aprovar custo e preço por variação','Financeiro','Somar insumos, perdas, mão de obra, embalagem e custos por pedido. Validar impostos, taxas, comissão, margem e faixas para quantidade antes de liberar cada preço.'],
      ['pacote','Testar embalagem e frete','Expedição','Medir o pacote fechado, pesar, proteger cantos e simular fretes para diferentes CEPs. Validar mais de uma peça por pedido e risco de avaria.']
    ]],
    ['03','Loja e atendimento','Dias 4 a 7',[
      ['importar','Publicar o catálogo sob consulta','Comercial','As 22 placas e os 12 kits estão disponíveis sob consulta em acrílico transparente de 3 mm, em 30 × 30 ou 40 × 40 cm. O cliente pede a cotação na página do produto.'],
      ['pagamento','Configurar recebimento, entrega e políticas','Financeiro','Conferir titularidade, conciliação, taxas, prazos, retirada, privacidade, trocas e devoluções com os responsáveis. Simular compra e cancelamento antes da venda direta.'],
      ['ia','Testar o atendimento no simulador','Comercial','Comece com atendimento humano e zero respostas cobradas. Revise a biblioteca, as transferências e o roteiro de 15 conversas em modo de teste antes de considerar a ativação do Nuvem Chat.'],
      ['perfil','Preparar o Instagram da marca','Marketing','Confirmar o nome disponível, ativar autenticação em duas etapas, configurar a bio e revisar os carrosséis da aba Instagram. Testar o link da bio no celular.']
    ]],
    ['04','Piloto e abertura','Dias 8 a 10',[
      ['piloto','Acompanhar as primeiras cotações','Direção','Confira a chegada das consultas, o prazo de resposta e a disponibilidade das placas. Mantenha atendimento manual até aprovar a linha e os custos da IA.'],
      ['teste','Percorrer o fluxo como cliente','Comercial','Entrar pela bio, consultar modelos, pedir orçamento e testar a transferência. Para venda direta, validar o total, o frete, o pagamento confirmado na plataforma, a nota, a produção e o rastreio.'],
      ['abrir','Liberar os demais produtos aprovados','Direção','Só liberar a venda direta das variações com ficha, disponibilidade, preço e logística aprovados. Manter o restante oculto ou sob consulta. Revisar os primeiros atendimentos diariamente.']
    ]],
    ['05','Primeiro mês','Dias 11 a 30',[
      ['publico','Testar abordagens por segmento','Marketing','Começar por lojas de pisos, marmorarias e marcenarias. Demonstrar com amostras reais. Registrar qual conteúdo gerou cada orçamento antes de decidir sobre mídia paga.'],
      ['revisao','Revisar o resultado por semana','Direção','Apurar pedidos pagos, orçamentos, conversão por origem, ticket médio, margem após taxas e frete, tempo até resposta humana, avarias e custo de IA por venda. Ajustar biblioteca, preço e catálogo.']
    ]]
  ];
  const etapas = ['Consulta','Cotação enviada','Aguardando pagamento','Pagamento conferido','Produção','Expedição','Entregue','Cancelado'];
  const origens = ['WhatsApp','Instagram','Nuvemshop','Outro'];
  const tarefas = fases.flatMap(f=>f[3]);
  const canais = {instagram:'placasdemonstrativas.shop',telefone:'38998647971',loja:''};
  const inicial = () => ({versao:1, tarefas:{catalogo:true,conta:true}, canais:{...canais}, itens:{}, pedidos:[]});
  function conferir(ok, msg='Dados de Placas Demonstrativas inválidos. Confira a cópia antes de continuar.') {
    if (!ok) throw new Error(msg);
  }
  const objeto = x=> x!==null && typeof x==='object' && !Array.isArray(x);
  const campos = (obj,lista) => objeto(obj) && Object.keys(obj).every(k=>lista.includes(k)) && lista.every(k=>Object.hasOwn(obj,k));
  const txt = (s,n)=>typeof s==='string' && s.length<=n && !/[\x00-\x1f]/.test(s);
  const valor = n=>n===null || (Number.isSafeInteger(n) && n>=0 && n<=999999999);
  const codigos=["PDP04", "PDP05", "PDP09", "PDP12", "PDP13", "PDE01", "PDE02", "PDF01", "PDF02", "PDTI01", "PDTI02", "PDC01", "PDM01", "PDM02", "PDM03", "PDM04", "PDA01", "PDA02", "PDA03", "PDA04", "PDDO01", "PDDO02",
    ...Array.from({length:12},(_,i)=>'KIT'+String(i+1).padStart(2,'0'))];
  // Apenas para validar a leitura do arquivo antigo. O CRM de 3 mm usa crm-catalogo.mjs.
  const skusCatalogo=new Set(codigos.flatMap(c=>[15,30,40].map(l=>c+'-'+l)));
  const skuValido = sku => skusCatalogo.has(sku);
  function validarCanais(c) {
    conferir(campos(c,Object.keys(canais)));
    conferir(txt(c.telefone,11) && (!c.telefone || /^(?:11|38)9\d{8}$/.test(c.telefone)),'Use um celular com DDD 38 ou 11, incluindo o 9 e os oito dígitos seguintes.');
    conferir(txt(c.instagram,30) && (!c.instagram || /^(?!\.)(?!.*\.\.)(?!.*\.$)[a-z\d._]+$/i.test(c.instagram)),'Confira o nome do perfil do Instagram.');
    let url;
    try { url = new URL(c.loja); } catch {}
    conferir(txt(c.loja,250) && (!c.loja || (url?.protocol==='https:' && !url.username && !url.password && !url.port && url.hostname.includes('.') && !url.search && !url.hash)),'Informe o endereço público da loja com https e sem parâmetros.');
  }
  function validar(d) {
    const chaves=Object.keys(inicial());
    if(objeto(d) && Object.hasOwn(d,'marca')) {
      conferir(typeof d.marca==='string' && /^[a-z0-9]{1,32}$/.test(d.marca));
      chaves.push('marca');
    }
    conferir(campos(d,chaves) && d.versao===1);
    conferir(objeto(d.tarefas) && Object.entries(d.tarefas).every(([k,v])=>tarefas.some(t=>t[0]===k) && typeof v==='boolean'));
    validarCanais(d.canais);
    conferir(objeto(d.itens));
    for (const [sku,v] of Object.entries(d.itens)) {
      conferir(skuValido(sku) && campos(v,['custo','preco','peso','prazo','taxas','embalagem','material']));
      conferir(valor(v.preco) && v.preco!==0 && valor(v.custo) && valor(v.peso) && v.peso!==0 && valor(v.prazo) && (v.prazo===null||v.prazo<=365));
      conferir(valor(v.taxas) && (v.taxas===null || v.taxas<=10000) && txt(v.embalagem,60) && txt(v.material,110));
    }
    const os=new Set(), ids = new Set(), referencias = new Set();
    conferir(Array.isArray(d.pedidos) && d.pedidos.length<=5000);
    for (const p of d.pedidos) {
      conferir(campos(p,['id','criado','ref','origem','etapa','total','linhas','retorno',...(Object.hasOwn(p,'crm')?['crm']:[])]));
      if(Object.hasOwn(p,'crm')){
        const c=p.crm;
        conferir(campos(c,['aprovado','os','responsavel','nota'])&&typeof c.aprovado==='boolean'&&txt(c.os,20)&&/^\d*$/.test(c.os)&&txt(c.responsavel,45)&&txt(c.nota,240));
        conferir(!etapas.slice(3,7).includes(p.etapa)||c.aprovado,'Confirme a medida e a composição com o cliente.');
        if(c.os){conferir(!os.has(c.os),'OS já vinculada a outro pedido.');os.add(c.os)}
      }
      conferir(txt(p.id,50) && /^[a-z0-9-]+$/i.test(p.id) && !ids.has(p.id) && Number.isSafeInteger(p.criado) && p.criado>0 && p.criado<8640000000000000);ids.add(p.id);
      conferir(txt(p.ref,70) && p.ref.trim() && origens.includes(p.origem) && etapas.includes(p.etapa));
      const ref=p.ref.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      conferir(!referencias.has(ref),'Confira as referências repetidas de orçamentos.');
      referencias.add(ref);
      conferir(valor(p.total) && p.total!==0 && (!etapas.slice(1,7).includes(p.etapa) || p.total>0),'Confirme o valor da proposta antes de avançar.');
      conferir(txt(p.retorno,10) && (!p.retorno || /^\d{4}-\d{2}-\d{2}$/.test(p.retorno)));
      if(p.retorno){
        const dt = new Date(p.retorno+'T00:00:00Z');
        conferir(Number.isFinite(dt.valueOf()) && dt.toISOString().slice(0,10)===p.retorno,'Confira a data de retorno.');
      }
      conferir(Array.isArray(p.linhas) && p.linhas.length<=skusCatalogo.size && (p.linhas.length>0 ||
        (p.crm&&!p.crm.aprovado&&!p.crm.os&&p.total===null&&['Consulta','Cancelado'].includes(p.etapa))));
      const skus = new Set();
      for(const l of p.linhas){
        conferir(campos(l,['sku','qtd']) && skuValido(l.sku) && !skus.has(l.sku) && Number.isInteger(l.qtd) && l.qtd>0 && l.qtd<=99999,'Confira as quantidades e reúna itens do mesmo SKU em uma linha.');
        skus.add(l.sku);
      }
    }
    return d;
  }
  function centavos(entrada) {
    const n=String(entrada).trim();
    if(!n) return null;
    conferir(/^\d{1,7}([.,]\d{1,2})?$/.test(n),'Use valores positivos, com até duas casas decimais e sem separador de milhar.');
    return Math.round(Number(n.replace(',','.'))*100);
  }
  const tarifas={Começo:[0,65],Essencial:[7900,55],Impulso:[18900,45],Escala:[49900,35]};
  function custos(plano,n) {
    conferir(Object.hasOwn(tarifas,plano) && Number.isInteger(n) && n>=0 && n<=1000000,'Confira a quantidade de respostas.');
    const [mensal,unitario]=tarifas[plano];
    return mensal+n*unitario;
  }
  globalThis.PDModelo={codigos,fases,etapas,origens,tarefas,inicial,validar,centavos,custos,planos:Object.keys(tarifas)};
})();
