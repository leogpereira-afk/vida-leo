function element(tag, text) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  return result;
}

export async function mountManifesto(section, store) {
  section.innerHTML = `
    <article class="lm">
      <header class="lm-header">
        <h2>Manifesto do Líder</h2>
        <p>Na Impresilk, quem recebe uma tarefa precisa saber o que entregar, até quando e com quem pode contar. Como líder, assumo estes compromissos.</p>
      </header>
      <div class="lm-columns">
        <section class="lm-rules">
          <div class="lm-rules-head">
            <h3>Combinados de liderança</h3>
            <button type="button" class="lm-btn lm-primary" aria-haspopup="dialog">Adicionar combinado</button>
          </div>
          <p class="lm-notice" role="status"></p>
          <dl class="lm-list"></dl>
          <p class="lm-empty" hidden>Adicione o primeiro combinado para começar o acompanhamento nas fichas.</p>
        </section>
        <aside class="lm-aside">
          <section class="lm-example">
            <h3>Quando a medida da fachada muda</h3>
            <blockquote>“A largura medida na obra está diferente da ordem de serviço. Vou segurar o corte e conferir com a instalação. Às 14h, volto com a medida certa e digo se muda a data de entrega.”</blockquote>
          </section>
          <section class="lm-benefits">
            <h3>O que cada um ganha</h3>
            <dl>
              <dt>Quem lidera</dt><dd>Fica sabendo dos riscos a tempo de decidir e reorganizar o trabalho.</dd>
              <dt>Quem executa</dt><dd>Tem autonomia para agir e sabe quando chamar o líder.</dd>
              <dt>Quem compra</dt><dd>Recebe uma previsão confiável para organizar a obra ou a instalação.</dd>
            </dl>
          </section>
        </aside>
      </div>
    </article>`;

  const view = section.querySelector('.lm');
  const add = view.querySelector('.lm-rules-head button');
  const list = view.querySelector('.lm-list');
  const empty = view.querySelector('.lm-empty');
  const notice = view.querySelector('.lm-notice');
  let closed = false;
  let modal = null;
  let readVersion = 0;
  let deferredRefresh = false;

  async function refresh() {
    const version = ++readVersion;
    if (modal) { deferredRefresh = true; return; }
    const {manifestoRules} = await store.snapshot();
    if (closed || version !== readVersion) return;
    if (modal) { deferredRefresh = true; return; }

    const focusedRule = list.contains(document.activeElement) ? document.activeElement.dataset.ruleId : null;
    list.replaceChildren();
    for (const rule of manifestoRules) {
      const row = element('div');
      row.className = 'lm-rule';
      const heading = element('dt', rule.title);
      const description = element('dd', rule.description);
      const actions = element('dd');
      actions.className = 'lm-rule-actions';
      const edit = element('button', 'Editar');
      edit.type = 'button';
      edit.className = 'lm-btn';
      edit.dataset.ruleId = rule.id;
      edit.setAttribute('aria-label', 'Editar combinado — ' + rule.title);
      edit.setAttribute('aria-haspopup', 'dialog');
      edit.onclick = () => openEditor(rule);
      actions.append(edit);
      row.append(heading, description, actions);
      list.append(row);
      if (focusedRule === rule.id) edit.focus({preventScroll: true});
    }
    empty.hidden = manifestoRules.length > 0;
  }

  function openEditor(rule) {
    if (closed || modal) return;
    const dialog = element('dialog');
    modal = dialog;
    dialog.className = 'lm-editor';
    dialog.innerHTML = `
      <form>
        <h3></h3>
        <p class="lm-editor-hint">Este combinado aparece na ficha de cada líder de A Virada.</p>
        <label>Título do combinado<input name="title" required maxlength="120" autocomplete="off"></label>
        <label>Como cumprir<textarea name="description" required maxlength="1500" rows="4"></textarea></label>
        <p class="lm-form-error" role="alert"></p>
        <div class="lm-form-actions">
          <button type="button" class="lm-btn" data-cancel>Cancelar</button>
          <button type="submit" class="lm-btn lm-primary">Salvar combinado</button>
        </div>
      </form>`;
    const heading = dialog.querySelector('h3');
    heading.textContent = rule ? 'Editar combinado' : 'Adicionar combinado';
    heading.id = 'lm-editor-' + crypto.randomUUID();
    dialog.setAttribute('aria-labelledby', heading.id);
    const form = dialog.querySelector('form');
    const title = form.elements.namedItem('title');
    const description = form.elements.namedItem('description');
    const error = form.querySelector('.lm-form-error');
    title.value = rule?.title || '';
    description.value = rule?.description || '';
    let revision = rule?.revision;
    let busy = false;
    let archive;

    if (rule) {
      archive = element('details');
      archive.className = 'lm-archive';
      archive.innerHTML = `
        <summary>Arquivar combinado</summary>
        <p>O combinado sairá do manifesto e da lista de avaliação nas fichas. As avaliações já registradas ficam guardadas.</p>
        <button type="button" class="lm-btn lm-danger">Confirmar arquivamento</button>`;
      archive.querySelector('button').onclick = () => persist(true);
      form.append(archive);
    }

    function setBusy(value) {
      busy = value;
      for (const input of form.elements) input.disabled = value;
    }

    async function showError(cause) {
      error.textContent = cause?.message || 'Não foi possível salvar. Tente novamente.';
      if (!rule) return;
      let latest;
      try { latest = (await store.snapshot()).manifestoRules.find(item => item.id === rule.id); }
      catch { return; }
      if (closed || modal !== dialog) return;
      if (!latest) {
        error.textContent = 'Este combinado foi arquivado em outra tela. Você pode copiar seu texto antes de fechar.';
        archive.hidden = true;
      } else if (latest.revision !== revision) {
        error.replaceChildren(element('strong', 'O combinado mudou em outra tela. Compare com a versão salva.'),
          element('span', latest.title), element('span', latest.description),
          element('span', 'Seu texto continua no formulário. Revise antes de confirmar novamente.'));
        revision = latest.revision;
        archive.open = false;
      }
    }

    async function persist(archiving) {
      if (busy || closed) return;
      if (!archiving) {
        for (const input of [title, description]) {
          if (!input.value.trim()) {
            error.textContent = input === title ? 'Informe o título do combinado.' : 'Descreva como cumprir o combinado.';
            input.focus();
            return;
          }
        }
      }
      error.textContent = '';
      setBusy(true);
      try {
        if (archiving) await store.archiveManifestoRule({id: rule.id, revision});
        else await store.saveManifestoRule({
          ...(rule ? {id: rule.id, revision} : {}),
          title: title.value.trim(), description: description.value.trim(),
        });
      } catch (cause) {
        if (!closed && modal === dialog) {
          await showError(cause);
          setBusy(false);
          if (archive?.hidden) form.querySelector('[type="submit"]').disabled = true;
        }
        return;
      }
      if (closed || modal !== dialog) return;
      notice.textContent = archiving ? 'Combinado arquivado.' : 'Combinado salvo.';
      deferredRefresh = true;
      dialog.close();
    }

    form.onsubmit = event => {
      event.preventDefault();
      persist(false);
    };
    form.querySelector('[data-cancel]').onclick = () => dialog.close();
    dialog.oncancel = event => { if (busy) event.preventDefault(); };
    dialog.addEventListener('close', () => {
      modal = null;
      dialog.remove();
      if (closed) return;
      const finish = () => {
        if (closed || modal || !view.isConnected) return;
        const origin = [...list.querySelectorAll('button')].find(button => button.dataset.ruleId === rule?.id);
        (origin || add).focus({preventScroll: true});
      };
      if (deferredRefresh) {
        deferredRefresh = false;
        refresh().catch(() => { notice.textContent = 'Feche e abra o manifesto para consultar a lista atualizada.'; }).finally(finish);
      } else finish();
    }, {once: true});
    notice.textContent = '';
    view.append(dialog);
    dialog.showModal();
    title.focus();
  }

  add.onclick = () => openEditor(null);
  await refresh();
  return Object.assign(() => { closed = true; modal?.remove(); modal = null; }, {refresh});
}
