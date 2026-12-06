import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const publico = new URL('../publico/', import.meta.url);
const ambiente = vm.createContext({});
for (const nome of ['saude-esportes-dados', 'saude-esportes-guias', 'saude-esportes-forca',
  'saude-esportes-visuais', 'esportes-coach-forca', 'esportes-hyrox-aquecimentos', 'esportes-corrida', 'esportes-guias-praticos', 'esportes-exercicios']) {
  vm.runInContext(fs.readFileSync(new URL(nome + '.js', publico), 'utf8'), ambiente, { filename: nome });
}
const catalogo = ambiente.EsportesExercicios;
const modalidades = ['corrida', 'mtb', 'hyrox', 'musculacao'];

test('cada prática tem identificação persistente, nome, equipamento e execução para o PDF', () => {
  const ids = new Set();
  for (const modalidade of modalidades) {
    const nomes = new Set();
    const itens = catalogo.listar(modalidade);
    assert.ok(itens.length >= 6);
    for (const item of itens) {
      assert.match(item.id, new RegExp('^' + modalidade + '-[a-z0-9-]+$'));
      assert.ok(!ids.has(item.id));
      ids.add(item.id);
      assert.ok(!nomes.has(item.nome));
      nomes.add(item.nome);
      for (const campo of ['nome', 'objetivo', 'dica', 'equipamento']) assert.ok(item[campo]?.trim(), campo);
      assert.ok(item.passos.length >= 3 && item.passos.every(passo => passo.trim()));
      if (item.imagem) {
        assert.match(item.imagem, /^assets\/esportes\/.+\.(webp|jpg)$/);
        assert.ok(fs.statSync(new URL(item.imagem, publico)).isFile());
      }
    }
  }
  assert.equal(catalogo.listar('outra').length, 0);
  assert.equal(catalogo.listar('constructor').length, 0);
});

test('as oito estações HYROX estão na ordem da prova e levam as fotos de cada movimento', () => {
  const fichas = catalogo.listar('hyrox');
  assert.deepEqual(Array.from(fichas, ficha => ficha.id.replace('hyrox-', '')), [
    'skierg', 'sled-push', 'sled-pull', 'burpee-salto-horizontal', 'remo-ergometro',
    'farmers-carry', 'avanco-saco', 'wall-balls'
  ]);
  assert.equal(new Set(fichas.map(ficha => ficha.imagem)).size, 8);
  assert.ok(fichas.every(ficha => ficha.imagem));
});

test('o catálogo de força oferece exercícios individuais em cada aparelho e separa as variantes', () => {
  const nomes = catalogo.listar('musculacao').map(item => item.nome);
  for (const nome of ['Supino reto com barra', 'Supino reto com halteres', 'Supino em máquina',
    'Agachamento com barra nas costas', 'Agachamento goblet', 'Leg press',
    'Extensão de joelhos na cadeira extensora', 'Puxada alta à frente', 'Remada baixa na polia']) {
    assert.ok(nomes.includes(nome), nome);
  }
  assert.ok(catalogo.listar('corrida').every(item => item.nome !== 'Força complementar'));
});

test('uma alteração nos passos da planilha não altera a ficha original nem outra modalidade', () => {
  for (const mod of modalidades) {
    const itens = catalogo.listar(mod);
    const passos = itens.map(item => item.passos[0]);
    itens.forEach(item => { item.passos[0] = 'Anotação de teste'; });
    assert.deepEqual(catalogo.listar(mod).map(item => item.passos[0]), passos);
  }
});
