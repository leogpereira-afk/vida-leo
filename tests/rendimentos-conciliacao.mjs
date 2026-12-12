import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function app() {
  const a = setup();
  a.run(`
    const entrada = {id:'pix',date:'2025-03-02',desc:'Crédito <b>da empresa</b>',account:'conta',kind:'revisar',amount:-16452};
    E.gastosPainel = {
      accounts:[{id:'conta',type:'banco',name:'Banco Teste'},{id:'cartao',type:'cartao',name:'Cartão'}],
      movimentos:[entrada, {...entrada,id:'debito',amount:16452}, {...entrada,id:'outroAno',date:'2024-12-05'},
        {...entrada,id:'oculto'}, {...entrada,id:'cc',account:'cartao'}, {...entrada,id:'repasse',kind:'transferencia'},
        {...entrada,id:'estorno',kind:'estorno'}, {...entrada,id:'invalido',amount:-0.1}],
      idsForaGastosPessoais:['oculto']
    };
    const renda = {id:'r1',valor:164.52,data:'2025-03-02',empresa:'Exemplo',natureza:'recorrente'};
    E.rendimentos = [renda, {...renda,id:'r2',natureza:'permuta'}, {...renda,id:'r3',situacao:'Previsto'}];
    const raiz = document.createElement('div');
    document.getElementById('main').appendChild(raiz);
    const desenhar = () => {raiz.replaceChildren();RendimentosConciliacao.render(raiz,{ano:2025,atualizar:desenhar})};
    desenhar();
  `);
  return {...a, root:a.run('raiz')};
}

const botao = (root, nome) => [...root.querySelectorAll('button')].find(b=>b.textContent.trim()===nome);

test('créditos bancários seguem o sinal em centavos, o período e as exclusões de Gastos', () => {
  const {run,root} = app();
  assert.equal(root.querySelectorAll('[data-credito]').length,1);
  assert.match(root.textContent,/164,52/);
  assert.equal(root.querySelector('[data-credito] b'),null);
  assert.match(root.textContent,/Crédito <b>da empresa<\/b>/);
  assert.match(root.textContent,/Já há rendimento com esta data e valor/);
  assert.equal(run('RendimentosConciliacao.entradas(E,{anos:[2025], meses:[4]}).length'),0);
  assert.equal(run('RendimentosConciliacao.entradas(E,{ano:2024}).length'),1);
  assert.deepEqual(Array.from(run('RendimentosConciliacao.entradas(E,{ano:2025}).map(x=>x.status)')),['pendente','repasse']);
});

test('vínculo e desfazer preservam extrato e lançamento, sem duplicação nem vínculo a permuta ou previsão', () => {
  const {run,document,root} = app();
  const antes = run('JSON.stringify([E.gastosPainel,E.rendimentos])');
  botao(root,'Vincular').click();
  const modal = document.querySelector('#modais .mcorpo');
  assert.equal(modal.querySelectorAll('[data-rendimento]').length,1);
  modal.querySelector('[data-rendimento]').click();
  assert.equal(run('RendimentosConciliacao.conciliado(E, renda)'),true);
  assert.equal(run('E.rendimentosConciliacao.length'),1);
  assert.equal(run('JSON.stringify([E.gastosPainel,E.rendimentos])'),antes);
  assert.throws(()=>run("RendimentosConciliacao.validarRegistro(E, {...renda,valor:99})"),/valor/i);
  assert.throws(()=>run("RendimentosConciliacao.validarRegistro(E, {...renda,id:'novo',movimentoId:'pix'})"),/vinculado/i);
  root.querySelector('[data-situacao=conciliado]').click();
  botao(root,'Desfazer vínculo').click();
  assert.equal(run('RendimentosConciliacao.conciliado(E, renda)'),false);
  assert.equal(run('JSON.stringify([E.gastosPainel,E.rendimentos])'),antes);
});

test('repasse não gera receita e pode ser desfeito, sem alterar uma transferência do extrato', () => {
  const {run,root} = app();
  const antes = run('JSON.stringify([E.gastosPainel,E.rendimentos])');
  const marcar = botao(root,'Transferência / repasse');
  marcar.click();
  marcar.click();
  assert.equal(run('E.rendimentosConciliacao.length'),1);
  assert.throws(()=>run("RendimentosConciliacao.validarRegistro(E, {...renda,movimentoId:'pix'})"),/repasse/);
  root.querySelector('[data-situacao=repasse]').click();
  assert.equal(root.querySelectorAll('[data-credito]').length,2);
  botao(root,'Desfazer marcação').click();
  assert.equal(run('E.rendimentosConciliacao.length'),0);
  assert.equal(run('JSON.stringify([E.gastosPainel,E.rendimentos])'),antes);
});

test('criação abre só um rascunho e bloqueia reuso após salvar, até desfazer o vínculo', () => {
  const {run,root} = app();
  run('let rascunho;modalRendimento=(x,novo)=>{if(novo)rascunho=x}');
  botao(root,'Criar rendimento').click();
  assert.equal(run('rascunho.movimentoId'),'pix');
  assert.equal(run('rascunho.valor'),164.52);
  assert.equal(run('E.rendimentos.length'),3);
  run("Object.assign(rascunho,{natureza:'extraordinario'});RendimentosConciliacao.validarRegistro(E,rascunho);E.rendimentos.push(rascunho);desenhar()");
  assert.equal(run('RendimentosConciliacao.conciliado(E,rascunho)'),true);
  assert.throws(()=>run("RendimentosConciliacao.validarRegistro(E, {...rascunho,id:'outro'})"),/vinculado/);
  assert.throws(()=>run("RendimentosConciliacao.validarRegistro(E, {...rascunho,natureza:'repasse'})"),/dinheiro/);
  root.querySelector('[data-situacao=conciliado]').click();
  botao(root,'Desfazer vínculo').click();
  assert.equal(run('E.rendimentos.length'),4);
  assert.equal(run('E.rendimentos.at(-1).movimentoId'),undefined);
});

test('falha de armazenamento desfaz o vínculo e preserva a versão local do estado', () => {
  const {run,root} = app();
  run("guardarEstadoLocal=()=>{throw Error('Sem espaço')}");
  const antes = run('JSON.stringify(E)');
  botao(root,'Transferência / repasse').click();
  assert.equal(run('JSON.stringify(E)'),antes);
  assert.match(root.querySelector('[role=alert]').textContent,/Sem espaço/);
});

test('crédito arquivado deixa de aparecer e vínculo órfão pode ser desfeito sem restaurar o crédito', () => {
  const {run,root} = app();
  run("renda.movimentoId='pix';E.gastosPainel.idsForaGastosPessoais.push('pix');desenhar()");
  assert.equal(run('RendimentosConciliacao.conciliado(E,renda)'),false);
  assert.doesNotMatch(root.textContent,/Crédito <b>da empresa/);
  assert.match(root.textContent,/Vínculos sem crédito no extrato/);
  assert.throws(()=>run("RendimentosConciliacao.validarRegistro(E,renda)"),/ausente/);
  botao(root,'Desfazer vínculo').click();
  assert.equal(run('renda.movimentoId'),undefined);
  assert.equal(run("E.gastosPainel.idsForaGastosPessoais.includes('pix')"),true);
  assert.doesNotThrow(()=>run("RendimentosConciliacao.validarRegistro(E,renda)"));
});
