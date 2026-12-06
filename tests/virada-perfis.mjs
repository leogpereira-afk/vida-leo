import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeLeadershipProfile, resolveViradaMembership} from '../publico/lideranca/model.js';

const perfil = {
  skills:[{id:'competencia',name:'Delegação',level:'Com apoio',target:'Com autonomia',evidence:'Combinou responsável e data.'}],
  preferences:{communication:'Revisar a pauta antes.', feedback:'Conversar em particular.', autonomy:'Escolhe a sequência de trabalho.', support:'Conferir a primeira entrega.', agreedOn:'2030-03-01'},
  actions:[{id:'acao',title:'Delegar a próxima conferência',skillId:'competencia',due:'2030-03-22',indicator:'Entrega acompanhada até a revisão.',status:'Combinada',result:''}],
  checkins:[{id:'conversa',date:'2030-03-02',notes:'A pessoa pediu um exemplo de conferência.',nextStep:'Revisar o primeiro exemplo.'}],
};

test('fichas novas e antigas começam com campos de desenvolvimento vazios', () => {
  assert.deepEqual(mergeLeadershipProfile(), {
    skills:[], preferences:{communication:'', feedback:'', autonomy:'', support:'', agreedOn:''},
    actions:[], checkins:[],
  });
});

test('editar uma seção preserva evidência, vínculos e demais combinados', () => {
  const saved = mergeLeadershipProfile(undefined, perfil);
  const changed = mergeLeadershipProfile(saved, {preferences:{support:'   Revisar em uma semana.  '}});
  assert.deepEqual(saved, perfil);
  assert.deepEqual(changed, {...perfil, preferences:{...perfil.preferences,support:'Revisar em uma semana.'}});
  const emptySupport = mergeLeadershipProfile(changed, {preferences:{support:''}});
  assert.equal(emptySupport.preferences.support, '');
  assert.deepEqual(mergeLeadershipProfile(changed), changed);
  assert.deepEqual(mergeLeadershipProfile(saved, {checkins:[]}), {...perfil, checkins:[]});
});

test('remover a competência preserva a ação e seu histórico', () => {
  assert.deepEqual(mergeLeadershipProfile(perfil, {skills:[]}).actions, [{...perfil.actions[0],skillId:''}]);
  assert.equal(perfil.actions[0].skillId, 'competencia');
});

test('identificadores de novos itens são estáveis e dados inválidos são rejeitados', () => {
  const entry = mergeLeadershipProfile(undefined, {skills:[{name:'Delegação'}]}).skills[0];
  assert.ok(entry.id);
  assert.equal(entry.level, '');
  assert.equal(entry.target, '');
  assert.deepEqual(mergeLeadershipProfile(undefined, {skills:[entry]}).skills[0], entry);
  for (const invalid of [
    {skills:'Delegação'}, {skills:[null]}, {skills:[{}]}, {skills:[{name:'Competência',level:'Outro'}]},
    {actions:[{title:'Testar',status:'Inexistente'}]}, {actions:[{title:'Testar',due:'2030-02-31'}]},
    {checkins:[{date:'2030-03-05',notes:''}]}, {checkins:[{notes:'Registro'}]},
    {preferences:{agreedOn:'31/02/2030'}}, {skills:[entry, entry]},
  ]) assert.throws(() => mergeLeadershipProfile(perfil, invalid));
});


test('a inscrição no ciclo é explícita no diretório e compatível com cadastros antigos', () => {
  assert.equal(resolveViradaMembership(undefined, false), false);
  assert.equal(resolveViradaMembership(undefined, undefined), true);
  assert.equal(resolveViradaMembership({}, undefined), true);
  assert.equal(resolveViradaMembership({pertenceVirada:false}, undefined), false);
  assert.equal(resolveViradaMembership({pertenceVirada:false}, true), true);
  assert.throws(() => resolveViradaMembership({pertenceVirada:true}, false), /participa/);
  assert.throws(() => resolveViradaMembership({}, false), /participa/);
  assert.throws(() => resolveViradaMembership(undefined, 'sim'), /inválida/);
});
