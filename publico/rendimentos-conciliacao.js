/* O extrato guarda créditos em centavos negativos. Só o lançamento em
   Rendimentos participa dos ganhos, mesmo depois de confirmar o vínculo. */
const RendimentosConciliacao = (() => {
  const lista = valor => Array.isArray(valor) ? valor : [];
  const marcacoes = estado => lista(estado.rendimentosConciliacao);
  const filtros = {situacao:'pendente', busca:'', conta:''};
  const grupos = {pendente:'A conciliar', conciliado:'Conciliadas', repasse:'Transferências e repasses'};

  function vinculo(estado, registro) {
    return registro.movimentoId || (registro.id && marcacoes(estado).find(x => x.rendimentoId === registro.id)?.movimentoId);
  }

  function elegivel(registro, movimento) {
    const natureza = RendimentosModelo.natureza(registro);
    return registro.id && natureza !== 'permuta' && natureza !== 'repasse'
      && RendimentosModelo.mensal(registro) && !RendimentosModelo.previstoNaData(registro, hoje())
      && Math.round(Number(registro.valor) * 100) === -movimento.amount;
  }

  function noPeriodo(data, {ano, anos, meses, de, ate}) {
    const anoData = Number(data.slice(0, 4));
    const mes = Number(data.slice(5, 7));
    return (!ano || Number(ano) === anoData) && (!anos?.length || anos.includes(anoData))
      && (!meses?.length || meses.includes(mes)) && (!de || data >= de) && (!ate || data <= ate);
  }

  function entradas(estado, periodo = {}) {
    const gastos = estado.gastosPainel || {};
    const contas = new Map(lista(gastos.accounts).map(x => [x.id, x]));
    const ocultos = new Set(lista(gastos.idsForaGastosPessoais));
    const links = new Map(marcacoes(estado).map(x => [x.movimentoId, x]));
    const ganhos = new Map(lista(estado.rendimentos).map(x => [x.id, x]));
    for (const x of ganhos.values()) {
      if (x.movimentoId) links.set(x.movimentoId, {rendimentoId:x.id});
    }
    const vistos = new Set();
    const saida = [];
    for (const m of lista(gastos.movimentos)) {
      if (!m?.id || vistos.has(m.id) || ocultos.has(m.id) || !Number.isSafeInteger(m.amount) || m.amount >= 0) continue;
      if (!RendimentosModelo.data(m.date) || !noPeriodo(m.date, periodo)) continue;
      const conta = contas.get(m.account);
      const bancario = conta ? conta.type === 'banco' : !!m.bankType || String(m.account).startsWith('banco:');
      if (!bancario || !['entrada','revisar','transferencia','reembolso'].includes(m.kind)) continue;
      vistos.add(m.id);
      const link = links.get(m.id);
      const rendimento = link?.rendimentoId && ganhos.get(link.rendimentoId);
      const doExtrato = m.kind === 'transferencia' || m.kind === 'reembolso';
      const repasse = doExtrato || link?.repasse;
      const valido = rendimento && !repasse && elegivel(rendimento, m);
      saida.push({
        movimento:m, conta:conta?.name || 'Conta bancária', rendimento, doExtrato,
        status:repasse ? 'repasse' : valido ? 'conciliado' : 'pendente',
        conflito:!!rendimento && !valido
      });
    }
    return saida.sort((a,b) => b.movimento.date.localeCompare(a.movimento.date));
  }

  function conciliado(estado, registro) {
    const id = vinculo(estado, registro);
    return !!id && entradas(estado).some(x => x.movimento.id === id
      && x.status === 'conciliado' && x.rendimento.id === registro.id);
  }

  function validarRegistro(estado, registro) {
    const id = vinculo(estado, registro);
    if (!id) return;
    const item = entradas(estado).find(x => x.movimento.id === id);
    if (!item) throw Error('Crédito ausente no extrato. Confira o vínculo em Conciliar entradas.');
    if (item.status === 'repasse') throw Error('Este crédito já está marcado como transferência ou repasse.');
    if (item.rendimento && item.rendimento.id !== registro.id) throw Error('Crédito já vinculado a outro rendimento.');
    if (!elegivel(registro, item.movimento)) {
      throw Error('Vincule apenas recebimentos em dinheiro com o mesmo valor do crédito. Confira também a data e a situação.');
    }
  }

  // O crédito pode ser removido ou reclassificado em Gastos depois do vínculo.
  // Permitir desfazer sem exibir novamente um crédito oculto ou arquivado.
  function semCredito(estado, periodo) {
    const associados = lista(estado.rendimentos).filter(r => vinculo(estado,r) && RendimentosModelo.data(r.data) && noPeriodo(r.data,periodo));
    if (!associados.length) return [];
    const existentes = new Set(entradas(estado).map(x => x.movimento.id));
    return associados.filter(r => !existentes.has(vinculo(estado,r)));
  }

  // Uma ação atrasada não pode substituir a classificação que acabou de ser salva.
  function conferir(item) {
    const atual = entradas(E).find(x => x.movimento.id === item.movimento.id);
    if (!atual || atual.status !== item.status || atual.rendimento?.id !== item.rendimento?.id
      || atual.movimento.amount !== item.movimento.amount || atual.movimento.date !== item.movimento.date) {
      throw Error('O crédito mudou. Atualize a lista antes de continuar.');
    }
    return atual;
  }

  function gravar(item, decisao) {
    const atual = conferir(item);
    const movimentoId = atual.movimento.id;
    if (decisao) {
      if (atual.status !== 'pendente' || atual.rendimento) throw Error('Desfaça o vínculo antes de alterar este crédito.');
      if (decisao.rendimentoId) {
        const registro = E.rendimentos.find(x => x.id === decisao.rendimentoId);
        if (!registro || vinculo(E, registro)) throw Error('O rendimento mudou ou já está vinculado. Confira novamente.');
        validarRegistro(E, {...registro, movimentoId});
      }
    }
    persistir(movimentoId, atual.rendimento, decisao);
  }

  function persistir(movimentoId, rendimento, decisao) {
    const original = E.rendimentosConciliacao;
    const versao = E._mt;
    const direto = rendimento?.movimentoId === movimentoId;
    const proximas = marcacoes(E).filter(x => x.movimentoId !== movimentoId);
    if (decisao) proximas.push({movimentoId, ...decisao});
    try {
      E.rendimentosConciliacao = proximas;
      if (direto) delete rendimento.movimentoId;
      salvar();
    } catch (error) {
      if (original === undefined) delete E.rendimentosConciliacao;
      else E.rendimentosConciliacao = original;
      E._mt = versao;
      if (direto) rendimento.movimentoId = movimentoId;
      throw error;
    }
  }

  function escolher(item, atualizar) {
    const m = item.movimento;
    abrirModal('Vincular a rendimento existente', fmtDataAno(m.date) + ' · ' + brl(-m.amount/100), (corpo, fechar) => {
      const erro = el('<p role="alert" class="ff-error" hidden></p>');
      corpo.appendChild(erro);
      const opcoes = E.rendimentos.filter(r => elegivel(r,m) && !vinculo(E,r));
      const distancia = x => Math.abs(Date.parse(x.data) - Date.parse(m.date));
      opcoes.sort((a,b) => distancia(a) - distancia(b));
      if (!opcoes.length) {
        corpo.appendChild(el('<p>Nenhum rendimento disponível com esse valor. Confira os lançamentos ou crie um rendimento.</p>'));
        return;
      }
      corpo.appendChild(el('<p>Escolha um recebimento de mesmo valor. Os mais próximos da data do crédito aparecem primeiro.</p>'));
      const lista = el('<div class="rc-opcoes"></div>');
      for (const r of opcoes) {
        const bt = acao([fmtDataAno(r.data), r.empresa || 'Sem empresa', r.tipo, r.instituicao, r.obs].filter(Boolean).join(' · '), () => {
          try {
            gravar(item, {rendimentoId:r.id});
          } catch (e) {
            erro.hidden = false;
            erro.textContent = e.message;
            return;
          }
          fechar();
          atualizar();
        }, 'ghost');
        bt.dataset.rendimento = r.id;
        lista.appendChild(bt);
      }
      corpo.appendChild(lista);
    }, null, {recarregar:false});
  }

  function criar(item) {
    const atual = conferir(item);
    const m = atual.movimento;
    const nome = atual.conta.split(' · ')[0];
    const instituicao = typeof instituicaoPadraoRendimento === 'function' ? instituicaoPadraoRendimento(nome) : '';
    modalRendimento({id:uid(), data:m.date, valor:-m.amount/100, empresa:'', tipo:'', instituicao,
      obs:m.desc || '', movimentoId:m.id}, true);
  }

  function render(container, opcoes = {}) {
    const root = el('<section class="rc-painel" aria-label="Conciliar entradas"></section>');
    container.appendChild(root);
    const atualizar = opcoes.atualizar || (() => {root.remove(); render(container, opcoes)});
    const itens = entradas(E, opcoes);
    const cab = el('<header><h2>Conciliar entradas</h2><p>Créditos bancários do período. Confira a origem antes de incluir um ganho.</p></header>');
    const controles = el('<div class="rc-controles"><input type="search" aria-label="Buscar no extrato" placeholder="Buscar no extrato"><select aria-label="Conta bancária"><option value="">Todas as contas</option></select></div>');
    const busca = controles.firstElementChild;
    const conta = controles.lastElementChild;
    busca.value = filtros.busca;
    const contas = new Map(itens.map(x => [x.movimento.account, x.conta]));
    if (!contas.has(filtros.conta)) filtros.conta = '';
    for (const [id, nome] of contas) {
      const opcao = el('<option></option>');
      opcao.value = id;
      opcao.textContent = nome;
      opcao.selected = id === filtros.conta;
      conta.appendChild(opcao);
    }
    const navegacao = el('<div class="rc-grupos" role="group" aria-label="Situação da conciliação"></div>');
    const erro = el('<p class="ff-error" role="alert" hidden></p>');
    const linhas = el('<div class="rc-linhas"></div>');
    root.append(cab, controles, navegacao, erro, linhas);
    function tentar(fn) {
      erro.hidden = true;
      try { fn() } catch (e) { erro.hidden = false; erro.textContent = e.message; erro.scrollIntoView({block:'nearest'}) }
    }
    const ausentes = semCredito(E,opcoes);
    if (ausentes.length) {
      const pendencias = el('<details class="rc-ausentes"><summary></summary></details>');
      pendencias.firstElementChild.textContent = 'Vínculos sem crédito no extrato (' + ausentes.length + ')';
      for (const registro of ausentes) {
        const id = vinculo(E,registro);
        const linha = el('<div class="rc-linha"><p></p><strong></strong></div>');
        linha.firstElementChild.textContent = [fmtDataAno(registro.data),registro.empresa].filter(Boolean).join(' · ');
        linha.lastElementChild.textContent = brl(registro.valor);
        linha.appendChild(acao('Desfazer vínculo', () => tentar(() => {
          if (!semCredito(E,opcoes).includes(registro) || vinculo(E,registro) !== id) throw Error('Vínculo alterado. Atualize a lista.');
          persistir(id,registro);
          atualizar();
        }), 'ghost'));
        pendencias.appendChild(linha);
      }
      root.appendChild(pendencias);
    }
    const botoes = new Map();
    for (const [id, nome] of Object.entries(grupos)) {
      const bt = el('<button type="button"><span></span><strong></strong></button>');
      bt.dataset.situacao = id;
      bt.onclick = () => {filtros.situacao = id; desenhar()};
      bt.firstElementChild.textContent = nome;
      botoes.set(id, bt);
      navegacao.appendChild(bt);
    }

    function linha(item) {
      const m = item.movimento;
      const bloco = el('<article class="rc-linha"><div><small></small><p></p></div><strong></strong><div class="rc-acoes"></div></article>');
      bloco.dataset.credito = m.id;
      bloco.querySelector('small').textContent = fmtDataAno(m.date) + ' · ' + item.conta;
      bloco.querySelector('p').textContent = m.desc || 'Crédito bancário';
      bloco.querySelector('strong').textContent = brl(-m.amount/100);
      const acoes = bloco.lastElementChild;
      function botao(nome, fn, estilo = 'ghost') {
        acoes.appendChild(acao(nome, () => tentar(fn), estilo));
      }
      if (item.rendimento) {
        const info = el('<small></small>');
        const r = item.rendimento;
        info.textContent = [item.conflito ? 'Vínculo a revisar' : 'Vinculado', r.empresa, fmtDataAno(r.data)].filter(Boolean).join(' · ');
        bloco.firstElementChild.appendChild(info);
        botao('Desfazer vínculo', () => {gravar(item); atualizar()});
      } else if (item.doExtrato) {
        acoes.textContent = m.kind === 'reembolso' ? 'Reembolso no extrato' : 'Transferência no extrato';
      } else if (item.status === 'repasse') {
        botao('Desfazer marcação', () => {gravar(item); atualizar()});
      } else {
        if (lista(E.rendimentos).some(r => r.data === m.date && elegivel(r,m) && !vinculo(E,r))) {
          bloco.firstElementChild.appendChild(el('<small class="rc-candidato">Já há rendimento com esta data e valor. Confira em Vincular.</small>'));
        }
        botao('Vincular', () => escolher(item, atualizar), '');
        botao('Criar rendimento', () => criar(item));
        botao('Transferência / repasse', () => {gravar(item, {repasse:true}); atualizar()});
      }
      return bloco;
    }

    function desenhar() {
      const termo = normaliza(filtros.busca);
      const filtrados = itens.filter(({movimento:m,conta,rendimento}) =>
        (!filtros.conta || m.account === filtros.conta)
        && normaliza([m.desc, conta, rendimento?.empresa, fmtDataAno(m.date), brl(-m.amount/100)].join(' ')).includes(termo));
      for (const [status, bt] of botoes) {
        const grupo = filtrados.filter(x => x.status === status);
        const total = grupo.reduce((s,x) => s - x.movimento.amount, 0);
        bt.setAttribute('aria-pressed', String(filtros.situacao === status));
        bt.firstElementChild.textContent = grupos[status] + ' (' + grupo.length + ')';
        bt.lastElementChild.textContent = brl(total/100);
      }
      const visiveis = filtrados.filter(x => x.status === filtros.situacao);
      linhas.replaceChildren(...visiveis.map(linha));
      if (!visiveis.length) {
        const vazio = el('<p class="rc-vazio" role="status"></p>');
        vazio.textContent = itens.length ? 'Nenhum crédito nesta seleção.' : 'Sem créditos de extrato bancário no período selecionado.';
        linhas.appendChild(vazio);
      }
    }
    busca.oninput = () => {filtros.busca = busca.value; desenhar()};
    conta.onchange = () => {filtros.conta = conta.value; desenhar()};
    desenhar();
  }

  return Object.freeze({render, entradas, conciliado, validarRegistro});
})();
