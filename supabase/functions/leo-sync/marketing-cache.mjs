// Somente para uso interno da Edge Function. A chave não vem da requisição.
const TABELA = 'painel_cache';
const PERMITIDAS = /^leo_marketing_(?:conteudo_v1|cadastros_v1|(?:fortemais|domo|minaslab|impresilk|diamond|bosques)_admin|(?:fortemais|domo|minaslab)_(?:cron|direto_(?:ga4|search|perfil|instagram|meta_ads|google_ads)))$/;
const falha = () => Object.assign(new Error('Não foi possível confirmar os dados de Marketing. Releia os dados antes de tentar novamente.'), {status:503});
const conflito = () => Object.assign(new Error('Os dados de Marketing mudaram. Releia antes de salvar novamente.'), {status:409});

// A ordem das propriedades pode mudar quando o PostgreSQL devolve valores JSONB.
function iguais(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const chaves = Object.keys(a);
  return chaves.length === Object.keys(b).length && chaves.every(k => Object.hasOwn(b,k) && iguais(a[k],b[k]));
}

function conferirChave(chave) {
  if (typeof chave !== 'string' || !PERMITIDAS.test(chave)) throw falha();
}

async function lerRegistro(sb, chave) {
  const {data,error} = await sb.from(TABELA).select('*').eq('chave',chave).maybeSingle();
  if (error || data === undefined || (data !== null && data.chave !== chave)) throw falha();
  return data;
}

export async function lerCacheMarketing(sb, chave) {
  conferirChave(chave);
  try { return await lerRegistro(sb,chave); }
  catch { throw falha(); }
}

// Quando o valor depende de uma leitura anterior, passar a linha completa lida
// (inclusive null na criação). Assim o CAS cobre também o tempo de edição.
export async function gravarCacheMarketing(sb, chave, valor, anterior = undefined) {
  conferirChave(chave);
  try {
    const antes = anterior === undefined ? await lerRegistro(sb,chave) : anterior;
    if (antes !== null && (antes.chave !== chave || !Object.hasOwn(antes,'valor') || !Object.hasOwn(antes,'atualizado_em'))) throw falha();
    const novo = JSON.parse(JSON.stringify(valor));
    if (antes && iguais(antes.valor,novo)) return antes;

    // A cópia registra também a ausência original. INSERT sem upsert impede
    // substituir um backup. Só prosseguir depois de reler e conferir a cópia.
    const instante = new Date().toISOString();
    const copia = 'leo_marketing_backup_' + crypto.randomUUID();
    const snapshot = {chave, antes};
    const backup = await sb.from(TABELA).insert({chave:copia, valor:snapshot, atualizado_em:instante});
    if (backup.error || !iguais((await lerRegistro(sb,copia))?.valor,snapshot)) throw falha();

    // O carimbo precisa avançar inclusive em duas gravações no mesmo milissegundo.
    const anteriorMs = Date.parse(antes?.atualizado_em);
    const atualizado_em = new Date(Math.max(Date.now(),Number.isFinite(anteriorMs) ? anteriorMs+1 : 0)).toISOString();
    if (antes === null) {
      const {error} = await sb.from(TABELA).insert({chave, valor:novo, atualizado_em});
      if (error?.code === '23505') throw conflito();
      if (error) throw falha();
    } else {
      let operacao = sb.from(TABELA).update({valor:novo, atualizado_em}).eq('chave',chave);
      operacao = antes.atualizado_em === null
        ? operacao.is('atualizado_em',null)
        : operacao.eq('atualizado_em',antes.atualizado_em);
      if (Number.isSafeInteger(antes.valor?.versao)) operacao = operacao.eq('valor->>versao',String(antes.valor.versao));
      const {data,error} = await operacao.select('chave').maybeSingle();
      if (error) throw falha();
      if (!data) throw conflito();
    }
    const salvo = await lerRegistro(sb,chave);
    if (!salvo || !iguais(salvo.valor,novo)) throw falha();
    return salvo;
  } catch (erro) {
    // Não propagar mensagens ou respostas brutas do provedor de dados.
    throw erro?.status === 409 ? conflito() : falha();
  }
}
