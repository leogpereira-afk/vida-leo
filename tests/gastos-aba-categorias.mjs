import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {montarCategorias} from '../publico/gastos/categorias.mjs';

test('catálogo cria, une e renomeia na conta e conserva rascunhos durante remontagens',async()=>{
  const {document}=parseHTML('<main></main>');
  const raiz=document.querySelector('main');
  let db={cats:{Viagens:['Hotel'],Moradia:['Casa'],Trabalho:[]},rows:[
    {id:'editavel',cat:'Viagens',parts:[{cat:'Viagens',sub:'Hotel',amount:25}]},
    {id:'fatura',cat:'Viagens',locked:true,classificacaoEditavel:true,sub:'Hotel'},
    {id:'origem',cat:'Trabalho',locked:true}
  ],plans:[{cat:'Viagens',sub:'Hotel'}],rules:[{cat:'Viagens',sub:'Hotel'}]};
  let falhar=false,gravacoes=0;
  async function salvar(fn) {
    if(falhar)return false;
    const novo=structuredClone(db);
    fn(novo);db=novo;gravacoes++;montar();return true;
  }
  const montar=()=>montarCategorias(raiz,{db,salvar});
  const el=k=>raiz.querySelector('[data-cg="'+k+'"]');
  const campo=(k,v)=>{el(k).value=v;el(k).oninput()};
  const escolher=k=>[...raiz.querySelectorAll('.cg-opcoes button')].find(b=>b.textContent===k).click();
  const enviar=()=>raiz.querySelector('form').onsubmit({preventDefault(){}});
  montar();
  el('nova').click();campo('nome','Educação');campo('subs','Cursos\nCursos\nLivros');
  montar();assert.equal(el('nome').value,'Educação');
  falhar=true;await enviar();assert.equal(gravacoes,0);assert.match(el('aviso').textContent,/rascunho/i);
  falhar=false;await enviar();assert.deepEqual(db.cats['Educação'],['Cursos','Livros']);
  assert.equal(el('nome').value,'Educação');assert.ok(el('salvar').disabled);
  campo('busca','eduCaCao');assert.equal(raiz.querySelectorAll('.cg-opcoes button').length,1);
  montar();assert.equal(el('busca').value,'eduCaCao');campo('busca','');
  escolher('Viagens');campo('nome','Moradia');
  assert.equal(el('salvar').textContent,'Unir categorias');await enviar();
  assert.ok(!Object.hasOwn(db.cats,'Viagens'));assert.deepEqual(db.cats.Moradia,['Casa','Hotel']);
  assert.equal(db.rows[0].parts[0].cat,'Moradia');assert.equal(db.rows[0].parts[0].amount,25);
  assert.deepEqual(db.rows[1],{id:'fatura',cat:'Moradia',locked:true,classificacaoEditavel:true,sub:'Hotel'});
  assert.equal(db.rules[0].cat,'Moradia');assert.equal(db.plans[0].cat,'Moradia');
  campo('nome','Hospedagem');await enviar();assert.equal(db.rows[1].cat,'Hospedagem');
  escolher('Trabalho');campo('nome','Hospedagem');await enviar();
  assert.match(el('aviso').textContent,/cadastro de origem/);assert.equal(gravacoes,3);
  el('descartar').click();campo('subs','Projetos\nEnsino');await enviar();
  assert.equal(db.rows[2].cat,'Trabalho');assert.deepEqual(db.cats.Trabalho,['Projetos','Ensino']);
  el('nova').click();campo('nome','constructor');await enviar();assert.equal(gravacoes,4);
  campo('nome','tràbalho');await enviar();assert.equal(gravacoes,4);
});
