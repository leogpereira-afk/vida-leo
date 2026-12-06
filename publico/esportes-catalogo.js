/* Catálogo por modalidade. Cada ficha e exportação usam a mesma descrição do exercício. */
var EsportesCatalogo = (() => {
  function no(tag, classe, texto) {
    const item = document.createElement(tag);
    if (classe) item.className = classe;
    if (texto) item.textContent = texto;
    return item;
  }

  function botao(texto, icone, acao) {
    const item = no('button', 'ec-cat-botao');
    item.type = 'button';
    item.append(esportesIcone(icone), document.createTextNode(texto));
    item.onclick = acao;
    return item;
  }

  function corrida(abrirPlanilha, abrirGlossario) {
    const secao = no('section', 'ec-corrida');
    const nav = no('nav', 'ec-assuntos');
    nav.setAttribute('aria-label', 'Conteúdo de corrida');
    const painel = no('div');
    function selecionar(chave) {
      for (const item of nav.children) item.setAttribute('aria-pressed', String(item.dataset.grupo === chave));
      painel.replaceChildren(render('corrida', abrirPlanilha, {grupoCorrida:chave, abrirGlossario}));
    }
    const icones = {treinos:'corrida', fortalecimento:'equipamentos', aquecimento:'aquecimentos'};
    for (const [id, nome] of Object.entries(EsportesCorrida.grupos)) {
      const item = botao(nome, icones[id], () => selecionar(id));
      item.className = 'ec-pill';
      item.dataset.grupo = id;
      nav.append(item);
    }
    secao.append(nav, painel);
    selecionar('treinos');
    return secao;
  }

  function sequenciasDeCorrida(exercicios, baixarPdf) {
    const secao = no('section', 'ec-sequencias');
    secao.append(no('h3', '', 'Sequências de aquecimento'));
    const indice = new Map(exercicios.map(ex => [ex.id, ex]));
    for (const seq of EsportesCorrida.sequencias) {
      const detalhes = no('details');
      const passos = no('ol');
      const linhas = seq.etapas.map(([id, volume]) => ({...indice.get('corrida-aquec-' + id), volume}));
      for (const ex of linhas) {
        const item = no('li');
        const img = no('img');
        img.src = ex.imagem;
        img.alt = ex.imagemAlt;
        img.loading = 'lazy';
        const texto = no('div');
        const ingles = no('strong', '', ex.nome);
        ingles.lang = 'en';
        texto.append(ingles, no('span', '', ex.nomePt), no('p', '', ex.volume));
        item.append(img, texto);
        passos.append(item);
      }
      const pdf = botao('Baixar sequência em PDF', 'baixar', ev => baixarPdf('Corrida · ' + seq.nome, linhas, ev.currentTarget));
      pdf.setAttribute('aria-label', 'Baixar sequência em PDF · ' + seq.nome);
      detalhes.append(no('summary', '', seq.nome), no('p', '', seq.detalhe), passos, pdf);
      secao.append(detalhes);
    }
    return secao;
  }

  function render(modalidade, abrirPlanilha, {aquecimento = false, grupoCorrida, abrirGlossario} = {}) {
    if (modalidade === 'corrida' && !grupoCorrida) return corrida(abrirPlanilha, abrirGlossario);
    const nome = EsportesGuia.titulos[modalidade];
    const tituloCatalogo = grupoCorrida ? EsportesCorrida.grupos[grupoCorrida]
      : aquecimento ? 'Aquecimentos do ' + nome : 'Exercícios de ' + nome;
    let grupos = aquecimento ? [
      {id:'geral', titulo:'Aquecimento geral', itens:EsportesExercicios.aquecimentos(modalidade)},
      {id:'apoio', titulo:'Preparo para as estações', itens:EsportesExercicios.apoio(modalidade)}
    ] : [{id:'catalogo', itens:EsportesExercicios.listar(modalidade)}];
    if (grupoCorrida) {
      const itens = grupoCorrida === 'aquecimento' ? EsportesExercicios.aquecimentos(modalidade)
        : grupos[0].itens.filter(ex => ex.grupo === tituloCatalogo);
      if (grupoCorrida === 'fortalecimento') {
        const finalidades = [...new Set(itens.map(ex => ex.finalidade))];
        grupos = finalidades.map(titulo => ({titulo, itens:itens.filter(ex => ex.finalidade === titulo)}));
      } else grupos[0].itens = itens;
    }
    const mostrarGrupos = aquecimento || grupoCorrida === 'fortalecimento';
    const exercicios = grupos.flatMap(grupo => grupo.itens);
    const secao = no('section', 'ec-catalogo');
    secao.setAttribute('aria-label', tituloCatalogo);
    const cabecalho = no('header', 'ec-cat-cab');
    cabecalho.append(no('h2', '', tituloCatalogo));
    const aviso = no('p', 'ec-cat-aviso');
    aviso.setAttribute('role', 'status');
    async function baixarPdf(titulo, itens, botaoPdf) {
      botaoPdf.disabled = true;
      try {
        await EsportesExportar.pdf({titulo, modalidade:nome, linhas:itens});
      } catch (erro) {
        aviso.textContent = erro.message || 'Não foi possível gerar o PDF.';
      } finally {
        botaoPdf.disabled = false;
      }
    }
    const tituloPdf = aquecimento ? nome + ' · Aquecimentos e preparo das estações' : tituloCatalogo;
    const pdf = botao(aquecimento ? 'Baixar guia completo em PDF' : 'Baixar catálogo em PDF', 'baixar', ev => baixarPdf(tituloPdf, exercicios, ev.currentTarget));
    const abrir = botao('Abrir planilha', 'planilha', abrirPlanilha);
    if (aquecimento) cabecalho.append(botao('Glossário do HYROX', 'glossario', abrirGlossario));
    cabecalho.append(pdf, abrir);
    const busca = no('label', 'ec-busca');
    const campo = no('input');
    campo.type = 'search';
    campo.placeholder = 'Buscar exercício pelo nome';
    campo.setAttribute('aria-label', campo.placeholder);
    busca.append(esportesIcone('busca'), campo);
    const contagem = no('span', 'ec-contagem');
    contagem.setAttribute('role', 'status');
    const barra = no('div', 'ec-cat-busca');
    barra.append(busca, contagem);
    const filtroGrupo = no('select', 'ec-cat-filtro');
    if (aquecimento) {
      filtroGrupo.setAttribute('aria-label','Filtrar grupo de exercícios');
      for (const [valor,rotulo] of [['','Todos os grupos'], ...grupos.map(g=>[g.id,g.titulo])]) {
        const opcao = no('option','',rotulo);
        opcao.value = valor;
        filtroGrupo.append(opcao);
      }
      barra.insertBefore(filtroGrupo,contagem);
    }
    const lista = no('div', mostrarGrupos ? 'ec-cat-grupos' : 'ec-cat-lista');
    const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
    const adicionados = new Set();

    function ficha(exercicio) {
      const cartao = no('article', 'ec-cat-item');
      const detalhes = no('details');
      const resumo = no('summary', 'ec-cat-resumo');
      if (exercicio.imagem) {
        const img = no('img');
        img.src = exercicio.imagem;
        img.loading = 'lazy';
        img.alt = '';
        img.width = 88;
        img.height = 62;
        resumo.append(img);
      }
      const titulo = no('h3', '', exercicio.nome);
      const nomes = no('div','ec-cat-nomes');
      if (exercicio.nomePt) {
        titulo.lang = 'en';
        nomes.append(titulo,no('small','',exercicio.nomePt));
      } else nomes.append(titulo);
      resumo.append(nomes, esportesIcone('desdobrar'));
      const corpo = no('div', 'ec-cat-corpo');
      if ((aquecimento || grupoCorrida) && exercicio.definicao) corpo.append(no('p', '', exercicio.definicao));
      corpo.append(no('p', '', exercicio.objetivo));
      if (exercicio.musculos) corpo.append(no('h4', '', 'Músculos trabalhados'), no('p', '', exercicio.musculos));
      if (exercicio.estacoesNomes?.length) {
        corpo.append(no('h4','','Estação relacionada'),no('p','',exercicio.estacoesNomes.join(' · ')));
      }
      if ((aquecimento || grupoCorrida || modalidade === 'musculacao') && exercicio.imagem) {
        detalhes.addEventListener('toggle', () => {
          if (detalhes.open && !corpo.querySelector('figure')) {
            corpo.prepend(EsportesGuia.fotografia({
              src:exercicio.imagem, alt:exercicio.imagemAlt || exercicio.nome,
              legenda:exercicio.nome + ' · Imagem demonstrativa.'
            }));
          }
        });
      }
      if (exercicio.equipamento) {
        corpo.append(no('h4', '', 'Equipamento'), no('p', '', exercicio.equipamento));
      }
      const passos = no('ol');
      for (const passo of exercicio.passos) passos.append(no('li', '', passo));
      corpo.append(no('h4', '', 'Como fazer'), passos);
      if (exercicio.dica) corpo.append(no('h4', '', 'O que observar'), no('p', '', exercicio.dica));
      if (exercicio.fonte) {
        const referencia = no('p','ec-cat-fonte');
        const link = no('a','',exercicio.fonte.nome);
        link.href = exercicio.fonte.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        referencia.append(link);
        corpo.append(referencia);
      }
      const baixar = botao('Baixar ficha em PDF', 'baixar', ev => baixarPdf(exercicio.nome, [exercicio], ev.currentTarget));
      baixar.setAttribute('aria-label', 'Baixar ficha em PDF de ' + exercicio.nome);
      corpo.append(baixar);
      detalhes.append(resumo, corpo);
      const adicionar = botao('Adicionar à planilha', 'adicionar', () => {
        try {
          const resultado = EsportesPlanilha.adicionar(modalidade, exercicio.id);
          adicionados.add(exercicio.id);
          marcarAdicionado();
          aviso.textContent = resultado.adicionado
            ? exercicio.nome + ' adicionado à planilha de ' + nome + '.'
            : exercicio.nome + ' já está na sua planilha de ' + nome + '.';
        } catch (erro) {
          aviso.textContent = erro.message || 'Não foi possível salvar o exercício.';
        }
      });
      adicionar.setAttribute('aria-label', 'Adicionar ' + exercicio.nome + ' à planilha');
      function marcarAdicionado() {
        adicionar.disabled = true;
        adicionar.textContent = 'Adicionado';
        adicionar.prepend(esportesIcone('concluido'));
        adicionar.setAttribute('aria-label', exercicio.nome + ' adicionado à planilha');
      }
      if (adicionados.has(exercicio.id)) marcarAdicionado();
      cartao.append(detalhes, adicionar);
      return cartao;
    }

    function atualizar() {
      const texto = normalizar(campo.value || '');
      let total = 0;
      lista.replaceChildren();
      for (const grupo of grupos) {
        if (aquecimento && filtroGrupo.value && filtroGrupo.value !== grupo.id) continue;
        const itens = grupo.itens.filter(item => {
          const termos = [item.nome, item.nomePt, item.finalidade, ...(item.aliases || []), ...(item.estacoesNomes || [])];
          return termos.some(termo => termo && normalizar(termo).includes(texto));
        });
        if (!itens.length) continue;
        if (mostrarGrupos) {
          const secaoGrupo = no('section', 'ec-cat-grupo');
          secaoGrupo.setAttribute('aria-label', grupo.titulo);
          const grade = no('div','ec-cat-lista');
          grade.append(...itens.map(ficha));
          secaoGrupo.append(no('h3','',grupo.titulo),grade);
          lista.append(secaoGrupo);
        } else lista.append(...itens.map(ficha));
        total += itens.length;
      }
      contagem.textContent = total === 1 ? '1 exercício' : total + ' exercícios';
      if (!total) lista.append(no('p', '', 'Nenhum exercício encontrado.'));
    }
    filtroGrupo.onchange = atualizar;
    campo.oninput = atualizar;
    atualizar();
    secao.append(cabecalho);
    if (grupoCorrida === 'aquecimento') secao.append(sequenciasDeCorrida(exercicios, baixarPdf));
    secao.append(barra, aviso, lista);
    if (aquecimento) {
      const fonte = no('p', 'ec-cat-fonte');
      fonte.textContent = 'Imagens ilustrativas geradas por IA. A referência de cada movimento está na ficha.';
      secao.append(fonte);
    }
    return secao;
  }
  return {render};
})();
