// Fatura digital de cartão BTG: o resumo impresso é a referência para a leitura das duas colunas.
const meses = ['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const normal = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const numero = '(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2}';
const moeda = new RegExp('^(-?)\\s*(R\\$|US\\$)\\s*('+numero+')$');
const montante = m => (m[1] ? -1 : 1) * Number(m[3].replace(/[.,]/g,''));
const linha = new RegExp('^(\\d{2})\\s+([a-z]{3})\\s+(.+?)\\s+(-?\\s*(?:R\\$|US\\$)\\s*'+numero+')$','i');
const prefixoData = /^\d{2}\s+[a-z]{3}\b/i;
const cabecalho = /\bfatura de (\p{L}+) de (20\d{2})\b/u;
const incompleto = () => Error('A fatura BTG contém valores ou linhas que não puderam ser conciliados com o resumo. Confira o original.');
export function faturaBTG(texto) {
  const primeira=normal(texto.join(' '));
  return /\bbtg pactual\b/.test(primeira) && cabecalho.test(primeira);
}

function iso(ano,mes,dia) {
  const texto=[ano,mes,dia].map((v,i)=>String(v).padStart(i?2:4,'0')).join('-');
  const data=new Date(texto+'T12:00Z');
  if(!Number.isFinite(data.getTime())||data.toISOString().slice(0,10)!==texto)throw incompleto();
  return texto;
}
function ateReferencia(dia,mes,limite) {
  const ano=Number(limite.slice(0,4));
  const anterior=mes>Number(limite.slice(5,7)) || (mes===Number(limite.slice(5,7))&&dia>Number(limite.slice(8,10)));
  return iso(ano-(anterior?1:0),mes,dia);
}
function datasDaFatura(capa) {
  const texto=normal(capa.join(' '));
  const termo=cabecalho.exec(texto);
  const vence=/\bvencimento:\s*(\d{2})\/(\d{2})\b/.exec(texto);
  const periodo=/\bperiodo de compras:\s*(\d{2})\/(\d{2})\s+(?:ate|a)\s+(\d{2})\/(\d{2})\b/.exec(texto);
  if(!termo||!vence||!periodo||meses.indexOf(termo[1])+1!==+vence[2]) throw incompleto();
  const dueDate=iso(+termo[2],+vence[2],+vence[1]);
  const periodEnd=ateReferencia(+periodo[3],+periodo[4],dueDate);
  const periodStart=ateReferencia(+periodo[1],+periodo[2],periodEnd);
  if((Date.parse(periodEnd)-Date.parse(periodStart))/86400000>62)throw incompleto();
  return {month:dueDate.slice(0,7),dueDate,periodStart,periodEnd};
}
function lerResumo(pagina) {
  function valor(label) {
    const encontrados=pagina.flat().filter(l=>normal(l).startsWith(label+' ')).map(l=>normal(l).slice(label.length).trim().toUpperCase().match(moeda)).filter(Boolean);
    if(encontrados.length!==1 || encontrados[0][2]!=='R$')throw incompleto();
    return montante(encontrados[0]);
  }
  return {purchases:valor('total de compras e despesas dessa fatura'),credits:valor('total de creditos recebidos'),
    priorPayment:valor('total de pagamentos feitos pelo cliente'),priorBalance:valor('total da fatura anterior'),total:valor('total a pagar')};
}

export function lerFaturaBTG(capa,paginas) {
  const dates=datasDaFatura(capa);
  const indice=paginas.findIndex(p=>p.flat().some(l=>/^resumo da fatura atual\b/.test(normal(l))));
  if(indice<0)throw incompleto();
  const statement={type:'btg-card',...dates,...lerResumo(paginas[indice])};
  const rows=[],pendentes=[null,null];
  let compras=0,creditos=0,pago=0;
  function adicionar(desc,compra,amount,installment) {
    const chave=normal(desc);
    if(/^pagamento (?:da |de )?fatura\b/.test(chave)){
      if(amount>=0) throw incompleto();
      pago+=amount;
      return;
    }
    const cancelamento=/\b(cancelamento|estorno|reversao|devolucao|refund)\b/.test(chave);
    if(cancelamento && amount>0)throw incompleto();
    const kind=amount<0 ? (cancelamento?'estorno':'revisar') : 'compra';
    if(amount<0)creditos+=amount;
    else compras+=amount;
    rows.push({date:dates.dueDate,statementMonth:dates.month,...compra,desc,amount,kind,ref:'',...(installment?{installment}:{})});
  }
  for(const pagina of paginas.slice(indice+1)){
    for(const [coluna,linhas] of pagina.entries()){
      for(const valorDaLinha of linhas){
        const texto=valorDaLinha.replace(/\u2212/g,'-');
        const chave=normal(texto);
        if(/^conversao para real\b/.test(chave)){
          const m=texto.replace(/^.+?\s+[-–]\s+/,'').match(moeda);
          const p=pendentes[coluna];
          if(!p||!m||m[2]!=='R$')throw incompleto();
          // Na conversão de um crédito o sinal pode constar apenas no valor original.
          adicionar(p.desc,p.compra,p.negativo?-Math.abs(montante(m)):montante(m),p.parcela);
          pendentes[coluna]=null;
          continue;
        }
        if(!prefixoData.test(texto))continue;
        const m=texto.match(linha);
        if(!m||pendentes[coluna])throw incompleto();
        const mes=meses.findIndex(n=>n.slice(0,3)===normal(m[2]))+1;
        if(!mes)throw incompleto();
        const parcela=/\s+\((\d{1,3})\/(\d{1,3})\)$/.exec(m[3]);
        if(parcela&&(+parcela[1]<1||+parcela[1]>+parcela[2]))throw incompleto();
        const desc=(parcela?m[3].slice(0,parcela.index):m[3]).trim();
        if(!desc)throw incompleto();
        const valor=m[4].trim().match(moeda);
        if(!valor)throw incompleto();
        const data=ateReferencia(+m[1],mes,dates.periodEnd);
        // Uma parcela antiga pode anteceder o ciclo anual identificável pelo dia e mês.
        const compra=parcela&&+parcela[1]>12
          ? {purchaseDayMonth:m[1]+'/'+String(mes).padStart(2,'0')}
          : {purchaseDate:data};
        const numParcela=parcela?parcela[1]+'/'+parcela[2]:'';
        if(valor[2]==='US$')pendentes[coluna]={desc,compra,negativo:!!valor[1],parcela:numParcela};
        else adicionar(desc,compra,montante(valor),numParcela);
        if(rows.length>5000)throw Error('Use uma fatura de até 5.000 movimentos.');
      }
    }
  }
  if(!rows.length||pendentes.some(Boolean)||compras!==statement.purchases||creditos!==statement.credits||pago!==statement.priorPayment||
     statement.priorBalance+pago+compras+creditos!==statement.total)throw incompleto();
  return {rows,statement};
}
