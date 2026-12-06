const formatarData = new Intl.DateTimeFormat('pt-BR', {
  timeZone:'America/Sao_Paulo', day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit'
});
function horario(instante) {
  const data = new Date(instante);
  return instante && !Number.isNaN(data.getTime()) ? formatarData.format(data) : 'Ainda sem registro';
}

export function montarSincronizacao({elemento, api, aoAtualizar}) {
  const doc = elemento.ownerDocument;
  const win = doc.defaultView;
  elemento.innerHTML = `<section class="es-sync" aria-label="Sincronização das fontes da Impresilk">
    <div class="es-sync-top"><div><strong>Fontes da Impresilk</strong>
    <div class="es-sync-ultima">Última atualização completa <span data-es="sucesso">Consultando…</span></div></div>
    <div class="es-sync-acoes">
    <button type="button" class="btn" data-es="auto" aria-pressed="false" disabled>Sincronização diária</button>
    <button type="button" class="btn primary" data-es="agora" disabled>Sincronizar agora</button>
    </div></div>
    <div class="es-sync-retorno" data-es="aviso" role="status" aria-live="polite"></div>
    <details><summary>Horário e última tentativa</summary><p>A atualização automática roda no servidor a partir das 6h, no horário de Brasília, mesmo com a Central fechada. Se uma fonte falhar, o servidor tenta novamente na hora seguinte a partir desse horário.</p>
    <p>Última tentativa <span data-es="tentativa">Consultando…</span></p></details></section>`;
  const obter = id => elemento.querySelector('[data-es="'+id+'"]');
  const auto=obter('auto'), manual=obter('agora'), aviso=obter('aviso');
  let estado=null, ocupado=false, encerrado=false, timer, versao, mensagem='', avisoDados='';
  let consultandoStatus=false, acaoPendente=null;
  async function avisarDados(texto) {
    if (texto===avisoDados || encerrado) return;
    avisoDados=texto;
    await aoAtualizar(null,texto);
  }
  function apresentar() {
    auto.disabled = ocupado || !estado;
    manual.disabled = ocupado || Boolean(estado?.busy);
    auto.setAttribute('aria-pressed',String(Boolean(estado?.enabled)));
    auto.textContent = estado ? 'Sincronização diária · ' + (estado.enabled ? 'Ativa':'Desativada') : 'Sincronização diária';
    manual.textContent = ocupado || estado?.busy ? 'Sincronizando…' : 'Sincronizar agora';
    obter('sucesso').textContent = estado ? horario(estado.lastSuccess) : (mensagem ? 'Indisponível' : 'Consultando…');
    obter('tentativa').textContent = estado ? horario(estado.lastAttempt) : (mensagem ? 'Indisponível' : 'Consultando…');
    aviso.textContent = mensagem || (estado?.busy ? 'Atualização em andamento.' : estado?.lastProblem || '');
  }
  function agendar() {
    win.clearTimeout(timer);
    if (encerrado || doc.visibilityState==='hidden') return;
    timer=win.setTimeout(()=>executar('estrategiaSyncStatus'),estado?.busy ? 4000 : 60000);
  }
  async function executar(acao,payload={}) {
    if (encerrado) return;
    if (ocupado) {
      if(consultandoStatus && !acaoPendente && (acao==='estrategiaSyncAgora' || acao==='estrategiaSyncConfigurar')) {
        acaoPendente={acao,payload};
        auto.disabled=true;manual.disabled=true;
      }
      return;
    }
    ocupado=true;
    consultandoStatus=acao==='estrategiaSyncStatus';
    win.clearTimeout(timer);
    // A consulta periódica de status não muda o botão em que o usuário está.
    if(acao!=='estrategiaSyncStatus'){mensagem='';apresentar();}
    try {
      let resp=await api(acao,payload);
      if(encerrado)return;
      if(!resp || !resp.status)throw new Error();
      const novaVersao=resp.status.lastSnapshot && versao!==resp.status.lastSnapshot;
      const primeiraCarga=acao==='estrategiaSyncStatus' && !resp.status.busy && !resp.status.lastSnapshot && versao===undefined;
      if(!resp.fontes && (novaVersao || primeiraCarga)) {
        resp=await api('estrategiaSyncFontes',{});
        if(encerrado)return;
      }
      estado=resp.status;
      if(resp.fontes && versao!==estado.lastSnapshot) {
        await aoAtualizar(resp.fontes,'');
        avisoDados='';
        if(encerrado)return;
        versao=estado.lastSnapshot;
      }
      if(!resp.fontes && versao===undefined && !estado.busy) {
        await avisarDados('Os dados da Impresilk ainda não estão disponíveis. Use Sincronizar agora para tentar novamente.');
      } else if(versao!==undefined && !estado.busy) await avisarDados('');
      if(acao==='estrategiaSyncConfigurar') mensagem=estado.enabled?'Atualização diária ativada.':'Atualização diária desativada.';
      else if(acao==='estrategiaSyncAgora' && !estado.busy && !estado.lastProblem) mensagem='Fontes da Impresilk atualizadas.';
      else mensagem='';
    } catch {
      if(!encerrado){
        mensagem='Não foi possível consultar a sincronização. Use Sincronizar agora para tentar novamente.';
        await avisarDados(versao===undefined ? mensagem : 'Falha ao atualizar. Os dados exibidos são da última leitura disponível.');
      }
    } finally {
      ocupado=false;consultandoStatus=false;
      if(!encerrado){
        apresentar();
        const pendente=acaoPendente;acaoPendente=null;
        if(pendente) await executar(pendente.acao,pendente.payload);
        else agendar();
      }
    }
  }
  manual.addEventListener('click',()=>executar('estrategiaSyncAgora'));
  auto.addEventListener('click',()=>executar('estrategiaSyncConfigurar',{enabled:!estado?.enabled}));
  const visibilidade=()=>{if(doc.visibilityState==='visible')executar('estrategiaSyncStatus');else win.clearTimeout(timer);};
  doc.addEventListener('visibilitychange',visibilidade);
  return {
    iniciar:()=>executar('estrategiaSyncFontes'),
    atualizar:()=>executar('estrategiaSyncStatus'),
    destruir:()=>{encerrado=true;win.clearTimeout(timer);doc.removeEventListener('visibilitychange',visibilidade);elemento.replaceChildren();}
  };
}
