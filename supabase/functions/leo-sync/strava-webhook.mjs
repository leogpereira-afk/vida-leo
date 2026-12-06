const ENDPOINT = 'https://www.strava.com/api/v3/push_subscriptions';
const ASSINATURA = 'webhook:assinatura';
const CHECAGEM = 'webhook:checagem';
const HORA = 3_600_000;
const idValido = id => (typeof id === 'string' || Number.isSafeInteger(id)) && /^[1-9]\d{0,15}$/.test(String(id));
const segredoValido = valor => typeof valor === 'string' && /^[0-9a-f]{48}$/.test(valor);

async function ler(sb, tabela, campo, chave, selecao) {
  const {data, error} = await sb.from(tabela).select(selecao).eq(campo, chave).maybeSingle();
  if (error) throw Error('leitura indisponível');
  return data;
}

async function cache(sb, chave) {
  return (await ler(sb, 'leo_strava_cache', 'cache_key', chave, 'data'))?.data;
}
async function gravar(sb, chave, data) {
  const {error} = await sb.from('leo_strava_cache').upsert({
    cache_key: chave, data, fetched_at: new Date().toISOString(), expires_at: null
  }, {onConflict: 'cache_key'});
  if (error) throw Error('gravação indisponível');
}
async function configuracao(sb) {
  const cfg = (await ler(sb, 'leo_config', 'chave', 'strava_webhook_config', 'valor'))?.valor;
  return segredoValido(cfg?.rota) && segredoValido(cfg?.verificador) ? cfg : null;
}
async function assinaturaRemota(buscar, metodo, parametros) {
  const url = new URL(ENDPOINT);
  const opcoes = {method: metodo, redirect: 'error', signal: AbortSignal.timeout(7000)};
  if (metodo === 'GET') url.search = parametros.toString();
  else opcoes.body = parametros;
  const resposta = await buscar(url, opcoes);
  if (!resposta.ok) throw Error('assinatura indisponível');
  return resposta.json();
}

export async function garantirAssinaturaStrava(sb, {
  baseUrl, clientId, clientSecret, fetchImpl = fetch, forcar = false
} = {}) {
  if (!baseUrl || !clientId || !clientSecret) return {status:'sem_configuracao', ativa:false};
  let anterior;
  let destino;
  try {
    const cfg = await configuracao(sb);
    if (!cfg) return {status:'sem_configuracao', ativa:false};
    const raiz = new URL(baseUrl);
    if (raiz.protocol !== 'https:' || raiz.username || raiz.password) return {status:'sem_configuracao', ativa:false};
    const callback = new URL('/functions/v1/leo-sync/stravaWebhook/' + cfg.rota, raiz).href;
    // O cache guarda só a impressão do destino para reconhecer trocas de projeto ou rota.
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(callback));
    destino = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
    const [ultima, registrada] = await Promise.all([cache(sb, CHECAGEM), cache(sb, ASSINATURA)]);
    anterior = registrada?.destino === destino && idValido(registrada.id) ? registrada : null;
    if (!forcar && ultima?.destino === destino && Date.now() < ultima.proxima) {
      return {status:ultima.status, ativa:!!anterior};
    }

    const credenciais = new URLSearchParams({client_id:clientId, client_secret:clientSecret});
    const listar = async () => {
      const lista = await assinaturaRemota(fetchImpl, 'GET', credenciais);
      if (!Array.isArray(lista)) throw Error('assinatura inválida');
      return lista;
    };
    const lista = await listar();
    let nossa = lista.find(item => item.callback_url === callback);
    if (!nossa && lista.length === 0) {
      const parametros = new URLSearchParams(credenciais);
      parametros.set('callback_url', callback);
      parametros.set('verify_token', cfg.verificador);
      try {
        nossa = await assinaturaRemota(fetchImpl, 'POST', parametros);
      } catch (erro) {
        // Uma criação concorrente ou uma resposta perdida pode já ter cadastrado a nossa.
        nossa = (await listar()).find(item => item.callback_url === callback);
        if (!nossa) throw erro;
      }
    }
    if (nossa && !idValido(nossa.id)) throw Error('assinatura inválida');
    const status = nossa ? 'ativa' : 'outro_callback';
    // Somente uma resposta autoritativa altera a assinatura aceita pelo receptor.
    await gravar(sb, ASSINATURA, {id:nossa ? String(nossa.id) : null, destino});
    anterior = nossa;
    await gravar(sb, CHECAGEM, {status, destino, proxima:Date.now() + (nossa ? 24 : 1) * HORA});
    return {status, ativa:!!nossa};
  } catch {
    // Em uma falha transitória mantemos o ID confirmado, sem copiar respostas do provedor.
    if (destino) {
      try { await gravar(sb, CHECAGEM, {status:'adiada', destino, proxima:Date.now() + 5*60_000}); } catch { /* próxima execução retenta */ }
    }
    return {status:'adiada', ativa:!!anterior};
  }
}

const resposta = (status, corpo = '') => new Response(corpo, {status,
  headers:{'Content-Type':'application/json', 'Cache-Control':'no-store'}});
async function eventoLimitado(req) {
  const limite = 8192;
  if (Number(req.headers.get('content-length')) > limite || !req.body) return null;
  const leitor = req.body.getReader();
  const decodificador = new TextDecoder();
  let bytes = 0, corpo = '';
  try {
    for (;;) {
      const {done, value} = await leitor.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limite) { await leitor.cancel(); return null; }
      corpo += decodificador.decode(value, {stream:true});
    }
    return JSON.parse(corpo + decodificador.decode());
  } catch { return null; }
  finally { leitor.releaseLock(); }
}

export async function receberWebhookStrava(req, sb, rota, {despertar} = {}) {
  if (!segredoValido(rota)) return resposta(404);
  try {
    const cfg = await configuracao(sb);
    if (!cfg || rota !== cfg.rota) return resposta(404);
    if (req.method === 'GET') {
      const p = new URL(req.url).searchParams, desafio = p.get('hub.challenge');
      if (p.get('hub.mode') !== 'subscribe' || p.get('hub.verify_token') !== cfg.verificador ||
          !desafio || desafio.length > 256) return resposta(403);
      return resposta(200, JSON.stringify({'hub.challenge':desafio}));
    }
    if (req.method !== 'POST') return resposta(405);
    const evento = await eventoLimitado(req);
    if (!evento || !idValido(evento.subscription_id) || !idValido(evento.owner_id)) return resposta(400);
    const [assinatura, dono] = await Promise.all([
      cache(sb, ASSINATURA), ler(sb, 'leo_config', 'chave', 'strava_refresh', 'atleta:valor->>atleta')
    ]);
    if (!idValido(assinatura?.id)) return resposta(503); // a criação pode ainda estar gravando o ID
    if (String(evento.subscription_id) !== String(assinatura.id)) return resposta(403);
    // Uma inscrição de aplicativo pode entregar eventos de atletas que não usam esta Central.
    if (!idValido(dono?.atleta) || String(evento.owner_id) !== String(dono.atleta)) return resposta(200);
    if (evento.object_type !== 'activity' || !['create','update'].includes(evento.aspect_type)) return resposta(200);
    if (!idValido(evento.object_id)) return resposta(400);
    // A fila só armazena uma intenção por ID. A rotina autenticada relê o estado atual do Strava.
    await gravar(sb, 'evento:' + evento.object_id, {atleta:String(dono.atleta)});
    // Depois de persistido, mesmo uma instância encerrada pode ser retomada pelo cron.
    try { despertar?.()?.catch?.(() => {}); } catch { /* fila persistida */ }
    return resposta(200);
  } catch { return resposta(503); }
}
