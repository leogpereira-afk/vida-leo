// O XLS do BTG é um relatório paginado: os dados da conta e as colunas se
// repetem, e os saldos diários são referências, não lançamentos do extrato.
const assinaturaOLE = [0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];
const texto = v => String(v ?? '').trim();
const normal = v => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const cabecalho = ['data e hora','categoria','transacao','descricao','valor'];

function dataBR(valor) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?)?$/.exec(texto(valor));
  if (!m) return null;
  const iso = [m[3],m[2],m[1]].join('-');
  const date = new Date(iso+'T12:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10)===iso ? iso : null;
}

function centavos(valor) {
  if (typeof valor!=='number' || !Number.isFinite(valor)) throw Error('O XLS contém um movimento sem valor numérico.');
  const cents = Math.round(valor*100);
  if (!Number.isSafeInteger(cents) || Math.abs(valor*100-cents)>0.0001) throw Error('Confira o valor e as casas decimais no XLS.');
  return cents;
}

function natureza(tipo, categoria, saldo) {
  const t = normal(tipo), c = normal(categoria);
  if (saldo<0 && /pagamento (?:da|de) fatura(?: do cartao)?/.test(t)) return 'fatura';
  if (/contas proprias|mesma titularidade/.test(t)) return 'transferencia';
  if (saldo>0 && /estorno (?:da |de )?compra|cancelamento (?:da |de )?compra|reembolso de compra/.test(t)) return 'estorno';
  if (/pix|transferencia|nao autorizad|cancel|devolu|rejeit/.test(t) || /investimento|transferencia/.test(c)) return 'revisar';
  if (saldo>0) return 'entrada';
  if (/compra no debito autorizada|juros.*conta|iof.*conta|encargos.*conta|tarifa bancaria/.test(t)) return 'compra';
  if (/pagamento (?:de conta|de boleto)/.test(t) && c && !['contas','outra categoria','credito e financiamento'].includes(c)) return 'compra';
  return 'revisar';
}

