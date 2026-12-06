import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {mountPeople} from '../publico/lideranca/pessoas.js';
import {resumoCombinados} from '../publico/lideranca/combinados.js';

test('resumo por líder acompanha apenas as regras ativas e preserva a avaliação anterior quando o texto muda', () => {
  const rules=[{id:'aberta',revision:0},{id:'revista',revision:2},{id:'nova',revision:1}];
  const assessments=[
    {personId:'a',ruleId:'revista',status:'improve',ruleRevision:1},
    {personId:'a',ruleId:'arquivada',status:'meets',ruleRevision:0},
    {personId:'b',ruleId:'revista',status:'meets',ruleRevision:2},
    {personId:'b',ruleId:'aberta',status:'pending',ruleRevision:0},
  ];
  const a=resumoCombinados(rules,assessments,'a');
  assert.deepEqual(a.counts,{meets:0,improve:1,pending:2});
  assert.deepEqual(a.items.map(({rule,status,needsReview})=>[rule.id,status,needsReview]),
    [['aberta','pending',false],['revista','improve',true],['nova','pending',false]]);
  assert.equal(a.items[1].assessment,assessments[0]);
  const b=resumoCombinados(rules,assessments,'b');
  assert.deepEqual(b.counts,{meets:1,improve:0,pending:2});
  assert.equal(b.items[1].needsReview,false);
  assert.equal(b.items[0].assessment,assessments[3]);
  assert.deepEqual(resumoCombinados(undefined,assessments,'a'),{items:[],counts:{meets:0,improve:0,pending:0}});
  assert.deepEqual(resumoCombinados(rules,undefined,'a').counts,{meets:0,improve:0,pending:3});
});

test('a ficha apresenta as avaliações desta pessoa nas regras ativas e distingue as que ainda precisam ser avaliadas', async t => {
  const previousDocument=globalThis.document;
  const {document}=parseHTML('<html><body><main></main></body></html>');
  globalThis.document=document;
  t.after(()=>{if(previousDocument) globalThis.document=previousDocument; else delete globalThis.document;});
  const person={id:'teste-a',name:'Pessoa A',pertenceVirada:true};
  let rules=[
    {id:'prazo',title:'Conferir o prazo',description:'Confirmar a data.',revision:0},
    {id:'ouvir',title:'Ouvir a equipe',description:'Solicitar a opinião da equipe.',revision:2},
    {id:'nova',title:'Confirmar a entrega',description:'Registrar a conclusão.',revision:1},
  ];
  const assessments=[
    {personId:person.id,ruleId:'prazo',status:'meets',note:'Conferiu a data.',ruleRevision:0,revision:1},
    {personId:person.id,ruleId:'ouvir',status:'improve',note:'Combinar o retorno.',ruleRevision:1,revision:1},
    {personId:'teste-b',ruleId:'nova',status:'improve',note:'Anotação de outra ficha.',ruleRevision:1,revision:1},
  ];
  const store={snapshot:async()=>({people:[{...person}],manifestoRules:rules,manifestoAssessments:assessments})};
  const main=document.querySelector('main');
  const profile=await mountPeople(main,store,{personId:person.id,initialTab:'combinados'});
  t.after(profile);
  const counts=()=>Object.fromEntries([...main.querySelectorAll('.person-assessment-counts > div')].map(pair=>[pair.dataset.status,Number(pair.querySelector('dd').textContent)]));
  assert.deepEqual(counts(),{meets:1,improve:1,pending:1});
  assert.equal(main.querySelectorAll('.person-rule-changed').length,1);
  assert.match(main.textContent,/Combinar o retorno/);
  assert.doesNotMatch(main.textContent,/Anotação de outra ficha/);
  assert.deepEqual([...main.querySelectorAll('.person-assessment-status')].map(label=>label.textContent),['Cumpre','Precisa melhorar','A avaliar']);
  rules=rules.filter(rule=>rule.id!=='prazo');
  await profile.refresh();
  assert.deepEqual(counts(),{meets:0,improve:1,pending:1});
  assert.doesNotMatch(main.textContent,/Conferiu a data/);
  person.pertenceVirada=false;
  await profile.refresh();
  assert.equal(main.querySelector('[data-key="combinados"]'),null);
  assert.equal(main.querySelector('.person-assessment-counts'),null);
});
