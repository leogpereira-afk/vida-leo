import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function acervo(){
  const {run,document}=setup();
  run("E.livros=[];atual='inicio';tela()");
  const painel=()=>document.querySelector('.lv-inicio');
  const botao=(texto,raiz=painel())=>{
    const b=[...raiz.querySelectorAll('button')].find(b=>b.textContent.trim()===texto);
    assert.ok(b,'Botão ausente: '+texto);
    b.click();
  };
  const campo=k=>document.querySelector('.lv-form [name="'+k+'"]');
  const enviar=()=>document.querySelector('form.lv-form').onsubmit({preventDefault(){}});
  return {run,document,painel,botao,campo,enviar};
}

test('Livros no Início: cadastrar, emprestar, devolver e emprestar novamente mantém a leitura e o histórico',()=>{
  const {run,document,painel,botao,campo,enviar}=acervo();
  botao('+ Livro');campo('titulo').value='Livro de teste';campo('autor').value='Autora';
  campo('nota').value='0';campo('oQueFicou').value='Aprendizado';enviar();
  assert.equal(run('E.livros.length'),1);
  botao('Emprestar');campo('pessoa').value='José Exemplo';campo('dias').value='7';campo('dias').oninput();
  assert.equal(campo('prevista').value,run("livroPrazo(hoje(),7)"));enviar();
  assert.match(painel().textContent,/José Exemplo · 0 dias/);
  assert.equal(run("radar().filter(x=>x.col==='livros'&&x.quando===7).length"),1);
  assert.equal(run("buscarEmTudo('jose exemplo').some(x=>x.x===E.livros[0])"),true);
  botao('Devolver');enviar();
  assert.equal(run("radar().some(x=>x.col==='livros')"),false);
  assert.match(painel().textContent,/Disponível/);
  botao('Emprestar');campo('pessoa').value='Maria Exemplo';enviar();
  assert.equal(run('E.livros[0].emprestimos.length'),2);
  assert.equal(run('E.livros[0].emprestimos[0].devolucao===hoje()'),true);
  assert.equal(run('livroAtivo(E.livros[0]).pessoa'),'Maria Exemplo');
  assert.equal(run('E.livros[0].nota'),0);
  assert.equal(run('E.livros[0].oQueFicou'),'Aprendizado');
  botao('Ficha');assert.match(document.querySelector('.lv-form').textContent,/Histórico de empréstimos \(1\)/);
  assert.match(document.querySelector('.lv-form').textContent,/José Exemplo/);
  assert.doesNotThrow(()=>run('validarBackup({viagens:[],livros:E.livros})'));
});

test('Livros: rascunho, cancelamento e cadastro antigo não alteram o acervo sem confirmação',()=>{
  const {run,document,botao,campo,enviar}=acervo();
  botao('+ Livro');campo('titulo').value='   ';enviar();
  assert.equal(run('E.livros.length'),0);
  botao('Cancelar',document.querySelector('.lv-form'));
  run("E.livros=[{id:'antigo',titulo:'Título anterior',status:'Lido',obs:'Legado'}];tela()");
  botao('Ver acervo');botao('Emprestar');campo('pessoa').value='  ';enviar();
  assert.equal(run("E.livros[0].emprestimos"),undefined);
  campo('pessoa').value='Pessoa';run("E.livros=structuredClone(E.livros)");enviar();
  assert.match(document.querySelector('.lv-form [role=alert]').textContent,/mudou/);
  assert.equal(run("E.livros[0].obs"),'Legado');
  assert.equal(run("E.livros[0].emprestimos"),undefined);
});

test('Livros: datas civis, prazo opcional, devolução fora do período e filtro de atrasados',()=>{
  const {run,painel,botao}=acervo();
  assert.equal(run("livroDias('2024-02-28','2024-03-01')"),2);
  assert.equal(run("livroPrazo('2025-12-31',1)"),'2026-01-01');
  run("E.livros=[{titulo:'Fora do prazo',emprestimos:[{pessoa:'Pessoa A',saida:'2000-02-01',prevista:'2000-02-02'}]},{titulo:'Prazo livre',emprestimos:[{pessoa:'Pessoa B',saida:'2000-01-01'}]}];tela()");
  assert.match(painel().textContent,/dias de atraso/);
  botao('Ver acervo');botao('Em atraso (1)');
  assert.match(painel().textContent,/Fora do prazo/);
  assert.doesNotMatch(painel().textContent,/Prazo livre/);
  assert.throws(()=>run("livroPrepararDevolucao(E.livros[0],'2000-01-31')"),/devolução/);
  assert.throws(()=>run("livroPrepararEmprestimo({},{pessoa:'X',saida:'2024-03-01',prevista:'2024-02-29'})"),/previsão/);
  assert.throws(()=>run("livroGravador(E.livros[0])(null)"),/devolução/);
});
