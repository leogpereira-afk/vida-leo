// Importa movimentos para a revisão. Os arquivos são lidos no aparelho.
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_PAGES = 100;
const normalizar = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

function dataISO(texto) {
  const s = texto.trim();
  const br = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(s);
  const iso = br ? [br[3], br[2], br[1]].join('-') : s;
  const m = /^(19\d\d|20\d\d)-(\d\d)-(\d\d)$/.exec(iso);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.toISOString().slice(0, 10) === iso) return iso;
  }
  throw Error('Data inválida. Use dia/mês/ano ou ano-mês-dia.');
}

function centavos(texto) {
  let s = texto.trim().replace(/\u2212/g, '-').replace(/R\$/i,'').replace(/\s+/g,'');
  const parenteses = /^\((.+)\)$/.exec(s);
  if (parenteses) s = '-' + parenteses[1];
  if (/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(s)) throw Error('Valor monetário inválido ou ambíguo.');
  const [inteiro, fracao=''] = s.replace(/^[+-]/,'').split('.');
  const valor = Number(inteiro + fracao.padEnd(2, '0'));
  if (!Number.isSafeInteger(valor)) throw Error('Valor monetário excede o limite.');
  return s[0] === '-' ? -valor : valor;
}

function movimento(data, descricao, amount, ref = '') {
  const desc = descricao.trim().replace(/\s+/g, ' ');
  const chave = normalizar(desc);
  if (!desc || desc.length > 1500 || ref.length > 300) throw Error('Descrição ou identificador inválido.');
  let kind = 'compra';
  if (/\bestorno\b|\brefund\b/.test(chave) && amount < 0) kind = 'estorno';
  else if (/\b(?:pagamento|pagto|pgto)\b.{0,20}\bfatura\b/.test(chave)) kind = 'fatura';
  else if (/transferencia entre (?:as )?contas proprias/.test(chave)) kind = 'transferencia';
  else if (amount <= 0 || /\bpix\b|transferencia|estorno|\bted\b/.test(chave)) kind = 'revisar';
  return {date: dataISO(data), desc, amount, ref: ref.trim(), kind};
}

function validar(rows) {
  if (!rows.length) throw Error('Nenhuma transação reconhecida.');
  if (rows.length > MAX_ROWS) throw Error('Use até 5.000 movimentos por arquivo.');
  return {rows};
}

function decodificar(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

function tabelaCSV(texto) {
  const t = texto.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  const header = t.split('\n',1)[0].replace(/"(?:[^"]|"")*"/g, '');
  const sep = [';', '\t', ','].sort((a,b) => header.split(b).length-header.split(a).length)[0];
  const rows = [];
  let row = [], campo = '', quoted = false, fechado = false;
  for (let i=0; i<=t.length; i++) {
    const c = t[i];
    if (c === undefined && quoted) throw Error('CSV com aspas sem fechamento.');
    if (quoted) {
      if (c !== '"') { campo += c; continue; }
      if (t[i+1] === '"') { campo += '"'; i++; continue; }
      quoted = false;
      fechado = true;
    } else if (c === sep || c === '\n' || c === undefined) {
      row.push(campo.trim()); campo = ''; fechado = false;
      if (c !== sep) {
        if (row.some(Boolean)) rows.push(row);
        if (rows.length > MAX_ROWS + 1) throw Error('Use até 5.000 movimentos por arquivo.');
        row = [];
      }
    } else if (c === '"' && !campo.trim() && !fechado) {
      quoted = true; campo='';
    } else {
      if (c === '"' || (fechado && c.trim())) throw Error('CSV com campo entre aspas inválido.');
      campo += c;
    }
  }
  return rows;
}

