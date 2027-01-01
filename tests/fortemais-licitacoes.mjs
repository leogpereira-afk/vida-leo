import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInContext} from 'node:vm';
import {setup} from './helpers/dom.mjs';

const codigo = readFileSync(new URL('../publico/fortemais-licitacoes.js', import.meta.url), 'utf8');
const oportunidade = {id:'a', orgao:'Município', numero:'10/2027', objeto:'Reforma da praça', etapa:'Em análise'};
function app(inicial = []) {
  const {ctx, document, run} = setup();
  runInContext(codigo, ctx);
  const host = document.getElementById('main');
  const q = seletor => host.querySelector(seletor);
  const campo = k => q('[name="' + k + '"]');
  const dados = {lista:inicial, sujo:false};
  const api = {
    obras:[{id:'obra:1', nome:'Obra teste'}],
    dados:()=>dados.lista,
    salvar:(antes, depois)=>{
      if (antes !== dados.lista) return false;
      dados.lista = depois;
      return true;
    },
    sujo:x=>dados.sujo = x
  };
  const render = () => ctx.FortemaisLicitacoes.render(host, api);
  const gravar = () => q('form').onsubmit({preventDefault(){}});
  const selecionar = (k, valor) => {
    const opcoes = [...campo(k).querySelectorAll('option')];
    for (const opcao of opcoes) opcao.removeAttribute('selected');
    opcoes.find(x=>x.value === valor).setAttribute('selected','');
  };
  render();
  return {ctx, host, q, campo, dados, render, gravar, selecionar, run};
}

test('licitações • cadastrar, editar, vincular e recarregar sem mutar a base anterior', () => {
  const {q, campo, dados, gravar, selecionar, render} = app();
  assert.match(q('.fmlc-vazio').textContent,/Nenhuma licitação/);
  q('[data-nova]').click();
  campo('orgao').value = 'Município';
  campo('numero').value = '123/2027';
  campo('objeto').value = 'Construção da escola';
  campo('valor').value = '1.250.000,50';
  campo('prazo').value = '2027-12-01';
  campo('hora').value = '09:30';
  campo('portal').value = 'https://example.org/edital';
  campo('notas').value = 'Revisar documentos';
  selecionar('obraId','obra:1');
  q('form').oninput();
  assert.equal(dados.sujo,true);
  gravar();
  assert.equal(dados.sujo,false);
  const anterior = dados.lista;
  assert.equal(anterior.length,1);
  assert.equal(anterior[0].valor,1250000.5);
  assert.equal(anterior[0].obraId,'obra:1');
  assert.match(q('article').textContent,/01\/12\/2027 às 09:30/);
  assert.match(q('article').textContent,/Obra teste/);
  assert.equal(q('a').getAttribute('rel'),'noopener noreferrer');
  render();
  q('article button').click();
  assert.equal(campo('notas').value,'Revisar documentos');
  selecionar('etapa','Ganha');
  gravar();
  assert.equal(anterior[0].etapa,'Em análise');
  assert.equal(dados.lista[0].id,anterior[0].id);
  assert.equal(dados.lista[0].valor,1250000.5);
  assert.equal(dados.lista[0].etapa,'Ganha');
  assert.equal(dados.lista.length,1);
});

test('licitações • conflito de atualização conserva o rascunho e protege a navegação', () => {
  const {q, campo, dados, gravar, run, ctx} = app([oportunidade]);
  q('article button').click();
  campo('objeto').value = 'Rascunho';
  q('form').oninput();
  dados.lista = [{...oportunidade, objeto:'Atualizado por outra sessão'}];
  gravar();
  assert.equal(dados.lista[0].objeto,'Atualizado por outra sessão');
  assert.equal(campo('objeto').value,'Rascunho');
  assert.match(q('[role=alert]').textContent,/rascunho/);
  assert.equal(run('fmPodeNavegar()'),false);
  ctx.confirm = () => true;
  q('[data-cancelar]').click();
  assert.equal(dados.sujo,false);
  assert.equal(run('fmPodeNavegar()'),true);
  assert.match(q('article').textContent,/Atualizado por outra sessão/);
});

