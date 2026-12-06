import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveVirada} from '../publico/lideranca/model.js';

function lancamento(id, personId, points, extras = {}) {
  return {
    id, personId, points, kind: 'entry', category: 'mission',
    date: '2030-03-14', createdAt: '2030-03-14T12:00:00.000Z', ...extras,
  };
}

test('A Virada distingue falta de informação, zero oficial e saldo zerado após estorno', () => {
  const people = [
    {id: 'observado', officialPoints: 0, officialAsOf: '2030-03-10'},
    {id: 'sem-leitura'},
    {id: 'estornado'},
  ];
  const entries = [
    lancamento('original', 'estornado', 10),
    lancamento('correcao', 'estornado', -10, {kind: 'reversal', reversesId: 'original'}),
  ];
  const {scores} = deriveVirada({people, entries});
  const [observado, semLeitura, estornado] = scores;
  assert.deepEqual([observado.points, observado.count, observado.officialAsOf], [0, 0, '2030-03-10']);
  assert.deepEqual([semLeitura.points, semLeitura.officialPoints, semLeitura.count], [null, null, 0]);
  assert.deepEqual([estornado.points, estornado.officialPoints, estornado.count, estornado.netEntries],
    [0, null, 1, 0]);
});

test('A Virada preserva a medição do PDG e calcula separadamente missões e pontos avulsos', () => {
  const people = [{id: 'historico', officialPoints: 30}, {id: 'local'}];
  const entries = [
    lancamento('validacao', 'historico', 10),
    lancamento('com-estorno', 'historico', 10),
    lancamento('estorno', 'historico', -10, {kind: 'reversal', reversesId: 'com-estorno'}),
    lancamento('avulso', 'historico', -3, {category: 'manual'}),
    lancamento('avulso-antigo', 'local', 5, {category: undefined}),
  ];
  const [historico, local] = deriveVirada({people, entries}).scores;
  assert.equal(historico.officialPoints, 30);
  assert.equal(historico.missionPoints, 10);
  assert.equal(historico.manualPoints, -3);
  assert.equal(historico.points, 40); // projeção privada disponível ao modelo
  assert.equal(local.officialPoints, null);
  assert.deepEqual([local.points, local.missionPoints, local.manualPoints], [5, 0, 5]);
});

test('A Virada preserva histórico e ordena cópias por data efetiva e data de registro', () => {
  const people = [{id: 'participante'}];
  const entries = [
    lancamento('antigo', 'participante', 1, {date: '2030-01-01'}),
    lancamento('mais-recente', 'participante', 1, {createdAt: '2030-03-14T14:00:00.000Z'}),
    lancamento('mesmo-dia', 'participante', 1),
  ];
  const activity = [
    {id: 'um', at: '2030-03-14T12:00:00Z', sequence: 1},
    {id: 'dois', at: '2030-03-14T12:00:00Z', sequence: 2},
  ];
  const snapshot = deriveVirada({people, entries, activity});
  assert.deepEqual(snapshot.entries.map(e => e.id), ['mais-recente', 'mesmo-dia', 'antigo']);
  assert.deepEqual(snapshot.activity.map(a => a.id), ['dois', 'um']);
  assert.deepEqual(entries.map(e => e.id), ['antigo', 'mais-recente', 'mesmo-dia']);
  assert.deepEqual(activity.map(a => a.id), ['um', 'dois']);
});

test('A Virada recusa pontos sem participante e totais fora da precisão inteira', () => {
  assert.throws(() => deriveVirada({entries: [lancamento('sem-dono', 'ausente', 1)]}), /inexistente/);
  assert.throws(() => deriveVirada({
    people: [{id: 'limite', officialPoints: Number.MAX_SAFE_INTEGER}],
    entries: [lancamento('acima', 'limite', 10)],
  }), /inteira/);
});
