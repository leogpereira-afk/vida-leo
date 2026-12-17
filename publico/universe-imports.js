// A Central autentica o titular. O quadro isolado recebe só os dados da Universe.
(() => {
  'use strict';
  const pacote = '6947a491438471a47841febe2107e213fc92b24f4c0b162eba5b0c3bd1eb0d9e';
  const parte = 524288;
  const sessao = () => typeof pegaToken === 'function' ? pegaToken() : '';
  let ativo = false;
  const resumo = async blob => Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
    v => v.toString(16).padStart(2, '0')
  ).join('');
  const aviso = e => ({
    401: 'Entre novamente na Central com a conta do titular.',
    403: 'Acesso restrito à Central do Léo.',
    409: 'Outra aba salvou primeiro. Exporte sua cópia antes de recarregar.',
    413: 'Arquivo ou cadastro acima do limite de envio.',
    422: 'Confira a estrutura do cadastro ou o tipo de arquivo.'
  })[e.status] || e.aviso || 'Não foi possível conectar ao Supabase. Tente novamente.';

  function abrir() {
    if (ativo) return;
    const token = sessao();
    if (!token) return alert('Entre na Central para abrir a Universe.');
    ativo = true;
    const host = document.createElement('div');
    host.id = 'universe-portal';
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      :host{color-scheme:light}
      *{box-sizing:border-box}
      dialog{padding:0;border:0;max-width:none;max-height:none;width:100vw;height:100vh;height:100dvh;margin:0;overflow:hidden;
        background:#f7f6fb;color:#211d35;font:14px/1.4 system-ui,sans-serif}
      dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#221741}
      header{background:#291b45;color:#fff;display:flex;align-items:center;gap:14px;padding:7px 14px;flex-wrap:wrap}
      button{color:inherit;font:600 13px system-ui;cursor:pointer;background:#ffffff15;border:1px solid #ffffff50;border-radius:8px;padding:7px 11px}
      button:hover{background:#ffffff33}button:focus-visible{outline:3px solid #d6bfff}button:disabled{opacity:.6}
      span{font-size:13px;color:#dfd3fe;margin-left:auto}span.warn{color:#ffdaa7}
      main{position:relative;min-height:0;flex:1;display:grid;place-items:center}
      section{max-width:440px;text-align:center;padding:28px}
      section b{font-size:21px;letter-spacing:-.5px}section p{color:#5f5571}
      section button,section button:hover{color:#fff;background:#693bb5;padding:10px 16px}
      iframe{position:absolute;inset:0;border:0;width:100%;height:100%;background:white}
      @media(max-width:630px){header{gap:6px;padding:6px 9px}header b{display:none}span{font-size:11px;max-width:50%}button{font-size:12px;padding:6px 8px}}
    </style><dialog aria-label="Universe Imports">
      <header><button id="voltar">← Central</button><b>Universe Imports</b>
        <span role="status" aria-live="polite">Conectando…</span><button id="reabrir" hidden>Recarregar</button></header>
      <main><section><b>Universe Imports</b><p>Carregando catálogo, fotos e base fiscal…</p>
      <button id="tentar" hidden>Tentar novamente</button></section></main></dialog>`;
    const $ = s => root.querySelector(s);
    const caixa = $('dialog'), status = $('span'), voltar = $('#voltar');
    const controle = new AbortController();
    let canal, url, revisao, pendente = false, problema = false, pronto = false;
    let salvando = false, fechando = false, watchdog;
    const overflow = document.body.style.overflow;
    function sinal(msg, erro = false) {
      status.textContent = msg;
      status.classList.toggle('warn', erro);
    }
    function antes(e) {
      if (pendente) { e.preventDefault(); e.returnValue = ''; }
    }
    function limpar() {
      controle.abort();
      clearTimeout(watchdog);
      canal?.close();
      if (url) URL.revokeObjectURL(url);
      window.removeEventListener('beforeunload', antes);
      window.removeEventListener('storage', conferir);
      caixa.close();
      host.remove();
      document.body.style.overflow = overflow;
      ativo = false;
    }
    function conferir() {
      if (sessao() !== token) limpar();
    }
    async function fechar(reabrir = false) {
      if (fechando) return;
      fechando = true;
      voltar.disabled = true;
      if (pendente && !problema) {
        canal?.postMessage({op:'flush'});
        for (let i=0; i<100 && pendente && !problema; i++) await new Promise(ok=>setTimeout(ok,80));
      }
      if (pendente && !confirm('Há alterações sem confirmação do Supabase. Se sair agora, você perderá essas alterações. Sair mesmo assim?')) {
        fechando = false;
        voltar.disabled = false;
        return;
      }
      limpar();
      if (reabrir) return abrir();
      const local = new URL(location.href);
      if (local.searchParams.get('painel') === 'universe') {
        local.searchParams.delete('painel');
        history.replaceState(history.state, '', local);
      }
    }
    document.body.appendChild(host);
    document.body.style.overflow = 'hidden';
    caixa.showModal();
    caixa.oncancel = e => {e.preventDefault(); fechar();};
    voltar.onclick = () => fechar();
    $('#tentar').onclick = $('#reabrir').onclick = () => fechar(true);
    window.addEventListener('beforeunload', antes);
    window.addEventListener('storage', conferir);

    async function requisicao(caminho, body, tipo) {
      if (!token || sessao() !== token) throw {status:401};
      const endpoint = new URL('./universe-imports', API_SYNC);
      endpoint.search = '?a=' + caminho;
      const headers = {Authorization:'Bearer ' + token};
      if (tipo) headers['x-tipo'] = tipo;
      if (typeof body === 'string') headers['Content-Type'] = 'application/json';
      const parada = new AbortController();
      const abortar = () => parada.abort();
      const tempo = setTimeout(abortar, 60000);
      controle.signal.addEventListener('abort', abortar, {once:true});
      try {
        if (controle.signal.aborted) throw Error();
        const r = await fetch(endpoint, {method:body ? 'POST' : 'GET', body, headers, redirect:'error',
          credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', signal:parada.signal});
        if (!r.ok) throw {status:r.status};
        if (caminho === 'estado' || body) return await r.json();
        return {blob:await r.blob(),total:Number(r.headers.get('x-partes')),tipo:r.headers.get('x-tipo')};
      } finally {
        clearTimeout(tempo);
        controle.signal.removeEventListener('abort', abortar);
      }
    }

    async function arquivo(op, key, value) {
      if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) throw {status:422};
      const caminho = 'arquivo&key=' + key + '&p=';
      if (op === 'put') {
        if (!(value instanceof Blob) || !value.size || value.size > 64*parte) throw {status:413};
        if (await resumo(value) !== key) throw {status:422};
        const n = Math.ceil(value.size/parte);
        for (let i=0; i<n; i++) {
          const r = await requisicao(caminho + i + '&n=' + n, value.slice(i*parte,(i+1)*parte), value.type || 'application/octet-stream');
          if (r.ok !== true) throw Error();
        }
        return true;
      }
      const blocos = [];
      let n = 1, tipo;
      try {
        for (let i=0; i<n; i++) {
          const a = await requisicao(caminho + i);
          if (!Number.isInteger(a.total) || a.total<1 || a.total>64 || (i && (n!==a.total || tipo!==a.tipo))) throw Error();
          n = a.total;
          tipo = a.tipo;
          blocos.push(a.blob);
        }
      } catch (e) {
        if (e.status === 404) return null;
        throw e;
      }
      const blob = new Blob(blocos,{type:tipo});
      if (await resumo(blob) !== key) throw {aviso:'Arquivo com dados incompletos. Tente recarregar.'};
      return blob;
    }
    async function salvar(dados) {
      if (salvando || !pronto) throw Error();
      salvando = true;
      sinal('Salvando no Supabase…');
      try {
        const r = await requisicao('estado', JSON.stringify({revisao,dados}));
        if (r.revisao !== revisao + 1) throw Error();
        revisao = r.revisao;
        return true;
      } finally { salvando = false; }
    }
    function falhou(texto) {
      clearTimeout(watchdog);
      sinal('Abertura interrompida', true);
      $('iframe')?.remove();
      $('section').hidden = false;
      $('section p').textContent = texto;
      $('#tentar').hidden = false;
    }
    async function mensagem({data:m}) {
      if (!m || controle.signal.aborted) return;
      if (m.op === 'error') return falhou(m.error);
      if (m.op === 'ready') {
        clearTimeout(watchdog);
        pronto = true;
        sinal('Supabase conectado');
        return;
      }
      if (m.op === 'dirty') {
        pendente = true;
        sinal('Alterações pendentes…');
        return;
      }
      if (m.op === 'clean') {
        pendente = problema = false;
        $('#reabrir').hidden = true;
        sinal('Salvo no Supabase');
        return;
      }
      if (!Number.isSafeInteger(m.id) || !['save','get','put'].includes(m.op)) return;
      try {
        const value = m.op === 'save' ? await salvar(m.value) : await arquivo(m.op,m.key,m.value);
        canal.postMessage({id:m.id,ok:true,value});
      } catch (e) {
        const error = aviso(e);
        if (m.op === 'save') {
          problema = true;
          $('#reabrir').hidden = false;
          sinal(e.status === 409 ? 'Conflito de edição' : 'Gravação pendente',true);
        }
        canal.postMessage({id:m.id,ok:false,error});
      }
    }
    (async () => {
      if (!window.DecompressionStream || !crypto.subtle) throw {aviso:'Atualize seu navegador para abrir o painel.'};
      const [app,estado] = await Promise.all([requisicao('painel&key='+pacote), requisicao('estado')]);
      if (await resumo(app.blob) !== pacote || estado?.dados?.version !== 2 || !Number.isSafeInteger(estado.revisao))
        throw {aviso:'Dados incompletos. Recarregue o painel para conferir a versão.'};
      revisao = estado.revisao;
      const fluxo = app.blob.stream().pipeThrough(new DecompressionStream('gzip'));
      const html = await new Response(fluxo,{headers:{'Content-Type':'text/html;charset=utf-8'}}).blob();
      if (controle.signal.aborted || sessao() !== token) return;
      url = URL.createObjectURL(html);
      const frame = document.createElement('iframe');
      frame.title = 'Painel da Universe Imports';
      frame.referrerPolicy = 'no-referrer';
      frame.setAttribute('sandbox','allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox');
      frame.addEventListener('load', () => {
        if (controle.signal.aborted) return;
        const ponte = new MessageChannel();
        canal = ponte.port1;
        canal.onmessage = mensagem;
        // A origem do quadro isolado é opaca. Somente este quadro recebe a porta.
        frame.contentWindow.postMessage({type:'universe:connect',state:estado.dados},'*',[ponte.port2]);
      }, {once:true});
      frame.src = url;
      $('section').hidden = true;
      $('main').appendChild(frame);
      watchdog = setTimeout(()=>falhou('O painel demorou a responder. Abra a Universe novamente.'),45000);
    })().catch(e => {if (!controle.signal.aborted) falhou(aviso(e));});
  }
  window.abrirUniverseImports = abrir;
  if (new URLSearchParams(location.search).get('painel') === 'universe') {
    const app = document.querySelector('.app');
    const observar = new MutationObserver(verificar);
    function verificar() {
      if (!app || app.style.display === 'none' || !sessao()) return;
      observar.disconnect();
      abrir();
    }
    if (app) observar.observe(app,{attributes:true,attributeFilter:['style']});
    verificar();
  }
})();
