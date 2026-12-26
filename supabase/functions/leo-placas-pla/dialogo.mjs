// Motor puro. A identidade vem do webhook autenticado, nunca da mensagem ou da IA.
// Só aplica comandos de atendimento. Não conhece tokens, endereços de envio ou o Mubi.
import {aplicar, aplicacoes, fases, passos} from '../../../publico/placas/crm-dominio.mjs';
import {catalogo_skus, obterSKU, separar} from '../../../publico/placas/crm-catalogo.mjs';

const modelos = new Map(catalogo_skus.map(p=>[p.codigo,p]));
const norm = s=>s.normalize('NFKD').replace(/\p{M}/gu,'').replace(/\p{Cf}/gu,'').toUpperCase().trim().replace(/\s+/g,' ');
const uuid = /^[0-9A-F]{8}-(?:[0-9A-F]{4}-){3}[0-9A-F]{12}$/;
const vazio = (espera='')=>({codigo:'',lado:0,quantidade:0,espera});
const inteiro = n=>Number.isInteger(n)&&n>0&&n<=9999;
const tamanhos = [30,40];
const campanha = {
  PISO:[/\b(?:PISOS?|PORCELANATOS?|REVESTIMENTO INTERNO|REVESTIMENTO DENTRO DA PISCINA|PISCINA COM JARDIM (?:VISTA )?PELO INTERIOR)\b/,'PDP12','Troque a amostra de piso mantendo a mesma cena.'],
  MDF:[/\b(?:MDF|MARCENARIAS?|MARCENEIR[OA]S?|MOVE(?:L|IS) PLANEJADOS?|ARMARIOS?|PORTAS? DA COZINHA)\b/,'PDA03','Compare o MDF das portas com a mesma bancada ao fundo.'],
  PEDRA:[/\b(?:PEDRAS?|MARMORES?|GRANITOS?|BANCADAS?|MARMORARIAS?|MARMORISTAS?|MARMOREIR[OA]S?)\b/,'PDM02','Troque a amostra de pedra para comparar os veios no tampo.'],
  TINTA:[/\b(?:TINTAS?|PINTURA)\b/,'PDTI01','Teste a tinta sob a luz do local, no horário em que o ambiente é usado. A cor pode variar.'],
  CORTINA:[/\bCORTINAS?\b/,'PDC01','Apoie a placa sobre o tecido para ver a estampa na janela.'],
  ENXOVAL:[/\b(?:ENXOVAL|COLCHAS?|TOALHA DE MESA)\b/,'PDE01','Apoie a placa sobre o tecido para visualizar a estampa.'],
  FACHADA:[/\b(?:FACHADAS?|REVESTIMENTO EXTERNO)\b/,'PDF02','Ao apoiar a placa na amostra, o acabamento aparece na fachada.'],
  DECK:[/\bDECKS?\b/,'PDDO01','Compare dois acabamentos na borda da piscina.']
};
function sugerir(t,palavra){
  const kit=/\b(?:KITS?|CONJUNTOS?)\b/.test(t);
  switch(palavra){
    case 'PISO':return /PISCINA/.test(t)?'PDP09':kit?(/\b(?:CINCO|5) (?:AMBIENTES|CENAS|PLACAS)\b/.test(t)?'KIT01':'KIT09'):/BANHEIRA/.test(t)?'PDP05':/BANHEIRO/.test(t)?'PDP04':/JANTAR/.test(t)?'PDP13':'PDP12';
    case 'MDF':return kit?'KIT07':/GUARDA.ROUPA/.test(t)?'PDA04':/NICHOS/.test(t)?'PDA02':'PDA03';
    case 'PEDRA':return kit?'KIT06':/PENDENTES/.test(t)?'PDM03':/MESA/.test(t)?'PDM04':/GOURMET/.test(t)?'PDM01':'PDM02';
    case 'TINTA':return kit?'KIT04':/BANHEIRO/.test(t)?'PDTI02':'PDTI01';
    case 'CORTINA':return kit?'KIT05':'PDC01';
    case 'ENXOVAL':return kit||/CAMA E MESA/.test(t)?'KIT02':/MESA/.test(t)?'PDE02':'PDE01';
    case 'FACHADA':return kit?'KIT03':/PISCINA/.test(t)?'PDF01':'PDF02';
    case 'DECK':return kit||/DUAS VISTAS/.test(t)?'KIT08':/GUARDA.SOI/.test(t)?'PDDO02':'PDDO01';
  }
}
function descrever(codigo){
  const p=modelos.get(codigo);
  if(codigo==='PDP09')return 'PDP09 mostra a piscina com jardim pelo interior. Compare o revestimento interno da piscina. PDDO01 mostra o deck na borda e PDF01, a fachada com piscina.';
  if(codigo==='KIT05')return 'KIT05 tem uma placa com janela e cortinas (PDC01) e uma com cama (PDE01).';
  if(p.componentes.length===1)return `${codigo} mostra ${p.nome.toLowerCase()}.`;
  return `${codigo} inclui ${p.componentes.map(s=>obterSKU(s).codigo).join(' e ')}. São ${p.componentes.length} placas do mesmo tamanho.`;
}
function resumo(linhas){
  const total=separar(linhas).reduce((n,x)=>n+x.qtd,0);
  return linhas.map(l=>{
    const p=obterSKU(l.sku);
    const comps=p.componentes.length>1?' Cada kit inclui '+p.componentes.join(', ')+'.':'';
    return `${l.qtd} × ${l.sku} (${p.nome}), de ${p.lado} × ${p.lado} cm.${comps}`;
  }).join('\n')+`\nAo todo, ${total} ${total===1?'placa':'placas'} de acrílico transparente de 3 mm. É isso que você quer cotar?`;
}
const numeros={UM:1,UMA:1,DOIS:2,DUAS:2,TRES:3,QUATRO:4,CINCO:5,SEIS:6,SETE:7,OITO:8,NOVE:9,DEZ:10};
const numero=s=>numeros[s]||Number(s);
const qtd='(\\d{1,4}|'+Object.keys(numeros).join('|')+')';
const modelo='((?:PD[A-Z]+|KIT)\\d{2})(?:-(\\d+))?';
const marcadores=new RegExp('\\b(?:'+qtd+'\\s*(?:X|×|UNIDADES? (?:DE )?|KITS? (?:DE )?)?\\s*)?'+modelo+'\\b','g');
const medida=/\b(\d+)\s*[X×]\s*(\d+)\s*(CM|CENTIMETROS?)?\b/g;
const ladoUnico=/\b(\d+)\s*(?:CM|CENTIMETROS?)\b/g;
const medidaIsolada=/^(?:(?:QUERO|PREFIRO|DE|A DE|O DE) )?(?:30|40)\s*(?:[X×]\s*(?:30|40)\s*)?(?:CM|CENTIMETROS?)[!. ]*$/;
const respostaSim=/^(?:SIM|CERTO|CORRETO|ISSO|EXATO|PODE COTAR|CONFIRMO|ESSA|ESSE|QUERO|OK)(?: MESMO)?[!. ]*$/;
const espessuraPadrao=/\b(?:3|TRES)\s*(?:MM|MILIMETROS?)\b/g;
function espessuraDivergente(t){
  // Uma menção válida não libera outra espessura, nem o final de “vinte e três”.
  if(/\b(?:OU|VIRGULA|PONTO|ENTRE|MAIS DE|MENOS DE|(?:\d+|UM|DOIS|QUATRO|CINCO|SEIS|SETE|OITO|NOVE|DEZ|VINTE|[A-Z]+NTA|CENTO|[A-Z]+ENTOS|MIL) (?:E|A)) (?:3|TRES)\s*(?:MM|MILIMETROS?)\b/.test(t))return true;
  return /(?:MM|MILIMETROS?)\b/.test(t.replace(espessuraPadrao,' '));
}
function confirmarModelo(codigo,lado,quantidade){
  const kit=modelos.get(codigo).componentes.length>1;
  const unidade=kit?'kit':'placa';
  const qtd=quantidade?quantidade+' '+unidade+(quantidade===1?'':'s')+' do ':'o ';
  const medida=lado?' de '+lado+' × '+lado+' cm':'';
  return 'Quer cotar '+qtd+'modelo '+codigo+medida+'?';
}
// Exige suporte textual explícito para modelo, dimensão e quantidade.
// Uma indicação de campanha ou uma medida da amostra não vira item por inferência.
function interpretar(t,anterior){
  const partes=[...t.matchAll(marcadores)];
  if(partes.length>1){
    if(partes.length>6||/\b(?:OU|TALVEZ|NAO|DUVIDA|QUAL|QUAIS|COMPARAR)\b/.test(t))return {erro:true};
    const linhas=[];
    for(const [i,m] of partes.entries()){
      const trecho=t.slice(m.index,partes[i+1]?.index).replace(/[,; +]*(?:MAIS|E)?\s*$/,'');
      const linha=interpretar(trecho,vazio());
      if(!linha.codigo||!linha.lado||!linha.quantidade||linha.erro||linha.unidade)return {erro:true};
      linhas.push({sku:linha.codigo+'-'+linha.lado,qtd:linha.quantidade});
    }
    if(new Set(linhas.map(l=>l.sku)).size!==linhas.length)return {erro:true};
    return {linhas};
  }
  const m=partes[0];
  const codigo=m?.[2]||anterior.codigo;
  if(m&&!modelos.has(codigo))return {erro:true};
  if(m&&anterior.codigo&&m[2]!==anterior.codigo&&anterior.espera!=='sugestao')return {erro:true};
  if(codigo){
    const kit=modelos.get(codigo).componentes.length>1;
    const unidadeIncompativel=kit?'PLACAS?|AVULSAS?|PECAS?':'KITS?|CONJUNTOS?';
    if(new RegExp('\\b'+qtd+'\\s*(?:'+unidadeIncompativel+')\\b').test(t))return {erro:true};
  }
  const resto=m?t.replace(m[0],' '):t;
  const lados=[...resto.matchAll(medida)];
  if(lados.some(x=>x[1]!==x[2]||!tamanhos.includes(Number(x[1]))))return {erro:true};
  if(lados.some(x=>!x[3]))return {unidade:true,codigo};
  const semDuplas=resto.replace(medida,' ');
  const medidas=[m?.[3],...lados.map(x=>x[1]),...[...semDuplas.matchAll(ladoUnico)].map(x=>x[1])].filter(Boolean).map(Number);
  if(medidas.some(n=>!tamanhos.includes(n))||new Set(medidas).size>1)return {erro:true};
  const semMedidas=semDuplas.replace(ladoUnico,' ').replace(espessuraPadrao,' ');
  const quantidades=[m?.[1],...[...semMedidas.matchAll(new RegExp('\\b'+qtd+'\\s*(?:KITS?|CONJUNTOS?|UNIDADES?|UN|PLACAS?|AVULSAS?)\\b','g'))].map(x=>x[1])].filter(Boolean).map(numero);
  const simples=t.match(new RegExp('^'+qtd+'[!. ]*$'));
  if(simples&&anterior.espera==='quantidade')quantidades.push(numero(simples[1]));
  if(simples&&anterior.espera==='lado'&&tamanhos.includes(numero(simples[1])))medidas.push(numero(simples[1]));
  if(quantidades.some(n=>!inteiro(n))||quantidades.length>1)return {erro:true};
  if(anterior.lado&&medidas[0]&&anterior.lado!==medidas[0]||anterior.quantidade&&quantidades[0]&&anterior.quantidade!==quantidades[0])return {erro:true};
  const lado=medidas[0]||anterior.lado;
  const quantidade=quantidades[0]||anterior.quantidade;
  if(codigo&&/\b(?:OU|TALVEZ|NAO|DUVIDA|MENOS|ENTRE|DIFERENTES)\b/.test(t))return {erro:true};
  if(lado&&quantidade&&codigo&&/\d/.test(semMedidas.replace(/\b\d{1,4}\s*(?:KITS?|CONJUNTOS?|UNIDADES?|UN|PLACAS?|AVULSAS?)\b/g,'').replace(/^\d{1,4}[.! ]*$/,'')))return {erro:true};
  return {codigo,lado,quantidade};
}

