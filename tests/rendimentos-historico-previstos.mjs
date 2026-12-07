import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const contexto = vm.createContext({Date});
for (const arquivo of ['rendimentos-modelo.js', 'rendimentos-dashboards-modelo.js']) {
  vm.runInContext(readFileSync(new URL('../publico/' + arquivo, import.meta.url), 'utf8'), contexto);
}
const modelo = vm.runInContext('RendimentosModelo', contexto);
const dashboards = vm.runInContext('RendimentosDashboardsModelo', contexto);
const hoje = '2025-06-15';
const historico = {anos: [2025], totalAno: [190], empresas: {Alfa: [120], Beta: [60]}};
const previsoes = [
  {id: 'previsto', empresa: 'Alfa', data: '2025-01-01', valor: 40, situacao: 'Previsto'},
  {id: 'futuro', empresa: 'Beta', data: '2025-10-01', valor: 50}
];

test('histórico anual mantém seu valor quando o ano só tem previsões', () => {
  const d = modelo.construir(previsoes, historico, hoje);
  const anual = d.celula(2025);
  assert.equal(anual.valor, 190);
  assert.equal(anual.fonte, 'Histórico anual');
  assert.equal(anual.itens.length, 0);
  assert.equal(d.celula(2025, ['Alfa']).valor, 120);
  assert.equal(d.celula(2025, ['Sem histórico']).valor, null);
  assert.equal(d.celula(2025, [], [1]).valor, null);
  assert.equal(d.celula(2025, [], [], '2025-01-01', '2025-06-15').valor, null);
  const resumo = d.analisar({anos: [2025]});
  assert.equal(resumo.total, 190);
  assert.equal(resumo.previstos.length, 2);
  assert.equal(resumo.conciliacao[0].atual, null);
});

test('painéis conservam a origem anual e a lacuna mensal, inclusive nos detalhes', () => {
  const d = dashboards.criar(previsoes, historico, hoje, {anos: [2025]});
  const anual = d.anual()[0];
  assert.equal(anual.valor, 190);
  assert.equal(anual.cobertura, 'Histórico anual sem meses');
  assert.equal(d.ranking().find(r => r.semEmpresa).valor, 10);
  assert.equal(d.registrosDo(anual).length, 0);
  assert.ok(d.serieMensal(2025).every(p => p.valor === null));
});

test('só previsões sem histórico mantêm o total desconhecido e o zero realizado prevalece', () => {
  const semHistorico = modelo.construir(previsoes, {}, hoje);
  assert.equal(semHistorico.celula(2025).valor, null);
  const realizado = {id: 'realizado', empresa: 'Alfa', data: '2025-06-01', valor: 0};
  const comRealizado = modelo.construir([...previsoes, realizado], historico, hoje);
  assert.equal(comRealizado.celula(2025).valor, 0);
  assert.equal(comRealizado.celula(2025).fonte, 'Lançamentos');
  assert.equal(comRealizado.celula(2025, ['Beta']).valor, null);
  assert.equal(comRealizado.analisar({anos: [2025]}).conciliacao[0].diferenca, -190);
});
