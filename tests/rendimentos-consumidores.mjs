import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

test('Início calcula ganhos do mês e saldo dos seis meses com recebidos e ajustes',()=>{
  const a=setup();
  a.run(`E.rendimentos=[
    {id:'r',data:mesAtual()+'-01',natureza:'recorrente',valor:100},
    {id:'a',data:mesAtual()+'-01',natureza:'recorrente',valor:-7},
    {id:'p',data:mesAtual()+'-01',natureza:'recorrente',valor:40,situacao:'Previsto'}
  ];E.gastos=[{id:'g',mes:mesAtual(),valor:20,oque:'Material',classe:'Casa'}];
  atual='inicio';tela();`);
  const ganho=()=>a.document.querySelector('[data-kpi=rendimentos] .val').textContent;
  const saldo=()=>[...a.document.querySelectorAll('[data-bid=ini-dash] svg rect title')].at(-1).textContent;
  assert.equal(ganho(),a.run('brl(93)'));assert.ok(saldo().endsWith(a.run('brl(73)')));
  a.run("E.rendimentos[2].situacao='Registrado';tela()");
  assert.equal(ganho(),a.run('brl(133)'));assert.ok(saldo().endsWith(a.run('brl(113)')));
});

test('Gastos não estima outra mensalidade por um mês que contém apenas previsão de rendimento',()=>{
  const a=setup();
  a.run(`E.rendimentos=[{id:'r',data:'2023-01-15',valor:100},{id:'p',data:'2023-02-15',valor:100,situacao:'Previsto'}];
  E.gastos=[];E.assinaturas=[];E.seguros=[];E.planos=[];E.casa=[{id:'c',item:'Conta exemplo',valor:30}];
  atual='gastos';filtro.gastosMes='todos';tela();`);
  const soma=()=>a.document.querySelector('[data-bid=gt-classe] svg rect title').textContent;
  assert.ok(soma().endsWith(a.run('brl(30)')),soma());
  a.run("E.rendimentos[1].situacao='Registrado';tela()");
  assert.ok(soma().endsWith(a.run('brl(60)')),soma());
});

test('Conexões da empresa soma apenas registrados e inclui a previsão depois do recebimento',()=>{
  const a=setup();
  a.run(`E.empresasPJ=[{id:'pj',nome:'Empresa de teste'}];E.rendimentos=[
    {id:'r',empresaId:'pj',data:'2023-01-01',valor:18},
    {id:'p',empresaId:'pj',data:'2023-02-01',valor:20,situacao:'Previsto'},
    {id:'outro',empresaId:'outra-pj',data:'2023-01-01',valor:200}
  ];filtro.empresaId='pj';filtro.empresaAba='referencias';atual='empresas';tela();`);
  const conexoes=()=>a.document.querySelector('#empresa-conexoes').textContent;
  assert.ok(conexoes().includes(a.run('brl(18)')+' · lançamentos registrados'));
  a.run("E.rendimentos[1].situacao='Registrado';tela()");
  assert.ok(conexoes().includes(a.run('brl(38)')+' · lançamentos registrados'));
});
