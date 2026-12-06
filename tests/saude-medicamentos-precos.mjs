import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function iniciar(compras, outros = {}) {
  const app = setup();
  app.ctx.item = {
    id:'remedio', oque:'Medicamento de exemplo', tipo:'Medicamento', status:'Em andamento',
    unidade:'cápsula', compras, ...outros
  };
  app.run('E.tratamentos = [item]; E.gastos = []');
  return app;
}

function compra(local, valor, quantidade, data = '2024-05-01') {
  return {local, valor, quantidade, data};
}

function precos(app, base = 'unidade') {
  return Array.from(app.run(`SaudeTratamentos.precosPorLocal(item, '${base}')`));
}

test('embalagens diferentes têm menores preços diferentes por unidade e por compra', () => {
  const app = iniciar([
    compra('Farmácia Centro', 24, 10),
    compra('Farmácia Bairro', 36, 30)
  ], {pedidoCompra:compra('Pedido pendente', 1, 30)});
  app.run("E.tratamentos.push({...item, id:'outro', compras:[{local:'Outra loja', valor:1, quantidade:100}]})");
  const antes = app.run('JSON.stringify(E.tratamentos)');
  const unitarios = precos(app);
  assert.deepEqual(unitarios.map(p => [p.local,p.unitario,p.menor]), [
    ['Farmácia Bairro',1.2,true], ['Farmácia Centro',2.4,false]
  ]);
  assert.deepEqual(precos(app, 'total').map(p => [p.local,p.valor,p.menor]), [
    ['Farmácia Centro',24,true], ['Farmácia Bairro',36,false]
  ]);
  assert.equal(app.run('SaudeTratamentos.precosPorLocal(item)[0].local'), 'Farmácia Bairro');
  assert.equal(app.run('JSON.stringify(E.tratamentos)'), antes);
});

test('uma loja aparece uma vez, com a compra mais recente entre seus menores preços', () => {
  const app = iniciar([
    compra('  Farmácia   Sol ', 12, 40, '2024-03-20'),
    compra('farmacia sol', 6, 20, '2024-04-10'),
    compra('Farmácia Sol', 15, 30, '2024-04-12'),
    compra('Farmácia Lua', 18, 60, '2024-04-11'),
    compra('Estrela', 30.04, 100)
  ]);
  const linhas = precos(app);
  assert.equal(linhas.length, 3);
  const destaques = linhas.filter(p => p.menor);
  assert.equal(destaques.length, 2);
  assert.ok(destaques.every(p => p.unitario === 0.3));
  const escolhida = destaques.find(p => p.quantidade === 20);
  assert.equal(escolhida.data, '2024-04-10');
  assert.equal(escolhida.valor, 6);
  assert.equal(linhas.find(p => p.local === 'Estrela').menor, false);
});

test('a comparação usa o valor vinculado a Gastos e distingue valor zero de preço ausente', () => {
  const app = iniciar([
    {...compra('Loja A', 70, 10), id:'com-gasto'},
    compra('Loja B', 0, 10),
    compra('Loja C', null, 10),
    compra('Loja D', 2, null),
    compra('   ', 1, 20),
    compra('Valor em branco', '   ', 20),
    {...compra('Cadastro sem valor vinculado', 35, 7), id:'gasto-incompleto'},
    {...compra('Quantidade em caixas', 50, 2), unidade:'caixa'}
  ]);
  app.run(`E.gastos = [
    {id:'gasto', origemRef:'saude:compra:com-gasto', valor:30},
    {id:'incompleto', origemRef:'saude:compra:gasto-incompleto', valor:'   '}
  ]`);
  const unitarios = precos(app);
  assert.deepEqual(unitarios.map(p => [p.local,p.valor,p.unitario]), [
    ['Loja B',0,0], ['Loja A',30,3]
  ]);
  assert.equal(unitarios[0].menor, true);
  assert.equal(app.run('SaudeTratamentos.precoUnitario(item, item.compras[2])'), null);
  assert.equal(app.run('SaudeTratamentos.precoUnitario(item, item.compras[3])'), null);
  assert.deepEqual(precos(app,'total').map(p => p.local), ['Loja B','Loja D','Loja A','Quantidade em caixas']);
  app.run("item.unidade = ''");
  assert.equal(precos(app).length, 0);
  assert.equal(precos(app,'total').length, 4);
});