function lerTabela(tabela) {
  const rows=[], saldos=new Map(), identidade=new Map(), declared=new Set();
  let col=null, viuTitulo=false, viuBTG=false;
  for (const linha of tabela) {
    const valores=linha.map(texto), norm=valores.map(normal);
    const first=norm.findIndex(Boolean);
    if (first<0) continue;
    const primeiro=norm[first];
    if (primeiro==='extrato de conta corrente') {viuTitulo=true;col=null;continue;}
    if (/^(?:ouvidoria:|©\s*btg pactual)/.test(primeiro)) {
      if (primeiro.includes('btgpactual.')||primeiro.includes('btg pactual')) viuBTG=true;
      col=null;continue;
    }
    const indices=cabecalho.map(x=>norm.indexOf(x));
    if (indices.every(i=>i>=0)) {col=indices;continue;}
    if (!col) {
      if (primeiro.startsWith('periodo')) {
        const datas=valores.slice(first+1).join(' ').match(/\d{2}\/\d{2}\/\d{4}/g);
        if (datas?.length!==2 || datas.some(d=>!dataBR(d))) throw Error('O período do extrato BTG é inválido.');
        declared.add(datas.map(dataBR).join('/'));
      }
      if (['cliente:','agencia:','conta:','cpf:','cnpj:'].includes(primeiro)) {
        const dado=norm.slice(first+1).filter(Boolean).join(' ');
        if (identidade.has(primeiro)&&identidade.get(primeiro)!==dado) throw Error('O arquivo reúne mais de uma conta. Selecione um extrato por vez.');
        identidade.set(primeiro,dado);
      }
      if (/^\d{2}\//.test(primeiro)) throw Error('Há movimentos fora das colunas esperadas no XLS do BTG.');
      continue;
    }
    const [iData,iCategoria,iTipo,iDescricao,iValor]=col;
    const date=dataBR(linha[iData]);
    if (!date) throw Error('O XLS contém uma linha de movimento sem data válida.');
    const valor=centavos(linha[iValor]);
    const descricao=texto(linha[iDescricao]), tipo=texto(linha[iTipo]), categoria=texto(linha[iCategoria]);
    if (!tipo && normal(descricao)==='saldo diario') {
      if (saldos.has(date)) throw Error('O XLS contém saldos diários repetidos. Confira a integridade do extrato.');
      saldos.set(date,valor);continue;
    }
    if (!tipo || tipo.length>300 || descricao.length>1300 || categoria.length>200) throw Error('Confira o tipo e a descrição de uma das movimentações no XLS do BTG.');
    const desc=descricao && normal(descricao)!==normal(tipo) ? tipo+' · '+descricao : tipo;
    rows.push({date,desc,amount:-valor,kind:natureza(tipo,categoria,valor),ref:'',
      bankType:tipo,bankCategory:categoria,bankTime:texto(linha[iData]).split(/\s+/)[1]||''});
    if (rows.length>5000) throw Error('Use um extrato com até 5.000 movimentos.');
  }
  if (!viuTitulo || !viuBTG || !rows.length || !saldos.size || declared.size!==1) throw Error('Selecione um extrato de conta corrente BTG com período, movimentos e saldos diários.');
  const [from,to]=[...declared][0].split('/');
  if (from>to || [...rows.map(r=>r.date),...saldos.keys()].some(d=>d<from||d>to)) throw Error('Há datas fora do período declarado no extrato.');
  return {rows,statement:{type:'btg-bank',from,to,months:conferirSaldos(rows,saldos,from,to)}};
}

function conferirSaldos(rows,saldos,from,to) {
  const movimentoDia=new Map();
  for (const row of rows) movimentoDia.set(row.date,(movimentoDia.get(row.date)||0)-row.amount);
  const datas=[...new Set([...movimentoDia.keys(),...saldos.keys()])].sort();
  const months={};
  let ultimoSaldo=null, saldoEsperado=null, pendente=false, proximaData=0;
  for (const data=new Date(from.slice(0,7)+'-01T12:00:00Z');data.toISOString().slice(0,7)<=to.slice(0,7);data.setUTCMonth(data.getUTCMonth()+1)) {
    if (Object.keys(months).length>240) throw Error('O período declarado no XLS é muito extenso.');
    const mes=data.toISOString().slice(0,7);
    const abertura=pendente?null:ultimoSaldo;
    const differences=[];
    let net=0, saldoDoMes=null;
    while (datas[proximaData]?.startsWith(mes)) {
      const dia=datas[proximaData++];
      const movimento=movimentoDia.get(dia)||0;
      net+=movimento;
      if (saldoEsperado!==null) saldoEsperado+=movimento;
      if (movimentoDia.has(dia)) pendente=true;
      if (!saldos.has(dia)) continue;
      const observado=saldos.get(dia);
      if (saldoEsperado!==null && saldoEsperado!==observado) differences.push({date:dia,difference:observado-saldoEsperado});
      saldoEsperado=ultimoSaldo=saldoDoMes=observado;pendente=false;
    }
    const calculatedBalance=abertura===null?null:abertura+net;
    const closingBalance=pendente?null:saldoDoMes;
    months[mes]={openingBalance:abertura,calculatedBalance,closingBalance,
      difference:calculatedBalance===null||closingBalance===null?null:closingBalance-calculatedBalance,differences};
  }
  return months;
}

export async function lerExtratoBTG(bytes) {
  if (!assinaturaOLE.every((v,i)=>bytes[i]===v)) throw Error('Selecione o XLS binário original do extrato BTG.');
  const XLSX=await import('../vendor/sheetjs-0.20.3/xlsx.mjs');
  let livro;
  try {
    livro=XLSX.read(bytes,{type:'array',dense:true,cellFormula:false,cellHTML:false,cellText:false,
      cellStyles:false,bookVBA:false,sheetRows:16001});
  } catch {throw Error('Não foi possível ler o XLS. Confira se o arquivo está íntegro e desbloqueado.');}
  if (livro.SheetNames.length!==1) throw Error('O XLS deve conter uma única planilha de extrato BTG.');
  const folha=livro.Sheets[livro.SheetNames[0]];
  if (!folha?.['!ref']) throw Error('A planilha do extrato está vazia.');
  const limite=XLSX.utils.decode_range(folha['!fullref']||folha['!ref']);
  if (limite.e.r>=16000 || limite.e.c>=80) throw Error('O XLS excede as dimensões de um extrato suportado.');
  const tabela=XLSX.utils.sheet_to_json(folha,{header:1,raw:true,blankrows:false});
  return lerTabela(tabela);
}
