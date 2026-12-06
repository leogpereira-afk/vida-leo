import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function app(){
  const a=setup();
  for(const nome of ['saude-modelo','saude-medicamentos','saude-painel']){
    a.run(readFileSync(new URL('../publico/'+nome+'.js',import.meta.url),'utf8'));
  }
  a.run(`
    atual='saude';
    const telaMedicamentosTeste=document.getElementById('main');
    tela=()=>saudePainel(telaMedicamentosTeste);
    E.gastos=[];E.consultas=[];E.peso=[];
    E.tratamentos=[
      {id:'plano',tipo:'Plano de tratamento',oque:'Plano demonstrativo',status:'Em andamento'},
      {id:'ativo',tipo:'Medicamento',oque:'Item A',status:'Em andamento',origemTratamentoId:'plano',
        unidade:'cápsula',estoqueInicial:0,compras:[],usos:[]},
      {id:'pausado',tipo:'Medicamento',oque:'Item B',status:'Pausado',origemTratamentoId:'plano',
        unidade:'comprimido',estoqueInicial:0,compras:[],usos:[]},
      {id:'suplemento',tipo:'Suplemento',oque:'Item C',status:'Contínuo',origemTratamentoId:'plano',
        unidade:'cápsula',estoqueInicial:10,compras:[],usos:[]}
    ];
    SaudeUI.area='medicamentos'; tela();
  `);
  return a;
}

function botao(raiz,rotulo){
  const encontrado=[...raiz.querySelectorAll('button')].find(b=>b.textContent.includes(rotulo));
  assert.ok(encontrado,'Botão '+rotulo);
  return encontrado;
}

function definirSelecao(campo,valor){
  const opcao=[...campo.options].find(o=>o.value===valor);
  assert.ok(opcao,'Opção '+valor);
  opcao.selected=true;
  campo.dispatchEvent(new campo.ownerDocument.defaultView.Event('change',{bubbles:true}));
}

function idsVisiveis(document){
  return [...document.querySelectorAll('.sui-meds button[data-medicamento-id]')]
    .map(b=>b.dataset.medicamentoId).sort();
}

function salvarFormulario(formulario){
  formulario.onsubmit({preventDefault(){}});
  assert.equal(formulario.querySelector('[role=alert]').textContent,'');
}

test('Medicamentos cruza categoria e situação consultando os itens originais',()=>{
  const {document,run}=app(),antes=run('JSON.stringify(E)');
  assert.deepEqual(idsVisiveis(document),['ativo','suplemento']);
  botao(document.querySelector('.sui-meds'),'Suplementos').click();
  assert.deepEqual(idsVisiveis(document),['suplemento']);
  botao(document.querySelector('.sui-meds'),'Medicamentos').click();
  definirSelecao(document.querySelector('select[aria-label="Situação do item"]'),'Pausado');
  assert.deepEqual(idsVisiveis(document),['pausado']);
  definirSelecao(document.querySelector('select[aria-label="Situação do item"]'),'Todas');
  assert.deepEqual(idsVisiveis(document),['ativo','pausado']);
  assert.equal(run('JSON.stringify(E)'),antes);
});

test('compra nova fica no mesmo item ao abrir Tratamentos e voltar ao medicamento',()=>{
  const {document,run}=app();
  document.querySelector('button[data-medicamento-id="ativo"]').click();
  botao(document.querySelector('.sui-meds-detalhe'),'Registrar compra').click();
  const formulario=document.querySelector('.modal .trat-form');
  for(const [nome,valor] of Object.entries({
    data:'2024-02-12',marca:'Laboratório de teste',quantidade:'20',valor:'56.78',local:'Fornecedor de teste'
  })) formulario.querySelector('[name='+nome+']').value=valor;
  salvarFormulario(formulario);
  const checarDados=regiao=>{
    const texto=regiao.textContent;
    assert.match(texto,/12\/02\/2024/);
    assert.match(texto,/56,78/);
    assert.match(texto,/Fornecedor de teste/);
  };
  checarDados(document.querySelector('.sui-meds-detalhe'));
  const compra=run("JSON.stringify(E.tratamentos.find(t=>t.id==='ativo').compras[0])");
  botao(document.querySelector('.sui-meds-detalhe'),'Abrir em Tratamentos').click();
  assert.equal(document.querySelector('#main').dataset.saudeArea,'tratamentos');
  assert.equal(run('tratamentoSelecionado'),'ativo');
  assert.equal(run('tratamentoGrupoSelecionado'),'plano');
  const movimentos=document.querySelectorAll('.trat-detalhe .trat-historico');
  assert.equal(movimentos.length,1);
  checarDados(movimentos[0]);
  botao(document.querySelector('.sui-nav'),'Medicamentos').click();
  if(!document.querySelector('.sui-meds-detalhe'))
    document.querySelector('button[data-medicamento-id="ativo"]').click();
  checarDados(document.querySelector('.sui-meds-detalhe'));
  assert.equal(run('JSON.stringify(E.tratamentos.flatMap(t=>t.compras||[]))'),'['+compra+']');
});

test('pausar o cadastro altera a situação e mantém o histórico consultável',()=>{
  const {document,run}=app();
  run(`E.tratamentos.find(t=>t.id==='ativo').compras=[{id:'anterior',data:'2023-03-12',
    local:'Origem do histórico',valor:19.90,quantidade:10,marca:'Exemplo'}]; tela()`);
  document.querySelector('button[data-medicamento-id="ativo"]').click();
  botao(document.querySelector('.sui-meds-detalhe'),'Editar cadastro').click();
  const formulario=document.querySelector('.modal .trat-form');
  definirSelecao(formulario.querySelector('[name=status]'),'Pausado');
  salvarFormulario(formulario);
  assert.equal(run("E.tratamentos.find(t=>t.id==='ativo').status"),'Pausado');
  if(document.querySelector('.sui-meds-detalhe')) botao(document.querySelector('.sui-meds'),'Voltar à lista').click();
  definirSelecao(document.querySelector('select[aria-label="Situação do item"]'),'Pausado');
  document.querySelector('button[data-medicamento-id="ativo"]').click();
  const detalhe=document.querySelector('.sui-meds-detalhe');
  const historico=detalhe.querySelector('.sui-meds-historico');
  assert.match(historico.querySelector('[data-movimento="Compra"]').textContent,/Origem do histórico/);
  assert.match(historico.querySelector('[data-movimento="Compra"]').textContent,/12\/03\/2023/);
  assert.match(historico.querySelector('[data-movimento="Situação"]').textContent,/Em andamento.*Pausado/);
  assert.equal(run("E.tratamentos.find(t=>t.id==='ativo').compras.length"),1);
  assert.equal(run("E.tratamentos.find(t=>t.id==='ativo').compras[0].id"),'anterior');
});
