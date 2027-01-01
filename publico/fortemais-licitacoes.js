/* Oportunidades cadastradas manualmente. O armazenamento é o da Fortemais. */
(function (root) {
  'use strict';
  const abertas = ['Em análise', 'Preparando proposta', 'Proposta enviada', 'Em disputa'];
  const etapas = [...abertas, 'Ganha', 'Perdida', 'Não participar', 'Cancelada'];
  const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const opcoes = (itens, selecionado) => itens.map(([id, nome]) =>
    `<option value="${esc(id)}"${id === selecionado ? ' selected' : ''}>${esc(nome)}</option>`).join('');
  const opcoesEtapa = etapas.map(t => [t, t]);

  function linkSeguro(valor) {
    try {
      const url = new URL(valor);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch {}
    return '';
  }

  function validar(lista) {
    if (lista === undefined) return;
    if (!Array.isArray(lista)) throw Error('Lista de licitações inválida.');
    const ids = new Set();
    const preenchido = x => typeof x === 'string' && x.trim();
    for (const x of lista) {
      if (!x || !preenchido(x.id) || ids.has(x.id)) throw Error('Identificador de licitação inválido ou repetido.');
      ids.add(x.id);
      if (!preenchido(x.orgao) || !preenchido(x.objeto)) throw Error('Informe o órgão contratante e o objeto da licitação.');
      if (!etapas.includes(x.etapa)) throw Error('Escolha uma etapa válida para a licitação.');
      for (const campo of ['numero', 'prazo', 'hora', 'portal', 'notas', 'obraId']) {
        if (x[campo] !== undefined && typeof x[campo] !== 'string') throw Error('Campo inválido na licitação.');
      }
      if (x.prazo && !root.FortemaisFinance.data(x.prazo)) throw Error('Confira a data do prazo.');
      if (x.hora && (!x.prazo || !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.hora))) throw Error('Confira o dia e o horário do prazo.');
      if (x.portal && !linkSeguro(x.portal)) throw Error('Informe um link HTTP ou HTTPS válido, sem usuário ou senha.');
      if (x.valor != null && (!Number.isFinite(x.valor) || x.valor < 0)) throw Error('Valor estimado inválido.');
    }
  }

  function render(host, ctx) {
    const obras = new Map(ctx.obras.map(o => [String(o.id), o.nome]));
    const nomeObra = id => obras.get(id) || 'Obra não localizada';
    const tela = document.createElement('div');
    tela.className = 'fmlc';
    host.replaceChildren(tela);
    let busca = '', etapa = '';

    function listar() {
      const base = ctx.dados();
      const data = hoje();
      const agora = new Date().toTimeString().slice(0, 5);
      const ativa = item => abertas.includes(item.etapa);
      const venceu = item => item.prazo && (item.prazo < data ||
        (item.prazo === data && item.hora && item.hora < agora));
      tela.innerHTML = `
        <div class="fmlc-topo">
          <h1>Licitações</h1>
          <button type="button" class="fmlc-principal" data-nova>+ Nova licitação</button>
        </div>`;
      tela.querySelector('[data-nova]').onclick = () => editar(base);
      if (!base.length) {
        tela.insertAdjacentHTML('beforeend', `
          <div class="fmlc-vazio"><h2>Nenhuma licitação cadastrada</h2>
            <p>Cadastre um edital para acompanhar o prazo e o andamento da proposta.</p>
          </div>`);
        return;
      }

      const ativas = base.filter(ativa);
      tela.insertAdjacentHTML('beforeend', `
        <div class="fmlc-resumo">
          <span>Em aberto<strong>${ativas.length}</strong></span>
          <span>Prazo hoje<strong>${ativas.filter(x => x.prazo === data && !venceu(x)).length}</strong></span>
          <span>Prazo vencido<strong>${ativas.filter(venceu).length}</strong></span>
          <span>Ganhas<strong>${base.filter(x => x.etapa === 'Ganha').length}</strong></span>
        </div>
        <div class="fmlc-filtros">
          <input type="search" name="busca" aria-label="Buscar licitação" placeholder="Buscar órgão, edital, objeto ou obra" value="${esc(busca)}">
          <select name="filtroEtapa" aria-label="Filtrar por etapa">${opcoes([['','Todas as etapas'], ...opcoesEtapa], etapa)}</select>
        </div>
        <div class="fmlc-lista" aria-live="polite"></div>`);

      const lista = tela.querySelector('.fmlc-lista');
      function atualizar() {
        const termo = normalizar(busca.trim());
        const ordem = x => x.prazo ? x.prazo + (x.hora || '23:59') : 'z';
        const itens = base.filter(x => (!etapa || x.etapa === etapa) &&
          normalizar([x.orgao, x.numero, x.objeto, obras.get(x.obraId)].join(' ')).includes(termo))
          .sort((a,b) => Number(ativa(b)) - Number(ativa(a)) || ordem(a).localeCompare(ordem(b)));
        lista.replaceChildren();
        if (!itens.length) lista.innerHTML = '<p class="fmlc-vazio">Nenhuma licitação corresponde aos filtros.</p>';
        for (const item of itens) {
          const vencida = ativa(item) && venceu(item);
          const prazo = item.prazo ? item.prazo.split('-').reverse().join('/') + (item.hora ? ' às ' + item.hora : '') : 'Sem prazo';
          const link = linkSeguro(item.portal);
          const card = document.createElement('article');
          card.innerHTML = `
            <div>
              <small>${esc([item.orgao, item.numero].filter(Boolean).join(' · '))}</small>
              <h2>${esc(item.objeto)}</h2>
              ${item.obraId ? `<small>Obra · ${esc(nomeObra(item.obraId))}</small>` : ''}
            </div>
            <div>
              <small class="${vencida ? 'fmlc-alerta' : ''}">${vencida ? 'Prazo vencido' : 'Prazo'}</small>
              <strong>${esc(prazo)}</strong>
            </div>
            <div><small>Valor estimado</small><strong>${item.valor == null ? 'Não informado' : brl(item.valor)}</strong></div>
            <span class="fmlc-etapa">${esc(item.etapa)}</span>
            <div class="fmlc-acoes">
              ${link ? `<a href="${esc(link)}" rel="noopener noreferrer" target="_blank">Portal ↗</a>` : ''}
              <button type="button" aria-label="Editar ${esc(item.objeto)}">Editar</button>
            </div>`;
          card.querySelector('button').onclick = () => editar(base, item);
          lista.appendChild(card);
        }
      }
      tela.querySelector('[name=busca]').oninput = e => { busca = e.target.value; atualizar(); };
      tela.querySelector('[name=filtroEtapa]').onchange = e => { etapa = e.target.value; atualizar(); };
      atualizar();
    }

    function editar(base, original) {
      const item = original || {};
      const projetos = [['', 'Sem vínculo'], ...obras];
      if (item.obraId && !obras.has(item.obraId)) projetos.push([item.obraId, nomeObra(item.obraId)]);
      const valor = item.valor == null ? '' : item.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
      tela.innerHTML = `
        <h1>${original ? 'Editar licitação' : 'Nova licitação'}</h1>
        <form data-fm-pagina="licitacoes">
          <label>Órgão contratante *<input name="orgao" required maxlength="180" value="${esc(item.orgao)}"></label>
          <label>Número do edital<input name="numero" maxlength="80" value="${esc(item.numero)}"></label>
          <label class="fmlc-largo">Objeto *<input name="objeto" required maxlength="400" value="${esc(item.objeto)}"></label>
          <label>Prazo da proposta<input type="date" name="prazo" value="${esc(item.prazo)}"></label>
          <label>Horário local<input type="time" name="hora" value="${esc(item.hora)}"></label>
          <label>Valor estimado (R$)<input inputmode="decimal" name="valor" value="${esc(valor)}" placeholder="Ex. 150.000,00"></label>
          <label>Etapa<select name="etapa">${opcoes(opcoesEtapa, item.etapa || etapas[0])}</select></label>
          <label>Obra vinculada<select name="obraId">${opcoes(projetos, item.obraId || '')}</select></label>
          <label>Link do portal ou edital<input type="url" name="portal" value="${esc(item.portal)}" placeholder="https://"></label>
          <label class="fmlc-largo">Observações<textarea rows="3" maxlength="4000" name="notas">${esc(item.notas)}</textarea></label>
          <p class="fmlc-largo fmlc-alerta" role="alert" hidden></p>
          <div class="fmlc-largo fmlc-acoes">
            <button type="button" data-cancelar>Cancelar</button>
            <button type="submit" class="fmlc-principal">Salvar licitação</button>
          </div>
        </form>`;
      const form = tela.querySelector('form');
      const erro = form.querySelector('[role=alert]');
      const sujo = valor => { form._fmDirty = valor; ctx.sujo(valor); };
      form.oninput = form.onchange = () => sujo(true);
      form.querySelector('[data-cancelar]').onclick = () => {
        if (form._fmDirty && !confirm('Descartar as alterações desta licitação?')) return;
        sujo(false);
        listar();
      };
      form.onsubmit = e => {
        e.preventDefault();
        const v = Object.fromEntries([...form.querySelectorAll('[name]')].map(c => [c.name, (c.value || '').trim()]));
        try {
          v.valor = v.valor ? financeiroNumero(v.valor) : null;
          const instante = new Date().toISOString();
          const proximo = original
            ? base.map(x => x === original ? {...x, ...v, atualizadaEm: instante} : x)
            : [...base, {...v, id: uid(), criadaEm: instante, atualizadaEm: instante}];
          validar(proximo);
          if (!ctx.salvar(base, proximo)) throw Error('Não foi possível salvar. Seu rascunho está preservado. Confira se os dados mudaram.');
        } catch (err) {
          erro.textContent = err.message;
          erro.hidden = false;
          return;
        }
        sujo(false);
        busca = etapa = '';
        listar();
      };
      form.querySelector('[name=orgao]').focus();
    }
    listar();
  }
  root.FortemaisLicitacoes = { render, validar };
})(globalThis);