test('licitações • busca sem acentos, ordenação, filtros e escape de conteúdo', () => {
  const {q, campo, host, selecionar} = app([
    {...oportunidade, id:'b', etapa:'Ganha', objeto:'Canteiro', prazo:'2000-01-01'},
    {...oportunidade, id:'c', objeto:'Fachada', prazo:'2001-04-01', portal:'javascript:alert(1)'},
    {...oportunidade, objeto:'<img src=x> reforma da praça', prazo:'2000-01-01'}
  ]);
  assert.equal(q('img'), null);
  assert.equal(q('a'), null);
  assert.match(q('article').textContent,/reforma da praça/);
  assert.equal(host.querySelectorAll('.fmlc-alerta').length,2);
  assert.match(q('article').textContent,/Não informado/);
  campo('busca').oninput({target:{value:'praca'}});
  assert.equal(host.querySelectorAll('article').length,1);
  selecionar('filtroEtapa','Ganha');
  campo('filtroEtapa').onchange({target:campo('filtroEtapa')});
  assert.equal(q('article'),null);
  campo('busca').oninput({target:{value:''}});
  assert.match(q('article').textContent,/Canteiro/);
});

test('licitações • valida dados restaurados e recusa prazos, valores e links inválidos', () => {
  const {ctx, q, campo, gravar, dados} = app([oportunidade]);
  const {validar} = ctx.FortemaisLicitacoes;
  assert.doesNotThrow(()=>validar(undefined));
  assert.doesNotThrow(()=>validar([oportunidade]));
  assert.throws(()=>validar({}));
  assert.throws(()=>validar([oportunidade,oportunidade]));
  for (const invalido of [{valor:-1},{valor:'100'},{prazo:'2027-02-29'},{hora:'10:30'},
    {etapa:'Sem etapa'},{portal:'javascript:alert(1)'},{portal:'https://usuario:senha@example.org'}]) {
    assert.throws(()=>validar([{...oportunidade,...invalido}]));
  }
  q('article button').click();
  campo('portal').value = 'data:text/plain,teste';
  gravar();
  assert.match(q('[role=alert]').textContent,/link HTTP/);
  assert.equal(dados.lista[0].portal,undefined);
});

test('licitações • grava na base da Central sem alterar a obra e mantém o rascunho em falha de disco', () => {
  const {ctx, run, host, campo, q, gravar, selecionar} = app();
  const armazenamento = new Map();
  ctx.localStorage = {
    setItem:(k,v)=>armazenamento.set(k,String(v)),
    getItem:k=>armazenamento.get(k) ?? null,
    removeItem:k=>armazenamento.delete(k)
  };
  host.replaceChildren();
  run(`E=structuredClone(SEED); atual='fortemais';
    E.obras=[{id:'1',nome:'Obra teste',fmPrevisao:{venda:1000}}];
    const obraOriginal=JSON.stringify(E.obras);
    fmPortfolioLicitacoes(document.getElementById('main'))`);
  q('[data-nova]').click();
  campo('orgao').value = 'Município';
  campo('objeto').value = 'Reforma da praça';
  selecionar('obraId','obra:1');
  gravar();
  assert.equal(run('E.fortemaisExecutivo.licitacoes[0].obraId'),'obra:1');
  assert.equal(run('JSON.stringify(E.obras)===obraOriginal'),true);
  assert.equal(run('carregar().fortemaisExecutivo.licitacoes[0].objeto'),'Reforma da praça');
  q('article button').click();
  campo('objeto').value = 'Rascunho';
  q('form').oninput();
  ctx.localStorage.setItem = () => {throw Error('quota');};
  gravar();
  assert.equal(run('E.fortemaisExecutivo.licitacoes[0].objeto'),'Reforma da praça');
  assert.equal(campo('objeto').value,'Rascunho');
  assert.equal(run('fmPodeNavegar()'),false);
});
