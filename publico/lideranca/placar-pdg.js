// O placar pertence à Impresilk. A cópia de leitura fica fora dos registros editáveis da Central.
const cacheKey = 'placar-pdg-v1';
const diaNaEmpresa = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

function conferir(resposta) {
  const instante = Date.parse(resposta?.checkedAt);
  if (!Number.isFinite(instante) || !resposta.cycleId || !Number.isSafeInteger(resposta.version) ||
      resposta.version < 1 || !Array.isArray(resposta.scores) || !Array.isArray(resposta.unavailable)) {
    throw new Error('A Impresilk não confirmou o placar do ciclo.');
  }
  const ids = new Set();
  for (const item of resposta.scores) {
    if (!item || typeof item.personId !== 'string' || !item.personId || ids.has(item.personId) ||
        !Number.isSafeInteger(item.points) || item.points < 0) throw new Error('Leitura de XP incompleta.');
    ids.add(item.personId);
  }
  for (const id of resposta.unavailable) {
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('Vínculo de participante ambíguo.');
    ids.add(id);
  }
  return resposta;
}

export function criarPlacarPdg({request, metadata, onChange, environment=globalThis.window,
  document=globalThis.document, intervalMs=45000}) {
  let leitura, confirmado=false, ativo=false, rodada=0, timer, pendente;

  function enrichPeople(pessoas) {
    const saldos = new Map(leitura?.scores.map(p=>[p.personId,p.points]));
    const indisponiveis = new Set(leitura?.unavailable);
    return pessoas.map(p=>{
      if (p.pertenceVirada === false) return p;
      if (saldos.has(p.id)) {
        return {...p, officialPoints:saldos.get(p.id), officialAsOf:diaNaEmpresa.format(new Date(leitura.checkedAt)),
          pdgStatus:confirmado ? 'live' : 'cached', pdgCheckedAt:leitura.checkedAt};
      }
      if (!leitura || indisponiveis.has(p.id)) return {...p, pdgStatus:'unavailable', officialPoints:null, officialAsOf:''};
      return {...p,pdgStatus:'unlinked'};
    });
  }
  function atualizar() {
    if (!ativo) return Promise.resolve(false);
    if (pendente) return pendente;
    const minhaRodada = rodada;
    const tarefa = (async()=>{
      try {
        const nova = conferir(await request({acao:'liderancaPlacarPdg'}));
        if (!ativo || rodada !== minhaRodada) return false;
        if (leitura && (Date.parse(nova.checkedAt) < Date.parse(leitura.checkedAt) ||
            (nova.cycleId === leitura.cycleId && nova.version < leitura.version))) {
          throw new Error('Aguardando a versão atual do placar.');
        }
        leitura = nova;
        confirmado = true;
        onChange();
        try { await metadata.set(cacheKey,nova); } catch { /* A leitura online continua disponível. */ }
        return true;
      } catch {
        if (ativo && rodada === minhaRodada) { confirmado=false; onChange(); }
        return false;
      }
    })();
    pendente = tarefa;
    tarefa.finally(()=>{ if(pendente === tarefa) pendente=null; });
    return tarefa;
  }
  function visivel() { if (!document?.hidden) void atualizar(); }
  function desconectou() { if (confirmado) { confirmado=false; onChange(); } }
  function start() {
    if (ativo) return;
    ativo = true;
    confirmado = false;
    const minhaRodada = ++rodada;
    metadata.get(cacheKey).then(cache=>{
      if (cache && ativo && rodada === minhaRodada && !leitura) { leitura=conferir(cache); onChange(); }
    }).catch(()=>{});
    environment?.addEventListener('online',visivel);
    environment?.addEventListener('offline',desconectou);
    environment?.addEventListener('focus',visivel);
    document?.addEventListener('visibilitychange',visivel);
    if (intervalMs>0) timer=setInterval(visivel,intervalMs);
    visivel();
  }
  function stop() {
    ativo=false; confirmado=false; rodada++; pendente=null;
    clearInterval(timer);
    environment?.removeEventListener('online',visivel);
    environment?.removeEventListener('offline',desconectou);
    environment?.removeEventListener('focus',visivel);
    document?.removeEventListener('visibilitychange',visivel);
  }
  return {start,stop,atualizar,enrichPeople};
}
