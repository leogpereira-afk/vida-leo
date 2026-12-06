// Only the authenticated owner can address this state. The main leo_estado and the
// attachments API use separate stores, so neither can enumerate or modify these records.
const encoder = new TextEncoder();
const bucketName = 'leo-lideranca';
const blockLimit = 512 * 1024;
const digestFormat = /^[0-9a-f]{64}$/;
const operationFormat = /^[a-zA-Z0-9_-]{1,120}$/;
const programTables = ['people','meetings','tasks','stages','entries','activity','imports','commands','settings'];
const libraryTables = ['items','files','settings'];

export function contaLideranca(sessao, dono) {
  if (!sessao || sessao.uso !== '' || sessao.papel !== 'dono') return null;
  const conta = sessao.sub?.trim().toLowerCase();
  return conta && conta === dono ? conta : null;
}

class ErroLideranca extends Error {
  constructor(status, message, extras = {}) {
    super(message);
    this.status = status;
    this.extras = extras;
  }
}

function resposta(conteudo, status, cors) {
  return new Response(JSON.stringify(conteudo), {status, headers:{...cors, 'Content-Type':'application/json', 'Cache-Control':'no-store'}});
}

async function sha(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
}

function validaDados(dados) {
  if (dados?.format !== 1) throw new ErroLideranca(400,'Formato da sincronização de liderança inválido.');
  for (const [grupo,tabelas] of [[dados.program,programTables],[dados.library,libraryTables]]) {
    for (const nome of tabelas) {
      const registros = grupo?.[nome];
      if (!Array.isArray(registros)) throw new ErroLideranca(400,'A sincronização está incompleta.');
      const ids = new Set();
      for (const item of registros) {
        if (typeof item?.id !== 'string' || !item.id || ids.has(item.id)) {
          throw new ErroLideranca(400,'Há um registro sem identificação ou duplicado.');
        }
        ids.add(item.id);
      }
    }
  }
  const blocos = new Map();
  for (const {blob} of dados.library.files) {
    if (!Array.isArray(blob?.parts) || !Number.isSafeInteger(blob.size) || blob.size < 0) {
      throw new ErroLideranca(400,'Dados de anexo inválidos.');
    }
    let tamanho = 0;
    for (const p of blob.parts) {
      if (!digestFormat.test(p?.hash) || !Number.isInteger(p.size) || p.size <= 0 || p.size > blockLimit ||
          (blocos.has(p.hash) && blocos.get(p.hash) !== p.size)) {
        throw new ErroLideranca(400,'Referência de anexo inválida.');
      }
      tamanho += p.size;
      blocos.set(p.hash, p.size);
    }
    if (tamanho !== blob.size) throw new ErroLideranca(400,'O tamanho do anexo está incompleto.');
  }
  return blocos;
}

