import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function buscar(painel, palavra) {
  const campo = painel.querySelector('input[type=search]');
  campo.value = palavra;
  campo.dispatchEvent(new campo.ownerDocument.defaultView.Event('input'));
}

function movimento(painel, id) {
  return painel.querySelector('[data-movimento="' + id + '"]');
}

test('os dois glossários mostram estações, aquecimentos e apoio com nome em inglês, tradução e foto', () => {
  const {run} = setup();
  const lista = run('EsportesExercicios.todos("hyrox")');
  const estacoes = run('EsportesExercicios.listar("hyrox")');
  const aquecimentos = run('EsportesExercicios.aquecimentos("hyrox")');
  const apoio = run('EsportesExercicios.apoio("hyrox")');
  assert.equal(estacoes.length, 8);
  assert.equal(aquecimentos.length, 9);
  assert.ok(apoio.length > 0);
  const grupos = new Map([[estacoes,'Estação'],[aquecimentos,'Aquecimento'],[apoio,'Exercício de apoio']]
    .flatMap(([itens, grupo]) => Array.from(itens, item => [item.id, grupo])));
  for (const ids of [['hyrox'], ['corrida', 'mtb', 'hyrox', 'musculacao']]) {
    const painel = run('EsportesGuia.glossario(' + JSON.stringify(ids) + ')');
    assert.equal(painel.querySelectorAll('[data-movimento^="hyrox-"]').length, lista.length);
    for (const ex of lista) {
      const linha = movimento(painel, ex.id);
      assert.equal(linha.querySelector('dt span[lang=en]').textContent, ex.nome);
      assert.equal(linha.querySelector('dt .ec-verbete-traducao').textContent, ex.nomePt);
      assert.equal(linha.querySelector('dd .ec-verbete-tipo').textContent, grupos.get(ex.id));
      assert.equal(linha.querySelector('dd p').textContent, ex.definicao || ex.objetivo);
      if (grupos.get(ex.id) === 'Exercício de apoio') {
        const fonte = linha.querySelector('.ec-verbete-fonte');
        assert.equal(fonte.textContent, ex.fonte.nome);
        assert.equal(fonte.getAttribute('href'), ex.fonte.url);
        assert.equal(new URL(ex.fonte.url).protocol, 'https:');
      }
      const foto = linha.querySelector('figure button img');
      assert.equal(foto.getAttribute('src'), ex.imagem);
      assert.ok(foto.alt.trim());
    }
    buscar(painel, 'AQUECIMENTOS');
    assert.deepEqual([...painel.querySelectorAll('[data-movimento^="hyrox-"]')].map(el => el.dataset.movimento).sort(),
      Array.from(aquecimentos, x => x.id).sort());
    buscar(painel, 'estações');
    for (const ex of estacoes) assert.ok(movimento(painel, ex.id));
    buscar(painel, 'exercícios de apoio');
    assert.deepEqual([...painel.querySelectorAll('[data-movimento]')].map(el => el.dataset.movimento).sort(),
      Array.from(apoio, x => x.id).sort());
    for (const ex of lista) {
      for (const alias of [ex.nome, ex.nomePt, ...(ex.aliases || [])]) {
        buscar(painel, alias.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase());
        assert.ok(movimento(painel, ex.id), alias);
      }
    }
    buscar(painel, 'Burpee Broad Jump');
    assert.equal(painel.querySelector('[data-movimento]').dataset.movimento, 'hyrox-burpee-salto-horizontal');
    buscar(painel, 'Roxzone');
    assert.ok([...painel.querySelectorAll('dt')].some(el => el.textContent.startsWith('Roxzone')));
  }
});

test('as fotos das estações, aquecimentos e exercícios de apoio existem no acervo local', () => {
  const {run} = setup();
  const exercicios = run('EsportesExercicios.todos("hyrox")');
  assert.equal(new Set(exercicios.map(ex => ex.imagem)).size, exercicios.length);
  const ausentes = Array.from(exercicios).filter(ex => !ex.imagem || !existsSync(
    new URL('../publico/' + ex.imagem, import.meta.url)
  )).map(ex => ex.nome);
  assert.deepEqual(ausentes, []);
});

test('o guia abre direto no glossário, e o zoom usa a mesma foto e devolve o foco ao fechar', () => {
  const {run, document} = setup();
  const guia = run('EsportesGuia.guia("hyrox", "glossario")');
  document.body.append(guia);
  assert.equal(guia.querySelector('[data-assunto="glossario"]').getAttribute('aria-pressed'), 'true');
  const linha = movimento(guia, 'hyrox-remo-ergometro');
  const ampliar = linha.querySelector('button');
  let recebeuFoco = false;
  ampliar.focus = () => { recebeuFoco = true; };
  // O DOM de teste não fornece o ciclo nativo de abertura e fechamento de <dialog>.
  const criar = document.createElement.bind(document);
  document.createElement = (...args) => {
    const no = criar(...args);
    if (args[0] === 'dialog') {
      no.showModal = () => no.setAttribute('open','');
      no.close = () => no.dispatchEvent(new document.defaultView.Event('close'));
    }
    return no;
  };
  ampliar.click();
  const dialogo = document.querySelector('dialog[open]');
  assert.equal(dialogo.querySelector('img').getAttribute('src'), ampliar.querySelector('img').getAttribute('src'));
  assert.equal(dialogo.querySelector('img').alt, ampliar.querySelector('img').alt);
  dialogo.querySelector('button').click();
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(recebeuFoco, true);
  assert.equal(run('EsportesGuia.guia("corrida").querySelector("[data-assunto=fundamentos]").getAttribute("aria-pressed")'), 'true');
});
