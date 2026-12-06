import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function iniciar(campos = {}) {
  const app = setup();
  for (const nome of ['saude-modelo', 'saude-medicamentos', 'saude-painel']) {
    app.run(readFileSync(new URL('../publico/' + nome + '.js', import.meta.url), 'utf8'));
  }
  app.ctx.itemPrazo = {
    id: 'item', tipo: 'Suplemento', oque: 'Item de teste', status: 'Em andamento',
    origemTratamentoId: 'plano', ...campos
  };
  app.run(`
    atual = 'saude';
    tela = () => saudePainel(document.getElementById('main'));
    E.tratamentos = [{id:'plano', tipo:'Plano de tratamento', oque:'Plano de teste'}, itemPrazo];
    E.consultas = []; E.gastos = []; E.peso = [];
    SaudeUI.area = 'medicamentos';
    tela();
  `);
  return app;
}

function clicar(regiao, texto) {
  const botao = [...regiao.querySelectorAll('button')].find(b => b.textContent.includes(texto));
  assert.ok(botao, 'Botão disponível: ' + texto);
  botao.click();
}

function abrirEditor(document) {
  document.querySelector('button[data-medicamento-id="item"]').click();
  clicar(document.querySelector('.sui-meds-detalhe'), 'Editar cadastro');
  return document.querySelector('.modal .trat-form');
}

function informar(form, nome, valor) {
  const campo = form.querySelector('[name="' + nome + '"]');
  assert.ok(campo, 'Campo disponível: ' + nome);
  if (campo.tagName === 'SELECT') {
    const opcao = [...campo.options].find(o => o.value === valor);
    assert.ok(opcao, 'Opção disponível: ' + valor);
    opcao.selected = true;
  } else {
    campo.value = valor;
  }
  const Event = campo.ownerDocument.defaultView.Event;
  campo.dispatchEvent(new Event('input', {bubbles: true}));
  campo.dispatchEvent(new Event('change', {bubbles: true}));
}

function submeter(form) {
  form.onsubmit({preventDefault() {}});
  if (!form.isConnected) return '';
  const erro = form.querySelector('[role=alert]').textContent;
  assert.ok(erro, 'O formulário deve fechar ao salvar ou mostrar o motivo da recusa');
  return erro;
}

test('a leitura do prazo distingue contínuo, desconhecido e data final dos cadastros antigos', () => {
  const app = setup();
  for (const [registro, modo, dias, fim] of [
    [{status:'Contínuo'}, 'continuo', null, ''],
    [{status:'Em andamento', usoDiario:true, intervaloConsumoDias:7}, 'indefinido', null, ''],
    [{status:'Encerrado'}, 'indefinido', null, ''],
    [{fim:'2024-02-29'}, 'data', null, '2024-02-29'],
    [{inicio:'2024-02-28', fim:'2024-03-01'}, 'data', 3, '2024-03-01']
  ]) {
    app.ctx.registro = Object.freeze({...registro});
    const prazo = app.run('SaudeTratamentos.prazo(registro)');
    assert.equal(prazo.modo, modo);
    assert.equal(prazo.dias, dias);
    assert.equal(prazo.fim, fim);
  }
  app.ctx.registro = Object.freeze({status:'Contínuo', fim:'2024-03-01'});
  assert.equal(app.run('SaudeTratamentos.prazo(registro).modo'), 'conflito');
});

test('duração conta dias de calendário incluindo o início, e pode ser informada antes da data inicial', () => {
  const app = setup();
  for (const [inicio, dias, fim] of [
    ['2024-02-28', 1, '2024-02-28'],
    ['2024-02-28', 3, '2024-03-01'],
    ['2026-12-31', 2, '2027-01-01'],
    ['', 14, '']
  ]) {
    app.ctx.registro = {prazoModo:'dias', prazoDias:dias, inicio, status:'Em andamento'};
    const prazo = app.run('SaudeTratamentos.prazo(registro)');
    assert.equal(prazo.modo, 'dias');
    assert.equal(prazo.inicio, inicio);
    assert.equal(prazo.fim, fim);
    assert.equal(prazo.dias, dias);
    assert.equal(app.ctx.registro.status, 'Em andamento');
  }
});

test('editar a duração nas duas abas atualiza a mesma ficha e conserva compras, usos e situação', () => {
  const {document, run} = iniciar({
    compras:[{id:'compra', data:'2024-02-21', valor:20}], usos:[{id:'uso', data:'2024-02-28', quantidade:1}]
  });
  const movimentos = run('JSON.stringify([itemPrazo.compras, itemPrazo.usos])');
  const form = abrirEditor(document);
  informar(form, 'prazoModo', 'dias');
  informar(form, 'inicio', '2024-02-28');
  informar(form, 'prazoDias', '3');
  assert.equal(submeter(form), '');
  let ficha = document.querySelector('.sui-meds-detalhe');
  assert.match(ficha.textContent, /3 dias/);
  assert.match(ficha.textContent, /01\/03\/2024/);
  assert.equal(run('itemPrazo.status'), 'Em andamento');
  clicar(ficha, 'Voltar à lista');
  const linha = document.querySelector('button[data-medicamento-id="item"]');
  assert.match(linha.textContent, /3 dias/);
  linha.click();
  clicar(document.querySelector('.sui-meds-detalhe'), 'Abrir em Tratamentos');
  assert.equal(document.querySelector('#main').dataset.saudeArea, 'tratamentos');
  clicar(document.querySelector('.trat-detalhe'), 'Editar');
  const segundo = document.querySelector('.modal .trat-form');
  assert.equal(segundo.querySelector('[name=prazoModo]').value, 'dias');
  assert.equal(segundo.querySelector('[name=prazoDias]').value, '3');
  informar(segundo, 'prazoModo', 'continuo');
  assert.equal(submeter(segundo), '');
  clicar(document.querySelector('.trat-detalhe'), 'Ver em Medicamentos');
  ficha = document.querySelector('.sui-meds-detalhe');
  assert.match(ficha.textContent, /uso contínuo/i);
  assert.doesNotMatch(ficha.textContent, /01\/03\/2024/);
  assert.equal(run('SaudeTratamentos.prazo(itemPrazo).fim'), '');
  assert.equal(run('E.tratamentos.filter(t => t.id === "item").length'), 1);
  assert.equal(run('E.tratamentos[1] === itemPrazo'), true);
  assert.equal(run('JSON.stringify([itemPrazo.compras, itemPrazo.usos])'), movimentos);
  assert.equal(run('itemPrazo.status'), 'Em andamento');
});