function bytesDoBloco(conteudo) {
  if (typeof conteudo !== 'string' || !conteudo || conteudo.length > Math.ceil(blockLimit/3)*4) {
    throw new ErroLideranca(400,'Tamanho do bloco inválido.');
  }
  let bin;
  try { bin = atob(conteudo); } catch { throw new ErroLideranca(400,'Bloco de anexo ilegível.'); }
  if (!bin.length || bin.length > blockLimit) throw new ErroLideranca(400,'Tamanho do bloco inválido.');
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

function base64(bytes) {
  // Do not pass an entire file block to fromCharCode in one call.
  let bin = '';
  for (let i=0; i<bytes.length; i+=8192) bin += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(bin);
}

function estadoPublico(atual) {
  return atual ? {versao:atual.versao,dados:atual.dados} : {versao:0,dados:null};
}

function placarPublico(fonte) {
  if (!fonte || fonte.cycleId == null) {
    throw new ErroLideranca(503,'O ciclo ativo de A Virada não está disponível no Painel da Impresilk.');
  }
  const {cycleId,version,sourceUpdatedAt,scores,unavailable} = fonte;
  const erro = new ErroLideranca(503,'O Painel da Impresilk não confirmou o placar de A Virada.');
  if (typeof cycleId !== 'string' || !cycleId.trim() || !Number.isSafeInteger(version) || version < 1 ||
      typeof sourceUpdatedAt !== 'string' || !Number.isFinite(Date.parse(sourceUpdatedAt)) ||
      !Array.isArray(scores) || !Array.isArray(unavailable)) throw erro;
  const ids = new Set();
  function conferirPessoa(id) {
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw erro;
    ids.add(id);
    return id;
  }
  return {cycleId,version,sourceUpdatedAt, scores:scores.map(item=>{
    if (!Number.isSafeInteger(item?.points) || item.points < 0) throw erro;
    return {personId:conferirPessoa(item.personId),points:item.points};
  }),unavailable:unavailable.map(conferirPessoa),checkedAt:new Date().toISOString()};
}

function jaGravada(atual, operacao, assinatura, base) {
  const r = atual?.recibos?.find(item => item.operacao === operacao);
  if (!r) return null;
  if (r.assinatura !== assinatura || r.versao !== base+1) {
    throw new ErroLideranca(400,'A identificação da gravação já foi usada em outro envio.');
  }
  return {versao:r.versao};
}

function conflito(atual) {
  throw new ErroLideranca(409,'Outro aparelho atualizou a liderança. Releia os dados antes de gravar.',{conflito:true,versao:atual?.versao || 0});
}

async function salvar(banco, corpo) {
  const {base, operacao, dados} = corpo;
  if (!Number.isSafeInteger(base) || base < 0 || base >= Number.MAX_SAFE_INTEGER ||
      typeof operacao !== 'string' || !operationFormat.test(operacao)) {
    throw new ErroLideranca(400,'Informe a versão e a identificação da gravação.');
  }
  const blocos = validaDados(dados);
  const serializado = JSON.stringify(dados, (_key,value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key,value[key]])) : value);
  const assinatura = await sha(encoder.encode(serializado));
  const atual = await banco.ler();
  const recibo = jaGravada(atual,operacao,assinatura,base);
  if (recibo) return recibo;
  if (base !== (atual?.versao || 0)) conflito(atual);

  // Uploads are immutable. Re-check only blocks newly referenced by this version.
  const conhecidos = new Map();
  for (const registro of atual?.dados.library.files || []) {
    for (const p of registro.blob.parts) conhecidos.set(p.hash,p.size);
  }
  const novos = [...blocos].filter(([hash,size]) => conhecidos.get(hash) !== size);
  for (let i=0; i<novos.length; i+=6) {
    const tamanhos = await Promise.all(novos.slice(i,i+6).map(([hash]) => banco.tamanho(hash)));
    for (let j=0; j<tamanhos.length; j++) {
      if (tamanhos[j] !== novos[i+j][1]) throw new ErroLideranca(422,'Conclua a transferência dos anexos antes de salvar.');
    }
  }

  const versao = base+1;
  const recibos = [...(atual?.recibos || []).slice(-15), {operacao,assinatura,versao}];
  if (await banco.gravar(base,{versao,dados,recibos})) return {versao};
  // Duplicate delivery can race with itself; distinguish it from someone else's commit.
  const vencedor = await banco.ler();
  return jaGravada(vencedor,operacao,assinatura,base) || conflito(vencedor);
}

export async function atenderLideranca(corpo, conta, abrirBanco, cors) {
  try {
    if (!conta) throw new ErroLideranca(401,'Entre na Central com a conta do proprietário.');
    const banco = await abrirBanco(conta);
    let dados;
    if (corpo.acao === 'liderancaPlacarPdg') {
      if (Object.keys(corpo).some(chave=>chave !== 'acao')) {
        throw new ErroLideranca(400,'O placar consulta as fichas vinculadas à sua conta.');
      }
      dados = placarPublico(await banco.placarPdg());
    } else if (corpo.acao === 'liderancaLer') {
      const {desde} = corpo;
      if (desde !== undefined && (!Number.isSafeInteger(desde) || desde < 0)) {
        throw new ErroLideranca(400,'Informe a versão conhecida neste aparelho.');
      }
      if (desde !== undefined && desde === await banco.versao()) dados = {versao:desde,inalterado:true};
      else dados = estadoPublico(await banco.ler());
    } else if (corpo.acao === 'liderancaSalvar') dados = await salvar(banco,corpo);
    else {
      const {hash} = corpo;
      if (typeof hash !== 'string' || !digestFormat.test(hash)) throw new ErroLideranca(400,'Identificador de anexo inválido.');
      if (corpo.acao === 'liderancaBlobGravar') {
        const bytes = bytesDoBloco(corpo.conteudo);
        if (await sha(bytes) !== hash) throw new ErroLideranca(400,'O conteúdo do anexo chegou incompleto.');
        await banco.gravarBloco(hash,bytes);
        dados = {ok:true};
      } else if (corpo.acao === 'liderancaBlobLer') {
        const bytes = await banco.lerBloco(hash);
        if (!bytes) throw new ErroLideranca(404,'Bloco de anexo não encontrado na conta.');
        if (await sha(bytes) !== hash) throw new ErroLideranca(502,'A conferência do anexo falhou.');
        dados = {conteudo:base64(bytes)};
      } else throw new ErroLideranca(400,'Ação de liderança desconhecida.');
    }
    return resposta(dados,200,cors);
  } catch (erro) {
    if (erro instanceof ErroLideranca) return resposta({erro:erro.message,...erro.extras},erro.status,cors);
    if (corpo?.acao === 'liderancaPlacarPdg') return resposta({erro:'Não foi possível consultar o placar da Impresilk agora.'},503,cors);
    return resposta({erro:'O armazenamento da liderança está temporariamente indisponível.'},503,cors);
  }
}

