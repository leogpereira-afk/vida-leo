import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { setup } from './helpers/dom.mjs';

const publico = new URL('../publico/', import.meta.url);
const modalidades = [
  { id: 'corrida', nome: 'Corrida', marco: /maratona/i, termo: 'Fartlek' },
  { id: 'mtb', nome: 'Mountain Bike', marco: /Repack/i, termo: 'Singletrack' },
  { id: 'hyrox', nome: 'HYROX', marco: /Hamburgo/i, termo: 'Roxzone' },
  { id: 'musculacao', nome: 'Musculação', marco: /barra/i, termo: 'Isometria' }
];

function abrirCentral() {
  const app = setup();
  app.ctx.queueMicrotask = queueMicrotask;
  app.ctx.cancelAnimationFrame = clearTimeout;
  // O helper da Central carrega a tela de Esportes. As fichas reutilizam estes scripts de Saúde.
  for (const script of app.document.querySelectorAll('script[src^="./saude-esportes"]')) {
    const url = new URL(script.getAttribute('src'), publico);
    url.search = '';
    app.run(readFileSync(url, 'utf8'));
  }
  app.run('stravaCache = {atividades: [], em: Date.now()}; irTela("esportes")');
  return app.document;
}

function abrirAssunto(guia, assunto) {
  const botao = guia.querySelector('[data-assunto="' + assunto + '"]');
  botao.click();
  assert.equal(botao.getAttribute('aria-pressed'), 'true');
  assert.equal(guia.querySelectorAll('[data-assunto][aria-pressed="true"]').length, 1);
  const materia = guia.querySelector('.ec-materia');
  assert.equal(materia.querySelector('h3').textContent, botao.textContent);
  return materia;
}

function conferirFoto(figura) {
  assert.ok(figura, 'deve exibir fotografia');
  const img = figura.querySelector('button img');
  assert.ok(img.alt.trim());
  assert.ok(figura.querySelector('figcaption').textContent.trim());
  assert.match(figura.querySelector('button').getAttribute('aria-label'), /ampliar/i);
  assert.ok(img.width >= 1200 && img.height >= 600, 'a fotografia deve identificar as dimensões em alta resolução');
  const caminho = img.getAttribute('src');
  assert.match(caminho, /^\.\/assets\/esportes\//);
  assert.ok(statSync(new URL(caminho, publico)).isFile(), 'o arquivo da imagem precisa existir no site');
}

function buscar(painel, valor) {
  const campo = painel.querySelector('input[type="search"]');
  campo.value = valor;
  campo.dispatchEvent(new campo.ownerDocument.defaultView.Event('input', {bubbles:true}));
  return [...painel.querySelectorAll('dt')].map(item => item.textContent);
}

for (const modalidade of modalidades) {
  test('o cartão de ' + modalidade.nome + ' abre as seis seções, imagens e fontes da sua modalidade', () => {
    const document = abrirCentral();
    const cartao = document.querySelector('.ec-cartao[data-esporte="' + modalidade.id + '"]');
    assert.equal(cartao.getAttribute('href'), '#esportes-' + modalidade.id);
    assert.ok(cartao.querySelector('svg') && cartao.querySelector('img'));
    cartao.click();
    document.querySelector('#main [data-aba="manual"]').click();
    const guia = document.querySelector('#main [aria-label="Guia técnico de ' + modalidade.nome + '"]');
    assert.ok(guia);
    assert.equal(guia.querySelector('[data-assunto][aria-pressed="true"]').dataset.assunto, 'fundamentos');
    const fundamentos = guia.querySelector('.ec-materia');
    assert.ok(fundamentos.querySelector('article h4') && fundamentos.querySelector('.ec-aplicar p').textContent.trim());
    conferirFoto(fundamentos.querySelector('figure'));

    const historia = abrirAssunto(guia, 'origem');
    assert.match(historia.querySelector('ol').textContent, modalidade.marco);
    assert.equal(historia.querySelector('figure'), null);
    const equipamentos = abrirAssunto(guia, 'equipamentos');
    for (const cartao of equipamentos.querySelectorAll('article')) {
      assert.ok(cartao.querySelector('small').textContent.trim(), 'tipo do aparelho');
      assert.ok(cartao.querySelector('h4').textContent.trim(), 'nome do aparelho');
      assert.ok(cartao.querySelector('p').textContent.trim(), 'como usar');
      assert.ok(cartao.querySelector('.ec-aplicar p').textContent.trim(), 'como ajustar');
    }
    assert.ok(equipamentos.querySelector('article'));
    conferirFoto(equipamentos.querySelector('figure'));

    const glossario = abrirAssunto(guia, 'glossario');
    assert.deepEqual(buscar(glossario, modalidade.termo), [modalidade.termo]);
    assert.equal(glossario.querySelector('[role="status"]').textContent, '1 termo');
    assert.ok(glossario.querySelector('dd').textContent.trim());
    const dicas = abrirAssunto(guia, 'dicas');
    assert.ok(dicas.querySelector('article h4') && dicas.querySelector('.ec-aplicar p').textContent.trim());
    const galeria = dicas.querySelectorAll('figure');
    assert.ok(galeria.length);
    for (const figura of galeria) conferirFoto(figura);

    const fichas = abrirAssunto(guia, 'fichas');
    assert.match(fichas.querySelector('.esp-titulo-modalidade').textContent, new RegExp(modalidade.nome, 'i'));
    assert.ok(fichas.querySelector('[data-esp-item] ol') && fichas.querySelector('.esp-guia-figura img'));
    assert.match(fichas.querySelector('details.esp-nota-compartilhada summary').textContent, /minhas|meus manuais/i);
    const fontes = guia.querySelector('details.ec-fontes');
    assert.match(fontes.querySelector('summary').textContent, /fontes/i);
    const links = fontes.querySelectorAll('li a');
    assert.ok(links.length >= 2);
    for (const link of links) {
      assert.ok(link.textContent.trim());
      assert.equal(new URL(link.getAttribute('href')).protocol, 'https:');
    }
    abrirAssunto(guia, 'fundamentos');
    assert.equal(guia.querySelector('.esp-biblioteca'), null, 'ao trocar de assunto a ficha sai da tela');
  });
}

test('glossário geral filtra por palavra, significado ou modalidade, recupera a lista e pode ser recolhido', () => {
  const document = abrirCentral();
  const botao = [...document.querySelectorAll('.ec-hero button')].find(item => item.textContent === 'Glossário geral');
  const painel = document.querySelector('[aria-label="Glossário dos esportes"]');
  assert.equal(painel.hidden, true);
  botao.click();
  assert.equal(botao.getAttribute('aria-expanded'), 'true');
  const todas = buscar(painel, '');
  const modalidadesVisiveis = () => new Set([...painel.querySelectorAll('dt small')].map(item => item.textContent));
  assert.deepEqual(modalidadesVisiveis(), new Set(modalidades.map(item => item.nome)));
  assert.ok(buscar(painel, 'CADENCIA').some(termo => termo.startsWith('Cadência')));
  assert.ok(buscar(painel, 'ergometro').some(termo => termo.startsWith('Ritmo por 500 m')));
  buscar(painel, 'musculacao');
  assert.deepEqual(modalidadesVisiveis(), new Set(['Musculação']));
  assert.deepEqual(buscar(painel, 'termo-inexistente-12345'), ['Nenhum termo encontrado']);
  assert.equal(painel.querySelector('[role="status"]').textContent, '0 termos');
  assert.deepEqual(buscar(painel, ''), todas);
  botao.click();
  assert.equal(painel.hidden, true);
  assert.equal(botao.getAttribute('aria-expanded'), 'false');
});
