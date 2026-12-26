// Intercâmbio da base de 25/12/2026. Vínculos de canais e eventos são internos.
export const CABECALHOS=Object.freeze({
  crm:Object.freeze([
    'Referência de atendimento','Data de entrada','Origem','Canal atual','Segmento','Palavra',
    'Aplicação','Fase','Responsável','Próximo passo','Data de retorno','Versão da cotação',
    'Proposta aceita','Pagamento validado na origem','Pedido','Canal de fechamento',
    'OS confirmada','Motivo de perda'
  ]),
  itens:Object.freeze([
    'Pedido','Referência do atendimento','Versão','Data de pagamento','Canal de fechamento',
    'SKU comercial','Unidades pagas','Unidades devolvidas ou canceladas após pagamento',
    'Receita líquida dos produtos','Custos variáveis em reais','Taxas e tributos em reais',
    'Frete líquido absorvido em reais','Contribuição em reais','Observação operacional sem dados pessoais'
  ])
});

const MAX_BYTES=8*1024*1024, MAX_LINHAS=10000, MAX_CAMPO=1024;
const datas=(tipo,i)=>tipo==='crm'?(i===1||i===10):i===3;
const dinheiro=(tipo,i)=>tipo==='itens'&&i>=8&&i<=12;
const quantidade=(tipo,i)=>tipo==='itens'&&(i===6||i===7);
const DIA=86400000;
function modelo(tipo){
  if(tipo!=='crm'&&tipo!=='itens')throw new Error('Escolha o modelo de CRM ou de itens.');
  return CABECALHOS[tipo];
}
function tamanho(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length===0||bytes.length>MAX_BYTES)
    throw new Error('Escolha um CSV ou XLSX preenchido de até 8 MiB.');
  return bytes;
}
function limite(linhas){
  if(linhas>MAX_LINHAS)throw new Error('Use no máximo 10.000 linhas de dados por arquivo.');
}
function dataISO(valor,ano1904,pos){
  if(typeof valor==='number'){
    // O calendário padrão do Excel reserva o serial 60 para 29/02/1900, dia inexistente.
    if(!Number.isInteger(valor)||valor<(ano1904?0:1)||valor>2958465||(!ano1904&&valor===60))
      throw new Error('Data inválida em '+pos+'.');
    const origem=ano1904?24107:valor<60?25568:25569;
    valor=new Date((valor-origem)*DIA).toISOString().split('T')[0];
  }
  const iso=valor.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/,'$3-$2-$1');
  const ms=Date.parse(iso+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso<'1900-01-01'||!Number.isFinite(ms)||
    new Date(ms).toISOString().slice(0,10)!==iso)throw new Error('Data inválida em '+pos+'.');
  return iso;
}
function normalizar(tipo,linha,n,ano1904=false){
  if(!Array.isArray(linha)||linha.length!==CABECALHOS[tipo].length)
    throw new Error('Quantidade de colunas diferente do modelo na linha '+n+'.');
  return Array.from(linha,(valor,i)=>{
    if(valor==='')return '';
    const pos='linha '+n+', coluna '+(i+1);
    if((typeof valor!=='string'&&typeof valor!=='number')||String(valor).length>MAX_CAMPO||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(valor))
      throw new Error('Campo inválido em '+pos+'.');
    if(/^[\s\p{Cf}]*[=+@＝＋＠－-]/u.test(valor)&&!(dinheiro(tipo,i)&&/^-\d+([,.]\d{1,2})?$/.test(valor)))
      throw new Error('Fórmula ou prefixo inválido em '+pos+'.');
    if(datas(tipo,i))return dataISO(valor,ano1904,pos);
    if(dinheiro(tipo,i)){
      if(!/^-?\d{1,13}([,.]\d{1,2})?$/.test(valor))
        throw new Error('Use um valor em reais sem separador de milhar em '+pos+'.');
      return Number(String(valor).replace(',','.')).toFixed(2).replace('.',',');
    }
    if(quantidade(tipo,i)&&!/^\d{1,15}$/.test(valor))
      throw new Error('Quantidade inteira obrigatória em '+pos+'.');
    if(typeof valor==='number'&&!Number.isSafeInteger(valor))
      throw new Error('Código numérico inválido em '+pos+'. Use uma célula de texto.');
    return String(valor);
  });
}

