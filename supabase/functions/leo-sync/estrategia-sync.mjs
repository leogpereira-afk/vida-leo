const tabela = 'leo_estrategia_sync';
const metadados = 'habilitado,tentativa,sucesso,atualizado,problema,ate';
const tipos = ['people', 'banks'];

function falha(mensagem, status = 503) {
  return Object.assign(new Error(mensagem), {status});
}
function validarResposta(resultado) {
  if (resultado.error) throw falha('Não foi possível acessar a sincronização da Impresilk.');
  return resultado.data;
}
async function lerEstado(sb, comFontes) {
  const dados = validarResposta(await sb.from(tabela)
    .select(comFontes ? metadados + ',fontes' : metadados).eq('id',true).single());
  if (!dados) throw falha('A sincronização da Impresilk ainda não está disponível.');
  return dados;
}
function resposta(registro, comFontes, agora) {
  const status = {
    enabled:registro.habilitado === true, busy:Boolean(registro.ate && Date.parse(registro.ate) > agora.getTime()),
    lastAttempt:registro.tentativa, lastSuccess:registro.sucesso,
    lastSnapshot:registro.atualizado, lastProblem:registro.problema
  };
  return comFontes ? {status, fontes:registro.fontes || null} : {status};
}

function origemAtual(origem) {
  return origem && ['ok','partial'].includes(origem.status) && Array.isArray(origem.rows);
}
export function prepararRetrato(atual, anterior, quando) {
  const fontes = {company:'impresilk',readAt:quando};
  const pendentes = [];
  for (const tipo of tipos) {
    const dados = atual?.[tipo];
    const ultima = anterior?.[tipo];
    if (origemAtual(dados)) {
      fontes[tipo] = {...dados, asOf:quando};
      continue;
    }
    pendentes.push(tipo === 'people' ? 'RH' : 'bancos');
    if (ultima?.asOf && ['ok','partial','stale'].includes(ultima.status)) {
      fontes[tipo] = {...ultima, status:'stale', reason:'Falha na atualização. Exibindo a última leitura disponível.'};
    } else if (tipo === 'people') {
      fontes[tipo] = {status:'unavailable',rows:[],count:null,salaryTotal:null,knownSalaryTotal:null,missingSalaryCount:null,source:'RH Impresilk',asOf:null,reason:'RH indisponível nesta consulta.'};
    } else {
      fontes[tipo] = {status:'unavailable',rows:[],source:'Gestão Impresilk',asOf:null,reason:'Bancos indisponíveis nesta consulta.'};
    }
  }
  return {fontes,problema:pendentes.length ? 'Falha ao consultar ' + pendentes.join(' e ') + '.' : null};
}

export async function executarSyncEstrategia(sb, corpo, lerFontesEstrategia, agora = () => new Date()) {
  const acao = corpo.acao;
  if (acao === 'estrategiaSyncConfigurar') {
    if (typeof corpo.enabled !== 'boolean') throw falha('Informe se a sincronização diária deve ficar ativa.',400);
    validarResposta(await sb.from(tabela).update({habilitado:corpo.enabled}).eq('id',true));
  }
  if (acao === 'estrategiaSyncStatus' || acao === 'estrategiaSyncConfigurar') {
    return resposta(await lerEstado(sb,false),false,agora());
  }
  const modo = {estrategiaSyncAgora:'manual',estrategiaSyncCron:'diario',estrategiaSyncFontes:'inicial'}[acao];
  if (!modo) throw falha('Operação de sincronização desconhecida.',400);
  const comFontes = modo !== 'diario';
  if (modo === 'inicial') {
    const estado = await lerEstado(sb,true);
    if (estado.fontes) return resposta(estado,true,agora());
  }
  const trava = validarResposta(await sb.rpc('leo_estrategia_sync_iniciar',{modo}));
  if (trava) {
    // A leitura anterior à trava pode ter coincidido com uma sincronização concluída.
    // Leia o retrato vigente sob nossa concessão antes de preservar uma origem parcial.
    const anterior = (await lerEstado(sb,true)).fontes;
    let fonte;
    try { fonte = await lerFontesEstrategia(sb); }
    catch { fonte = null; }
    const quando = agora().toISOString();
    const {fontes,problema} = prepararRetrato(fonte,anterior,quando);
    const valores = {fontes, atualizado:quando, problema, trava:null, ate:null};
    if (!problema) valores.sucesso = quando;
    // Uma tentativa expirada não substitui os dados de quem assumiu a trava.
    validarResposta(await sb.from(tabela).update(valores).eq('id',true).eq('trava',trava));
  }
  return resposta(await lerEstado(sb,comFontes),comFontes,agora());
}
