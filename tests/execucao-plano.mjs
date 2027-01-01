import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function abrir(){
  const app=setup();
  app.run(`const mockCache=new Map();localStorage.getItem=k=>mockCache.get(k)??null;localStorage.setItem=(k,v)=>mockCache.set(k,v);E.planoAno=[
    {id:'p1',ano:2031,area:'Casa',oque:'Contrato',status:'Ideia',roteiro:{passos:['Assinar','Conferir']}},
    {id:'p2',ano:2031,area:'Casa',oque:'Visita',status:'Fazendo'},
    {id:'p3',ano:2032,area:'Casa',oque:'Outra',status:'Ideia'}
  ];
  E.planejamentoEmpresas=[{id:'e',ano:2031,empresaNome:'Loja',objetivos:[{titulo:'Fluxo',acoes:[
    {id:'c',oque:'Pedido',status:'Travada',travaPor:'Material'}
  ]}]}];
  filtro.planoAno=2031;filtro.guiaAba='execucao';atual='guia';tela();`);
  const clicar=(i,on)=>{
    const ck=app.document.querySelectorAll('#guia-execucao input[type=checkbox]')[i];
    assert.ok(ck,'Caixa de execução '+i);
    ck.checked=on;ck.onchange();
  };
  return {...app,clicar};
}
test('Execução: as etapas contam como um objetivo e podem ser desfeitas separadamente',()=>{
  const {document,run,clicar}=abrir();
  const total=()=>document.querySelector('#guia-execucao .ex-progresso span').textContent;
  assert.equal(total(),'0 de 3 concluídos');
  clicar(0,true);
  assert.equal(run('E.planoAno[0].status'),'Fazendo');
  clicar(1,true);
  assert.equal(total(),'1 de 3 concluídos');
  assert.equal(run("lerEstadoLocal().planoAno[0].status"),'Feito');
  clicar(0,false);
  assert.equal(run("E.planoAno[0].status"),'Fazendo');
  assert.equal(document.querySelectorAll('#guia-execucao input')[1].checked,true);
  clicar(1,false);
  assert.equal(run("E.planoAno[0].status"),'Ideia');
  clicar(2,true);clicar(2,false);
  assert.equal(run("E.planoAno[1].status"),'Fazendo');
  assert.equal(run("E.planoAno[2].status"),'Ideia');
});
test('Execução: atualiza o plano empresarial, restaura a trava e respeita o encerramento',()=>{
  const {document,run,clicar}=abrir();
  clicar(3,true);
  assert.equal(run('resumoEstrategia(E.planejamentoEmpresas[0]).pct'),100);
  clicar(3,false);
  assert.equal(run('E.planejamentoEmpresas[0].objetivos[0].acoes[0].travaPor'),'Material');
  run('E.planejamentoEmpresas[0].encerrado=true;tela()');
  assert.ok(document.querySelectorAll('#guia-execucao input')[3].disabled);
  clicar(3,true);
  assert.equal(run('resumoEstrategia(E.planejamentoEmpresas[0]).travadas.length'),1);
});
