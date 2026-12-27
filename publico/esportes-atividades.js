/* Histórico pessoal: usa a mesma consulta autorizada e o mesmo cache da tela Strava. */
const EsportesAtividades = (() => {
  const modalidades = { corrida: 'Corrida', mtb: 'Mountain Bike', hyrox: 'HYROX', musculacao: 'Musculação' };
  const todas = { ...modalidades, outros: 'Outras atividades' };
  const periodos = { dia: 'Dia', semana: 'Semana', mes: 'Mês', ano: 'Ano' };
  const permiteTodoHistorico = modalidade => Object.hasOwn(modalidades, modalidade);
  const fmt = (n, casas = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas });
  const numero = v => v == null || typeof v === 'boolean' || String(v).trim() === '' || !Number.isFinite(+v) || +v < 0 ? null : +v;
  const duracao = s => {
    if (s == null) return 'Duração não informada';
    if (s > 0 && s < 60) return fmt(s) + ' s';
    const minutos = Math.round(s / 60);
    return minutos >= 60 ? Math.floor(minutos / 60) + ' h' + (minutos % 60 ? ' ' + minutos % 60 + ' min' : '') : minutos + ' min';
  };
  function diaValido(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T12:00:00');
    return Number.isFinite(+d) && dataLocal(d) === s;
  }
  function mover(dia, unidade, n) {
    const d = new Date(dia + 'T12:00:00');
    if (unidade === 'mes') { d.setDate(1); d.setMonth(d.getMonth() + n); }
    else if (unidade === 'ano') { d.setMonth(0, 1); d.setFullYear(d.getFullYear() + n); }
    else d.setDate(d.getDate() + n * (unidade === 'semana' ? 7 : 1));
    return dataLocal(d);
  }
  function intervalo(unidade, dia) {
    let inicio = dia;
    if (unidade === 'semana') inicio = mover(dia, 'dia', -((new Date(dia + 'T12:00:00').getDay() + 6) % 7));
    if (unidade === 'mes') inicio = dia.slice(0, 7) + '-01';
    if (unidade === 'ano') inicio = dia.slice(0, 4) + '-01-01';
    return { inicio, fim: mover(mover(inicio, unidade, 1), 'dia', -1) };
  }
  function classeStrava(a) {
    const tipo = String(a.tipo || '').trim().toLowerCase();
    const nome = String(a.nome || '').toLowerCase();
    if (['cardio', 'hyrox', 'hybridracing'].includes(tipo) || /\bhyrox\b/.test(nome) || (tipo === 'workout' && /\bcardio\b/.test(nome))) return 'hyrox';
    if (['run', 'trailrun', 'virtualrun'].includes(tipo)) return 'corrida';
    if (['ride', 'gravelride', 'virtualride', 'mountainbikeride', 'emountainbikeride', 'ebikeride'].includes(tipo)) return 'mtb';
    if (tipo === 'weighttraining') return 'musculacao';
    return 'outros';
  }
  function duracaoStrava(modalidade, mov, decorrido) {
    return modalidade === 'hyrox' ? (decorrido ?? mov) : (mov || decorrido || mov);
  }
  function importar(a) {
    if (!a || !a.id || !diaValido(String(a.inicioLocal || '').slice(0, 10))) return null;
    const modalidade=classeStrava(a);
    const mov=numero(a.movingTime), decorrido=numero(a.elapsedTime);
    const detalhes=modalidade==='mtb' ? {elevacao:numero(a.elevacao),eletrica:/^e(mountain)?bikeride$/i.test(a.tipo)?'sim':''} : {};
    return {
      stravaId: String(a.id), data: a.inicioLocal.slice(0, 10), hora: a.inicioLocal.slice(11, 16),
      nome: typeof stravaNomeTreino === 'function' ? stravaNomeTreino(a.nome || a.tipo) : (a.nome || a.tipo),
      modalidade, detalhes, movingTime: mov, elapsedTime: decorrido, duracaoSeg: duracaoStrava(modalidade, mov, decorrido),
      distanciaKm: numero(a.distanciaM) == null ? null : a.distanciaM / 1000,
      calorias: numero(a.calorias), fonte: 'Strava'
    };
  }
  function juntar(manuais, importados) {
    const porId = new Map();
    for (const dado of importados) {
      const a = importar(dado);
      if (a) porId.set(a.stravaId, a);
    }
    const livres = [], vinculados = new Set();
    for (const m of manuais) {
      if (!m || !m.id || !diaValido(m.data) || !Object.hasOwn(modalidades, m.modalidade)) continue;
      const id = String(m.stravaId || ''), s = porId.get(id);
      if (id && vinculados.has(id)) continue;
      if (id) vinculados.add(id);
      const manual = { manualId: m.id, stravaId: id, nome: m.nome || modalidades[m.modalidade], data: m.data,
        modalidade: m.modalidade, calorias: numero(m.calorias), distanciaKm: numero(m.distanciaKm),
        duracaoSeg: numero(m.duracaoSeg), local:m.local || '', tipoSessao:m.tipoSessao || '', registradoEm:m.registradoEm || '', detalhes:m.detalhes || {}, planejadoId:m.planejadoId || '', fonte: id ? 'Manual + Strava' : 'Manual' };
      if (!s) { livres.push(manual); continue; }
      s.duracaoSeg=duracaoStrava(manual.modalidade, s.movingTime, s.elapsedTime);
      const unido={...s,...manual,nome:m.nome || s.nome,detalhes:{...s.detalhes,...manual.detalhes},data:s.data};
      for (const k of ['duracaoSeg','calorias','distanciaKm']) {
        unido[k]=m.metricasEditadas?.includes(k) ? manual[k] : (s[k] ?? manual[k]);
      }
      if (manual.modalidade==='mtb') unido.detalhes.elevacao=manual.detalhes.elevacao ?? s.detalhes?.elevacao;
      porId.set(id, unido);
    }
    return [...porId.values(), ...livres].sort((a,b) =>
      (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')) || String(b.registradoEm || '').localeCompare(a.registradoEm || '') || String(a.nome).localeCompare(String(b.nome)));
  }
  function resumo(atividades, periodo, modalidade = '') {
    const itens = atividades.filter(a => (!periodo || (a.data >= periodo.inicio && a.data <= periodo.fim)) && (!modalidade || modalidade === a.modalidade));
    const presentes = itens.filter(a => a.calorias != null), cronometrados = itens.filter(a => a.duracaoSeg != null);
    const percursos=itens.filter(a=>['corrida','mtb'].includes(a.modalidade) || (a.modalidade==='hyrox' && a.distanciaKm!=null)),
      distancias=percursos.filter(a=>a.distanciaKm!=null);
    return { itens, km:distancias.length?distancias.reduce((s,a)=>s+a.distanciaKm,0):null, comDistancia:distancias.length, comPercurso:percursos.length, quantidade: itens.length, modalidades: [...new Set(itens.map(a=>todas[a.modalidade]))],
      kcal: presentes.length ? presentes.reduce((s,a)=>s+a.calorias,0) : null, comKcal: presentes.length,
      segundos: cronometrados.length ? cronometrados.reduce((s,a)=>s+a.duracaoSeg,0) : null, comTempo: cronometrados.length };
  }
  function energia(r) {
    if (!r.quantidade) return 'Sem calorias registradas';
    if (r.kcal == null) return 'Calorias não informadas';
    return fmt(r.kcal) + ' kcal' + (r.comKcal === r.quantidade ? '' : ' em ' + r.comKcal + ' de ' + r.quantidade + ' treinos');
  }
  const manuais = () => Array.isArray(E.esportes?.atividadesManuais) ? E.esportes.atividadesManuais : [];
  const dadosStrava = () => typeof stravaCache !== 'undefined' && stravaCache ? stravaCache : null;
  const atividades = () => juntar(manuais(), dadosStrava()?.atividades || []);
  const quantidade = n => n === 1 ? '1 treino' : n + ' treinos';
  function gravar(lista) {
    const antes = E.esportes, mt = E._mt;
    E.esportes = { ...antes, atividadesManuais: lista };
    try { salvar(); }
    catch (e) { E.esportes = antes; E._mt = mt; throw e; }
  }
  function no(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto != null) el.textContent = texto;
    return el;
  }
  function botao(texto, acao, classe) {
    const b = no('button', classe || 'eativ-botao', texto);
    b.type = 'button'; b.onclick = acao; return b;
  }
  function adicionarPercurso(corpo, treino) {
    const espaco = no('div','ecl-acoes');
    const aviso = no('small','eativ-status');
    aviso.setAttribute('role','status');
    corpo.append(espaco);
    async function carregar() {
      aviso.textContent = 'Carregando percurso…';
      espaco.replaceChildren(aviso);
      try {
        const resposta = await apiSync('POST',{acao:'stravaPercurso',id:treino.stravaId});
        if (!espaco.isConnected) return;
        if (resposta?.polyline === null) { espaco.remove(); return; }
        const mapa = EsportesPercurso.montar(resposta?.polyline, treino);
        if (!mapa) throw Error('Percurso inválido');
        espaco.replaceWith(mapa);
      } catch (erro) {
        if (!espaco.isConnected) return;
        aviso.textContent = erro.message === 'HTTP 429' ? 'Limite de consultas do Strava atingido. Tente mais tarde.' : 'Não foi possível carregar o percurso.';
        espaco.append(botao('Tentar novamente',carregar,'btn ghost mini'));
      }
    }
    carregar();
  }
  function abrirTreinos(treinos, acionador) {
    if (!treinos.length) return;
    const primeiro = treinos[0], modalidade = todas[primeiro.modalidade] || todas.outros;
    const varios = treinos.length > 1;
    const contexto = modalidade + ' · ' + fmtDataAno(primeiro.data);
    // O modal devolve o foco ao controle ativo, inclusive após um toque no Safari.
    acionador.focus({preventScroll:true});
    abrirModal(varios ? 'Treinos do dia' : 'Detalhes do treino', esc(contexto), corpo => {
      corpo.classList.add('ecl-treinos-modal');
      function escolher(anterior) {
        const lista = no('ol','ecl-escolha-treinos');
        for (const a of treinos) {
          const item = no('li');
          const rotulo = [a.nome || modalidade, a.hora, a.duracaoSeg != null ? duracao(a.duracaoSeg) : ''].filter(Boolean);
          const b = botao(rotulo.join(' · '), () => mostrar(a), 'btn ghost');
          item.append(b); lista.append(item);
        }
        corpo.replaceChildren(lista);
        if (anterior) lista.children[treinos.indexOf(anterior)].querySelector('button').focus();
      }
      function mostrar(a) {
        const nome = no('h4','',a.nome || modalidade);
        nome.tabIndex = -1;
        corpo.replaceChildren(nome);
        const contextoTreino = [a.hora, a.local].filter(Boolean).join(' · ');
        if (contextoTreino) corpo.append(no('p','',contextoTreino));
        const medidas = no('dl','ecl-detalhes-metricas');
        function medida(titulo, valor) {
          const par = no('div');
          par.append(no('dt','',titulo), no('dd','',valor));
          medidas.append(par);
        }
        if (a.duracaoSeg != null) {
          const segundos = Math.round(a.duracaoSeg), resto = segundos % 60;
          const tempo = segundos >= 60 && resto ? duracao(segundos - resto) + ' ' + resto + ' s' : duracao(segundos);
          medida('Duração', tempo);
        }
        if (a.calorias != null) medida('Calorias', fmt(a.calorias) + ' kcal');
        if (a.distanciaKm != null) {
          const km = a.distanciaKm;
          medida('Distância', km > 0 && km < 1 ? fmt(km * 1000,1) + ' m' : fmt(km,2) + ' km');
        }
        corpo.append(medidas.childElementCount ? medidas : no('p','','Sem medidas registradas para este treino.'));
        if (stravaIdOk(a.stravaId)) {
          if (naNuvem() && (a.modalidade === 'corrida' || a.modalidade === 'mtb')) adicionarPercurso(corpo,a);
          if (naNuvem() && a.modalidade === 'hyrox') {
            const midia=no('div','ecl-hyrox-local');
            if (!a.local && a.hora) {
              const dia=new Date(a.data+'T12:00:00').getDay();
              const minutos=hora=>Number(hora.slice(0,2))*60+Number(hora.slice(3,5));
              const locais=new Set((E.esportesHorarios || []).filter(h=>h.modalidade==='hyrox' && h.dia===dia &&
                Math.abs(minutos(h.hora)-minutos(a.hora))<=15).map(h=>h.localId));
              const previsto=locais.size===1 && (E.esportesLocais || []).find(l=>locais.has(l.id));
              if(previsto)corpo.append(no('p','','Local previsto na rotina: '+previsto.nome));
            }
            corpo.append(midia);
            Promise.resolve().then(()=>{if(midia.isConnected)EsportesPercurso.mostrarHyrox(midia,a);});
          }
          const abrirStrava = stravaBtnVer(a.stravaId,'Abrir no Strava');
          abrirStrava.classList.add('ec-strava');
          abrirStrava.prepend(esportesIcone('strava'));
          abrirStrava.title = 'Abre esta atividade em outra aba';
          corpo.append(abrirStrava);
        }
        if (varios) {
          corpo.append(botao('Voltar aos treinos', () => escolher(a), 'btn ghost'));
          nome.focus();
        }
      }
      if (varios) escolher(); else mostrar(primeiro);
    }, null, {recarregar:false});
  }
  function opcoes(s, op, selecionada) {
    s.replaceChildren();
    for (const [id, nome] of op) {
      const o = no('option', '', nome); o.value = id;
      if (id === selecionada) o.selected = true;
      s.append(o);
    }
  }
  function campo(form, nome, controle) {
    const l = no('label'); l.append(no('span','',nome), controle); form.append(l); return controle;
  }
  const foraDaNuvem = () => typeof naNuvem === 'function' && !naNuvem();
  const intervaloDeLeitura = 2 * 60 * 1000;
  const paineisAbertos = new Map();
  let proximaLeitura = null, lendo = false;
  async function conferirImportacoes() {
    clearTimeout(proximaLeitura);
    proximaLeitura = null;
    for (const painel of paineisAbertos.keys()) {
      if (!painel.isConnected) paineisAbertos.delete(painel);
    }
    if (!paineisAbertos.size || foraDaNuvem()) {
      paineisAbertos.clear();
      document.removeEventListener('visibilitychange', conferirImportacoes);
      return;
    }
    if (document.hidden || lendo) return;
    const anterior = dadosStrava();
    const falta = intervaloDeLeitura - (Date.now() - Math.max(anterior?.em || 0, stravaFalhaEm));
    if (falta > 0) {
      proximaLeitura = setTimeout(conferirImportacoes, falta);
      return;
    }
    lendo = true;
    let mudou = false, erro = '';
    try {
      const atual = await stravaCarregar(true, false);
      mudou = JSON.stringify(anterior?.atividades) !== JSON.stringify(atual.atividades);
    } catch (e) {
      erro = e.message || 'Não foi possível consultar o Strava.';
    } finally {
      lendo = false;
      proximaLeitura = setTimeout(conferirImportacoes, intervaloDeLeitura);
    }
    for (const [painel, atualizar] of paineisAbertos) {
      if (painel.isConnected) atualizar(mudou, erro);
    }
  }
  function acompanharImportacoes(painel, atualizar) {
    if (foraDaNuvem()) return;
    paineisAbertos.set(painel, atualizar);
    document.addEventListener('visibilitychange', conferirImportacoes);
    if (proximaLeitura == null && !lendo) proximaLeitura = setTimeout(conferirImportacoes, 0);
    return ()=>{
      paineisAbertos.delete(painel);
      if(!paineisAbertos.size){
        clearTimeout(proximaLeitura);
        proximaLeitura=null;
        document.removeEventListener('visibilitychange',conferirImportacoes);
      }
    };
  }
  function carregar(forcar, pronto, falhou, somenteCache = false) {
    if (somenteCache) {
      if (stravaPedido) stravaPedido.then(pronto, ()=>falhou('Strava indisponível'));
      else if (dadosStrava()) pronto();
      else falhou('Strava ainda não consultado');
      return;
    }
    if (foraDaNuvem() && !dadosStrava()) { falhou('Prévia local · dados do Strava indisponíveis'); return; }
    if (!forcar && typeof stravaFalhaEm === 'number' && Date.now() - stravaFalhaEm < 60000) {
      falhou('A consulta ao Strava falhou. Tente atualizar novamente.'); return;
    }
    stravaCarregar(forcar, forcar).then(pronto, e=>falhou(e.message || 'Não foi possível consultar o Strava.'));
  }
  function avisoSync(sync) {
    if (!sync) return '';
    const res = sync.resultado || {};
    if (sync.autorizado === false || sync.precisaAutorizar || res.precisaAutorizar) return 'Strava precisa de autorização';
    if (sync.erro || sync.ultimoErro || res.erro) return 'Falha na última sincronização';
    if (sync.parcial || sync.orcamentoEsgotado || res.parcial || res.orcamentoEsgotado) return 'Sincronização parcial';
    if (sync.emAndamento || res.emAndamento) return 'Sincronização em andamento';
    return '';
  }
  function situacao(cache, erro) {
    if (erro) return erro + (cache ? ' · exibindo dados da última leitura.' : '');
    if (!cache) return 'Consultando Strava…';
    const sync = cache.sync || {}, ultimo = new Date(cache.atualizadoEm || sync.ultima || '');
    const quando = Number.isFinite(+ultimo) ? 'Última sincronização em ' + ultimo.toLocaleString('pt-BR') : '';
    return [quando, avisoSync(sync) || sync.ultimoAviso || sync.aviso].filter(Boolean).join(' · ') || 'Strava consultado';
  }
  function inicio(abrirSemana, somenteCache = false) {
    const card = botao('', abrirSemana, 'eativ-inicio');
    function mostrar(erro) {
      const semana = intervalo('semana',hoje()), r = resumo(atividades(), semana);
      card.replaceChildren(no('strong','','Esportes na semana'), no('span','',quantidade(r.quantidade) + ' · ' + energia(r)),
        no('small','',[fmtData(semana.inicio) + ' a ' + fmtData(semana.fim), ...r.modalidades].join(' · ')));
      if (erro || !dadosStrava() || avisoSync(dadosStrava().sync)) {
        card.append(no('small','eativ-origem', erro ? (dadosStrava() ? 'Strava · última leitura' : somenteCache ? erro : 'Strava indisponível') : situacao(dadosStrava())));
      }
    }
    mostrar();
    carregar(false, ()=>mostrar(), mostrar, somenteCache);
    acompanharImportacoes(card, (mudou, erro)=>mostrar(erro));
    return card;
  }
  function abrirRegistro(host, {modalidade='', data:diaInicial='', atividade=null, local:localInicial='', nome:nomeInicial='', planejadoId='', aoSalvar=()=>{}, aoCancelar=()=>{}, vincular=''}={}) {
    const idAtual=atividade?.manualId, registro=idAtual ? manuais().find(a=>a.id===idAtual) : null;
    const base=registro ? JSON.stringify(registro) : null;
    const inicial=atividade || {};
    let editorSubstituto=null;
    const form = no('form','eativ-form');
    host.replaceChildren(form);
    const titulo = no('h4','',registro ? 'Editar treino' : inicial.stravaId ? 'Completar atividade do Strava' : 'Registrar treino realizado');
    const grade = no('div','eativ-campos');
    form.append(titulo, grade);
    function entrada(label, nome, tipo, valor, extras = {}) {
      const c = no('input'); c.type = tipo; c.name = nome;
      for (const [k,v] of Object.entries(extras)) c.setAttribute(k,v);
      if (valor != null) c.value = valor;
      return campo(grade,label,c);
    }
    const modalidadeEl = no('select'); modalidadeEl.name = 'modalidade';
    opcoes(modalidadeEl, Object.entries(modalidades), Object.hasOwn(modalidades,inicial.modalidade) ? inicial.modalidade : Object.hasOwn(modalidades,modalidade) ? modalidade : 'corrida');
    campo(grade,'Modalidade',modalidadeEl);
    const data = entrada('Data','data','date',inicial.data || diaInicial || hoje(),{required:'', max:hoje()});
    const locaisId='eativ-locais-'+uid(), locais=no('datalist'); locais.id=locaisId;
    const local=entrada('Local','local','text',inicial.local || localInicial,{maxlength:120,list:locaisId});
    grade.append(locais);
    const minutos = entrada('Duração total (min)','minutos','number',inicial.duracaoSeg==null?'':Math.floor(inicial.duracaoSeg/60), {min:0,step:'any'});
    const seg = entrada('Segundos adicionais','segundos','number',inicial.duracaoSeg==null?'':inicial.duracaoSeg%60,{min:0,max:59,step:1,placeholder:'0'});
    const tipo=no('select');tipo.name='tipoSessao';campo(grade,'Tipo de sessão',tipo);
    const nome = entrada('Nome do treino ou prova','nome','text',inicial.nome || nomeInicial,{maxlength:100});
    const km = entrada('Distância (km)','distancia','number',inicial.distanciaKm,{min:0,step:'any'});
    const kcal = entrada('Calorias (kcal)','calorias','number',inicial.calorias,{min:0,step:'any'});
    const pace=no('output','eativ-ritmo');pace.setAttribute('aria-live','polite');
    const detalheHost=no('div'), vinculo = no('select'); vinculo.name = 'stravaId';
    campo(grade,'Mesmo treino no Strava',vinculo);grade.append(pace);
    const ajudaVinculo=no('p','eativ-status');
    const joinHost=no('div','eativ-campos');
    form.append(ajudaVinculo,joinHost,detalheHost);
    const snapshotMedidas=()=>({duracaoSeg:minutos.value==='' && seg.value==='' ? null : Math.round((numero(minutos.value) || 0)*60)+(numero(seg.value) || 0),
      calorias:numero(kcal.value),distanciaKm:numero(km.value)});
    function atualizarPace() {
      const ritmo=EsportesSessaoDetalhes.ritmo(snapshotMedidas().duracaoSeg,numero(km.value));
      pace.textContent=modalidadeEl.value==='corrida' && ritmo ? 'Ritmo médio · '+ritmo : '';
    }
    for (const c of [minutos,seg,km]) c.oninput=atualizarPace;
    let lerDetalhes;
    function exibirModalidade() {
      const mod=modalidadeEl.value, same=mod===inicial.modalidade;
      const usuais=EsportesSessaoDetalhes.tipos[mod];
      opcoes(tipo,usuais.map(n=>[n,n]),same && inicial.tipoSessao || usuais[0]);
      local.previousSibling.textContent=mod==='mtb'?'Trilha ou local':mod==='hyrox'?'Local do treino ou evento':'Local';
      const opLocais=[...atividades().filter(a=>a.modalidade===mod).map(a=>a.local),
        ...(E.esportesLocais || []).filter(l=>l.modalidades?.includes(mod)).map(l=>l.nome)];
      locais.replaceChildren();
      for(const nome of new Set(opLocais.filter(Boolean))) {const o=no('option');o.value=nome;locais.append(o);}
      const padrao=mod==='mtb' && !atividade ? {eletrica:'sim'} : {};
      lerDetalhes=EsportesSessaoDetalhes.montar(detalheHost,mod,same ? {...padrao,...inicial.detalhes} : padrao,atividades,idAtual,data);
      atualizarPace();
    }
    function opcoesDeVinculo(selecionado) {
      const usados = new Set(manuais().filter(a=>a.id !== idAtual && a.stravaId).map(a=>String(a.stravaId)));
      const op = [['','Sem vínculo']];
      for (const raw of dadosStrava()?.atividades || []) {
        const a = importar(raw);
        if (a && a.data === data.value && !usados.has(a.stravaId)) op.push([a.stravaId, [a.hora,a.nome,duracao(a.duracaoSeg)].filter(Boolean).join(' · ')]);
      }
      if (selecionado && String(selecionado)===String(registro?.stravaId) && data.value===registro?.data && !op.some(([x])=>x===String(selecionado)))
        op.push([String(selecionado),'Vínculo já salvo no Strava']);
      opcoes(vinculo,op,String(selecionado || ''));
      ajudaVinculo.textContent=op.length>1?'Selecione o registro do mesmo treino para contá-lo uma única vez.':'';
    }
    // Ao complementar a partir do Strava, também é possível aproveitar um lançamento feito antes.
    function sugerirManual() {
      joinHost.replaceChildren();
      if (!vinculo.value || registro) return;
      const livres=atividades().filter(a=>a.data===data.value && a.manualId && !a.stravaId && a.modalidade===modalidadeEl.value);
      if(!livres.length)return;
      const usar=no('select');
      opcoes(usar,[['','Escolher registro manual'],...livres.map(a=>[String(a.manualId),[a.nome,a.local,duracao(a.duracaoSeg)].filter(Boolean).join(' · ')])],'');
      campo(joinHost,'Aproveitar um treino já lançado',usar);
      usar.onchange=()=>{
        const escolhido=livres.find(a=>String(a.manualId)===usar.value);
        if (escolhido) editorSubstituto=abrirRegistro(host,{modalidade,atividade:escolhido,vincular:vinculo.value,planejadoId,local:localInicial,aoSalvar,aoCancelar});
      };
    }
    let idReferencia='', medidasIniciais={};
    function importarMedidasVazias(){
      const a=(dadosStrava()?.atividades || []).map(importar).find(a=>a?.stravaId===vinculo.value);
      if(a){
        if(!nome.value)nome.value=a.nome || '';
        if(!minutos.value && !seg.value && a.duracaoSeg!=null){minutos.value=Math.floor(a.duracaoSeg/60);seg.value=a.duracaoSeg%60;}
        if(!km.value && a.distanciaKm!=null)km.value=a.distanciaKm;
        if(!kcal.value && a.calorias!=null)kcal.value=a.calorias;
        const elev=detalheHost.querySelector('[name=elevacao]');
        if(elev && !elev.value && a.detalhes?.elevacao!=null)elev.value=a.detalhes.elevacao;
      }
      idReferencia=vinculo.value || '';
      medidasIniciais=snapshotMedidas();
      atualizarPace();sugerirManual();
    }
    vinculo.onchange=importarMedidasVazias;
    modalidadeEl.onchange=()=>{exibirModalidade();sugerirManual();};
    data.onchange=()=>{opcoesDeVinculo('');sugerirManual();};
    exibirModalidade();opcoesDeVinculo(vincular || inicial.stravaId);importarMedidasVazias();
    const erro = no('span','eativ-erro'); erro.setAttribute('role','alert');
    const acoes = no('div','eativ-acoes'), confirmar = no('button','eativ-primario','Salvar treino');
    confirmar.type = 'submit'; acoes.append(confirmar,botao('Cancelar',()=>{host.replaceChildren();aoCancelar();}));
    form.append(acoes, erro);
    form.onsubmit = e=>{
      e.preventDefault();
      const id = idAtual || uid(), stravaId = vinculo.value || '';
      if (!Object.hasOwn(modalidades,modalidadeEl.value) || !diaValido(data.value) || data.value > hoje()) {
        erro.textContent='Informe a modalidade e a data de um treino já realizado.'; return;
      }
      if ([minutos,seg,kcal,km].some(c=>c.validity?.badInput || (c.value && numero(c.value)==null)) ||
        (seg.value && (!Number.isInteger(+seg.value) || +seg.value>59))) { erro.textContent='Confira os valores. Os segundos adicionais vão de 0 a 59.'; return; }
      if (stravaId && manuais().some(a=>String(a.stravaId)===stravaId && a.id!==id)) {
        erro.textContent='Esta atividade do Strava já está vinculada a outro treino.'; return;
      }
      if(idAtual && JSON.stringify(manuais().find(a=>a.id===idAtual))!==base) {erro.textContent='Este treino foi alterado. Reabra o registro para editar a versão atual.';return;}
      const plano=registro?.planejadoId || planejadoId;
      if(plano && manuais().some(a=>a.planejadoId===plano && a.id!==id)) {erro.textContent='Este treino planejado já possui uma realização.';return;}
      let detalhes;
      try { detalhes=lerDetalhes(); } catch(e) {erro.textContent=e.message;return;}
      const medidas=snapshotMedidas();
      const metricasEditadas=stravaId ? Object.keys(medidas).filter(k=>medidas[k]!=null && (registro?.metricasEditadas?.includes(k) || (idReferencia===stravaId && medidas[k]!==medidasIniciais[k]))) : [];
      const treino={...registro,id,stravaId,registradoEm:registro?.registradoEm || new Date().toISOString(),modalidade:modalidadeEl.value,data:data.value,nome:String(nome.value||'').trim().slice(0,100),
        local:local.value.trim().slice(0,120),tipoSessao:tipo.value,...medidas,detalhes,metricasEditadas};
      if(plano)treino.planejadoId=plano;
      const lista=manuais();
      try { gravar(idAtual ? lista.map(a=>a.id===idAtual?treino:a) : [...lista,treino]); }
      catch (_) { erro.textContent='Não foi possível salvar. O formulário continua aberto.'; return; }
      host.replaceChildren(); aoSalvar(treino);
    };
    data.focus();
    return { atualizarVinculos:()=>{
      if(editorSubstituto)editorSubstituto.atualizarVinculos();
      else {opcoesDeVinculo(vinculo.value);sugerirManual();}
    } };
  }
  function painel({modalidade='', somenteCache=false, calendario, registrarAoAbrir=false, preferenciaPeriodo=null}={}) {
    const host = no('section','eativ-painel'), filtros = no('div','eativ-filtros'), nav = no('div','eativ-periodos');
    const toolbar = no('div','eativ-acoes'), filtroModal = no('select'), range = no('strong','eativ-range'), navData = no('div','eativ-setas');
    const corpo = no('div','eativ-corpo'), status = no('small','eativ-status'), formHost = no('div','eativ-editor'), aviso = no('span','eativ-feedback');
    aviso.setAttribute('role','status');
    let unidade=preferenciaPeriodo?.unidade || 'semana', dia=hoje(), esporte=modalidade, erro='', edicao=null;
    function selecionarPeriodo(id) {
      unidade=id;
      if (preferenciaPeriodo) preferenciaPeriodo.unidade=id;
      render();
    }
    function render(preservarLista=false) {
      const limite = preservarLista ? Math.max(50, corpo.querySelectorAll('.eativ-lista li').length) : 50;
      const recorte = unidade==='tudo' ? null : intervalo(unidade,dia), todasAtividades = atividades(), r = resumo(todasAtividades,recorte,esporte);
      const diasComStravaLivre = new Set(todasAtividades.filter(a=>a.stravaId && !a.manualId).map(a=>a.data));
      navData.hidden=!recorte;
      if (recorte) range.textContent = recorte.inicio===recorte.fim ? fmtDataAno(recorte.inicio) : fmtDataAno(recorte.inicio)+' a '+fmtDataAno(recorte.fim);
      for (const b of nav.children) b.setAttribute('aria-pressed',String(b.dataset.unidade===unidade));
      registrarBtn.disabled = !!recorte && dia>hoje();
      status.textContent = situacao(dadosStrava(),erro);
      const kpis = no('div','eativ-kpis');
      const tempo = r.segundos == null ? 'Sem duração registrada' : duracao(r.segundos) +
        (r.comTempo !== r.quantidade ? ' em ' + r.comTempo + ' de ' + r.quantidade + ' treinos' : '');
      const indicadores=[['Realizados',quantidade(r.quantidade),'concluido',true],['Duração total',tempo,'origem',r.segundos!=null],['Energia registrada',energia(r),'energia',r.kcal!=null && r.quantidade>0]];
      if (r.comPercurso || ['mtb','corrida'].includes(esporte)) indicadores.push(['Distância',r.km==null?'Sem distância registrada':
        fmt(r.km,2)+' km'+(r.comDistancia!==r.comPercurso?' em '+r.comDistancia+' de '+r.comPercurso+' percursos':''),'percurso',r.km!=null]);
      for (const [nome, valor, icone, temMedida] of indicadores) {
        const k = no('div'), rotulo = no('small','',nome);
        rotulo.prepend(esportesIcone(icone));
        k.append(rotulo,no('strong',temMedida ? '' : 'eativ-sem-medida',valor));
        kpis.append(k);
      }
      corpo.replaceChildren(kpis);
      if (calendario && recorte) corpo.append(calendario({dia,unidade,recorte,esporte,itens:r.itens,atualizar:render,abrirTreinos,
        abrirRegistro:op=>abrirEditor(op),selecionarDia:(data,novaUnidade='dia')=>{dia=data;selecionarPeriodo(novaUnidade);}}));
      const comparacao=EsportesSessaoHistorico.comparacoes(esporte,todasAtividades);
      if(comparacao)corpo.append(comparacao);
      if (recorte && recorte.inicio.slice(0,4) < hoje().slice(0,4))
        corpo.append(no('small','eativ-status','Este período inclui os treinos lançados na Central e o histórico já importado do Strava.'));
      if (r.modalidades.length) corpo.append(no('p','eativ-modalidades',r.modalidades.join(' · ')));
      if (!r.itens.length) { corpo.append(no('p','eativ-vazio','Nenhum treino registrado neste período.')); return; }
      const lista = no('ol','eativ-lista'); corpo.append(lista);
      function incluir(inicio,fim) {
        for (const a of r.itens.slice(inicio,fim)) {
          const linha = no('li'), descricao = no('div','eativ-descricao');
          const rotulo = todas[a.modalidade], metricas = [rotulo,duracao(a.duracaoSeg)];
          if (a.distanciaKm != null && (a.distanciaKm > 0 || ['mtb','corrida'].includes(a.modalidade))) metricas.push(fmt(a.distanciaKm,2)+' km');
          metricas.push(a.calorias==null ? 'Calorias não informadas' : fmt(a.calorias)+' kcal');
          descricao.append(no('small','',fmtDataAno(a.data)+(a.hora?' · '+a.hora:'' )+' · '+a.fonte),no('strong','',a.nome||rotulo),no('span','',metricas.join(' · ')));
          const infos=EsportesSessaoHistorico.metricas(a);
          if(infos)descricao.append(no('small','',infos));
          const abrir=()=>abrirEditor({atividade:a});
          const nomeBotao=botao(a.nome || rotulo,abrir,'eativ-nome');
          nomeBotao.setAttribute('aria-label','Abrir '+(a.nome || rotulo));
          descricao.querySelector('strong').replaceChildren(nomeBotao);
          const possivel = a.manualId && !a.stravaId && diasComStravaLivre.has(a.data);
          linha.append(descricao,botao(a.manualId ? (possivel ? 'Editar ou vincular ao Strava' : 'Editar') : a.modalidade==='outros' ? 'Classificar' : 'Completar',abrir));
          lista.append(linha);
        }
        if (fim < r.itens.length) {
          const b=botao('Ver mais atividades',()=>{ b.remove(); incluir(fim,fim+50); });
          corpo.append(b);
        }
      }
      incluir(0,limite);
    }
    function abrirEditor(op={}) {
      aviso.textContent='';
      edicao = abrirRegistro(formHost,{modalidade:modalidade || esporte,data:unidade==='tudo' ? hoje() : dia,...op,aoCancelar:()=>{edicao=null;},aoSalvar:treino=>{
        edicao=null;
        if (unidade!=='tudo') dia=treino.data;
        if (!modalidade && esporte && esporte !== treino.modalidade) { esporte=treino.modalidade; opcoes(filtroModal,[['','Todos os esportes'],...Object.entries(todas)],esporte); }
        render(); aviso.textContent='Treino salvo.';
      }});
      formHost.scrollIntoView?.({block:'nearest'});
    }
    function atualizar(forcar) {
      atualizarBtn.disabled=true;
      carregar(forcar,()=>{erro='';atualizarBtn.disabled=false;edicao?.atualizarVinculos();render();},
        motivo=>{erro=motivo;atualizarBtn.disabled=false;render();}, !forcar && somenteCache);
    }
    const periodosDaAba=permiteTodoHistorico(modalidade) ? {...periodos,tudo:'Todo o histórico'} : periodos;
    for (const [id, label] of Object.entries(periodosDaAba)) {
      const b=botao(label,()=>selecionarPeriodo(id)); b.dataset.unidade=id;nav.append(b);
    }
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Período');
    filtros.append(nav);
    if (!modalidade) {
      filtroModal.setAttribute('aria-label','Filtrar modalidade');
      opcoes(filtroModal,[['','Todos os esportes'],...Object.entries(todas)],'');
      filtroModal.onchange=()=>{esporte=filtroModal.value;render();}; filtros.append(filtroModal);
    }
    filtros.append(navData);
    const anterior=botao('‹',()=>{dia=mover(dia,unidade,-1);render();});
    anterior.setAttribute('aria-label','Período anterior');
    const seguinte=botao('›',()=>{dia=mover(dia,unidade,1);render();});
    seguinte.setAttribute('aria-label','Próximo período');
    navData.append(anterior,range,seguinte,botao('Atual',()=>{dia=hoje();render();}));
    const atualizarBtn=botao('Atualizar Strava',()=>atualizar(true));
    const registrarBtn=botao('Registrar treino',()=>abrirEditor(),'eativ-primario');
    registrarBtn.prepend(esportesIcone('adicionar'));
    atualizarBtn.prepend(esportesIcone('strava'));
    toolbar.append(registrarBtn,atualizarBtn);
    const titulo = no('h3','eativ-titulo',modalidade ? 'Histórico de '+todas[modalidade] : 'Atividades realizadas');
    titulo.prepend(esportesIcone(modalidade || 'atividades'));
    const cabecalho = no('header','eativ-cabecalho');
    cabecalho.append(titulo,toolbar);
    host.append(cabecalho);
    if (modalidade === 'hyrox') host.append(no('p','eativ-status','No Strava, inclua HYROX no título do treino de Cardio. A Central o coloca aqui e no calendário automaticamente.'));
    host.append(filtros,formHost,aviso,corpo,status);
    render();atualizar(false);
    acompanharImportacoes(host, (mudou, motivo)=>{
      erro = motivo;
      if (mudou) {
        edicao?.atualizarVinculos();
        render(true);
      } else status.textContent = situacao(dadosStrava(), erro);
    });
    if(registrarAoAbrir)abrirEditor();
    return host;
  }

  function validarBackup(lista) {
    const obj=v=>v && typeof v==='object' && !Array.isArray(v);
    const txt=v=>v==null || typeof v==='string';
    const num=(v,max=Infinity)=>v==null || (typeof v==='number' && numero(v)!=null && v<=max);
    const falhar=()=>{throw Error('Lista inválida: esportes.atividadesManuais');};
    if (!Array.isArray(lista)) falhar();
    for(const a of lista) {
      if(!obj(a) || ![a.local,a.tipoSessao,a.planejadoId].every(txt)) falhar();
      if (a.metricasEditadas && (!Array.isArray(a.metricasEditadas) || a.metricasEditadas.some(k=>!['duracaoSeg','calorias','distanciaKm'].includes(k)))) falhar();
      const d=a.detalhes;
      if(d===undefined)continue;
      if(!obj(d) || ![d.categoria,d.terreno,d.assistencia,d.eletrica,d.objetivo,d.esforco].every(txt) ||
        !num(d.elevacao) || !num(d.bateriaInicio,100) || !num(d.bateriaFim,100)) falhar();
      if(d.parciais!==undefined && (!Array.isArray(d.parciais) || d.parciais.some(p=>!obj(p) || typeof p.tipo!=='string' || !num(p.segundos)))) falhar();
      if(d.series!==undefined && (!Array.isArray(d.series) || d.series.some(s=>!obj(s) || typeof s.exercicioId!=='string' || typeof s.nome!=='string' || !num(s.cargaKg) || !num(s.repeticoes) || !num(s.rir) || !txt(s.esforco)))) falhar();
    }
    return true;
  }
  return { painel, inicio, juntar, resumo, intervalo, atividades, abrirRegistro, validarBackup, permiteTodoHistorico, acompanharImportacoes, situacao };
})();
