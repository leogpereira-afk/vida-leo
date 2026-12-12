/* Cálculos puros. Nenhum histórico é somado novamente aos lançamentos do mesmo ano. */
const RendimentosModelo=(()=>{
 const numero=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
 const data=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;const d=new Date(v+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v};
 const mensal=x=>data(x.data)&&!/lançado em 31\/12/i.test(x.obs||'')&&x.granularidade!=='anual';
 const previstoNaData=(x,hoje)=>x.situacao==='Previsto'||(mensal(x)&&x.data>hoje);
 const soma=xs=>xs.length?xs.reduce((s,x)=>s+x,0):null;
 const delta=(a,b)=>a==null||b==null?{valor:null,percentual:null}:{valor:a-b,percentual:b>0?(a-b)/b*100:null};
 const investimento=x=>/^investimentos?$/.test(String(x.tipo||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());
 const textoBusca=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const chave=v=>textoBusca(v).trim().replace(/[\s_-]+/g,' ');
 const naturezas=new Set(['recorrente','extraordinario','permuta','repasse']);
 // Classificação de leitura. Não gravar deduções na base nem usar o nome de um
 // carro, imóvel, banco ou empresa como evidência de recebimento em dinheiro.
 function natureza(x={}){
  const declarada=chave(x.natureza);
  if(declarada)return naturezas.has(declarada)?declarada:'pendente';
  const tipo=chave(x.tipo),forma=chave(x.forma),obs=chave(x.obs);
  if(forma==='repasse'||/^(repasses?|reembolsos?|devolucao|devolucoes|passagem de conta|transferencia( entre contas( proprias)?)?)$/.test(tipo))return 'repasse';
  const bem=s=>/^(permutas?( ?\/ ?bens)?|recebido em bens|recebimento em bens|pagamento em bens)$/.test(s)||/\(\s*permuta\s*\)/.test(s);
  if(forma==='bens'||bem(forma)||bem(tipo)||bem(obs))return 'permuta';
  if(/^(lucro (de |na venda de )?imovel|dividendos? pontua(is|l)|venda de bem|bonus em dinheiro|pontual em dinheiro|extraordinario)$/.test(tipo))return 'extraordinario';
  if(/^(pro ?labore|aluguel|alugueis|rendimentos? (de |da )?aplicacao|dividendos? recorrentes?|recorrente)$/.test(tipo)||investimento(x))return 'recorrente';
  if(/^(aplicacao|alugueis)$/.test(chave(x.empresa)))return 'recorrente';
  return 'pendente';
 }
 function forma(x){
  const n=natureza(x);
  return n==='recorrente'||n==='extraordinario'?'dinheiro':n;
 }
 function centavos(v){
  const n=typeof v==='number'||typeof v==='string'?numero(v):null;
  if(n===null)return null;
  const c=Math.sign(n)*Math.round(Math.abs(n)*100);
  return Number.isSafeInteger(c)?c:null;
 }
 function resumoGanhos(registros,hoje=new Date().toISOString().slice(0,10)){
  const c={recorrente:0,extraordinario:0,permuta:0,repasse:0,pendente:0};
  let nPendentes=0,nPrevistos=0;
  for(const x of registros||[]){
   if(!data(x?.data))continue;
   const v=centavos(x.valor);
   if(v===null)continue;
   if(previstoNaData(x,hoje)){nPrevistos++;continue}
   const n=natureza(x);
   c[n]+=v;
   if(n==='pendente')nPendentes++;
  }
  const dinheiro=c.recorrente+c.extraordinario;
  return {recorrente:c.recorrente/100,extraordinario:c.extraordinario/100,dinheiro:dinheiro/100,
   permuta:c.permuta/100,repasse:c.repasse/100,pendente:c.pendente/100,total:(dinheiro+c.permuta)/100,nPendentes,nPrevistos};
 }
 const foraConsumo=new Set([
  'obra','custo da obra','despesa empresarial','empresarial','empresa','patrimonio',
  'aquisicao patrimonial','aquisicao de imovel','aquisicao de cota','aquisicao da cota',
  'aquisicao de cota de aeronave','cota de aeronave','investimento',
  'fatura','fatura de cartao','pagamento de fatura','pagamento da fatura',
  'pagamento de fatura de cartao','pagamento da fatura de cartao',
  'repasse','reembolso','transferencia','entrada'
 ]);
 function consumoCentavos(g){
  const v=centavos(g.valor),categoria=g.classe||g.categoria,partes=g.detalheGastos?.parts;
  if(v===null||foraConsumo.has(chave(g.escopoGasto))||foraConsumo.has(chave(g.natureza)))return null;
  // Mesmo critério do adaptador de Gastos para descartar divisões desatualizadas.
  if(Array.isArray(partes)&&partes.some(p=>p?.cat===categoria)&&
     partes.every(p=>Number.isSafeInteger(p?.amount))&&partes.reduce((s,p)=>s+p.amount,0)===v){
   const pessoais=partes.filter(p=>!foraConsumo.has(chave(p.cat)));
   return pessoais.length?pessoais.reduce((s,p)=>s+p.amount,0):null;
  }
  return foraConsumo.has(chave(categoria))?null:v;
 }
 // Fonte única por competência: despesas e estornos em reais. As compras
 // importadas já estão no livro, sem somar a quitação nem o extrato em centavos.
 function gastosPessoais(estado,mes){return resumoGastosPessoais(estado,[mes]).valor}
 function resumoGastosPessoais(estado={},meses=[]){
  const periodo=new Set(meses.filter(m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)));
  const ocultos=new Set(estado.gastosPainel?.idsForaGastosPessoais||[]);
  const gastos=globalThis.GastosConta?.gastosVisiveis?.(estado)??(estado.gastos||[]).filter(g=>!ocultos.has(g?.id));
  let total=0,n=0;
  for(const g of gastos){
   if(!periodo.has(g?.mes)||g.empresaId||g.empresa||g.empresaNome||g.projetoObra||g.holdingParcelaId||g.holdingPagamentoId||g.aviaoTipo==='aportes')continue;
   const owner=g.detalheGastos?.owner||g.owner,kind=g.detalheGastos?.kind||g.kind;
   if((owner&&owner!=='pessoal')||(kind&&kind!=='compra'&&kind!=='estorno'))continue;
   if(g.holdingDespesaId&&estado.holdingImoveis?.find(i=>i.id===g.holdingImovelId)?.despesas?.some(d=>d.id===g.holdingDespesaId&&d.tipo==='investimento'))continue;
   const valor=consumoCentavos(g);
   if(valor!==null){total+=valor;n++}
  }
  return {valor:total/100,n};
 }
 function valorBusca(termo,moeda=false){
  let valor=null;
  if(/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(termo))valor=Number(termo.replace(/\./g,'').replace(',','.'));
  else if(/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(termo))valor=Number(termo.replace(/\./g,''));
  else if(/^[+-]?\d+\.\d{1,2}$/.test(termo)||moeda&&/^[+-]?\d+$/.test(termo))valor=Number(termo);
  return Number.isFinite(valor)?valor:null;
 }
 function termosBusca(busca){
  const partes=textoBusca(busca).trim().split(/\s+/).filter(Boolean),termos=[];
  for(let i=0;i<partes.length;i++){
   let texto=partes[i],moeda=false;
   if(texto==='r$'&&valorBusca(partes[i+1]||'',true)!==null){texto=partes[++i];moeda=true}
   else if(texto.startsWith('r$')&&valorBusca(texto.slice(2),true)!==null){texto=texto.slice(2);moeda=true}
   termos.push({texto,valor:valorBusca(texto,moeda)});
  }
  return termos;
 }
 function jaCopiado(registros,idOrigem,destino){
  return registros.some(x=>x.copiadoDeId===idOrigem&&(x.copiadoParaMes||x.data?.slice(0,7))===destino);
 }
 function prepararCopia(registros,mes,existentes=registros){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))throw Error('Confira o mês de origem.');
  const [ano,m]=mes.split('-').map(Number),a=m===12?ano+1:ano,n=m===12?1:m+1;
  if(a>9999)throw Error('O próximo ano não é válido.');
  const destino=String(a).padStart(4,'0')+'-'+String(n).padStart(2,'0');
  const fontes=registros.filter(x=>mensal(x)&&x.data.slice(0,7)===mes);
  const ignorados=[],itens=[];
  for(const x of fontes){
   if(jaCopiado(existentes,x.id,destino)){ignorados.push(x);continue}
   const dia=Math.min(+x.data.slice(8,10),new Date(Date.UTC(a,n,0)).getUTCDate());
   const registro={data:destino+'-'+String(dia).padStart(2,'0'),empresa:x.empresa||'',instituicao:x.instituicao||'',tipo:x.tipo||'',obs:x.obs||'',copiadoDeId:x.id,copiadoParaMes:destino};
   if(x.empresaId)registro.empresaId=x.empresaId;
   for(const campo of ['natureza','forma','irpf'])if(x[campo])registro[campo]=x[campo];
   itens.push({origem:x,registro});
  }
  return{destino,itens,ignorados};
 }
 function construir(registros,historico={},hoje=new Date().toISOString().slice(0,10)){
  const validos=(registros||[]).filter(x=>data(x.data)&&numero(x.valor)!==null);
  const invalidos=(registros||[]).filter(x=>!validos.includes(x));
  const anos=[...new Set([...(historico.anos||[]).map(Number),...validos.map(x=>+x.data.slice(0,4)),+hoje.slice(0,4)])].filter(a=>Number.isInteger(a)&&a>=1000&&a<=9999).sort((a,b)=>a-b);
  const nome=x=>x.empresa||'Sem empresa identificada';
  const empresas=[...new Set([...Object.keys(historico.empresas||{}),...validos.map(nome)])].sort((a,b)=>a.localeCompare(b));
  const previsto=x=>previstoNaData(x,hoje);
  const ganho=x=>!previsto(x)&&natureza(x)!=='repasse';
  const realizadosPorAno=new Map(anos.map(a=>[a,[]]));
  for(const x of validos)if(!previsto(x))realizadosPorAno.get(+x.data.slice(0,4))?.push(x);
  function recorte({anos:selAnos=anos,empresas:selEmp=[],meses=[],de='',ate='',busca='',tipo='',situacao='Todos',natureza:selNatureza='',forma:selForma='',instituicao=''}={}){
   const termos=termosBusca(busca);
   const corresponde=x=>{if(!termos.length)return true;const texto=textoBusca([x.data,x.data.slice(8,10)+'/'+x.data.slice(5,7)+'/'+x.data.slice(0,4),nome(x),x.instituicao,x.tipo,x.obs,x.valor].join(' '));return termos.every(t=>t.valor!==null?+x.valor===t.valor:texto.includes(t.texto))};
   return validos.filter(x=>selAnos.includes(+x.data.slice(0,4))&&(!selEmp.length||selEmp.includes(nome(x)))&&(!meses.length||(mensal(x)&&meses.includes(+x.data.slice(5,7))))&&(!de||(mensal(x)&&x.data>=de))&&(!ate||(mensal(x)&&x.data<=ate))&&(!tipo||x.tipo===tipo)&&
    (!selNatureza||natureza(x)===selNatureza)&&(!selForma||forma(x)===selForma||(selForma==='classificados'&&['dinheiro','permuta'].includes(forma(x))))&&(!instituicao||x.instituicao===instituicao)&&corresponde(x)&&(situacao==='Todos'||(situacao==='Ganhos registrados'?ganho(x):situacao==='Previstos'?previsto(x):situacao==='Ajustes'?+x.valor<0:!previsto(x))));
  }
  function celula(ano,emp=[],meses=[],de='',ate=''){
   const registrosAno=realizadosPorAno.get(ano)||[];
   const restrito=meses.length>0||de||ate;
   if(registrosAno.length){
    const itens=recorte({anos:[ano],empresas:emp,meses,de,ate}).filter(ganho);
    const reais=itens.filter(mensal);const valor=soma(itens.map(x=>+x.valor));
    return {ano,valor,itens,meses:[...new Set(reais.map(x=>+x.data.slice(5,7)))].sort((a,b)=>a-b),fonte:restrito?'Lançamentos datados':'Lançamentos',semMes:itens.filter(x=>!mensal(x)).length,parcial:ano>=+hoje.slice(0,4)||(historico.parciais||historico.incompletos||[]).map(Number).includes(ano)};
   }
   const i=(historico.anos||[]).map(Number).indexOf(ano);
   let valor=null;
   if(i>=0&&!restrito)valor=emp.length?soma(emp.map(e=>numero(historico.empresas?.[e]?.[i])).filter(x=>x!==null)):numero(historico.totalAno?.[i]);
   return {ano,valor,itens:[],meses:[],fonte:valor===null?'Sem informação':'Histórico anual',semMes:valor===null?0:1,parcial:(historico.parciais||historico.incompletos||[]).map(Number).includes(ano)||ano>=+hoje.slice(0,4)};
  }
  function analisar(f={}){
   const a=f.anos||anos,emp=f.empresas||[],meses=f.meses||[],cells=a.map(y=>celula(y,emp,meses,f.de,f.ate));
   const total=soma(cells.map(c=>c.valor).filter(v=>v!==null));
   const linhas=recorte(f),reais=recorte({anos:a,empresas:emp,meses,de:f.de,ate:f.ate}).filter(x=>ganho(x)&&mensal(x));
   const mesesReais=new Set(reais.map(x=>x.data.slice(0,7)));
   const rank=(emp.length?emp:empresas).map(e=>({nome:e,valor:soma(a.map(y=>celula(y,[e],meses,f.de,f.ate).valor).filter(v=>v!==null))})).filter(x=>x.valor!==null).sort((a,b)=>b.valor-a.valor);
   const baseRank=soma(rank.map(x=>x.valor));
   const residual=total===null?null:total-(baseRank||0);if(residual!==null&&Math.abs(residual)>.005)rank.push({nome:'Sem empresa no histórico',valor:residual,semEmpresa:true});
   const conciliacao=a.map(ano=>{const i=(historico.anos||[]).map(Number).indexOf(ano),base=i<0?null:numero(historico.totalAno?.[i]);const list=(realizadosPorAno.get(ano)||[]).filter(ganho);const atual=soma(list.map(x=>+x.valor));return{ano,base,atual,diferenca:base===null||atual===null?null:atual-base}});
   return {cells,total,linhas,rank,media:mesesReais.size?reais.reduce((s,x)=>s+(+x.valor),0)/mesesReais.size:null,nMeses:mesesReais.size,previstos:linhas.filter(previsto),conciliacao,invalidos,semMes:cells.reduce((s,c)=>s+c.semMes,0)};
  }
  function comparar(a,b){
   // Ano corrente é comparado até o mesmo mês; totais anuais sem datas não entram nesse corte.
   let meses=a.meses||[];const y=+hoje.slice(0,4);if(!meses.length&&(a.ano===y||b.ano===y))meses=Array.from({length:+hoje.slice(5,7)},(_,i)=>i+1);
   const A=celula(a.ano,a.empresas||[],meses,a.de,a.ate),B=celula(b.ano,b.empresas||[],meses,b.de,b.ate);
   const completo=meses.length?meses.every(m=>A.meses.includes(m)&&B.meses.includes(m)):!A.parcial&&!B.parcial&&[A,B].every(c=>c.fonte==='Histórico anual'||c.semMes>0||c.meses.length===12);
   return {a:A,b:B,meses,...delta(A.valor,B.valor),comparavel:completo&&A.valor!==null&&B.valor!==null,percentual:completo?delta(A.valor,B.valor).percentual:null};
  }
  return{anos,empresas,validos,invalidos,mensal,previsto,ganho,nome,recorte,celula,analisar,comparar};
 }
 return{construir,delta,data,mensal,numero,investimento,prepararCopia,jaCopiado,previstoNaData,natureza,forma,resumoGanhos,gastosPessoais,resumoGastosPessoais};
})();
