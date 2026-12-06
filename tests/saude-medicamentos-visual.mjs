import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function abrirCatalogo() {
  const app = setup();
  for (const nome of ['saude-modelo', 'saude-medicamentos', 'saude-painel']) {
    app.run(readFileSync(new URL('../publico/'+nome+'.js', import.meta.url), 'utf8'));
  }
  app.run(`
    E.tratamentos = [
      {id:'plano', tipo:'Plano de tratamento', oque:'Saúde muscular'},
      {id:'a', tipo:'Medicamento', oque:'Cápsula A', status:'Em andamento', origemTratamentoId:'plano'},
      {id:'b', tipo:'Suplemento', oque:'Composto B', status:'Contínuo', origemTratamentoId:'plano'},
      {id:'c', tipo:'Medicamento', oque:'Cápsula C', status:'A confirmar'},
      {id:'d', tipo:'Suplemento', oque:'Composto D', status:'Encerrado'}
    ];
    var gravacoesCatalogo = 0;
    localStorage.setItem = () => { gravacoesCatalogo++ };
    atual = 'saude';
    SaudeUI.area = 'medicamentos';
    tela = () => saudePainel(document.getElementById('main'));
    tela();
  `);
  return app;
}

function botao(raiz, texto) {
  assert.ok(raiz, 'Grupo de controles presente');
  const encontrado = [...raiz.querySelectorAll('button')].find(b =>
    (b.getAttribute('aria-label') || b.textContent).includes(texto));
  assert.ok(encontrado, 'Botão disponível: '+texto);
  return encontrado;
}

function ids(document) {
  return [...document.querySelectorAll('.sui-meds button[data-medicamento-id]')]
    .map(b => b.dataset.medicamentoId).sort();
}

function pesquisar(document, valor) {
  const campo = document.querySelector('.sui-meds input[type="search"]');
  assert.ok(campo, 'Busca disponível no catálogo');
  campo.value = valor;
  campo.dispatchEvent(new document.defaultView.Event('input', {bubbles:true}));
}

test('resumo do catálogo alterna a situação, identifica a seleção e preserva os dados', () => {
  const {document, run} = abrirCatalogo();
  const antes = run('JSON.stringify(E)');
  const resumo = () => document.querySelector('[aria-label="Resumo do catálogo"]');
  const situacao = () => document.querySelector('[aria-label="Situação do item"]').value;
  for (const [rotulo, valor, esperados] of [
    ['Em uso', 'Em uso', ['a','b']],
    ['A confirmar', 'A confirmar', ['c']],
    ['Todos os itens', 'Todas', ['a','b','c','d']]
  ]) {
    botao(resumo(), rotulo).click();
    assert.equal(Number(botao(resumo(), rotulo).textContent.match(/\d+/)?.[0]), esperados.length);
    assert.equal(botao(resumo(), rotulo).getAttribute('aria-pressed'), 'true');
    assert.equal(resumo().querySelectorAll('button[aria-pressed="true"]').length, 1);
    assert.equal(situacao(), valor);
    assert.deepEqual(ids(document), esperados);
  }
  assert.equal(run('gravacoesCatalogo'), 0);
  assert.equal(run('JSON.stringify(E)'), antes);
});

test('busca por nome ou plano ignora acentos e respeita categoria e situação', () => {
  const {document, run} = abrirCatalogo();
  const antes = run('JSON.stringify(E)');
  const catalogo = () => document.querySelector('.sui-meds');
  pesquisar(document, 'CAPSULA');
  assert.deepEqual(ids(document), ['a']);
  pesquisar(document, 'saude muscular');
  assert.deepEqual(ids(document), ['a','b']);
  botao(catalogo().querySelector('[aria-label="Categoria do item"]'), 'Suplementos').click();
  assert.deepEqual(ids(document), ['b']);
  pesquisar(document, 'nome ausente');
  assert.deepEqual(ids(document), []);
  botao(catalogo(), 'Limpar busca').click();
  assert.deepEqual(ids(document), ['b']);
  assert.equal(catalogo().querySelector('input[type="search"]').value, '');
  assert.equal(run('gravacoesCatalogo'), 0);
  assert.equal(run('JSON.stringify(E)'), antes);
});

test('abrir a ficha e voltar à lista conserva a busca e os resultados', () => {
  const {document, run} = abrirCatalogo();
  const antes = run('JSON.stringify(E)');
  pesquisar(document, 'capsula');
  document.querySelector('.sui-meds button[data-medicamento-id="a"]').click();
  assert.ok(document.querySelector('.sui-meds-detalhe[data-medicamento-id="a"]'));
  botao(document.querySelector('.sui-meds'), 'Voltar à lista').click();
  assert.equal(document.querySelector('.sui-meds input[type="search"]').value, 'capsula');
  assert.deepEqual(ids(document), ['a']);
  assert.equal(run('gravacoesCatalogo'), 0);
  assert.equal(run('JSON.stringify(E)'), antes);
});
