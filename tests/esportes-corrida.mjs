import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {test} from 'node:test';
import {setup} from './helpers/dom.mjs';

const publico = new URL('../publico/', import.meta.url);

test('Corrida oferece três grupos exclusivos e preserva a identidade das fichas de força antigas', () => {
  const {document, run} = setup();
  document.body.append(run('EsportesCatalogo.render("corrida", ()=>{}, {})'));
  const grupos = [...document.querySelectorAll('.ec-corrida button[data-grupo]')];
  assert.deepEqual(grupos.map(item => item.dataset.grupo), ['treinos','fortalecimento','aquecimento']);
  assert.equal(document.querySelectorAll('.ec-cat-item').length, 7);
  assert.match(document.querySelector('.ec-cat-lista').textContent, /Fartlek/);
  grupos[1].click();
  assert.equal(document.querySelectorAll('.ec-cat-item').length, 6);
  const item = document.querySelector('.ec-cat-item');
  const gruposDeForca = [...document.querySelectorAll('.ec-cat-grupo')];
  assert.ok(gruposDeForca.some(grupo => grupo.getAttribute('aria-label') === 'Força de panturrilhas'));
  assert.ok(gruposDeForca.some(grupo => grupo.getAttribute('aria-label') === 'Controle em uma perna' && grupo.querySelectorAll('.ec-cat-item').length === 2));
  item.querySelector(':scope > button').click();
  assert.equal(run('E.esportes.planilhas.corrida[0].exercicioId'), 'corrida-agachamento-goblet');
  const todos = run('EsportesExercicios.todos("corrida")');
  assert.equal(todos.length, 18);
  assert.equal(new Set(todos.map(x => x.id)).size, todos.length);
  for (const ex of todos) {
    assert.ok(ex.imagem && ex.imagemAlt, ex.nome);
    assert.ok(existsSync(new URL(ex.imagem, publico)), ex.nome);
  }
});

test('sequências para rodagem, tiros e prova levam movimentos ilustrados e doses na ordem certa ao PDF', async () => {
  const {document, ctx, run} = setup();
  const arquivos = [];
  ctx.EsportesExportar = {pdf: async dados => arquivos.push(dados)};
  document.body.append(run('EsportesCatalogo.render("corrida", ()=>{}, {})'));
  document.querySelector('[data-grupo="aquecimento"]').click();
  const sequencias = [...document.querySelectorAll('.ec-sequencias details')];
  assert.deepEqual(sequencias.map(el => el.querySelector('summary').textContent), ['Antes da rodagem leve','Antes de um treino de tiros','Antes de uma prova']);
  for (const seq of sequencias) {
    seq.querySelector('button').click();
    await Promise.resolve();
    const dados = arquivos.at(-1);
    const passos = [...seq.querySelectorAll('ol li')];
    assert.deepEqual(Array.from(dados.linhas, ex => ex.nome), passos.map(li => li.querySelector('strong[lang=en]').textContent));
    assert.ok(dados.linhas.every(ex => ex.nomePt && ex.passos.length && ex.volume));
    assert.deepEqual(Array.from(dados.linhas, ex => ex.imagem), passos.map(li => li.querySelector('img').getAttribute('src')));
  }
  document.querySelector('.ec-cat-item > button').click();
  assert.match(run('E.esportes.planilhas.corrida[0].exercicioId'), /^corrida-aquec-/);
});

test('o guia mostra as quatro categorias de tênis e o glossário encontra os educativos em português', () => {
  const {run} = setup();
  const guia = run('EsportesGuia.guia("corrida","equipamentos")');
  assert.equal(guia.querySelector('.ec-materia h3').textContent,'Tênis e equipamentos');
  assert.deepEqual([...guia.querySelectorAll('.ec-pratica h4')].slice(0,4).map(x=>x.textContent), [
    'Tênis de rodagem diária','Tênis para treinos de velocidade','Tênis de prova de rua','Tênis de trilha'
  ]);
  guia.querySelector('[data-assunto="glossario"]').click();
  const campo = guia.querySelector('input');
  campo.value = 'aceleracoes progressivas curtas';
  campo.dispatchEvent(new campo.ownerDocument.defaultView.Event('input'));
  const termo = guia.querySelector('[data-movimento="corrida-aquec-corrida-progressiva"]');
  assert.equal(termo.querySelector('dt [lang=en]').textContent,'Strides');
  assert.ok(termo.querySelector('dd img').alt);
});

test('a Central de Esportes abre fichas ilustradas sem o Atlas, inclusive na busca, enquanto Saúde conserva sua própria biblioteca', () => {
  const {run,ctx,document} = setup();
  ctx.queueMicrotask = queueMicrotask;
  run(readFileSync(new URL('saude-esportes.js', publico), 'utf8'));
  const manual = run('esportesManual("musculacao")');
  assert.ok(manual.querySelector('.esp-item img'));
  assert.equal(manual.querySelector('[href^="atlas/"], .esp-movimento, .esp-atlas'), null);
  const busca = manual.querySelector('input[type="search"]');
  busca.value = 'supino';
  busca.dispatchEvent(new document.defaultView.Event('input'));
  assert.equal(manual.querySelector('[href^="atlas/"]'), null);
  const saude = run('saudeEsportes({modalidade:"musculacao",secao:"training",busca:"supino"})');
  assert.ok(saude.querySelector('a[href^="atlas/"]'));
});
