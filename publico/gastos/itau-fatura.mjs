// Fatura Itaú com duas colunas. Todos os cálculos e conferências são em centavos.
const normal = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const incompleta = motivo => Error('A fatura Itaú não fechou na conferência de '+motivo+'. Confira o PDF original.');
const dinheiro = /^(-?)\s*((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})$/;
const cabecalho = 'lancamentos: compras e saques';
function valor(texto) {
  const m=dinheiro.exec(texto);
  if(!m)throw incompleta('valores');
  return (m[1]?-1:1)*Number(m[2].replace(/[.,]/g,''));
}

export function faturaItau(textos) {
  const labels=new Set(textos.map(s=>normal(s.trim())));
  return textos.some(s=>/banco itau s\.a\./.test(normal(s))) &&
    ['resumo da fatura em r$','total da fatura anterior','saldo financiado','lancamentos atuais','total desta fatura'].every(x=>labels.has(x));
}
function agrupar(items) {
  const linhas=[];
  for(const i of items.filter(i=>i.s.trim()).sort((a,b)=>b.y-a.y||a.x-b.x)){
    if(!linhas.length||Math.abs(i.y-linhas.at(-1).y)>1.25)linhas.push({y:i.y,items:[]});
    linhas.at(-1).items.push(i);
  }
  return linhas.map(l=>l.items.sort((a,b)=>a.x-b.x));
}
function iso(ano,mes,dia) {
  const tentativa=[ano,mes,dia].map((v,i)=>String(v).padStart(i?2:4,'0')).join('-');
  const d=new Date(tentativa+'T12:00:00Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==tentativa)throw incompleta('datas');
  return tentativa;
}
function lerCapa(items) {
  const validos=items.filter(i=>!i.rotacionado&&i.s.trim());
  function data(label) {
    const t=validos.map(i=>normal(i.s)).filter(s=>s.startsWith(label+':'));
    const m=t.length===1&&/(\d{2})\/(\d{2})\/(\d{4})$/.exec(t[0]);
    if(!m)throw incompleta('datas da capa');
    return iso(+m[3],+m[2],+m[1]);
  }
  function totais(label,repetido=false) {
    const indices=validos.filter(i=>label.test(normal(i.s.trim())));
    if(repetido?indices.length===0:indices.length!==1)throw incompleta('resumo da capa');
    return indices.reduce((s,i)=>{
      const v=validos.filter(k=>Math.abs(i.y-k.y)<1.25&&k.x>i.x&&dinheiro.test(k.s.trim()));
      if(v.length!==1)throw incompleta('resumo da capa');
      return s+valor(v[0].s.trim());
    },0);
  }
  const dueDate=data('vencimento'),periodEnd=data('emissao');
  const priorBalance=totais(/^total da fatura anterior$/);
  const priorPayment=totais(/^pagamento efetuado em \d{2}\/\d{2}\/\d{4}$/,true);
  const financed=totais(/^saldo financiado$/),current=totais(/^lancamentos atuais$/),total=totais(/^total desta fatura$/);
  if(periodEnd>dueDate||priorPayment>0||priorBalance+priorPayment!==financed||financed+current!==total)throw incompleta('saldo da capa');
  return {type:'itau-card',month:dueDate.slice(0,7),dueDate,periodEnd,priorBalance,priorPayment,financed,current,total};
}
function dataCompra(diaMes,limite) {
  const [d,m]=diaMes.split('/').map(Number);
  const ano=+limite.slice(0,4);
  return iso(ano-(m>+limite.slice(5,7)||(m===+limite.slice(5,7)&&d>+limite.slice(8))?1:0),m,d);
}

export function lerFaturaItau(paginas) {
  if(!paginas.length||!faturaItau(paginas[0].items.map(i=>i.s)))throw incompleta('identificação');
  const statement=lerCapa(paginas[0].items),rows=[];
  const detalhe=paginas.slice(1);
  const primeira=detalhe.find(p=>p.items.some(i=>normal(i.s.trim())===cabecalho));
  if(!primeira)throw incompleta('seção de compras');
  const inicios=[...new Set(primeira.items.filter(i=>normal(i.s.trim())===cabecalho&&!i.rotacionado).map(i=>i.x))].sort((a,b)=>a-b);
  // Em uma fatura curta, só a primeira coluna pode receber o título de compras.
  if(inicios.length===1){
    const inicioDireito=paginas[0].items.find(i=>normal(i.s.trim())==='total da fatura anterior').x;
    if(inicioDireito>inicios[0])inicios.push(inicioDireito);
  }
  if(inicios.length!==2)throw incompleta('colunas de lançamentos');
  const distancia=inicios[1]-inicios[0];
  if(distancia<primeira.width*.25||distancia>primeira.width*.5)throw incompleta('colunas de lançamentos');
  let secao='',cartao='',subtotal=0,compras=0,creditos=0,fechou=false,iof=null,cambioConferido=false;
  let anterior=null;
  function incluir(desc,amount,extra) {
    if(!desc||!Number.isSafeInteger(amount)||rows.length>=5000)throw incompleta('lançamentos');
    // Créditos sem uma descrição explícita de estorno precisam de revisão.
    const kind=amount<0?(/\b(?:estorno|cancelamento|devolucao|reembolso|refund|desconto|cupom)\b|\bajuste de compra\b/.test(normal(desc))?'estorno':'revisar'):'compra';
    if(amount<0)creditos+=amount;else compras+=amount;
    anterior={statementType:statement.type,date:statement.dueDate,statementMonth:statement.month,desc,amount,kind,ref:'',...(cartao?{cardLast4:cartao}:{}),...extra};
    rows.push(anterior);
    subtotal+=amount;
  }
  for(const pagina of detalhe){
    if(fechou)break;
    if(Math.abs(pagina.width-primeira.width)>1)throw incompleta('largura das colunas');
    for(const inicio of inicios){
      const items=pagina.items.filter(i=>i.x>=inicio-1&&i.x<inicio+distancia-7);
      for(const linha of agrupar(items)){
        if(fechou)break;
        const tokens=linha.filter(i=>!i.rotacionado).map(i=>i.s.trim());
        if(!tokens.length)continue;
        const primeiro=normal(tokens[0]),label=normal(tokens.join(' '));
        if(primeiro===cabecalho){secao='nacional';anterior=null;continue;}
        if(!secao)continue;
        const total=()=>valor(tokens.at(-1));
        if(primeiro==='total dos lancamentos atuais'){
          if(cartao||subtotal||iof!==null||statement.current!==total()||compras+creditos!==total())throw incompleta('total dos lançamentos');
          fechou=true;break;
        }
        if(primeiro==='lancamentos internacionais'||primeiro==='lancamentos: produtos e servicos'){
          if(cartao||subtotal)throw incompleta('subtotal da seção anterior');
          secao=primeiro.startsWith('lancamentos:')?'servicos':'exterior';anterior=null;continue;
        }
        const finalCartao=/\(final\s+(\d{4})\)\s*$/.exec(primeiro);
        if(primeiro.startsWith('lancamentos no cartao')){
          if(secao!=='nacional'||!finalCartao||cartao!==finalCartao[1]||subtotal!==total())throw incompleta('subtotal do cartão');
          cartao='';subtotal=0;anterior=null;continue;
        }
        if(finalCartao){
          if(cartao||secao==='servicos')throw incompleta('identificação do cartão');
          cartao=finalCartao[1];anterior=null;continue;
        }
        if(primeiro==='total transacoes inter. em r$'){
          if(secao!=='exterior'||!cartao||cambioConferido||subtotal!==total())throw incompleta('compras internacionais');
          cambioConferido=true;continue;
        }
        if(primeiro==='repasse de iof em r$'){
          if(!cambioConferido||iof!==null)throw incompleta('IOF');
          iof=total();
          if(iof)incluir('IOF sobre compras internacionais',iof,{cardCategory:'IOF',statementCharge:'iof'});
          continue;
        }
        if(primeiro==='total lancamentos inter. em r$'){
          if(iof===null||!cambioConferido||subtotal!==total())throw incompleta('total internacional com IOF');
          cartao='';subtotal=0;iof=null;cambioConferido=false;anterior=null;continue;
        }
        if(primeiro==='lancamentos produtos e servicos'){
          if(secao!=='servicos'||subtotal!==total())throw incompleta('produtos e serviços');
          subtotal=0;anterior=null;continue;
        }
        if(/^\d{1,2}\/\d{1,2}\b/.test(primeiro)&&!/^\d{2}\/\d{2}$/.test(primeiro))throw incompleta('data de lançamento');
        if(/^\d{2}\/\d{2}$/.test(primeiro)){
          if((!cartao&&secao!=='servicos')||tokens.length<3||linha.at(-1).x<inicio+distancia*.62||linha.some(i=>i.rotacionado))throw incompleta('linha de compra');
          const amount=total();
          let desc=tokens.slice(1,-1).join(' ');
          const parcela=/(\d{2})\/(\d{2})$/.exec(desc);
          if(parcela){
            if(+parcela[1]<1||+parcela[1]>+parcela[2])throw incompleta('parcelas');
            desc=desc.slice(0,parcela.index).trim();
          }
          const compra=parcela&&+parcela[1]>12?{purchaseDayMonth:primeiro}:{purchaseDate:dataCompra(primeiro,statement.periodEnd)};
          incluir(desc,amount,{...compra,...(parcela?{installment:parcela[0]}:{}),
            ...(secao==='servicos'&&/anuidade|tarifa/.test(normal(desc))?{statementCharge:'fee'}:{})});
          continue;
        }
        if(secao==='servicos'&&anterior&&/^titular \d{4}$/.test(label)){anterior.cardLast4=tokens.at(-1);continue;}
        if(secao==='nacional'&&anterior){
          const m=/^(ALIMENTAÇÃO|EDUCAÇÃO|MORADIA|SAÚDE|TRANSPORTE|VESTUÁRIO|TURISMO E ENTRETENIM|HOBBY|DIVERSOS)\s*\./iu.exec(tokens.join(' '));
          if(m)anterior.cardCategory=m[1].toUpperCase();
        }
      }
    }
  }
  if(!fechou||!rows.length)throw incompleta('encerramento dos lançamentos');
  return {rows,statement:{...statement,purchases:compras,credits:creditos}};
}
