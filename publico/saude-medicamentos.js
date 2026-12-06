/* O catálogo consulta os mesmos itens e movimentos usados em Tratamentos. */
const saudeFiltrosMedicamentos = new WeakMap();

function saudeEstadoMedicamentos() {
  if (!saudeFiltrosMedicamentos.has(E)) {
    saudeFiltrosMedicamentos.set(E, {categoria: '', situacao: 'Em uso', id: null});
  }
  return saudeFiltrosMedicamentos.get(E);
}

function saudeAbrirMedicamento(id) {
  saudeEstadoMedicamentos().id = id ?? null;
  saudeIr('medicamentos');
}

function saudeMedicamentos() {
  const estado = saudeEstadoMedicamentos();
  const sec = el('<section class="sui-meds" aria-label="Catálogo de medicamentos e suplementos"></section>');
  const categorias = [['', 'Todos'], ['Medicamento', 'Medicamentos'], ['Suplemento', 'Suplementos']];
  const situacao = t => t.status || 'A confirmar';
  const categoria = t => t.tipo || 'Sem categoria';
  const categoriaExibida = t => t.tipo || 'Sem categoria · classificação pendente';
  const nome = t => t.oque || 'Nome a completar';
  const formatar = SaudeTratamentos.formatarNumero;
  const quantidade = (valor, unidade) => {
    const numero = SaudeTratamentos.numero(valor);
    if (numero === null) return 'Quantidade a informar';
    const rotulo = SaudeTratamentos.unidadeExibida(unidade);
    const contavel = /^(cápsula|comprimido|ampola|frasco|gota|dose)s?$/i.exec(rotulo);
    const unidadeFormatada = contavel ? contavel[1]+(numero === 1 ? '' : 's') : rotulo;
    return formatar(valor) + ' ' + (unidadeFormatada || '(unidade a informar)');
  };
  const estoque = t => SaudeTratamentos.controlaEstoque(t) && SaudeTratamentos.saldo(t) !== null
    ? quantidade(SaudeTratamentos.saldo(t), t.unidade) : 'A informar';
  const preco = c => c.id ? valorSaude('saude:compra:'+c.id, c) : SaudeTratamentos.numero(c.valor);
  const valorCompra = c => preco(c) === null ? 'Valor a informar' : brl(preco(c));
  const dataValida = d => typeof d === 'string' && dataISOValida(d) ? d : '';
  const dataExibida = d => dataValida(d) ? fmtDataAno(d) : 'Data a informar';
  const comDataRecente = (a, b) => dataValida(b.data).localeCompare(dataValida(a.data))
    || String(b.hora || '').localeCompare(String(a.hora || ''));

  function dataDaMudanca(em) {
    if (dataValida(em)) return em;
    if (typeof em !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(em)) return '';
    const instante = new Date(em);
    if (!Number.isFinite(instante.getTime())) return '';
    return [instante.getFullYear(), String(instante.getMonth()+1).padStart(2,'0'), String(instante.getDate()).padStart(2,'0')].join('-');
  }

  function abrirFicha(t) {
    estado.id = t.id;
    pintar();
    sec.querySelector('.sui-meds-detalhe h2')?.focus();
  }

  function editar(t, tipo) {
    editarTratamento(t, null, {catalogo: true, tipo, aoSalvar: abrirFicha});
  }

  function planoDoItem(t, grupos) {
    return grupos.find(g => g.principal && g.plano.id === t.origemTratamentoId);
  }

  function nomePlano(t, grupo) {
    if (grupo) return grupo.plano.oque || 'Plano sem nome';
    return t.origemTratamentoId ? 'Vínculo de plano a conferir' : 'Sem plano vinculado';
  }

  function abrirEmTratamentos(t, grupo, ehRaizDeGrupo) {
    tratamentoGrupoSelecionado = grupo ? grupo.plano.id : t.id;
    tratamentoSelecionado = t.id;
    tratamentoFiltro = 'todos';
    tratamentoVisao = ehRaizDeGrupo ? 'resumo' : 'itens';
    saudeIr('tratamentos');
  }

  function historico(t, compras) {
    const de = SaudeUI.de, ate = SaudeUI.ate;
    const noPeriodo = x => (!de && !ate) || (dataValida(x.data) && (!de || x.data >= de) && (!ate || x.data <= ate));
    const usos = Array.isArray(t.usos) ? t.usos : [];
    const idsUso = new Set(usos.map(u => u.id).filter(Boolean));
    const ocorrenciasComUso = new Set(usos.map(u => u.ocorrenciaId).filter(Boolean));
    const ocorrencias = (Array.isArray(t.ocorrencias) ? t.ocorrencias : []).filter(o => {
      if (!o?.estado) return false;
      if (o.estado !== 'Registrado') return true;
      return o.usoId ? !idsUso.has(o.usoId) : !ocorrenciasComUso.has(o.ocorrenciaId);
    });
    const eventos = [
      ...compras.map(c => ({tipo: 'Compra', data: c.data, registro: c})),
      ...usos.map(u => ({tipo: 'Uso', data: u.data, hora: u.hora, registro: u})),
      ...(Array.isArray(t.evolucao) ? t.evolucao : []).filter(Boolean).map(r => ({tipo: 'Evolução', data: r.data, registro: r})),
      ...ocorrencias.map(o => ({
        tipo: 'Cuidado', data: o.data, hora: o.horaPrevista === 'dia' ? '' : o.horaPrevista, registro: o
      })),
      ...(Array.isArray(t.historicoSituacao) ? t.historicoSituacao : []).filter(Boolean).map(s => ({tipo: 'Situação', data: dataDaMudanca(s.em), registro: s, instante: s.em}))
    ].filter(noPeriodo).sort((a,b) => comDataRecente(a,b) || String(b.instante || '').localeCompare(String(a.instante || '')));
    const detalhes = el('<details class="sui-meds-historico"><summary></summary></details>');
    detalhes.querySelector('summary').textContent = 'Histórico ('+eventos.length+')';
    const nota = document.createElement('p');
    if (de || ate) {
      nota.textContent = 'Período do histórico: '+[de && 'desde '+fmtDataAno(de), ate && 'até '+fmtDataAno(ate)].filter(Boolean).join(' ')+'. Registros sem data aparecem em Todo o histórico.';
      detalhes.append(nota);
    }
    if (!eventos.length) detalhes.append(el('<p>Nenhum movimento neste período.</p>'));
    for (const e of eventos) {
      const r = e.registro, linha = el('<article class="sui-meds-movimento"><strong></strong><p></p></article>');
      linha.dataset.movimento = e.tipo;
      linha.querySelector('strong').textContent = (e.tipo === 'Uso' && r.desfeitoEm ? 'Uso desfeito' : e.tipo)+' · '+dataExibida(e.data)+(e.hora ? ' · '+e.hora : '');
      const texto = linha.querySelector('p');
      if (e.tipo === 'Compra') {
        texto.textContent = [valorCompra(r), quantidade(r.quantidade,t.unidade), r.local || 'Local a informar', r.marca].filter(Boolean).join(' · ');
        linha.append(acao('Corrigir compra', () => comprarTratamento(t,r), 'ghost mini'));
        if (r.id) {
          const ref = 'saude:compra:'+r.id;
          if (gastoSaude(ref)) linha.append(acao('Ver gasto vinculado', () => vincularGastoSaude(ref,r), 'ghost mini'));
        }
      } else if (e.tipo === 'Uso') {
        texto.textContent = quantidade(r.quantidade,t.unidade);
      } else if (e.tipo === 'Cuidado') {
        texto.textContent = [r.estado, r.estado === 'Registrado' && quantidade(r.quantidade,t.unidade), r.estado === 'Adiado' && r.adiadoPara && 'Novo horário '+r.adiadoPara, r.desfeitoEm && 'Registro desfeito'].filter(Boolean).join(' · ');
      } else if (e.tipo === 'Evolução') {
        texto.textContent = [r.descricao, r.efeitos && 'Sintomas ou efeitos: '+r.efeitos, r.proximo && 'Próximo passo: '+r.proximo].filter(Boolean).join(' · ');
      } else {
        texto.textContent = (r.de || 'Situação anterior não informada')+' → '+(r.para || 'Situação a informar');
      }
      if (r.obs) {
        const obs = document.createElement('p');
        obs.textContent = r.obs;
        linha.append(obs);
      }
      detalhes.append(linha);
    }
    return detalhes;
  }

  function ficha(t, grupos) {
    const grupo = planoDoItem(t,grupos);
    const ehRaizDeGrupo = grupos.some(g => g.principal && g.plano === t);
    const compras = [...(t.compras || [])].sort(comDataRecente);
    const ultima = compras.find(c => dataValida(c.data));
    const semData = compras.some(c => !dataValida(c.data));
    const detalhe = el('<article class="sui-meds-detalhe"><header class="sui-meds-topo"><div><small></small><h2 tabindex="-1"></h2></div></header><dl class="sui-meds-dados"></dl><div class="sui-meds-acoes sui-actions"></div></article>');
    detalhe.dataset.medicamentoId = t.id;
    detalhe.querySelector('h2').textContent = nome(t);
    detalhe.querySelector('small').textContent = categoriaExibida(t)+' · '+situacao(t);
    const voltar = acao('Voltar à lista', () => {
      estado.id = null;
      pintar();
      const botoes = [...sec.querySelectorAll('button[data-medicamento-id]')];
      (botoes.find(b => b.dataset.medicamentoId === String(t.id)) || sec.querySelector('h2'))?.focus();
    }, 'ghost mini');
    detalhe.querySelector('header').append(voltar);
    const dados = detalhe.querySelector('dl');
    function campo(rotulo, valor) {
      const linha = el('<div><dt></dt><dd></dd></div>');
      linha.querySelector('dt').textContent = rotulo;
      linha.querySelector('dd').textContent = valor;
      dados.append(linha);
    }
    campo('Tratamento', nomePlano(t,grupo));
    campo('Saldo em estoque', estoque(t));
    if (t.frequencia) campo('Orientação cadastrada', t.frequencia);
    if (t.inicio) campo('Início informado', dataExibida(t.inicio));
    if (t.fim) campo('Término informado', dataExibida(t.fim));
    if (ultima) {
      campo(semData ? 'Última compra com data' : 'Última compra', [dataExibida(ultima.data), valorCompra(ultima), quantidade(ultima.quantidade,t.unidade), ultima.local || 'Local a informar'].join(' · '));
    } else {
      campo('Última compra', compras.length ? 'Data a informar · consulte o histórico' : 'Nenhuma compra registrada');
    }
    const acoes = detalhe.querySelector('.sui-meds-acoes');
    if (!['Pausado','Encerrado'].includes(t.status)) {
      if (SaudeTratamentos.controlaEstoque(t)) acoes.append(acao('Registrar uso', () => usarTratamento(t)));
      else acoes.append(acao('Definir unidade para uso', () => editar(t,t.tipo || ''), 'ghost mini'));
    }
    acoes.append(acao('Registrar compra', () => comprarTratamento(t), 'ghost mini'),
      acao('Editar cadastro', () => editar(t,t.tipo || ''), 'ghost mini'),
      acao('Abrir em Tratamentos', () => abrirEmTratamentos(t,grupo,ehRaizDeGrupo), 'ghost mini'));
    detalhe.append(historico(t,compras));
    return detalhe;
  }

  function pintar() {
    const grupos = gruposTratamento();
    const planos = new Set(grupos.filter(g => g.principal).map(g => g.plano.id));
    const itens = saudeListaDados('tratamentos').filter(t => t.tipo === 'Medicamento' || t.tipo === 'Suplemento' || (!t.tipo && !planos.has(t.id)));
    const selecionado = itens.find(t => t.id === estado.id);
    sec.replaceChildren();
    if (selecionado) { sec.append(ficha(selecionado,grupos)); return }
    estado.id = null;
    const topo = el('<header class="sui-meds-topo"><h2 tabindex="-1">Medicamentos e suplementos</h2><div class="sui-actions"></div></header>');
    topo.querySelector('div').append(acao('Novo medicamento', () => editar(null,'Medicamento')), acao('Novo suplemento', () => editar(null,'Suplemento'), 'ghost mini'));
    const filtros = el('<div class="sui-meds-filtros"><div role="group" aria-label="Categoria do item" class="sui-meds-categorias"></div><label class="sui-meds-situacao">Situação<select aria-label="Situação do item"></select></label></div>');
    const opcoesCategoria = [...categorias];
    if (itens.some(t => !t.tipo)) opcoesCategoria.push(['Sem categoria','Sem categoria']);
    if (!opcoesCategoria.some(([k]) => k === estado.categoria)) estado.categoria = '';
    for (const [k,rotulo] of opcoesCategoria) {
      const b = acao(rotulo, () => {
        estado.categoria = k; pintar();
        sec.querySelector('.sui-meds-categorias [aria-pressed="true"]')?.focus();
      }, 'ghost mini');
      b.setAttribute('aria-pressed', String(estado.categoria === k));
      filtros.querySelector('.sui-meds-categorias').append(b);
    }
    const select = filtros.querySelector('select');
    const situacoes = new Set(['Em uso','Todas','A confirmar','Pausado','Encerrado',...itens.filter(t => !SaudeTratamentos.ativo(t)).map(situacao)]);
    if (!situacoes.has(estado.situacao)) estado.situacao = 'Em uso';
    for (const valor of situacoes) {
      const o = document.createElement('option');
      o.value = valor; o.textContent = valor === 'Todas' ? 'Todas as situações' : valor;
      o.selected = valor === estado.situacao; select.append(o);
    }
    select.onchange = () => {
      estado.situacao = select.value; pintar();
      sec.querySelector('.sui-meds-situacao select')?.focus();
    };
    sec.append(topo,filtros);
    const visiveis = itens.filter(t => (t.tipo || estado.categoria === 'Sem categoria' || estado.situacao === 'Todas')
      && (!estado.categoria || categoria(t) === estado.categoria)
      && (estado.situacao === 'Em uso' ? SaudeTratamentos.ativo(t) : estado.situacao === 'Todas' || situacao(t) === estado.situacao))
      .sort((a,b) => Number(SaudeTratamentos.ativo(b)) - Number(SaudeTratamentos.ativo(a)) || nome(a).localeCompare(nome(b),'pt-BR'));
    if (!visiveis.length) {
      const vazio = document.createElement('p');
      vazio.textContent = itens.length ? 'Nenhum item neste filtro.' : 'Nenhum medicamento ou suplemento cadastrado.';
      sec.append(vazio);
      if (itens.length) sec.append(acao('Ver todos', () => { estado.categoria = ''; estado.situacao = 'Todas'; pintar() }, 'ghost mini'));
      return;
    }
    const lista = el('<div class="sui-meds-lista"></div>');
    for (const t of visiveis) {
      const b = el('<button type="button" class="sui-meds-item"><strong></strong><small></small><span></span></button>');
      b.dataset.medicamentoId = t.id;
      b.querySelector('strong').textContent = nome(t);
      b.querySelector('small').textContent = [categoriaExibida(t), nomePlano(t,planoDoItem(t,grupos))].join(' · ');
      b.querySelector('span').textContent = situacao(t)+' · Estoque: '+estoque(t);
      b.onclick = () => abrirFicha(t);
      lista.append(b);
    }
    sec.append(lista);
  }
  pintar();
  return sec;
}
