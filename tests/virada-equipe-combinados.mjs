import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {deriveVirada} from '../publico/lideranca/model.js';
import {mountVirada} from '../publico/lideranca/painel.js';

function fixture() {
  const people=Array.from({length:7},(_,i)=>({
    id:'ciclo-'+i, name:'Líder de teste '+i, role:'Coordenação', pertenceVirada:true,
    pdgStatus:'live', officialPoints:i*10,
  }));
  delete people[3].pertenceVirada; // Cadastro antigo que pertence ao ciclo.
  Object.assign(people[2],{pdgStatus:'unavailable',officialPoints:null});
  people.push({id:'externa',name:'Pessoa externa de teste',pertenceVirada:false});
  const rules=[
    {id:'aviso',title:'Avisar o setor antes do corte',revision:2},
    {id:'material',title:'Confirmar o material',revision:0},
    {id:'prazo',title:'Confirmar o prazo de instalação',revision:0},
    {id:'medida',title:'Revisar a medida da peça',revision:0},
  ];
  function review(personId,ruleId,status,ruleRevision=0) {
    return {personId,ruleId,status,ruleRevision,revision:1};
  }
  const assessments=[
    review('ciclo-0','aviso','improve',1),review('ciclo-0','material','meets'),
    review('ciclo-0','medida','improve'),review('ciclo-0','arquivada','meets'),
    review('ciclo-1','prazo','improve'),review('ciclo-1','medida','pending'),
    review('externa','aviso','improve'),
  ];
  const store={placarPdg:true,snapshot:async()=>({
    ...deriveVirada({people}), manifestoRules:rules, manifestoAssessments:assessments,
  })};
  return {people,rules,assessments,store};
}

async function mount(t,initialTab) {
  const previous=globalThis.document;
  const {document,window}=parseHTML('<html><body><main></main></body></html>');
  globalThis.document=document;
  t.after(()=>{ if(previous)globalThis.document=previous;else delete globalThis.document; });
  const root=document.querySelector('main');
  const data=fixture();
  const board=await mountVirada(root,data.store,{initialTab});
  t.after(board.destroy);
  const rows=()=>Array.from(root.querySelectorAll('.vd-score-card[data-person-id]'));
  const person=id=>root.querySelector('.vd-score-card[data-person-id="'+id+'"]');
  return {...data,root,window,board,rows,person};
}

function counts(row) {
  return ['meets','improve','pending'].map(status=>{
    const value=row.querySelector('[data-count="'+status+'"]');
    assert.ok(value,'Contagem ausente para '+status);
    const number=value.textContent.match(/\d+/);
    assert.ok(number,'Quantidade ausente para '+status);
    return Number(number[0]);
  });
}

function assertTitleVisible(row,title) {
  const label=Array.from(row.querySelectorAll('*')).find(el=>
    Array.from(el.childNodes).some(node=>node.nodeType===3 && node.textContent.includes(title)));
  assert.ok(label,'Título ausente no resumo da pessoa: '+title);
  assert.equal(label.closest('[hidden], details:not([open])'),null,'O título exige abrir outro controle: '+title);
}

test('Resumo e Equipe exibem os sete participantes e seus combinados sem abrir uma ficha', async t=>{
  const {board,rows,person}=await mount(t,'summary');
  for(const tab of ['summary','people']){
    board.show(tab);
    assert.deepEqual(rows().map(row=>row.dataset.personId).sort(),[
      'ciclo-0','ciclo-1','ciclo-2','ciclo-3','ciclo-4','ciclo-5','ciclo-6',
    ]);
    const first=person('ciclo-0');
    assert.equal(first.querySelector('.vd-score').textContent,'0 XP · PDG');
    assert.deepEqual(counts(first),[1,2,1]);
    assertTitleVisible(first,'Avisar o setor antes do corte');
    assertTitleVisible(first,'Revisar a medida da peça');
    assert.doesNotMatch(first.textContent,/Confirmar o prazo de instalação/);
    const second=person('ciclo-1');
    assert.equal(second.querySelector('.vd-score').textContent,'10 XP · PDG');
    assert.deepEqual(counts(second),[0,1,3]);
    assertTitleVisible(second,'Confirmar o prazo de instalação');
    assert.doesNotMatch(second.textContent,/Avisar o setor antes do corte/);
    assert.equal(person('ciclo-2').querySelector('.vd-score').textContent,'Saldo indisponível');
    assert.deepEqual(counts(person('ciclo-2')),[0,0,4]);
  }
});

test('a equipe acompanha alterações de regra, avaliação e XP e mantém a busca por participante', async t=>{
  const {root,window,board,rows,person,people,rules,assessments}=await mount(t,'people');
  function search(term) {
    const input=root.querySelector('input[type="search"]');
    input.value=term;
    input.dispatchEvent(new window.Event('input'));
  }
  search('lider de teste 0');
  assert.deepEqual(rows().map(row=>row.dataset.personId),['ciclo-0']);
  rules[0]={...rules[0],title:'Confirmar a liberação antes do corte',revision:3};
  assessments.find(a=>a.personId==='ciclo-0'&&a.ruleId==='medida').status='meets';
  rules.splice(1,1); // A regra de material sai de circulação; as avaliações anteriores continuam no histórico.
  Object.assign(people[0],{pdgStatus:'cached',officialPoints:12});
  await board.refresh();
  assert.deepEqual(rows().map(row=>row.dataset.personId),['ciclo-0']);
  const updated=person('ciclo-0');
  assert.deepEqual(counts(updated),[1,1,1]);
  assert.match(updated.textContent,/Confirmar a liberação antes do corte/);
  assert.doesNotMatch(updated.textContent,/Avisar o setor antes do corte|Revisar a medida da peça/);
  assert.equal(updated.querySelector('.vd-score').textContent,'12 XP · última leitura');
  search('');
  assert.equal(rows().length,7);
  search('Pessoa externa');
  assert.equal(rows().length,0);
});