function lerCSV(texto, tipo) {
  const [header=[], ...rows] = tabelaCSV(texto);
  const nomes = header.map(normalizar);
  const coluna = (...aliases) => nomes.findIndex(n => aliases.includes(n));
  const dia = coluna('data','date','data de compra','data da compra','data do lancamento','data lancamento');
  const desc = coluna('descricao','description','historico','estabelecimento','title','lancamento','memo');
  const valor = coluna('valor','amount','value','valor em r$','valor (r$)');
  const debito = coluna('debito','debitos','saidas','debit');
  const credito = coluna('credito','creditos','entradas','credit');
  const id = coluna('id','identificador','fitid','id da transacao');
  const moeda = coluna('moeda','currency');
  if (dia<0 || desc<0 || (valor<0 && (debito<0 || credito<0))) {
    throw Error('O cabeçalho do CSV precisa de data, descrição e valor, ou de colunas separadas de débito e crédito.');
  }
  if (valor>=0 && (debito>=0 || credito>=0)) throw Error('CSV com colunas de valor ambíguas. Use valor único ou débito e crédito.');
  return rows.map((row,i) => {
    try {
      if (row.length !== header.length) throw Error('Quantidade de colunas diferente do cabeçalho.');
      if (moeda>=0 && !/^(?:R\$|BRL|real|reais)$/i.test(row[moeda])) throw Error('Use valores em reais.');
      let amount;
      if (valor>=0) amount = centavos(row[valor])*(tipo==='banco' ? -1 : 1);
      else {
        const d = row[debito] ? Math.abs(centavos(row[debito])) : 0;
        const c = row[credito] ? Math.abs(centavos(row[credito])) : 0;
        if (d && c || !row[debito] && !row[credito]) throw Error('Confira débito e crédito.');
        amount = d-c;
      }
      return movimento(row[dia],row[desc],amount,id<0?'':row[id]);
    } catch (e) { throw Error('Registro '+(i+2)+' do CSV: '+e.message); }
  });
}

function tag(texto,nome) {
  const valor = new RegExp('<'+nome+'>\\s*([^<\\r\\n]*)','i').exec(texto)?.[1]?.trim() || '';
  return valor.replace(/&(amp|lt|gt|apos|quot);/gi,(_,ent)=>({amp:'&',lt:'<',gt:'>',apos:"'",quot:'"'}[ent.toLowerCase()]));
}

function lerOFX(texto) {
  const moedas = [...texto.matchAll(/<CURDEF>\s*([A-Z]{3})/gi)].map(m=>m[1].toUpperCase());
  if (moedas.some(m=>m!=='BRL') || /<(?:CURRENCY|ORIGCURRENCY)>/i.test(texto)) throw Error('Exporte os movimentos em reais (BRL) sem conversão de moeda.');
  if ((texto.match(/<BANKTRANLIST>/gi)||[]).length !== 1) throw Error('Use um OFX com um único extrato por arquivo.');
  const registros = [...texto.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)];
  if (registros.length !== (texto.match(/<STMTTRN>/gi)||[]).length || registros.length>MAX_ROWS) throw Error('OFX incompleto ou com mais de 5.000 movimentos.');
  const refs = new Set();
  return registros.map(([,bloco], i) => {
    try {
      const dt = /^(\d{4})(\d\d)(\d\d)(?:\d{6}(?:\.\d+)?(?:\[[^\]]+\])?)?$/.exec(tag(bloco,'DTPOSTED'));
      if (!dt) throw Error('Data do movimento inválida.');
      const ref = tag(bloco,'FITID');
      if (ref && refs.has(ref)) throw Error('O identificador de transação se repete no arquivo.');
      refs.add(ref);
      const name = tag(bloco,'NAME'), memo = tag(bloco,'MEMO');
      const desc = memo && name && !memo.includes(name) && !name.includes(memo) ? name+' · '+memo : (memo.length>name.length?memo:name);
      return movimento(dt.slice(1).join('-'),desc,-centavos(tag(bloco,'TRNAMT')),ref);
    } catch (e) { throw Error('Movimento '+(i+1)+' do OFX: '+e.message); }
  });
}