function botao(area, texto) {
  const botao = [...area.querySelectorAll('button')].find(b => b.textContent.trim() === texto);
  assert.ok(botao, 'Botão disponível: ' + texto);
  return botao;
}

test('valores antigos em reais entram na comparação sem mudar as compras nem o gasto vinculado', () => {
  const app = iniciar([
    compra('Local sem ID', '48,90', 30),
    {...compra('Local com vínculo', 1200, 10), id:'vinculada'},
    compra('Zero', 'R$ 0,00', 1),
    compra('Inválido', 'R$ 5 ou 6', 1),
    compra('Negativo', 'R$ -8,30', 1),
    compra('Vazio', '   ', 1)
  ]);
  app.run("E.gastos=[{origemRef:'saude:compra:vinculada',valor:'R$ 1.234,50'}]");
  const antes=app.run('JSON.stringify([item.compras,E.gastos])');
  assert.deepEqual(precos(app,'total').map(p => [p.local,p.valor]), [
    ['Zero',0], ['Local sem ID',48.9], ['Local com vínculo',1234.5]
  ]);
  assert.equal(app.run('SaudeTratamentos.precoUnitario(item,item.compras[1])'),123.45);
  assert.equal(app.run('JSON.stringify([item.compras,E.gastos])'),antes);
  assert.throws(()=>app.run("SaudeTratamentos.registrarCompra(item,{...item.compras[1],valor:1234},'vinculada')"),/gasto vinculado/i);
  app.run("SaudeTratamentos.registrarCompra(item,{...item.compras[1],valor:1234.5,local:'Local corrigido'},'vinculada')");
  assert.equal(app.run('item.compras.length'),6);
  assert.equal(app.run('item.compras[1].id'),'vinculada');
  assert.equal(app.run('E.gastos[0].valor'),'R$ 1.234,50');
});

test('na ficha, corrigir uma compra atualiza o menor preço e conserva o lançamento original', () => {
  const app = iniciar([{...compra('Loja Antiga', 14, 10, '2024-02-19'), id:'antiga'}]);
  for (const nome of ['saude-modelo','saude-medicamentos','saude-painel']) {
    app.run(readFileSync(new URL('../publico/' + nome + '.js', import.meta.url),'utf8'));
  }
  app.run(`
    atual='saude'; E.consultas=[]; E.peso=[];
    tela=()=>saudePainel(document.getElementById('main'));
    SaudeUI.area='medicamentos'; tela();
  `);
  const doc = app.document;
  doc.querySelector('button[data-medicamento-id="remedio"]').click();
  const ficha = () => doc.querySelector('.sui-meds-detalhe');
  const painel = () => ficha().querySelector('.sui-meds-precos');
  const menor = () => painel().querySelector('.sui-meds-preco.menor').textContent;
  function salvar(campos) {
    const form = doc.querySelector('.modal .trat-form');
    for (const [chave, valor] of Object.entries(campos)) {
      form.querySelector('[name="' + chave + '"]').value = valor;
    }
    form.onsubmit({preventDefault() {}});
    assert.equal(doc.querySelector('.modal .trat-form'), null, form.querySelector('[role=alert]').textContent);
  }
  botao(ficha(), 'Registrar compra').click();
  salvar({data:'2024-02-20', local:'Loja Nova', quantidade:'20', valor:'20,00'});
  assert.match(menor(), /Loja Nova/);
  botao(painel(), 'Por compra').click();
  assert.match(menor(), /Loja Antiga/);
  const id = app.run("item.compras.find(c => c.local === 'Loja Nova').id");
  assert.ok(id);
  const linha = [...ficha().querySelectorAll('[data-movimento="Compra"]')].find(r => r.textContent.includes('Loja Nova'));
  assert.match(linha.textContent, /20\/02\/2024/);
  botao(linha, 'Corrigir compra').click();
  salvar({valor:'40,00'});
  botao(painel(), 'Por unidade').click();
  assert.match(menor(), /Loja Antiga/);
  assert.equal(app.run("item.compras.find(c => c.local === 'Loja Nova').id"), id);
  assert.equal(app.run("item.compras.find(c => c.local === 'Loja Nova').valor"), 40);
  assert.equal(app.run('item.compras.length'), 2);
  assert.equal(ficha().querySelectorAll('[data-movimento="Compra"]').length, 2);
});