function falta(error) {
  return [error?.statusCode,error?.status].some(s=>String(s)==='404') ||
    ['NoSuchBucket','NoSuchKey','not_found'].includes(error?.code) ||
    /^(?:bucket|object|resource) not found\.?$/i.test(error?.message || '');
}
function duplicado(error) {
  return [error?.statusCode,error?.status].some(s=>String(s)==='409') ||
    ['Duplicate','KeyAlreadyExists','BucketAlreadyExists'].includes(error?.code) ||
    /already exists|duplicate/i.test(error?.message || '');
}

export async function bancoLideranca(sb, conta) {
  // This prefix is derived from the verified login, never from a body parameter.
  const prefixo = await sha(encoder.encode(conta));
  const chave = 'lideranca:v1:'+prefixo;
  const bucket = sb.storage.from(bucketName);
  const diretorio = hash => prefixo+'/'+hash.slice(0,2);
  const caminho = hash => diretorio(hash)+'/'+hash;
  let verificacao;
  async function conferirBucket(criar) {
    let result = await sb.storage.getBucket(bucketName);
    if (falta(result.error) && criar) {
      // The legacy leo-arquivos API signs user-provided paths. This private
      // bucket is separate, and its visibility is checked before storing bytes.
      const novo = await sb.storage.createBucket(bucketName,{public:false,fileSizeLimit:blockLimit});
      if (novo.error && !duplicado(novo.error)) throw novo.error;
      result = await sb.storage.getBucket(bucketName);
    }
    if (falta(result.error)) return false;
    if (result.error) throw result.error;
    if (result.data?.public !== false) throw new Error('O bucket de liderança deve ser privado.');
    return true;
  }
  // One instance per request. For a manifest with many chunks, share the privacy check.
  const bucketPrivado = criar => verificacao ??= conferirBucket(criar);
  return {
    async placarPdg() {
      const {data,error} = await sb.rpc('leo_lideranca_placar',{p_chave:chave});
      if (error) throw error;
      return data;
    },
    async versao() {
      const {data,error} = await sb.from('leo_config').select('revisao:valor->>versao').eq('chave',chave).maybeSingle();
      if (error) throw error;
      return data ? Number(data.revisao) : 0;
    },
    async ler() {
      const {data,error} = await sb.from('leo_config').select('valor').eq('chave',chave).maybeSingle();
      if (error) throw error;
      return data?.valor ?? null;
    },
    async gravar(base,valor) {
      const linha = {valor, atualizado_em:new Date().toISOString()};
      if (!base) {
        const {error} = await sb.from('leo_config').insert({chave,...linha});
        if (error?.code === '23505') return false;
        if (error) throw error;
        return true;
      }
      // The comparison and the write happen in the same Postgres UPDATE.
      const {data,error} = await sb.from('leo_config').update(linha)
        .eq('chave',chave).eq('valor->>versao',String(base)).select('chave');
      if (error) throw error;
      return data.length === 1;
    },
    async tamanho(hash) {
      if (!await bucketPrivado(false)) return null;
      const {data,error} = await bucket.list(diretorio(hash),{search:hash,limit:1});
      if (falta(error)) return null;
      if (error) throw error;
      const item = data.find(row=>row.name===hash);
      return item ? Number(item.metadata?.size) : null;
    },
    async gravarBloco(hash,bytes) {
      if (!await bucketPrivado(true)) throw new Error('Bucket indisponível.');
      const {error} = await bucket.upload(caminho(hash),bytes,{contentType:'application/octet-stream',upsert:false});
      if (error && !duplicado(error)) throw error;
    },
    async lerBloco(hash) {
      if (!await bucketPrivado(false)) return null;
      const {data,error} = await bucket.download(caminho(hash));
      if (falta(error)) return null;
      if (error) throw error;
      return new Uint8Array(await data.arrayBuffer());
    },
  };
}