const valorBR = '(?:[-+]?\\s*(?:R\\$\\s*)?[-+]?(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2})';
const numeroFinanceiro = new RegExp(valorBR);
const resumo = /^(?:saldo\b|sub\s?total\b|total\b|limite\b|pagamento minimo\b|valor total\b)/;
const linhaPDF = new RegExp('^(\\d{2}/\\d{2}(?:/\\d{4})?)\\s+(.+?)\\s+('+valorBR+')(?:\\s+([DC]))?$','i');

function periodoPDF(linhas) {
  for (const l of linhas) {
    const hit = /\bperiodo(?: do extrato)?\s*[:\-]?\s*(\d\d\/\d\d\/\d{4})\s*(?:a|ate|-)\s*(\d\d\/\d\d\/\d{4})\b/.exec(normalizar(l));
    if (hit) return [dataISO(hit[1]),dataISO(hit[2])];
  }
  return null;
}
function dataPDF(dia, periodo) {
  if (dia.length === 10) return dia;
  if (!periodo) throw Error('Faltou o ano ou um período explícito no PDF.');
  const [de,ate]=periodo;
  const candidates=[...new Set([de.slice(0,4),ate.slice(0,4)])].map(y=>dia+'/'+y).filter(d=>{
    try { const iso=dataISO(d);return iso>=de && iso<=ate; } catch {return false;}
  });
  if (candidates.length!==1 || +ate.slice(0,4)-(+de.slice(0,4))>1) throw Error('Data ambígua no PDF.');
  return candidates[0];
}
function organizarLinhas(items) {
  const sorted=items.filter(i=>i.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5]||a.transform[4]-b.transform[4]);
  const grupos=[];
  for(const item of sorted) {
    if (Math.abs(item.transform[1])>0.1 || Math.abs(item.transform[2])>0.1) throw Error('PDF com texto rotacionado. Exporte em CSV ou OFX.');
    const y=item.transform[5];
    const last=grupos.at(-1);
    if(last&&Math.abs(y-last.y)<2) last.items.push(item);
    else grupos.push({y,items:[item]});
  }
  return grupos.map(g=>g.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str.trim()).join(' ').replace(/\s+/g,' '));
}
async function lerPDF(bytes,tipo) {
  const vendor=new URL('../vendor/pdfjs-6.4.299/',import.meta.url);
  const pdf=await import('../vendor/pdfjs-6.4.299/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',vendor).href;
  const task=pdf.getDocument({data:bytes,cMapUrl:new URL('cmaps/',vendor).href,cMapPacked:true,
    standardFontDataUrl:new URL('standard_fonts/',vendor).href,wasmUrl:new URL('wasm/',vendor).href,
    isEvalSupported:false,enableXfa:false,disableFontFace:true,disableWorkerRendering:true});
  try {
    const doc=await task.promise;
    if(doc.numPages>MAX_PAGES) throw Error('Use um PDF de até 100 páginas.');
    const linhas=[],paginasBTG=[],paginasItau=[];
    let moduloBTG=null,moduloItau=null,capa=null,tokensItau=0;
    for(let n=1;n<=doc.numPages;n++) {
      const page=await doc.getPage(n);
      const {items}=await page.getTextContent();
      if(n===1&&items.some(i=>i.str&&/banco ita[uú] s\.a\./i.test(i.str))){
        const leitor=await import('./itau-fatura.mjs?v=ffa4b04ee3c8');
        if(leitor.faturaItau(items.map(i=>i.str||''))){
          if(tipo!=='cartao')throw Error('Esta é uma fatura de cartão Itaú. Selecione um cartão de crédito.');
          moduloItau=leitor;
        }
      }
      if(moduloItau){
        const tokens=items.filter(i=>i.str?.trim()).map(i=>({
          s:i.str.trim(),x:i.transform[4],y:i.transform[5],
          rotacionado:Math.abs(i.transform[1])>.1||Math.abs(i.transform[2])>.1
        }));
        tokensItau+=tokens.length;
        if(tokensItau>120000)throw Error('Fatura Itaú muito extensa. Selecione um PDF mensal.');
        paginasItau.push({width:page.view[2]-page.view[0],items:tokens});
        page.cleanup();
        continue;
      }
      const pagina=organizarLinhas(items);
      if(!pagina.length) throw Error('PDF com página sem texto. Use um CSV ou OFX.');
      if(n===1 && /btg pactual/i.test(pagina.join(' '))){
        const leitor=await import('./btg-fatura.mjs?v=31ec093eaf2e');
        if(leitor.faturaBTG(pagina)){
          if(tipo!=='cartao')throw Error('Esta é uma fatura de cartão BTG. Selecione um cartão de crédito.');
          moduloBTG=leitor;capa=pagina;
        }
      }
      if(moduloBTG){
        const centro=(page.view[0]+page.view[2])/2;
        paginasBTG.push([organizarLinhas(items.filter(i=>i.str?.trim()&&i.transform[4]<centro)),
          organizarLinhas(items.filter(i=>i.str?.trim()&&i.transform[4]>=centro))]);
      }
      for(const l of pagina) linhas.push(l);
      if(linhas.length>60000) throw Error('PDF muito extenso. Use um CSV ou OFX.');
      page.cleanup();
    }
    if(moduloItau)return moduloItau.lerFaturaItau(paginasItau);
    if(moduloBTG)return moduloBTG.lerFaturaBTG(capa,paginasBTG);
    const periodo=periodoPDF(linhas);
    const rows=[];
    for (const l of linhas) {
      const m=linhaPDF.exec(l);
      if (!m) {
        if (/^\d{1,4}[/-]\d{1,2}\b/.test(l) || (numeroFinanceiro.test(l) && !resumo.test(normalizar(l)))) {
          throw Error('O PDF contém movimentos ou valores em um layout não reconhecido. Exporte em CSV ou OFX.');
        }
        continue;
      }
      if (resumo.test(normalizar(m[2]))) continue;
      if (numeroFinanceiro.test(m[2]) || /\d\d\/\d\d\/\d{4}|\b(?:USD|EUR)\b|US\$|€/.test(m[2])) throw Error('O PDF contém colunas ou moedas ambíguas. Exporte em CSV ou OFX.');
      if (tipo==='banco' && !m[4] && !/[+-]/.test(m[3])) {
        throw Error('O extrato PDF precisa indicar débito e crédito por sinal ou por D/C. Use OFX ou CSV para este layout.');
      }
      const valor=centavos(m[3]);
      const amount=m[4]?(m[4].toUpperCase()==='D'?1:-1)*Math.abs(valor):valor*(tipo==='banco'?-1:1);
      rows.push(movimento(dataPDF(m[1],periodo),m[2],amount));
    }
    return validar(rows);
  } catch (e) {
    if(e.name==='PasswordException') throw Error('PDF protegido. Exporte uma cópia desbloqueada ou use CSV/OFX.');
    throw e;
  } finally { await task.destroy(); }
}

export async function lerArquivo(file,tipoConta) {
  if(!['cartao','banco'].includes(tipoConta)) throw Error('Selecione uma conta de banco ou cartão.');
  if(!file?.size || file.size>MAX_BYTES) throw Error('Selecione um arquivo de até 8 MB.');
  const ext=file.name.toLowerCase().split('.').at(-1);
  if(!['csv','ofx','pdf','xls'].includes(ext)) throw Error('Selecione CSV, OFX, PDF com texto ou o XLS do BTG.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(ext==='xls'){
    if(tipoConta!=='banco') throw Error('Selecione uma conta bancária para o extrato XLS do BTG.');
    const {lerExtratoBTG}=await import('./btg-extrato.mjs?v=53d5f21504c7');
    return lerExtratoBTG(bytes);
  }
  if(ext==='pdf') return lerPDF(bytes,tipoConta);
  const texto=decodificar(bytes);
  return validar(ext==='ofx'?lerOFX(texto):lerCSV(texto,tipoConta));
}
