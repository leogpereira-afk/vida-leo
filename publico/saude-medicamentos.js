/* O catálogo consulta os mesmos itens e movimentos usados em Tratamentos. */
const saudeFiltrosMedicamentos = new WeakMap();

function saudeEstadoMedicamentos() {
  if (!saudeFiltrosMedicamentos.has(E)) {
    saudeFiltrosMedicamentos.set(E, {categoria: '', situacao: 'Em uso', busca: '', id: null});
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
  const situacao = t => t.status === 'Contínuo' ? 'Em uso' : t.status || 'A confirmar';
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
  const valorCompra = c => {
    const total = SaudeTratamentos.valorCompra(c);
    return total === null ? 'Valor a informar' : brl(total);
  };
  const porUnidade = (valor, unidade) => {
    const casas = valor > 0 ? Math.min(20, Math.max(4, 2 - Math.floor(Math.log10(valor)))) : 2;
    const moeda = valor.toLocaleString('pt-BR', {style:'currency', currency:'BRL', minimumFractionDigits:2, maximumFractionDigits:casas});
    return moeda + ' por ' + quantidade(1, unidade).replace(/^1\s+/, '');
  };
  const dataValida = d => typeof d === 'string' && dataISOValida(d) ? d : '';
  const dataExibida = d => dataValida(d) ? fmtDataAno(d) : 'Data a informar';
  const comDataRecente = (a, b) => dataValida(b.data).localeCompare(dataValida(a.data))
    || String(b.hora || '').localeCompare(String(a.hora || ''));

  function duracaoExibida(prazo) {
    if (prazo.modo === 'dias' || prazo.modo === 'data') {
      return prazo.dias ? prazo.dias + (prazo.dias === 1 ? ' dia' : ' dias') : 'Prazo determinado';
    }
    return prazo.rotulo;
  }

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
    const detalhes = el('<details class="sui-meds-historico"><summary>Histórico <span class="sui-meds-hist-total"></span></summary></details>');
    detalhes.querySelector('.sui-meds-hist-total').textContent = eventos.length+(eventos.length === 1 ? ' registro' : ' registros');
    detalhes.open = eventos.length > 0 && eventos.length <= 4;
    if (de || ate) {
      const nota = document.createElement('p');
      nota.textContent = 'Período do histórico: '+[de && 'desde '+fmtDataAno(de), ate && 'até '+fmtDataAno(ate)].filter(Boolean).join(' ')+'. Registros sem data aparecem em Todo o histórico.';
      detalhes.append(nota);
    }
    if (!eventos.length) detalhes.append(el('<p>Nenhum movimento neste período.</p>'));
    for (const e of eventos) {
      const r = e.registro, linha = el('<article class="sui-meds-movimento"><div class="sui-meds-evento-topo"><strong></strong><span></span></div><div class="sui-meds-evento-corpo"></div></article>');
      linha.dataset.movimento = e.tipo;
      linha.querySelector('strong').textContent = e.tipo === 'Uso' && r.desfeitoEm ? 'Uso desfeito' : e.tipo;
      const carimbo = linha.querySelector('.sui-meds-evento-topo span');
      carimbo.textContent = dataExibida(e.data)+(e.hora ? ' · '+e.hora : '');
      const corpo = linha.querySelector('.sui-meds-evento-corpo');
      function linhaTexto(valor, tag = 'p') {
        if (!valor) return;
        const p = document.createElement(tag);
        p.textContent = valor;
        corpo.append(p);
      }
      if (e.tipo === 'Compra') {
        linhaTexto(valorCompra(r),'b');
        linhaTexto([r.local || 'Local a informar', quantidade(r.quantidade,r.unidade || t.unidade)].join(' · '));
        const unitario = SaudeTratamentos.precoUnitario(t,r);
        if (unitario !== null) linhaTexto(porUnidade(unitario,t.unidade));
        linhaTexto(r.marca);
        const acoes = el('<div class="sui-meds-evento-acoes"></div>');
        acoes.append(comprovanteCompraTratamento(t,r));
        acoes.append(acao('Corrigir compra', () => comprarTratamento(t,r), 'ghost mini'));
        if (r.id) {
          const ref = 'saude:compra:'+r.id;
          if (gastoSaude(ref)) acoes.append(acao('Ver gasto vinculado', () => vincularGastoSaude(ref,r), 'ghost mini'));
        }
        linha.append(acoes);
      } else if (e.tipo === 'Uso') {
        linhaTexto(quantidade(r.quantidade,t.unidade));
      } else if (e.tipo === 'Cuidado') {
        linhaTexto([r.estado, r.estado === 'Registrado' && quantidade(r.quantidade,t.unidade), r.estado === 'Adiado' && r.adiadoPara && 'Novo horário '+r.adiadoPara, r.desfeitoEm && 'Registro desfeito'].filter(Boolean).join(' · '));
      } else if (e.tipo === 'Evolução') {
        linhaTexto(r.descricao);
        linhaTexto(r.efeitos && 'Sintomas ou efeitos: '+r.efeitos);
        linhaTexto(r.proximo && 'Próximo passo: '+r.proximo);
      } else {
        linhaTexto((r.de || 'Situação anterior não informada')+' → '+(r.para || 'Situação a informar'));
      }
      linhaTexto(r.obs);
      detalhes.append(linha);
    }
    return detalhes;
  }

  function precosPorFarmacia(t, historicoCompras) {
    const precos = el(`<section class="sui-meds-precos" aria-label="Preços por farmácia">
      <div class="sui-meds-precos-topo"><h3>Preços por farmácia</h3><div class="sui-meds-precos-base" role="group" aria-label="Comparar preços"></div></div>
      <p class="sui-meds-precos-nota"></p><ol class="sui-meds-precos-lista"></ol>
    </section>`);
    const controles = precos.querySelector('.sui-meds-precos-base');
    const nota = precos.querySelector('.sui-meds-precos-nota');
    const lista = precos.querySelector('ol');
    const locais = {
      unidade: SaudeTratamentos.precosPorLocal(t),
      total: SaudeTratamentos.precosPorLocal(t,'total')
    };
    if (!t.compras?.length) {
      controles.remove();
      nota.textContent = 'Registre a primeira compra com o local e o valor para consultar os preços aqui.';
      return precos;
    }
    const conferir = acao('Conferir compras', () => {
      historicoCompras.open = true;
      historicoCompras.querySelector('summary').focus();
      historicoCompras.scrollIntoView({block:'nearest'});
    }, 'ghost mini');
    precos.append(conferir);
    function mostrar(base) {
      precos.dataset.base = base;
      for (const b of controles.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.base === base));
      lista.replaceChildren();
      const melhores = locais[base];
      const unitario = base === 'unidade';
      conferir.hidden = melhores.length > 0;
      if (!melhores.length) {
        nota.textContent = unitario ? 'Informe o local, o valor total, a quantidade e a unidade para comparar os preços por unidade.'
          : 'Complete o local e o valor total de uma compra no histórico.';
        return;
      }
      nota.textContent = unitario ? 'Menor preço por unidade em cada local do seu histórico.'
        : 'Menor valor total registrado em cada local. As embalagens podem ter quantidades diferentes.';
      if (melhores.length === 1) nota.textContent += ' Apenas um local com dados para esta comparação.';
      const empate = melhores.filter(l => l.menor).length > 1;
      for (const l of melhores) {
        const linha = el('<li class="sui-meds-preco"><div class="sui-meds-preco-loja"><strong></strong><small></small></div><div class="sui-meds-preco-valor"><b></b></div></li>');
        linha.querySelector('strong').textContent = l.local;
        const detalhes = [dataExibida(l.data)];
        if (l.quantidade != null) detalhes.push(quantidade(l.quantidade,l.unidade || t.unidade));
        if (unitario) detalhes.push(brl(l.valor)+' no total');
        linha.querySelector('small').textContent = detalhes.join(' · ');
        linha.querySelector('b').textContent = unitario ? porUnidade(l.unitario,t.unidade) : brl(l.valor);
        if (l.menor) {
          linha.classList.add('menor');
          if (melhores.length > 1) {
            const marca = document.createElement('small');
            const rotulo = unitario ? 'Menor preço' : 'Menor total';
            marca.textContent = empate ? 'Empate no '+rotulo.toLowerCase() : rotulo;
            linha.querySelector('.sui-meds-preco-valor').append(' ',marca);
          }
        }
        lista.append(linha);
      }
    }
    for (const [base, rotulo] of [['unidade','Por unidade'],['total','Por compra']]) {
      const b = acao(rotulo, () => mostrar(base), 'ghost mini');
      b.dataset.base = base;
      controles.append(b);
    }
    const compararUnidades = locais.unidade.length > 0 && (locais.total.length === 1 || locais.unidade.length >= 2);
    mostrar(compararUnidades ? 'unidade' : 'total');
    return precos;
  }

  function ficha(t, grupos) {
    const grupo = planoDoItem(t,grupos);
    const prazo = SaudeTratamentos.prazo(t);
    const ehRaizDeGrupo = grupos.some(g => g.principal && g.plano === t);
    const compras = [...(t.compras || [])].sort(comDataRecente);
    const ultima = compras.find(c => dataValida(c.data));
    const semData = compras.some(c => !dataValida(c.data));
    const detalhe = el(`<article class="sui-meds-detalhe">
      <div class="sui-meds-ficha-nav"></div>
      <header class="sui-meds-ficha-topo">
        <div><div class="sui-meds-ficha-tags"><span></span><span></span></div><h2 tabindex="-1"></h2></div>
        <div class="sui-meds-acoes sui-actions"></div>
      </header>
      <div class="sui-meds-ficha-grade">
        <section class="sui-meds-ficha-plano"><div class="sui-meds-bloco-topo"><h3>Tratamento</h3></div><p class="sui-meds-plano-nome"></p><dl class="sui-meds-ficha-dados"></dl></section>
        <section class="sui-meds-ultima-compra"><div class="sui-meds-bloco-topo"><h3>Última compra</h3></div></section>
      </div>
    </article>`);
    detalhe.dataset.medicamentoId = t.id;
    detalhe.querySelector('h2').textContent = nome(t);
    const [tipo, status] = detalhe.querySelectorAll('.sui-meds-ficha-tags span');
    tipo.textContent = categoriaExibida(t);
    status.textContent = situacao(t);
    if (SaudeTratamentos.ativo(t)) status.classList.add('em-uso');
    const voltar = acao('Voltar à lista', () => {
      estado.id = null;
      pintar();
      const botoes = [...sec.querySelectorAll('button[data-medicamento-id]')];
      (botoes.find(b => b.dataset.medicamentoId === String(t.id)) || sec.querySelector('h2'))?.focus();
    }, 'ghost mini');
    detalhe.querySelector('.sui-meds-ficha-nav').append(voltar, acao('Editar cadastro', () => editar(t,t.tipo || ''), 'ghost mini'));
    detalhe.querySelector('.sui-meds-plano-nome').textContent = nomePlano(t,grupo);
    detalhe.querySelector('.sui-meds-ficha-plano').append(acao('Abrir em Tratamentos', () => abrirEmTratamentos(t,grupo,ehRaizDeGrupo), 'ghost mini'));
    const dados = detalhe.querySelector('.sui-meds-ficha-dados');
    function campo(rotulo, valor) {
      const linha = el('<div><dt></dt><dd></dd></div>');
      linha.querySelector('dt').textContent = rotulo;
      linha.querySelector('dd').textContent = valor;
      dados.append(linha);
    }
    campo('Duração', duracaoExibida(prazo));
    if (prazo.inicio) campo('Início informado', dataExibida(prazo.inicio));
    if (prazo.fim) campo(prazo.modo === 'conflito' ? 'Término a conferir' : 'Término previsto', dataExibida(prazo.fim));
    else if (prazo.modo === 'dias') campo('Término previsto', 'Depende da data de início');
    campo('Saldo em estoque', estoque(t));
    if (t.frequencia) campo('Orientação cadastrada', t.frequencia);
    const compra = detalhe.querySelector('.sui-meds-ultima-compra');
    if (ultima) {
      if (semData) compra.querySelector('h3').textContent = 'Última compra com data';
      const data = document.createElement('time');
      data.dateTime = ultima.data;
      data.textContent = dataExibida(ultima.data);
      compra.querySelector('.sui-meds-bloco-topo').append(data);
      const valor = el('<p class="sui-meds-compra-valor"></p>');
      valor.textContent = valorCompra(ultima);
      const local = el('<p class="sui-meds-compra-local"></p>');
      local.textContent = ultima.local || 'Local a informar';
      const qtd = el('<p class="sui-meds-compra-quantidade"></p>');
      qtd.textContent = quantidade(ultima.quantidade,ultima.unidade || t.unidade);
      compra.append(valor,local,qtd);
    } else {
      const vazio = document.createElement('p');
      vazio.textContent = compras.length ? 'Data a informar. Consulte o histórico.' : 'Nenhuma compra registrada.';
      compra.append(vazio);
    }
    const acoes = detalhe.querySelector('.sui-meds-acoes');
    if (!['Pausado','Encerrado'].includes(t.status)) {
      if (SaudeTratamentos.controlaEstoque(t)) acoes.append(acao('Registrar uso', () => usarTratamento(t)));
      else acoes.append(acao('Definir unidade para uso', () => editar(t,t.tipo || ''), 'ghost mini'));
    }
    compra.append(acao('Registrar compra', () => comprarTratamento(t)));
    const historicoCompras = historico(t,compras);
    detalhe.append(precosPorFarmacia(t,historicoCompras), historicoCompras);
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
    const topo = el('<header class="sui-meds-topo sui-meds-titulo"><h2 tabindex="-1">Medicamentos e suplementos</h2><div class="sui-actions"></div></header>');
    topo.querySelector('.sui-actions').append(
      acao('Novo medicamento', () => editar(null,'Medicamento')),
      acao('Novo suplemento', () => editar(null,'Suplemento'), 'ghost mini')
    );

    const resumo = el('<div class="sui-meds-resumo" role="group" aria-label="Resumo do catálogo"></div>');
    for (const [valor, rotulo] of [['Em uso','Em uso'], ['A confirmar','A confirmar'], ['Todas','Todos os itens']]) {
      const botao = el('<button type="button" class="sui-meds-indicador"><span class="sui-meds-indicador-nome"></span><strong></strong><span class="sui-meds-indicador-sinal" aria-hidden="true"></span></button>');
      botao.dataset.filtro = valor;
      botao.querySelector('.sui-meds-indicador-nome').textContent = rotulo;
      botao.onclick = () => {
        estado.situacao = valor;
        const opcao = [...select.options].find(o => o.value === valor);
        opcao.selected = true;
        atualizarLista();
      };
      resumo.append(botao);
    }

    const quadro = el('<div class="sui-meds-quadro"><div class="sui-meds-ferramentas"><div class="sui-meds-busca"><input type="search" aria-label="Buscar por nome ou tratamento" placeholder="Buscar por nome ou tratamento"><button type="button" class="sui-meds-limpar" aria-label="Limpar busca" hidden>×</button></div><label class="sui-meds-situacao">Situação<select aria-label="Situação do item"></select></label></div><div class="sui-meds-filtros"><div role="group" aria-label="Categoria do item" class="sui-meds-categorias"></div><span class="sui-meds-contagem" role="status" aria-live="polite"></span></div><div class="sui-meds-lista"></div></div>');
    const busca = quadro.querySelector('input');
    const limpar = quadro.querySelector('.sui-meds-limpar');
    const grupoCategorias = quadro.querySelector('.sui-meds-categorias');
    const select = quadro.querySelector('select');
    const lista = quadro.querySelector('.sui-meds-lista');
    const contagem = quadro.querySelector('.sui-meds-contagem');
    const opcoesCategoria = [...categorias];
    if (itens.some(t => !t.tipo)) opcoesCategoria.push(['Sem categoria','Sem categoria']);
    if (!opcoesCategoria.some(([k]) => k === estado.categoria)) estado.categoria = '';
    for (const [k,rotulo] of opcoesCategoria) {
      const b = acao(rotulo, () => { estado.categoria = k; atualizarLista() }, 'ghost mini');
      b.dataset.categoria = k;
      grupoCategorias.append(b);
    }
    const situacoes = new Set(['Em uso','Todas','A confirmar','Pausado','Encerrado',...itens.filter(t => !SaudeTratamentos.ativo(t)).map(situacao)]);
    if (!situacoes.has(estado.situacao)) estado.situacao = 'Em uso';
    for (const valor of situacoes) {
      const o = document.createElement('option');
      o.value = valor;
      o.textContent = valor === 'Todas' ? 'Todas as situações' : valor;
      o.selected = valor === estado.situacao;
      select.append(o);
    }
    select.onchange = () => { estado.situacao = select.value; atualizarLista() };
    busca.value = estado.busca;
    busca.oninput = () => { estado.busca = busca.value; atualizarLista() };
    limpar.onclick = () => { busca.value = ''; estado.busca = ''; atualizarLista(); busca.focus() };

    function correspondeASituacao(t, filtro) {
      if (filtro === 'Todas') return true;
      if (!t.tipo && estado.categoria !== 'Sem categoria') return false;
      return filtro === 'Em uso' ? SaudeTratamentos.ativo(t) : situacao(t) === filtro;
    }

    function atualizarLista() {
      const termo = normaliza(estado.busca);
      const noRecorte = itens.filter(t =>
        (!estado.categoria || categoria(t) === estado.categoria) &&
        (!termo || normaliza(nome(t)).includes(termo) || normaliza(planoDoItem(t, grupos)?.plano.oque).includes(termo))
      );
      for (const b of resumo.querySelectorAll('button')) {
        const n = noRecorte.filter(t => correspondeASituacao(t,b.dataset.filtro)).length;
        b.querySelector('strong').textContent = String(n);
        b.setAttribute('aria-pressed', String(b.dataset.filtro === estado.situacao));
      }
      for (const b of grupoCategorias.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset.categoria === estado.categoria));
      }
      limpar.hidden = !estado.busca;
      const visiveis = noRecorte.filter(t => correspondeASituacao(t, estado.situacao))
        .sort((a,b) => Number(SaudeTratamentos.ativo(b)) - Number(SaudeTratamentos.ativo(a)) || nome(a).localeCompare(nome(b),'pt-BR'));
      contagem.textContent = visiveis.length === 1 ? '1 item' : visiveis.length+' itens';
      lista.replaceChildren();
      if (!visiveis.length) {
        const vazio = el('<div class="sui-meds-vazio"><strong></strong></div>');
        vazio.querySelector('strong').textContent = !itens.length ? 'Nenhum medicamento ou suplemento cadastrado.' : termo ? 'Nenhum item encontrado.' : 'Nenhum item neste filtro.';
        if (itens.length) vazio.append(acao('Ver todos', () => {
          estado.categoria = ''; estado.situacao = 'Todas'; estado.busca = ''; pintar();
          sec.querySelector('.sui-meds-titulo h2')?.focus();
        },'ghost mini'));
        lista.append(vazio);
        return;
      }
      for (const t of visiveis) {
        const b = el('<button type="button" class="sui-meds-item"><i class="sui-meds-simbolo" aria-hidden="true"></i><span class="sui-meds-identidade"><strong></strong><small></small></span><span class="sui-meds-vinculo"><small>Tratamento</small> <span></span></span><span class="sui-meds-prazo"><small>Duração</small> <span></span></span><span class="sui-meds-estoque"><small>Estoque</small> <span></span></span><span class="sui-meds-status"></span></button>');
        b.dataset.medicamentoId = t.id;
        b.dataset.categoria = categoria(t);
        b.dataset.estado = SaudeTratamentos.ativo(t) ? 'ativo' : situacao(t) === 'A confirmar' ? 'conferir' : 'outro';
        b.querySelector('strong').textContent = nome(t);
        b.querySelector('.sui-meds-identidade small').textContent = categoriaExibida(t);
        b.querySelector('.sui-meds-vinculo span').textContent = nomePlano(t,planoDoItem(t,grupos));
        const prazo = SaudeTratamentos.prazo(t);
        const colunaPrazo = b.querySelector('.sui-meds-prazo');
        colunaPrazo.querySelector('span').textContent = duracaoExibida(prazo);
        if (prazo.fim && (prazo.modo === 'data' || prazo.modo === 'dias')) {
          const termino = document.createElement('time');
          termino.dateTime = prazo.fim;
          termino.textContent = 'Até '+dataExibida(prazo.fim);
          colunaPrazo.append(termino);
        }
        b.querySelector('.sui-meds-estoque span').textContent = estoque(t);
        b.querySelector('.sui-meds-status').textContent = situacao(t);
        b.onclick = () => abrirFicha(t);
        lista.append(b);
      }
    }
    sec.append(topo,resumo,quadro);
    atualizarLista();
  }
  pintar();
  return sec;
}
