/* Uma planilha por modalidade. Cada ocorrência tem ID próprio, inclusive se o exercício se repetir. */
var EsportesPlanilha = (() => {
  'use strict';
  const nomes = { corrida: 'Corrida', mtb: 'Mountain Bike', hyrox: 'HYROX', musculacao: 'Musculação' };
  const campos = ['dia', 'volume', 'intensidade', 'pausa', 'notas'];
  const medidas = {
    corrida: ['Tempo ou distância', 'Ritmo ou esforço'],
    mtb: ['Tempo ou distância', 'Potência ou esforço'],
    hyrox: ['Séries, metros ou repetições', 'Carga ou esforço'],
    musculacao: ['Séries e repetições', 'Carga ou esforço']
  };

  function linhas(modalidade) {
    if (!Object.hasOwn(nomes, modalidade)) throw Error('Modalidade desconhecida.');
    return E.esportes?.planilhas?.[modalidade] || [];
  }

  function gravar(modalidade, novasLinhas) {
    const esportes = Object.getOwnPropertyDescriptor(E, 'esportes');
    const marca = Object.getOwnPropertyDescriptor(E, '_mt');
    E.esportes = {
      ...E.esportes,
      planilhas: { ...E.esportes?.planilhas, [modalidade]: novasLinhas }
    };
    try {
      salvar();
    } catch (erro) {
      if (esportes) Object.defineProperty(E, 'esportes', esportes);
      else delete E.esportes;
      if (marca) Object.defineProperty(E, '_mt', marca);
      else delete E._mt;
      throw erro;
    }
  }

  function ficha(modalidade, id) {
    const item = EsportesExercicios.todos(modalidade).find(ex => ex.id === id);
    if (!item) throw Error('Selecione um exercício desta modalidade.');
    return item;
  }

  function imagemDoAcervo(caminho) {
    // Apenas nomes relativos sob a pasta de ilustrações da aplicação.
    return typeof caminho === 'string' && /^(?:\.\/)?assets\/esportes\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:webp|jpe?g|png|svg)$/i.test(caminho) ? caminho : '';
  }

  function referencias(ex) {
    return {
      nome: ex.nome, nomePt: ex.nomePt || '', objetivo: ex.objetivo, passos: [...ex.passos],
      dica: ex.dica, equipamento: ex.equipamento || '', imagem: imagemDoAcervo(ex.imagem)
    };
  }

  function novaLinha(ex) {
    // A referência guardada também permite exportar um exercício retirado de uma edição futura do catálogo.
    return { id: uid(), exercicioId: ex.id, ...referencias(ex), dia: '', volume: '', intensidade: '', pausa: '', notas: '' };
  }

  // O atalho do catálogo reutiliza uma linha ainda vazia. O editor permite repetições intencionais.
  function adicionar(modalidade, exercicioId) {
    const lista = linhas(modalidade);
    const ex = ficha(modalidade, exercicioId);
    const existente = lista.find(item => item.exercicioId === exercicioId && campos.every(k => !item[k]));
    if (existente) return { id: existente.id, adicionado: false };
    const item = novaLinha(ex);
    gravar(modalidade, [...lista, item]);
    return { id: item.id, adicionado: true };
  }

  function elemento(tag, texto) {
    const no = document.createElement(tag);
    if (texto != null) no.textContent = texto;
    return no;
  }

  function botao(texto, clique, primaria = false) {
    const no = elemento('button', texto);
    no.type = 'button';
    no.className = primaria ? 'btn mini' : 'btn mini ghost';
    no.onclick = clique;
    return no;
  }

  function conferirLinha(modalidade, id, base) {
    if (JSON.stringify(linhas(modalidade).find(item => item.id === id)) !== base)
      throw Error('Este exercício mudou em outro acesso. Reabra a linha para conferir.');
  }

  function editar(modalidade, linha, atualizar) {
    const catalogo = EsportesExercicios.todos(modalidade);
    const base = JSON.stringify(linha);
    const [volume, intensidade] = medidas[modalidade];
    abrirModal(linha ? 'Editar exercício' : 'Adicionar exercício', 'Planilha de ' + nomes[modalidade], (corpo, fechar) => {
      const form = elemento('form');
      form.className = 'eplan-form';
      const entradas = {};
      function campo(nome, titulo, controle) {
        const label = elemento('label');
        label.append(elemento('span', titulo), controle);
        controle.name = nome;
        entradas[nome] = controle;
        form.append(label);
        return controle;
      }
      const escolha = campo('exercicioId', 'Exercício', elemento('select'));
      escolha.required = true;
      const vazio = elemento('option', 'Selecione pelo nome');
      vazio.value = '';
      escolha.append(vazio);
      const opcoes = catalogo.map(ex => [ex.id, ex.nomePt ? ex.nome + ' · ' + ex.nomePt : ex.nome]);
      if (linha && !catalogo.some(ex => ex.id === linha.exercicioId)) opcoes.push([linha.exercicioId, linha.nome]);
      for (const [id, nome] of opcoes) {
        const opcao = elemento('option', nome);
        opcao.value = id;
        if (linha?.exercicioId === id) opcao.selected = true;
        escolha.append(opcao);
      }
      for (const [k, titulo] of [['dia','Dia ou sessão'], ['volume',volume], ['intensidade',intensidade], ['pausa','Pausa'], ['notas','Observações']]) {
        const input = campo(k, titulo, elemento(k === 'notas' ? 'textarea' : 'input'));
        input.value = linha?.[k] || '';
      }
      entradas.dia.placeholder = 'Ex.: segunda-feira ou treino A';
      const erro = elemento('p');
      erro.className = 'eplan-erro';
      erro.setAttribute('role', 'alert');
      const acoes = elemento('div');
      acoes.className = 'eplan-acoes';
      const confirmar = botao('Salvar na planilha', null, true);
      confirmar.type = 'submit';
      acoes.append(botao('Cancelar', fechar), confirmar);
      form.append(erro, acoes);
      corpo.append(form);
      let salvo = false;
      form.onsubmit = evento => {
        evento.preventDefault();
        if (salvo || !form.reportValidity()) return;
        try {
          if (linha) conferirLinha(modalidade, linha.id, base);
          const id = escolha.value;
          const ex = id === linha?.exercicioId ? linha : ficha(modalidade, id);
          const novo = linha ? { ...linha } : novaLinha(ex);
          Object.assign(novo, referencias(ex), { exercicioId: id });
          for (const k of campos) novo[k] = entradas[k].value.trim();
          const lista = linhas(modalidade);
          gravar(modalidade, linha ? lista.map(item => item.id === linha.id ? novo : item) : [...lista, novo]);
          salvo = true;
          atualizar();
          fechar();
        } catch (e) {
          erro.textContent = e.message;
        }
      };
    }, null, {recarregar:false});
  }

  function dadosExportacao(modalidade) {
    const catalogo = new Map(EsportesExercicios.todos(modalidade).map(ex => [ex.id, ex]));
    return {
      titulo: 'Planilha de treino · ' + nomes[modalidade], modalidade: nomes[modalidade],
      linhas: linhas(modalidade).map(linha => {
        const ex = catalogo.get(linha.exercicioId);
        return {...linha, ...referencias(ex || linha), fonte:ex?.fonte, grupo:ex?.grupo, musculos:ex?.musculos, estacoesNomes:ex?.estacoesNomes};
      })
    };
  }

  function render(modalidade) {
    const secao = elemento('section');
    secao.className = 'eplan';
    secao.setAttribute('aria-label', 'Planilha de treino de ' + nomes[modalidade]);
    const topo = elemento('header');
    topo.append(elemento('h3', 'Planilha de treino'));
    const acoes = elemento('div');
    acoes.className = 'eplan-acoes';
    const erro = elemento('p');
    erro.className = 'eplan-erro';
    erro.setAttribute('role', 'alert');
    const lista = elemento('div');
    lista.className = 'eplan-lista';
    const novo = botao('Adicionar exercício', () => editar(modalidade, null, atualizar), true);
    const emDownload = new Set();
    function botaoDownload(texto, formato) {
      const acao = botao(texto, async () => {
        if (acao.disabled || !linhas(modalidade).length) return;
        emDownload.add(acao);
        acao.disabled = true;
        acao.setAttribute('aria-busy', 'true');
        try {
          erro.textContent = '';
          await EsportesExportar[formato](dadosExportacao(modalidade));
        } catch (e) {
          erro.textContent = 'Não foi possível baixar o arquivo. ' + e.message;
        } finally {
          emDownload.delete(acao);
          acao.removeAttribute('aria-busy');
          acao.disabled = !linhas(modalidade).length;
        }
      });
      return acao;
    }
    const exportarTabela = botaoDownload('Baixar planilha', 'planilha');
    const exportarPdf = botaoDownload('Baixar PDF com explicações', 'pdf');
    acoes.append(novo, exportarTabela, exportarPdf);
    topo.append(acoes);
    secao.append(topo, erro, lista);

    function atualizar() {
      const registros = linhas(modalidade);
      for (const acao of [exportarTabela, exportarPdf]) acao.disabled = !registros.length || emDownload.has(acao);
      erro.textContent = '';
      if (!registros.length) {
        lista.replaceChildren(elemento('p', 'Escolha um exercício para começar a montar seu treino.'));
        return;
      }
      const tabela = elemento('table');
      const cab = elemento('thead');
      tabela.append(cab);
      const titulos = ['Exercício', 'Dia ou sessão', ...medidas[modalidade], 'Pausa', 'Observações', 'Ações'];
      const tit = elemento('tr');
      for (const titulo of titulos) {
        const th = elemento('th', titulo);
        th.scope = 'col';
        tit.append(th);
      }
      cab.append(tit);
      const corpo = elemento('tbody');
      tabela.append(corpo);
      const catalogo = new Map(EsportesExercicios.todos(modalidade).map(ex => [ex.id, ex]));
      for (const registro of registros) {
        const ficha = catalogo.get(registro.exercicioId) || registro;
        const item = elemento('tr');
        item.dataset.linha = registro.id;
        [ficha.nome, ...campos.map(k => registro[k])].forEach((valor, i) => {
          const celula = elemento('td', valor || '—');
          if (i === 0 && ficha.nomePt) celula.append(elemento('small', ficha.nomePt));
          celula.dataset.rotulo = titulos[i];
          item.append(celula);
        });
        const acoesLinha = elemento('td');
        acoesLinha.className = 'eplan-linha-acoes';
        const edicao = botao('Editar', () => editar(modalidade, registro, atualizar));
        edicao.setAttribute('aria-label', 'Editar ' + ficha.nome);
        const base = JSON.stringify(registro);
        const remover = botao('Remover', () => {
          if (!confirm('Remover ' + ficha.nome + ' desta planilha?')) return;
          try {
            conferirLinha(modalidade, registro.id, base);
            gravar(modalidade, linhas(modalidade).filter(linha => linha.id !== registro.id));
            atualizar();
            novo.focus();
          } catch (e) { erro.textContent = e.message; }
        });
        remover.setAttribute('aria-label', 'Remover ' + ficha.nome);
        acoesLinha.append(edicao, remover);
        item.append(acoesLinha);
        corpo.append(item);
      }
      lista.replaceChildren(tabela);
    }
    atualizar();
    return secao;
  }

  function validarBackup(planilhas) {
    if (!planilhas || typeof planilhas !== 'object' || Array.isArray(planilhas))
      throw Error('Formato inválido das planilhas de treino.');
    for (const [modalidade, lista] of Object.entries(planilhas)) {
      if (!Object.hasOwn(nomes, modalidade) || !Array.isArray(lista))
        throw Error('Modalidade inválida nas planilhas de treino.');
      const ids = new Set();
      for (const item of lista) {
        const registro = item && typeof item === 'object' && !Array.isArray(item);
        if (!registro || !['id', 'exercicioId', 'nome'].every(k => typeof item[k] === 'string' && item[k].trim()) || ids.has(item.id))
          throw Error('Identificação inválida ou repetida na planilha de treino.');
        if (![...campos, 'objetivo', 'dica'].every(k => typeof item[k] === 'string') ||
            !Array.isArray(item.passos) || !item.passos.every(p => typeof p === 'string') ||
            (item.equipamento !== undefined && typeof item.equipamento !== 'string') ||
            (item.imagem !== undefined && item.imagem !== '' && !imagemDoAcervo(item.imagem)))
          throw Error('Campos inválidos na planilha de treino.');
        ids.add(item.id);
      }
    }
    return true;
  }

  return {adicionar, render, validarBackup};
})();
