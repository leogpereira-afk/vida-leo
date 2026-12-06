import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function abrir(modalidade='hyrox') {
  const app = setup();
  app.ctx.cancelAnimationFrame = clearTimeout;
  app.run('irTela("esportes-' + modalidade + '")');
  return app;
}

test('a aba de aquecimentos é exclusiva do HYROX e mantém as oito estações no catálogo da prova', () => {
  for (const id of ['corrida','mtb','musculacao']) {
    const app = abrir(id);
    assert.equal(app.document.querySelector('[data-aba="aquecimentos"]'), null);
  }
  const {document, run} = abrir();
  const quantidade = () => document.querySelectorAll('.ec-cat-item').length;
  assert.equal(quantidade(), 8);
  const aba = document.querySelector('[data-aba="aquecimentos"]');
  aba.click();
  assert.equal(aba.getAttribute('aria-pressed'),'true');
  const totalApoio = run('EsportesExercicios.apoio("hyrox").length');
  assert.ok(totalApoio > 0);
  assert.equal(quantidade(),9+totalApoio);
  assert.equal(run('EsportesExercicios.todos("hyrox").length'),17+totalApoio);
  assert.equal(run('new Set(EsportesExercicios.todos("hyrox").map(ex => ex.id)).size'),17+totalApoio);
  const exercicios = document.querySelectorAll('.ec-cat-item h3');
  assert.equal(exercicios[0].textContent,'Light Jog');
  assert.equal(exercicios[8].textContent,'Butt Kicks');
  assert.ok(document.querySelector('.ec-cat-fonte a').href.includes('hyrox.com/'));
  document.querySelector('[data-aba="exercicios"]').click();
  assert.equal(quantidade(),8);
});

test('uma ficha de aquecimento abre sua imagem e entra com instruções na planilha e no PDF', async () => {
  const {document, ctx, run} = abrir();
  const arquivos = [];
  ctx.EsportesExportar = {pdf: async dados=>arquivos.push(dados)};
  document.querySelector('[data-aba="aquecimentos"]').click();
  const botoes = () => [...document.querySelectorAll('.ec-catalogo button')];
  botoes().find(b=>b.textContent==='Baixar guia completo em PDF').click();
  await Promise.resolve();
  const totalApoio = run('EsportesExercicios.apoio("hyrox").length');
  assert.equal(arquivos[0].linhas.length,9+totalApoio);
  assert.ok(arquivos[0].linhas.every(ex=>ex.passos.length && ex.imagem));
  const busca = document.querySelector('.ec-catalogo input[type=search]');
  busca.value = 'air squat';
  busca.dispatchEvent(new document.defaultView.Event('input'));
  const cartao = document.querySelector('.ec-cat-item');
  assert.equal(cartao.querySelector('h3').textContent,'Squats');
  const detalhes = cartao.querySelector('details');
  detalhes.open = true;
  detalhes.dispatchEvent(new document.defaultView.Event('toggle'));
  assert.match(detalhes.querySelector('figure img').getAttribute('src'), /agachamento-sem-carga/);
  cartao.querySelector(':scope > button').click();
  botoes().find(b=>b.textContent==='Abrir planilha').click();
  assert.match(document.querySelector('.eplan').textContent,/Squats/);
  assert.match(document.querySelector('.eplan').textContent,/Agachamento sem carga/);
  assert.equal(run('E.esportes.atividadesManuais.length'),0);
  const botaoPdf = [...document.querySelectorAll('.eplan button')].find(b=>b.textContent.includes('PDF'));
  botaoPdf.click();
  await Promise.resolve();
  assert.equal(arquivos[1].linhas[0].nome,'Squats');
  assert.ok(arquivos[1].linhas[0].imagem.endsWith('agachamento-sem-carga.webp'));
  document.querySelector('[data-aba="aquecimentos"]').click();
  botoes().find(b=>b.textContent==='Glossário do HYROX').click();
  assert.ok(document.querySelector('[data-assunto="glossario"][aria-pressed="true"]'));
  assert.equal(document.querySelectorAll('.ec-glossario [data-movimento]').length,17+totalApoio);
});


test('os exercícios de preparo ficam na aba Aquecimentos, agrupados, pesquisáveis e ligados às oito estações', () => {
  const {document,run} = abrir();
  document.querySelector('[data-aba="aquecimentos"]').click();
  const grupos = [...document.querySelectorAll('.ec-cat-grupo')];
  assert.deepEqual(grupos.map(g=>g.getAttribute('aria-label')), ['Aquecimento geral','Preparo para as estações']);
  const apoio = run('EsportesExercicios.apoio("hyrox")');
  const estacoes = new Set();
  for (const item of apoio) {
    const cartao = [...grupos[1].querySelectorAll('.ec-cat-item')].find(el=>el.querySelector('h3').textContent===item.nome);
    assert.equal(cartao.querySelector('.ec-cat-nomes small').textContent,item.nomePt);
    assert.equal(cartao.querySelector('.ec-cat-fonte a').href,item.fonte.url);
    assert.ok(item.fonte.url.startsWith('https://'));
    assert.ok(item.estacoes.every(id=>id.startsWith('hyrox-')));
    item.estacoes.forEach(id=>estacoes.add(id));
  }
  const ids = run('EsportesExercicios.listar("hyrox").map(ex=>ex.id)');
  assert.deepEqual([...estacoes].sort(),[...ids].sort());
  const campo=document.querySelector('.ec-catalogo input');
  campo.value=apoio[0].nomePt;
  campo.dispatchEvent(new document.defaultView.Event('input'));
  assert.equal(document.querySelector('.ec-cat-grupo h3').textContent,'Preparo para as estações');
  document.querySelector('.ec-cat-item>button').click();
  assert.equal(run('E.esportes.planilhas.hyrox[0].exercicioId'),apoio[0].id);
});

test('uma linha antiga com nome em português exibe o nome oficial atual sem perder dia nem o registro', () => {
  const {document,run} = abrir();
  run('EsportesPlanilha.adicionar("hyrox","hyrox-skierg"); E.esportes.planilhas.hyrox[0].nome="Puxada no SkiErg"; E.esportes.planilhas.hyrox[0].dia="Treino A"');
  document.querySelector('[data-aba="planilha"]').click();
  assert.equal(document.querySelector('.eplan tbody td').firstChild.textContent,'SkiErg');
  assert.match(document.querySelector('.eplan tbody').textContent,/Treino A/);
  assert.equal(run('E.esportes.planilhas.hyrox.length'),1);
});

test('o link direto para aquecimentos abre os dois grupos de preparo', () => {
  const {ctx,run,document} = setup();
  ctx.location.search = '?hyrox=aquecimentos';
  run('irTela("esportes-hyrox")');
  assert.equal(document.querySelector('[data-aba="aquecimentos"]').getAttribute('aria-pressed'),'true');
  assert.equal(document.querySelectorAll('.ec-cat-grupo').length,2);
});