test('prazo inválido pode ser corrigido no mesmo formulário, sem modificar o cadastro antes de salvar', () => {
  const {document, run} = iniciar();
  const antes = run('JSON.stringify(itemPrazo)');
  const form = abrirEditor(document);
  informar(form, 'prazoModo', 'dias');
  for (const valor of ['0', '2.5']) {
    informar(form, 'prazoDias', valor);
    assert.ok(submeter(form), 'O formulário deve recusar ' + valor + ' dias');
    assert.equal(run('JSON.stringify(itemPrazo)'), antes);
  }
  informar(form, 'prazoModo', 'data');
  informar(form, 'inicio', '2026-12-07');
  informar(form, 'fim', '2026-12-06');
  assert.ok(submeter(form), 'O fim não pode ser anterior ao início');
  assert.equal(run('JSON.stringify(itemPrazo)'), antes);
  informar(form, 'fim', '2026-12-07');
  assert.equal(submeter(form), '');
  assert.equal(run('SaudeTratamentos.prazo(itemPrazo).dias'), 1);
});

test('duração sem início conserva os dias e passa a calcular o término quando o início é conhecido', () => {
  const {document, run} = iniciar({tipo:'Medicamento', status:'A confirmar'});
  clicar(document.querySelector('[aria-label="Resumo do catálogo"]'), 'A confirmar');
  const form = abrirEditor(document);
  informar(form, 'prazoModo', 'dias');
  informar(form, 'prazoDias', '10');
  assert.equal(submeter(form), '');
  assert.equal(run('SaudeTratamentos.prazo(itemPrazo).fim'), '');
  const ficha = document.querySelector('.sui-meds-detalhe');
  assert.match(ficha.textContent, /10 dias/);
  clicar(ficha, 'Editar cadastro');
  const segundo = document.querySelector('.modal .trat-form');
  assert.equal(segundo.querySelector('[name=inicio]').value, '');
  informar(segundo, 'inicio', '2026-12-06');
  assert.equal(submeter(segundo), '');
  assert.equal(run('SaudeTratamentos.prazo(itemPrazo).fim'), '2026-12-15');
  assert.equal(run('itemPrazo.status'), 'A confirmar');
});

test('editar outro campo preserva um legado com uso contínuo e término divergentes', () => {
  const {document, run} = iniciar({status:'Contínuo', inicio:'2024-02-01', fim:'2024-03-01'});
  const form = abrirEditor(document);
  informar(form, 'oque', 'Nome corrigido');
  assert.equal(submeter(form), '');
  assert.equal(run('itemPrazo.oque'), 'Nome corrigido');
  assert.equal(run('itemPrazo.status'), 'Contínuo');
  assert.equal(run('itemPrazo.inicio'), '2024-02-01');
  assert.equal(run('itemPrazo.fim'), '2024-03-01');
  assert.equal(run('SaudeTratamentos.prazo(itemPrazo).modo'), 'conflito');
});

test('pausar um medicamento contínuo preserva a duração e registra somente a mudança de situação', () => {
  const {document, run} = iniciar({tipo:'Medicamento', status:'Contínuo'});
  const form = abrirEditor(document);
  assert.equal(form.querySelector('[name=prazoModo]').value, 'continuo');
  informar(form, 'status', 'Pausado');
  assert.equal(submeter(form), '');
  assert.equal(run('itemPrazo.status'), 'Pausado');
  assert.equal(run('SaudeTratamentos.prazo(itemPrazo).modo'), 'continuo');
  assert.equal(run('itemPrazo.historicoSituacao.length'), 1);
  assert.equal(run('itemPrazo.historicoSituacao[0].para'), 'Pausado');
});

test('remarcar início em Dias e horários respeita o prazo em dias e a última dose prevista', () => {
  const app = iniciar({inicio:'2024-02-01', prazoModo:'dias', prazoDias:3, fim:'2024-02-03'});
  app.ctx.programacao = {
    programacaoTipo:'diario', horariosUso:['10:00'], consumoPorCiclo:1, unidade:'un',
    inicio:'2024-02-28', fim:'2024-02-03'
  };
  app.run('configurarProgramacaoTratamento(itemPrazo, programacao)');
  assert.equal(app.run('itemPrazo.fim'), '2024-03-01');
  assert.equal(app.run('SaudeTratamentos.prazo(itemPrazo).modo'), 'dias');
  assert.equal(app.run('SaudePainelModelo.ocorrencias(itemPrazo, "2024-03-01").length'), 1);
  assert.equal(app.run('SaudePainelModelo.ocorrencias(itemPrazo, "2024-03-02").length'), 0);
  assert.equal(app.run('itemPrazo.status'), 'Em andamento');
});