function lerCSV(bytes,colunas){
  let texto;
  try{texto=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{throw new Error('Escolha CSV em UTF-8 separado por ponto e vírgula ou XLSX.')}
  const tabela=[];
  let linha=[],campo='',aspas=false,fechou=false;
  for(let i=0;i<=texto.length;i++){
    const c=texto[i];
    if(aspas){
      if(c===undefined)throw new Error('Aspas sem fechamento no CSV.');
      if(c!=='"')campo+=c;
      else if(texto[i+1]==='"'){campo+='"';i++}
      else{aspas=false;fechou=true}
    }else if(c===';'||c==='\n'||c==='\r'||c===undefined){
      linha.push(campo);
      if(linha.length>colunas)throw new Error('CSV com colunas além do modelo.');
      if(c!==';'){
        if(linha.length!==1||campo!==''||fechou)tabela.push(linha);
        limite(tabela.length-1);
        linha=[];
        if(c==='\r'&&texto[i+1]==='\n')i++;
      }
      campo='';fechou=false;
    }else if(fechou||(c==='"'&&campo!=='')){
      throw new Error('Aspas inválidas na linha '+(tabela.length+1)+' do CSV.');
    }else if(c==='"')aspas=true;
    else campo+=c;
    if(campo.length>MAX_CAMPO)throw new Error('Célula do CSV excede 1.024 caracteres.');
  }
  return {tabela};
}

// O limite do arquivo compactado por si só não limita o tamanho da planilha em memória.
function conferirPacote(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const invalido=()=>new Error('Pacote XLSX inválido ou muito grande.');
  let fim=bytes.length-22;
  while(fim>=Math.max(0,bytes.length-65557)&&v.getUint32(fim,true)!==0x06054b50)fim--;
  if(fim<Math.max(0,bytes.length-65557)||fim+22+v.getUint16(fim+20,true)!==bytes.length)throw invalido();
  const total=v.getUint16(fim+10,true);
  let p=v.getUint32(fim+16,true),tamanho=0;
  if(total===0||total>256)throw invalido();
  for(let i=0;i<total;i++){
    if(p+46>fim||v.getUint32(p,true)!==0x02014b50)throw invalido();
    tamanho+=v.getUint32(p+24,true);
    if(tamanho>48*1024*1024)throw invalido();
    p+=46+v.getUint16(p+28,true)+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  if(p!==fim)throw invalido();
}
async function lerXLSX(bytes,colunas){
  conferirPacote(bytes);
  const XLSX=await import('../vendor/sheetjs-0.20.3/xlsx.mjs');
  let pasta;
  try{
    pasta=XLSX.read(bytes,{type:'array',cellFormula:true,cellText:false,cellHTML:false,
      cellDates:false,sheetRows:MAX_LINHAS+2});
  }catch{throw new Error('Não foi possível abrir a planilha XLSX.')}
  if(pasta.bookType!=='xlsx'||pasta.SheetNames.length!==1)
    throw new Error('Use um XLSX com uma única aba do modelo.');
  const folha=pasta.Sheets[pasta.SheetNames[0]];
  const ref=folha?.['!fullref']||folha?.['!ref'];
  if(!ref)throw new Error('A planilha está vazia.');
  const faixa=XLSX.utils.decode_range(ref);
  limite(faixa.e.r);
  if(faixa.s.r||faixa.s.c||faixa.e.c!==colunas-1)
    throw new Error('Verifique as colunas do modelo a partir de A1.');
  const tabela=Array.from({length:faixa.e.r+1},()=>Array(colunas).fill(''));
  for(const id of Object.keys(folha)){
    if(id.startsWith('!'))continue;
    const cel=folha[id],{r,c}=XLSX.utils.decode_cell(id);
    if(!tabela[r]||c>=colunas||c<0)throw new Error('Há dados fora do modelo.');
    if(cel.f!=null||cel.F!=null)throw new Error('Fórmula em '+id+'. Cole apenas os valores.');
    if(cel.t==='z')continue;
    if(!['s','n','str'].includes(cel.t))throw new Error('Tipo de célula inválido em '+id+'.');
    tabela[r][c]=cel.v;
  }
  return {tabela,ano1904:!!pasta.Workbook?.WBProps?.date1904};
}

export async function lerArquivo(tipo,bytes){
  const titulos=modelo(tipo);
  bytes=tamanho(bytes instanceof ArrayBuffer?new Uint8Array(bytes):bytes);
  const xlsx=bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4;
  const {tabela,ano1904}=xlsx?await lerXLSX(bytes,titulos.length):lerCSV(bytes,titulos.length);
  const [cabecalho,...linhas]=tabela;
  if(cabecalho?.length!==titulos.length||titulos.some((nome,i)=>nome!==cabecalho[i]))
    throw new Error('Cabeçalho diferente do modelo '+(tipo==='crm'?'05 (CRM).':'06 (itens).'));
  return linhas.map((l,i)=>normalizar(tipo,l,i+2,ano1904)).filter(l=>l.some(v=>v!==''));
}

function citar(valor){
  return /[;"\r\n]/.test(valor)?'"'+valor.replaceAll('"','""')+'"':valor;
}
function celula(tipo,i,v){
  if(v==='')return '';
  if(datas(tipo,i)){
    const serial=Date.parse(v+'T00:00:00Z')/DIA+(v<'1900-03-01'?25568:25569);
    return {t:'n',v:serial,z:'dd/mm/yyyy'};
  }
  if(dinheiro(tipo,i))return {t:'n',v:Number(v.replace(',','.')),z:'#,##0.00'};
  if(quantidade(tipo,i))return Number(v);
  return v;
}
export async function gerarArquivo(tipo,linhas,formato){
  const titulos=modelo(tipo);
  if(!Array.isArray(linhas)||!['csv','xlsx'].includes(formato))
    throw new Error('Escolha linhas do modelo e formato CSV ou XLSX.');
  limite(linhas.length);
  const dados=Array.from(linhas,(linha,i)=>normalizar(tipo,linha,i+2));
  if(formato==='csv'){
    const texto=[titulos,...dados].map(l=>l.map(citar).join(';')).join('\r\n');
    return tamanho(new TextEncoder().encode('\uFEFF'+texto+'\r\n'));
  }
  const XLSX=await import('../vendor/sheetjs-0.20.3/xlsx.mjs');
  const pasta=XLSX.utils.book_new();
  const folha=XLSX.utils.aoa_to_sheet([titulos,...dados.map(l=>l.map((v,i)=>celula(tipo,i,v)))]);
  folha['!cols']=titulos.map(nome=>({wch:Math.max(18,nome.length+3)}));
  XLSX.utils.book_append_sheet(pasta,folha,tipo==='crm'?'CRM':'Itens por pedido');
  return tamanho(new Uint8Array(XLSX.write(pasta,{bookType:'xlsx',type:'array',compression:true})));
}