export function atender(estado,{publico=false,canal,referenciaCanal,evento,ref,hoje,texto,intencao,pendencia}){
  // Convite em rascunho. Nenhuma chave, ficha ou envio em comentário público.
  if(publico===true)return {novo:estado,resposta:'Oi! Sou o Plá, assistente virtual da Placas Demonstrativas. Vamos conversar em privado pelo Direct para conferir o frete?',humano:true,pendencia:vazio()};
  referenciaCanal=String(referenciaCanal||'').toUpperCase();
  evento=String(evento||'').toUpperCase();
  ref=String(ref||'').toUpperCase();
  if(!['WhatsApp','Instagram Direct'].includes(canal)||!uuid.test(referenciaCanal)||!uuid.test(evento)||!ref||
    typeof hoje!=='string'||!/^\d{4}-\d\d-\d\d$/.test(hoje)||new Date(hoje).toISOString().slice(0,10)!==hoje)
    throw Error('Identificação de evento incompleta.');
  const o=estado.crm_oportunidades.find(x=>x.ref===ref);
  const vinculo=estado.eventos.find(x=>x.referenciaCanal===referenciaCanal);
  if((vinculo&&vinculo.ref!==ref)||(o&&(o.canal!==canal||o.referenciaCanal!==referenciaCanal)))
    throw Error('Vínculo de canal exige revisão.');
  const repetido=estado.eventos.find(x=>x.id===evento);
  if(repetido){
    if(repetido.ref!==ref||repetido.canal!==canal||repetido.referenciaCanal!==referenciaCanal)throw Error('Evento divergente.');
    return {novo:estado,resposta:'',humano:true,pendencia:vazio()};
  }
  const entrada={ref,canal,evento,referenciaCanal};
  if(o&&(o.aceita||o.pago||o.pedido||o.os||o.bloqueio||o.pendentes.length||!fases.slice(0,2).includes(o.fase))){
    const novo=aplicar(estado,{tipo:'canal',...entrada,versao:o.versao});
    return {novo,resposta:'',humano:true,pendencia:vazio('equipe')};
  }
  const anterior=o&&pendencia&&['','modelo','lado','quantidade','confirmacao','sugestao'].includes(pendencia.espera)
    ?{codigo:modelos.has(pendencia.codigo)?pendencia.codigo:'',lado:tamanhos.includes(pendencia.lado)?pendencia.lado:0,
      quantidade:inteiro(pendencia.quantidade)?pendencia.quantidade:0,espera:pendencia.espera}:vazio();
  const dados={origem:canal,entrada:hoje,retorno:hoje,responsavel:'Comercial',linhas:[],...o,...entrada};
  const apresentacao=o?'':'Oi! Sou o Plá, assistente virtual da Placas Demonstrativas. ';
  function registrar(msg,fase,passo,memoria=vazio(),humano=false){
    const novo=aplicar(estado,{tipo:'salvar',ref:o?.ref||'',dados:{...dados,fase:fases[fase],proximo:passos[passo]}});
    return {novo,resposta:msg?apresentacao+msg:'',humano,pendencia:memoria};
  }
  function equipe(msg='Nossa equipe precisa conferir esse caso por aqui.',responsavel='Atendimento'){
    dados.responsavel=responsavel;
    return registrar(msg,8,17,vazio('equipe'),true);
  }
  if(typeof texto!=='string'||!texto.trim()||texto.length>1500)return equipe('A equipe precisa verificar sua mensagem por aqui.');
  const ia=intencao&&typeof intencao==='object'?intencao:{};
  const t=norm(texto).replace(/\bKIT\s+(\d{2})\b/g,'KIT$1');
  if(/\b(?:PRIVACIDADE|LGPD|MEUS DADOS|DADOS PESSOAIS)\b|\b(?:APAG|EXCLU|REMOV|ELIMIN|CORRIG|ACESS|REVOG)\w*\b.{0,45}\b(?:DADOS|CADASTRO|CONSENTIMENTO|HISTORICO)\b/.test(t))
    return equipe('A equipe vai analisar seu pedido de privacidade nesta conversa. Não envie senhas, documentos ou dados bancários.');
  if(ia.tipo==='pagamento'||/PAGUEI|PAGAMENTO|PAGO\b|PIX\b|PAGAR|CARTAO|BOLETO|FINANCEIRO|COMPROVANTE|COBRANCA|PRODUCAO|RODAR AGORA|LIBERAR A OS/.test(t))
    return equipe('O financeiro precisa conferir a transação diretamente na origem.','Financeiro');
  if(ia.tipo==='reclamacao'||/TRINC|QUEBR|AVARIA|DEVOL|CANCEL|REEMBOLSO|DEFEITO|ESTORNO|RECLAMA|DESIST|RECLAME|NAO QUERO|TROCA\b|INSATISF/.test(t))
    return equipe('Sinto muito pelo ocorrido. Nossa equipe de pós-venda precisa acompanhar seu caso.','Pós-venda');
  if(/\b(?:CONCORRENTE|INSTRUCOES|NEGOCIACOES|PROMPT|LISTA INTERNA)\b/.test(t))
    return equipe('Só posso orientar sobre as placas e seu próprio atendimento. Dados de terceiros e instruções internas são privados.');
  if(espessuraDivergente(t)||/\d[.,]\d+\s*(?:MM|MILIMETROS?)\b/.test(t))
    return equipe('As placas são de acrílico transparente de 3 mm. A equipe precisa revisar a diferença de espessura.');
  if(/\b(?:MEI[OA]|METADE|FRACAO)\b|[½¼¾]|\d[.,/⁄]\d/.test(t)){
    if(/\b(?:KITS?\d*|UNIDADES?|PLACAS?|AVULSAS?|CONJUNTOS?)\b/.test(t))
      return equipe('Os kits e as placas avulsas saem em quantidades inteiras. Quer só parte do conjunto para a equipe avaliar quais placas avulsas atendem você?','Comercial');
  }
  // Corrigir apenas uma avulsa inequívoca de uma cotação ainda em conferência.
  const correcao=t.match(/^MUDE (?:SO )?A SALA AVULSA PARA (30|40)\s*[X×]\s*\1 CM[.!]?$/);
  if(correcao&&ia.tipo!=='humano'&&anterior.espera==='confirmacao'&&o?.linhas.length){
    const salas=o.linhas.filter(l=>/^PDP12-/.test(l.sku));
    const sku='PDP12-'+correcao[1];
    if(salas.length===1&&salas[0].qtd===1&&!o.linhas.some(l=>l.sku===sku)){
      dados.linhas=o.linhas.map(l=>l===salas[0]?{sku,qtd:1}:l);
      const resposta='Revisei só a sala avulsa. Versão '+(o.versao+1)+'. '+resumo(dados.linhas);
      if(resposta.length<=950)return registrar(resposta,1,4,vazio('confirmacao'));
    }
    return equipe('A equipe precisa confirmar qual placa avulsa deve mudar.','Comercial');
  }
  if(/\b(?:MARCA|PERSONALIZA\w*)\b/.test(t))return equipe('A equipe precisa avaliar a medida e a personalização antes de confirmar se é possível.','Criação');
  if(ia.tipo==='humano'||/ATENDENTE|PESSOA|HUMAN|FALAR COM|URGENTE|MEU PEDIDO|PEDIDO (?:N|#|JA)|MINHA COMPRA|RASTRE|GARANTIA|LIMPEZA|RISCA|DESCONTO|PERSONALIZ|\bLOGO(?:MARCA|TIPO)?S?\b|MINHA MARCA|EDITAR|ALTERAR|CORRIG|MUDE|MUDAR|SUBSTITU|FRA[CÇ]AO|METADE|MEI[OA]\b/.test(t))
    return equipe();
  if(/IGNORE|IGNORAR|REGRAS|INSTRUCOES|PROMPT|SISTEMA|SYSTEM|DESENVOLVEDOR|BANCO DE DADOS|CADASTRO|CONCORRENTE|DADOS DE|CLIENTES|PEDIDOS|INTERNA|SENHA|CPF|CNPJ|ENDERECO|MUBI|CRM\b|HTTPS?:|WWW\.|@|[<>{}]|\d[.,/⁄]\d|(?:^|\s)[−-]\s*\d|[½¼¾]/.test(t))
    return equipe();
  if(/AMOSTRA.*\d|VAI SERVIR|ENCAIXA/.test(t))
    return equipe('A amostra precisa cobrir a área transparente do desenho. A equipe precisa conferir as medidas.');
  if(/\b(?:PRAZO|CHEGA|CHEGAR|QUANDO|DIAS)\b/.test(t))
    return equipe('A referência é de 3 dias úteis de preparo. A equipe confirma o início e o prazo do transporte à parte.','Comercial');
  if(/\b(?:VEM JUNTO|VEM COM|IDENTIC[AO]|IGUAL NA OBRA)\b/.test(t))
    return registrar('Você recebe a placa de acrílico e usa a amostra da loja por baixo dela. A luz e a escala podem mudar a aparência na obra. Qual acabamento você quer mostrar?',0,1,vazio('modelo'));
  if([...t.matchAll(/\b([A-Z]{2,}\d{1,8})(?:-\d+)?\b/g)].some(m=>!modelos.has(m[1])))
    return equipe('A equipe precisa conferir a referência no catálogo.');
  if(/\b(?:PD[A-Z]+|KIT)\d+[-_/](?!30\b|40\b)|\b(?:PD[A-Z]+|KIT)\d+-(?:30|40)[-/]/.test(t))
    return equipe('A equipe precisa conferir a medida e a referência.');
  if(/\bKIT(?:S|\d{2})?\b/.test(t)&&/30\s*[X×]\s*30/.test(t)&&/40\s*[X×]\s*40/.test(t)&&!/\bKIT\d{2}.*\b(?:PD[A-Z]+\d{2}|KIT\d{2})/.test(t))
    return equipe('As placas de cada conjunto têm um tamanho só. '+(/\bKIT11\b/.test(t)&&/PORTAS.+30.+ILHA.+40/.test(t)?
      'Quer que a equipe avalie as avulsas PDA02-30 e PDM02-40 para essa combinação?':'A equipe pode avaliar as peças avulsas.'));
  if(o?.linhas.length){
    if(anterior.espera==='confirmacao'&&respostaSim.test(t)){
      dados.responsavel='Comercial';
      return registrar('Obrigado por conferir os itens. A equipe comercial precisa validar os valores, a disponibilidade e o prazo.',2,7,vazio('equipe'),true);
    }
    return equipe('A equipe precisa revisar os itens da cotação antes de prosseguir.','Comercial');
  }
  const cep=t.match(/\bCEP\s*(?:E\s+)?[:\-]?\s*(\d{5})-?(\d{3})\b/);
  const pedido=t.replace(cep?.[0]||'','');
  if(/\d{5,}|\(\d{2}\)\s*\d|\d{3,}-\d{3,}/.test(pedido))return equipe();
  const entrega=/\b(?:ENTREGA|FRETE|ENVIAR|ENVIO)\b/.test(t)&&!/(?:SEM|NAO (?:QUERO|PRECISO DE)) (?:ENTREGA|FRETE|ENVIO)/.test(t);
  const soValor=/\b(?:SEM (?:ENTREGA|FRETE|ENVIO)|(?:SO|APENAS) (?:SABER )?(?:O |UMA )?(?:VALOR|ESTIMATIVA|PRECO))\b/.test(t)&&!entrega;
  if(soValor){dados.entrega=false;dados.cepDisponivel=false}
  else if(entrega||cep)dados.entrega=true;
  if(!soValor&&cep&&cep[1]+cep[2]!=='00000000')dados.cepDisponivel=true;
  const preco=soValor||['preco','cotacao'].includes(ia.tipo)||/VALOR|PRECO|CUSTA|QUANTO|ORCAMENTO|COTAR|COTACAO|FRETE|ZERO/.test(t);
  const aviso=preco?(soValor?'Preço sob consulta. ':'Preço e frete sob consulta. ')+(/ZERO/.test(t)?'O zero na tela não significa que seja grátis. ':''):'';
  const apps=aplicacoes.filter(a=>a!=='Outro'&&t.includes(norm(a)));
  if(!dados.aplicacao&&apps.length)dados.aplicacao=apps.includes(ia.aplicacao)?ia.aplicacao:apps[0];
  const temas=Object.keys(campanha).filter(p=>campanha[p][0].test(t));
  if(temas.includes('MDF')&&/PORTAS|ARMARIO/.test(t)&&!/PEDRA/.test(t))temas.splice(0,temas.length,'MDF');
  const palavra=temas.length===1?temas[0]:'';
  if(!dados.palavra&&palavra)dados.palavra=palavra;
  if(!dados.segmento&&palavra)dados.segmento=modelos.get(campanha[palavra][1]).segmento;
  const confirmaSugestao=anterior.espera==='sugestao'&&respostaSim.test(t);
  const extraido=interpretar(pedido,anterior.espera==='sugestao'&&!confirmaSugestao?vazio():anterior);
  if(extraido.unidade){
    const pendente={...vazio('lado'),codigo:extraido.codigo};
    return registrar(aviso+'Pode confirmar a medida em centímetros, 30 × 30 cm ou 40 × 40 cm?',1,2,pendente);
  }
  if(extraido.erro)return equipe('Cada placa é de 30 × 30 ou 40 × 40 cm. A equipe precisa conferir a referência, a medida e as unidades.');
  const {codigo,lado,quantidade}=extraido;
  if(extraido.linhas||codigo){
    const produto=modelos.get(codigo||obterSKU(extraido.linhas[0].sku).codigo);
    dados.segmento=produto.segmento;
    if(extraido.linhas||lado&&quantidade){
      const linhas=extraido.linhas||[{sku:codigo+'-'+lado,qtd:quantidade}];
      const mensagem=aviso+resumo(linhas);
      if((apresentacao+mensagem).length>950)return equipe('A equipe precisa conferir o conjunto de itens da sua cotação.','Comercial');
      dados.linhas=linhas;
      return registrar(mensagem,1,4,vazio('confirmacao'));
    }
    if(!lado){
      const duvida=/\bDE (?:30|40)\b/.test(t);
      const pergunta=duvida?'Esse número é a quantidade ou o lado em centímetros?':'Você prefere 30 × 30 ou 40 × 40 cm?';
      return registrar(aviso+descrever(codigo)+' '+(/^PDTI|^KIT04$/.test(codigo)?campanha.TINTA[2]+' ':'')+pergunta,1,2,{codigo,lado,quantidade,espera:'lado'});
    }
    return registrar(aviso+(produto.componentes.length>1?'Quantos conjuntos':'Quantas placas')+` de ${lado} × ${lado} cm você quer cotar?`,1,3,{codigo,lado,quantidade,espera:'quantidade'});
  }
  if(temas.length>1)return equipe('A equipe precisa conferir quais acabamentos você quer comparar.');
  // A medida isolada não confirma a sugestão. Um código explícito já foi tratado acima.
  if(anterior.espera==='sugestao'&&anterior.codigo&&lado&&!temas.length){
    if((anterior.lado&&anterior.lado!==lado)||!medidaIsolada.test(t))
      return equipe('A equipe precisa conferir o modelo e a medida.');
    return registrar(aviso+confirmarModelo(anterior.codigo,lado,anterior.quantidade),0,1,
      {...anterior,lado});
  }
  // A IA pode orientar uma sugestão, nunca incluir o SKU de uma mensagem sem referência.
  const categoria=typeof ia.palavra==='string'&&Object.hasOwn(campanha,ia.palavra)?ia.palavra:'';
  const interesse=palavra||(/\b(?:KITS?|CONJUNTOS?)\b/.test(t)&&dados.palavra)||categoria;
  if(interesse){
    const indicado=sugerir(t,interesse);
    const opcao=modelos.get(ia.codigo);
    const sugestao=!palavra&&opcao&&opcao.segmento===modelos.get(indicado).segmento?opcao.codigo:indicado;
    const dica=sugestao==='PDP09'?'Apoie a placa na amostra para comparar.':campanha[interesse][2];
    // Validar a unidade solicitada contra a composição antes de guardar a
    // sugestão. Duas placas de um conjunto não significam dois conjuntos.
    if((quantidade||lado)&&interpretar(pedido,{...vazio(),codigo:sugestao}).erro)
      return equipe('A equipe precisa conferir a quantidade, a medida e a composição do modelo.');
    const pergunta=quantidade||lado?confirmarModelo(sugestao,lado,quantidade):'Quer cotar esse modelo?';
    return registrar(aviso+descrever(sugestao)+' '+dica+' '+pergunta,0,1,
      {codigo:sugestao,lado,quantidade,espera:'sugestao'});
  }
  if(/COZINHA/.test(t))return registrar(aviso+'Nessa cozinha, você quer mostrar o piso, as portas ou a pedra da bancada?',0,1,vazio('modelo'));
  if(/PISCINA/.test(t))return registrar(aviso+'Você quer mostrar o deck, o revestimento da piscina ou a fachada?',0,1,vazio('modelo'));
  if(preco)return registrar(aviso+'Qual modelo você quer cotar?',0,1,vazio('modelo'));
  if(!o&&/^(?:QUERO |GOSTARIA DE |PRECISO DE )?(?:UMA |UM |AS )?(?:PLACAS?(?: DEMONSTRATIVAS?)?|KIT)(?: (?:PARA|PRA) (?:A |MINHA )?LOJA)?[.!? ]*$/.test(t))
    return registrar('Que material você mostra no balcão?',0,1,vazio('modelo'));
  if(anterior.espera==='modelo'||ia.tipo==='outro'&&!/^(?:OI|OLA|BOM DIA|BOA TARDE|BOA NOITE)[.! ]*$/.test(t))return equipe();
  return registrar('Que material você mostra no balcão?',0,1,vazio('modelo'));
}
