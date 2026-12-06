import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {deriveVirada} from '../publico/lideranca/model.js';
import {mountOfficialSnapshot, officialScoreText} from '../publico/lideranca/oficial.js';
import {mountVirada} from '../publico/lideranca/painel.js';
import {mountPeople} from '../publico/lideranca/pessoas.js';

const entry = {id:'entrega',personId:'participante',points:10,kind:'entry',category:'mission',
  createdAt:'2030-01-02T15:00:00Z',date:'2030-01-02'};

test('o painel e a ficha atualizam o saldo oficial sem somar nem esconder as missões da Central', async t => {
  const oldDocument=globalThis.document;
  const {document}=parseHTML('<html><body><main></main><aside></aside></body></html>');
  globalThis.document=document;
  t.after(()=>{if(oldDocument) globalThis.document=oldDocument;else delete globalThis.document;});

  const person={id:'participante',name:'Participante de teste',company:'Empresa de teste',
    pdgStatus:'live',pdgCheckedAt:'2030-01-02T16:30:00Z',officialAsOf:'2030-01-02',officialPoints:0};
  const store={placarPdg:true,
    snapshot:async()=>deriveVirada({people:[{...person}],entries:[entry]}),
    atualizarPlacar:async()=>{person.officialPoints=40;}};

  const team=document.querySelector('main');
  const profile=document.querySelector('aside');
  const board=await mountVirada(team,store,{initialTab:'people',officialPanel:mountOfficialSnapshot});
  const sheet=await mountPeople(profile,store,{personId:person.id});
  t.after(()=>{board.destroy();sheet();});
  const badge=()=>team.querySelector('.vd-score-card .vd-score').textContent;
  const personText=()=>profile.querySelector('.person-summary').textContent;
  assert.equal(badge(),'0 XP · PDG');
  assert.match(team.querySelector('.vd-score-card .vd-main').textContent,/\+10 XP em missões da Central/);
  assert.match(personText(),/0 XP · PDG/);
  assert.match(personText(),/13:30/);
  assert.equal(team.querySelector('form'),null);
  const refresh=[...team.querySelectorAll('button')].find(b=>b.textContent==='Atualizar placar');
  await refresh.onclick();
  await sheet.refresh();
  assert.equal(badge(),'40 XP · PDG');
  assert.match(personText(),/40 XP · PDG/);
  assert.equal((await store.snapshot()).scores[0].points,40);

  person.officialPoints=0;
  await board.refresh();
  assert.equal(badge(),'0 XP · PDG');
  assert.equal((await store.snapshot()).scores[0].points,0);
  person.pdgStatus='cached';
  await board.refresh();
  assert.equal(badge(),'0 XP · última leitura');
  person.pdgStatus='unavailable';
  person.officialPoints=null;
  await board.refresh();
  assert.equal(badge(),'Saldo indisponível');
  assert.equal((await store.snapshot()).scores[0].points,null);
});

test('ausência de vínculo identifica leitura manual e resguarda o zero confirmado e a hora local', () => {
  const person={id:'participante',pdgStatus:'unlinked',officialPoints:12,officialAsOf:'2030-01-03'};
  assert.equal(deriveVirada({people:[person],entries:[entry]}).scores[0].points,null);
  const status=officialScoreText(person);
  assert.equal(status.label,'Sem vínculo no PDG');
  assert.match(status.detail,/Leitura manual anterior de 12 XP em 03\/01\/2030/);
  const zero=officialScoreText({pdgStatus:'live',officialPoints:0,pdgCheckedAt:'2030-01-03T01:00:00Z'});
  assert.match(zero.detail,/02\/01\/2030.*22:00/);
});
