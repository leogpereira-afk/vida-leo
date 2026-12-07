import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

const registros=[
  {id:'primeiro',data:'2024-01-31',empresa:'Fonte A',tipo:'Juros',instituicao:'Banco A',valor:50,obs:'Primeira parcela'},
  {id:'segundo',data:'2024-02-20',empresa:'Fonte A',tipo:'Juros',instituicao:'Banco A',valor:-10,obs:'Ajuste'},
  {id:'outro',data:'2024-01-31',empresa:'Fonte B',tipo:'Juros',instituicao:'Banco B',valor:75},
  {data:'2024-01-02',empresa:'Fonte A',tipo:'Juros',instituicao:'Banco A',valor:0},
  {id:'anual',data:'2024-12-31',empresa:'Fonte A',tipo:'Juros',instituicao:'Banco A',granularidade:'anual',valor:145},
];
function app(estado={},dados=registros){
  const a=setup();
  a.run(`E.rendimentos=${JSON.stringify(dados)};E.rendHist={};filtro.rendAno=2024;atual='rendimentos';tela();
    Object.assign(RendimentosUI.estado(),${JSON.stringify({aba:'graficos',anos:[2024],meses:[],dashboard:'todos',...estado})});tela()`);
  return a;
}
const botao=(no,texto)=>[...no.querySelectorAll('button')].find(b=>b.textContent===texto);

test('índice cobre os sete grupos e cada gráfico, abre o escolhido e preserva o recorte',()=>{
  const a=app({empresas:['Fonte A']});
  const indice=a.document.querySelector('.db-indice select');
  const cards=a.document.querySelectorAll('[data-db-modelo]');
  const grupos=a.document.querySelectorAll('.db-todos-grupo');
  assert.equal(indice.querySelectorAll('optgroup').length,7);
  assert.equal(indice.querySelectorAll('option').length,1+grupos.length+cards.length);
  const card=a.document.querySelector('[data-db-modelo="qualidade-meses"]');
  const h=card.querySelector('h3');
  let foco=false,salto=false;
  h.focus=()=>{foco=true};h.scrollIntoView=()=>{salto=true};
  botao(card,'Recolher').onclick();
  Object.defineProperty(indice,'value',{value:'qualidade-meses'});
  indice.onchange();
  assert.ok(foco&&salto);
  assert.equal(card.querySelector('.db-card-body').hidden,false);
  assert.equal(a.run('RendimentosUI.estado().dashboard'),'todos');
  const total=a.run('RendimentosUI.exportData().length');
  botao(card.closest('.db-todos-grupo'),'Abrir painel individual').onclick();
  assert.equal(a.run('RendimentosUI.estado().dashboard'),'qualidade');
  assert.equal(a.run('RendimentosUI.estado().empresas[0]'),'Fonte A');
  assert.ok(a.run('RendimentosUI.exportData().length')<total);
});

test('pontos mostram o valor ao receber foco e matrizes mostram reais e lacunas na tabela',()=>{
  const a=app({dashboard:'panorama',empresas:['Fonte A']});
  const card=a.document.querySelector('[data-db-modelo="panorama-evolucao"]');
  const pontos=card.querySelectorAll('[data-db-ponto]');
  const leitura=card.querySelector('.db-leitura');
  for(const ponto of pontos){
    ponto.dispatchEvent(new a.document.defaultView.Event('focusin',{bubbles:true}));
    assert.equal(leitura.textContent,ponto.getAttribute('aria-label'));
  }
  a.run("RendimentosUI.estado().dashboard='qualidade';tela()");
  const matriz=a.document.querySelector('[data-db-modelo="qualidade-meses"]');
  assert.equal(matriz.querySelector('.db-dados'),null);
  const trocar=botao(matriz,'Tabela');
  assert.ok(!trocar.closest('details'));
  trocar.onclick();
  assert.match(matriz.querySelector('.db-dados').textContent,/R\$\s*50,00/);
  assert.match(matriz.querySelector('.db-dados').textContent,/Sem informação/);
  assert.equal(trocar.getAttribute('aria-pressed'),'true');
  trocar.onclick();
  assert.equal(matriz.querySelector('.db-figura').hidden,false);
});

test('a lista lateral busca pelo recorte e copia apenas a origem escolhida sem sair dos gráficos',()=>{
  const a=app({dbInstituicao:'Banco A'});
  a.document.querySelector('.db-atalho-copiar').onclick();
  const modal=a.document.querySelector('.db-detalhe');
  const disponiveis=()=>[...modal.querySelectorAll('[data-ra-proximo-mes]')].map(b=>b.dataset.raProximoMes);
  assert.deepEqual(disponiveis(),['segundo','primeiro']);
  const campo=modal.querySelector('input');
  campo.value='primeira parcela';campo.oninput();
  assert.deepEqual(disponiveis(),['primeiro']);
  const copiar=modal.querySelector('[data-ra-proximo-mes]');copiar.onclick();
  assert.equal(a.run('E.rendimentos.at(-1).data'),'2024-02-29');
  assert.equal(a.run('E.rendimentos.at(-1).copiadoDeId'),'primeiro');
  assert.equal(a.run('E.rendimentos.at(-1).situacao'),'Previsto');
  assert.equal(a.run('RendimentosUI.estado().aba'),'graficos');
  assert.ok(modal.isConnected&&copiar.disabled);
  copiar.onclick();assert.equal(a.run('E.rendimentos.length'),registros.length+1);
});

test('detalhe de um ponto oferece a ação só às suas origens identificadas',()=>{
  const a=app({dashboard:'panorama',empresas:['Fonte A']});
  a.document.querySelector('[data-db-modelo="panorama-evolucao"] [data-db-ponto]').onclick();
  const modal=a.document.querySelector('.db-detalhe');
  assert.equal(modal.querySelectorAll('.db-lista-registros li').length,2);
  const buttons=modal.querySelectorAll('[data-ra-proximo-mes]');
  assert.equal(buttons.length,1);assert.equal(buttons[0].dataset.raProximoMes,'primeiro');
  buttons[0].onclick();
  assert.equal(a.run('E.rendimentos.at(-1).valor'),50);
  assert.ok(buttons[0].disabled);
});

test('lista do atalho pagina as origens e uma busca reinicia na primeira página',()=>{
  const dados=Array.from({length:21},(_,i)=>({...registros[0],id:'sintetico-'+i,obs:'Parcela de teste '+i}));
  const a=app({},dados);a.document.querySelector('.db-atalho-copiar').onclick();
  const modal=a.document.querySelector('.db-detalhe');
  assert.equal(modal.querySelectorAll('.db-lista-registros li').length,20);
  botao(modal,'Próxima').onclick();assert.equal(modal.querySelectorAll('.db-lista-registros li').length,1);
  const campo=modal.querySelector('input');
  campo.value='inexistente';campo.oninput();
  assert.match(modal.querySelector('.db-vazio').textContent,/Nenhum lançamento encontrado/);
  campo.value='';campo.oninput();assert.equal(modal.querySelectorAll('.db-lista-registros li').length,20);
});
