import {PEND} from './modelo.mjs?v=da8d3a1d1e2c';

const ordem = new Intl.Collator('pt-BR', {sensitivity:'base', numeric:true});
const chave = valor => valor.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
const rascunhos = new Map();
let busca = '', selecionada, nova = false, atualizarTela;

function sugestoes(texto) {
  const porNome = new Map();
  for (const linha of texto.split('\n')) {
    const nome = linha.trim();
    if (nome && !porNome.has(chave(nome))) porNome.set(chave(nome), nome);
  }
  return [...porNome.values()];
}

function proposta(db, origem, draft) {
  const nome = draft.nome.trim();
  if (!nome || nome.length > 70 || chave(nome) === chave(PEND) ||
      Object.hasOwn(Object.prototype,nome) || nome === 'prototype') {
    throw Error('Escolha um nome válido, com até 70 caracteres.');
  }
  if (origem !== null && (!Object.hasOwn(db.cats,origem) || JSON.stringify(db.cats[origem]) !== draft.base)) {
    throw Error('As sugestões desta categoria mudaram. Descarte o rascunho para usar a versão atual.');
  }
  const exata = Object.hasOwn(db.cats,nome) ? nome : undefined;
  const existente = exata ?? Object.keys(db.cats).find(k => k !== origem && chave(k) === chave(nome));
  if (origem === null && existente !== undefined) throw Error('Já existe uma categoria com esse nome.');
  const destino = existente ?? nome;
  if (origem !== null && origem !== destino && db.rows.some(r => r.locked &&
      (!r.classificacaoEditavel || r.parts?.length) &&
      (r.cat === origem || r.parts?.some(p => p.cat === origem)))) {
    throw Error('Esta categoria está em uso em um cadastro de origem. Você pode editar as sugestões aqui.');
  }
  const novas = sugestoes(draft.subs);
  const unir = existente !== undefined && destino !== origem;
  const subs = unir ? sugestoes([...db.cats[destino], ...novas].join('\n')) : novas;
  return {destino, unir, subs};
}

function aplicar(db, origem, draft) {
  const {destino, subs} = proposta(db, origem, draft);
  db.cats[destino] = subs;
  if (origem === null || origem === destino) return;
  delete db.cats[origem];
  for (const item of [...db.rows, ...db.rules, ...db.plans, ...db.rows.flatMap(r=>r.parts || [])]) {
    if (item.cat === origem) item.cat = destino;
  }
}

export function montarCategorias(container, {db, salvar}) {
  const doc = container.ownerDocument;
  container.innerHTML = `
    <section class="cg-catalogo" aria-label="Categorias de gastos">
      <div class="cg-lista">
        <div class="cg-titulo"><h2>Categorias</h2><button type="button" data-cg="nova">Nova categoria</button></div>
        <input data-cg="busca" type="search" aria-label="Buscar categoria" placeholder="Buscar categoria">
        <div class="cg-opcoes" aria-label="Categorias disponíveis"></div>
      </div>
      <form class="cg-editor">
        <div class="cg-titulo"><h2 data-cg="titulo"></h2></div>
        <label>Nome da categoria<input data-cg="nome" required maxlength="70"></label>
        <label>Subcategorias sugeridas<textarea data-cg="subs" rows="5" aria-describedby="cg-ajuda"></textarea></label>
        <small id="cg-ajuda">Use uma linha para cada sugestão. Os lançamentos já classificados mantêm a subcategoria.</small>
        <p data-cg="aviso" role="status"></p>
        <div class="cg-acoes"><button class="primary" data-cg="salvar" type="submit"></button><button type="button" data-cg="descartar" hidden>Descartar alterações</button></div>
      </form>
    </section>`;
  const el = nome => container.querySelector('[data-cg="'+nome+'"]');
  const lista = container.querySelector('.cg-opcoes'), form = container.querySelector('.cg-editor');
  const nomes = Object.keys(db.cats).sort(ordem.compare);
  const buscaInput = el('busca'), nomeInput = el('nome'), subsInput = el('subs'), aviso = el('aviso');
  let erro = '', enviando = false;
  const origem = () => nova ? null : selecionada;
  const padrao = () => {
    const de = origem(), lista = de !== null && Object.hasOwn(db.cats,de) ? db.cats[de] : [];
    return {nome:de ?? '', subs:lista.join('\n'), base:JSON.stringify(lista)};
  };
  const atual = () => rascunhos.get(origem()) || padrao();

  function mostrarLista() {
    lista.replaceChildren();
    const filtrados = nomes.filter(n => chave(n).includes(chave(busca)));
    for (const categoria of filtrados) {
      const botao = doc.createElement('button');
      botao.type = 'button';
      botao.textContent = categoria;
      botao.setAttribute('aria-pressed', String(categoria === origem()));
      botao.onclick = () => { nova = false; selecionada = categoria; erro = ''; desenhar(); };
      lista.appendChild(botao);
    }
    if (!filtrados.length) {
      const vazio = doc.createElement('p');
      vazio.textContent = nomes.length ? 'Nenhuma categoria encontrada.' : 'Nenhuma categoria cadastrada.';
      lista.appendChild(vazio);
    }
  }

  function mostrarAcao() {
    const draft = atual(), nome = draft.nome.trim();
    const dest = nomes.find(n => n !== origem() && chave(n) === chave(nome));
    const unir = !nova && nome !== origem() && dest !== undefined;
    el('salvar').textContent = nova ? 'Criar categoria' : unir ? 'Unir categorias' : 'Salvar alterações';
    el('salvar').disabled = enviando || !nome || (!nova && !rascunhos.has(origem()));
    el('descartar').hidden = !rascunhos.has(origem());
    aviso.textContent = erro || (unir ? 'Os lançamentos, rateios, regras e recorrentes desta categoria passarão para '+dest+'.' : '');
  }

  function desenhar() {
    if (!nova && !nomes.includes(selecionada)) {
      selecionada = nomes[0];
      if (selecionada === undefined) nova = true;
    }
    mostrarLista();
    buscaInput.value = busca;
    el('titulo').textContent = nova ? 'Nova categoria' : 'Editar categoria';
    const draft = atual();
    nomeInput.value = draft.nome;
    subsInput.value = draft.subs;
    mostrarAcao();
  }

  buscaInput.oninput = () => {busca = buscaInput.value; mostrarLista();};
  el('nova').onclick = () => {nova = true; erro = ''; desenhar(); nomeInput.focus();};
  el('descartar').onclick = () => {rascunhos.delete(origem()); erro = ''; desenhar();};
  function editar() {
    const draft = {...atual(), nome:nomeInput.value, subs:subsInput.value};
    const original = padrao();
    if (draft.nome === original.nome && draft.subs === original.subs) rascunhos.delete(origem());
    else rascunhos.set(origem(), draft);
    erro = '';
    mostrarAcao();
  }
  nomeInput.oninput = editar;
  subsInput.oninput = editar;
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (enviando) return;
    const de = origem(), draft = atual();
    let destino;
    try {
      ({destino} = proposta(db, de, draft));
      enviando = true;
      mostrarAcao();
      const ok = await salvar(copia => aplicar(copia, de, draft));
      if (!ok) {erro = 'A alteração não foi salva. Seu rascunho está disponível.'; return;}
      rascunhos.delete(de);
      selecionada = destino;
      nova = false;
      atualizarTela?.();
    } catch (e) {
      erro = e.message || 'Confira os campos da categoria.';
    } finally {
      enviando = false;
      mostrarAcao();
    }
  };
  atualizarTela = desenhar;
  desenhar();
}
