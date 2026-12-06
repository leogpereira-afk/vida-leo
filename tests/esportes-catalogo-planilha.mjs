import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function carregar() {
  const app = setup();
  app.ctx.queueMicrotask = queueMicrotask;
  app.ctx.cancelAnimationFrame = clearTimeout;
  app.run('stravaCache = {atividades: [], em: Date.now()}; irTela("esportes")');
  return app;
}

for (const [id, nome] of Object.entries({corrida:'Corrida',mtb:'Mountain Bike',hyrox:'HYROX',musculacao:'Musculação'})) {
  test(nome + ' abre por nome, exibe a execução, monta a planilha e fornece o mesmo exercício ao PDF', async () => {
    const {ctx, run, document} = carregar();
    const chamadas = [];
    ctx.EsportesExportar = {pdf: async dados => chamadas.push(dados)};
    document.querySelector('.ec-cartao[data-esporte="' + id + '"]').click();
    const catalogo = document.querySelector('.ec-catalogo');
    const ficha = catalogo.querySelector('.ec-cat-item');
    const exercicio = run('EsportesExercicios.listar(' + JSON.stringify(id) + ')[0]');
    assert.equal(ficha.querySelector('summary h3').textContent, exercicio.nome);
    assert.deepEqual([...ficha.querySelectorAll('ol li')].map(x=>x.textContent), [...exercicio.passos]);
    assert.ok(exercicio.passos.length >= 2);
    ficha.querySelector('.ec-cat-corpo button').click();
    await Promise.resolve();
    assert.equal(chamadas[0].modalidade, nome);
    assert.equal(chamadas[0].linhas[0].nome, exercicio.nome);
    assert.deepEqual([...chamadas[0].linhas[0].passos], [...exercicio.passos]);
    catalogo.querySelector('.ec-cat-cab button').click();
    assert.equal(chamadas[1].linhas.length, catalogo.querySelectorAll('.ec-cat-item').length);

    ficha.querySelector(':scope > button').click();
    assert.match(catalogo.querySelector('.ec-cat-aviso').textContent, /adicionado/);
    const buscar = catalogo.querySelector('input[type=search]');
    buscar.value = 'nenhum-exercicio-com-este-nome';
    buscar.dispatchEvent(new document.defaultView.Event('input'));
    assert.equal(catalogo.querySelectorAll('.ec-cat-item').length, 0);
    buscar.value = exercicio.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    buscar.dispatchEvent(new document.defaultView.Event('input'));
    assert.ok(catalogo.querySelector('.ec-cat-item > button').disabled);

    catalogo.querySelector('.ec-cat-cab button:last-child').click();
    assert.ok(document.querySelector('[data-aba="planilha"][aria-pressed="true"]'));
    assert.ok(document.querySelector('.esp-conteudo').textContent.includes(exercicio.nome));
    assert.equal(run('E.esportes.planilhas.' + id + '.length'), 1);
    assert.equal(run('E.esportes.atividadesManuais.length'), 0);
    const estados = run('Object.keys(E.esportes.planilhas)');
    assert.deepEqual([...estados], [id]);
  });
}

test('restauração aceita os backups anteriores e verifica as linhas de treino antes de aplicar', () => {
  const {run} = carregar();
  assert.doesNotThrow(() => run('validarBackup({viagens:[],esportes:{atividadesManuais:[]}})'));
  run('EsportesPlanilha.adicionar("corrida",EsportesExercicios.listar("corrida")[0].id)');
  assert.doesNotThrow(() => run('validarBackup({viagens:[],esportes:structuredClone(E.esportes)})'));
  assert.throws(() => run('validarBackup({viagens:[],esportes:{planilhas:[]}})'));
  assert.throws(() => run('validarBackup({viagens:[],esportes:{planilhas:{corrida:[null]}}})'));
  assert.throws(() => run('validarBackup({viagens:[],esportes:{planilhas:{corrida:[...E.esportes.planilhas.corrida,...E.esportes.planilhas.corrida]}}})'));
});
