import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function abrir(extra={}, novo=true) {
  const a=setup();
  a.ctx.ficha={id:'teste',data:'2026-01-30',empresa:'Aplicação',valor:1250.55,...extra};
  a.run(`
    tela=()=>{};
    E.config.instituicoes=['BT','Banco local','BTG','btg','bt '];
    E.rendimentos=${novo?'[]':'[ficha]'};
    modalRendimento(ficha, ${novo});
  `);
  return formulario(a);
}

function formulario(a) {
  const form=a.document.querySelector('.ff-form');
  const campo=nome=>form.querySelector('[name="'+nome+'"]');
  const escolher=(nome,valor)=>{
    const select=campo(nome);
    const option=[...select.options].find(x=>x.value===valor);
    assert.ok(option,'Opção indisponível em '+nome+': '+valor);
    option.selected=true;
    select.dispatchEvent(new a.document.defaultView.Event('change',{bubbles:true}));
  };
  const gravar=()=>form.onsubmit({preventDefault(){}});
  const estado=()=>JSON.parse(a.run('JSON.stringify([E.rendimentos,E.config.instituicoes,E._mt])'));
  return {...a,form,campo,escolher,gravar,estado};
}

test('ficha de ganhos exige opções fechadas e ignora bt sem alterar o catálogo ao abrir',()=>{
  const a=abrir();
  for(const chave of ['tipo','instituicao','natureza']){
    assert.equal(a.campo(chave).tagName,'SELECT');
    assert.equal(a.campo(chave).required,true);
    assert.equal(a.campo(chave).value,'');
  }
  const instituicoes=[...a.campo('instituicao').options].map(x=>x.value.toLowerCase());
  assert.ok(!instituicoes.includes('bt'));
  assert.equal(new Set(instituicoes).size,instituicoes.length);
  const antes=a.estado();
  a.gravar();
  assert.deepEqual(a.estado(),antes);
  assert.match(a.form.querySelector('[role=alert]').textContent,/preencha/i);
  assert.equal(a.campo('irpf').value,'');
});

test('novo ganho grava valor, forma e IRPF e remove somente o bt inválido do catálogo',()=>{
  const a=abrir();
  a.escolher('tipo','Pró-labore');
  a.escolher('instituicao','Banco local');
  a.escolher('natureza','recorrente');
  a.escolher('irpf','tributavel');
  assert.match(a.form.querySelector('[data-forma-rendimento]').textContent,/Dinheiro/);
  a.gravar();
  assert.equal(a.estado()[0][0].natureza,'recorrente');
  assert.equal(a.estado()[0][0].irpf,'tributavel');
  assert.equal(a.estado()[0][0].forma,'dinheiro');
  assert.equal(a.estado()[0][0].valor,1250.55);
  assert.deepEqual(a.estado()[1],['Banco local','BTG','btg']);
});

test('um legado com variação no tipo preserva seus dados até a gravação e mantém os vínculos',()=>{
  const extra={tipo:'Investimentos',instituicao:'Banco legado',vinculoExterno:{id:'externo'},obs:'Nota'};
  const a=abrir(extra,false);
  assert.equal(a.campo('tipo').value,'Investimento');
  assert.equal(a.campo('instituicao').value,'Banco legado');
  assert.equal(a.estado()[0][0].tipo,'Investimentos');
  a.escolher('natureza','recorrente');
  a.campo('obs').value='Conferido';
  a.gravar();
  const [registro]=a.estado()[0];
  assert.equal(registro.tipo,'Investimento');
  assert.equal(registro.obs,'Conferido');
  assert.equal(registro.instituicao,'Banco legado');
  assert.deepEqual(registro.vinculoExterno,extra.vinculoExterno);
});

test('uma falha de persistência restaura a classificação, os dados e o catálogo de instituições',()=>{
  const a=abrir({tipo:'Pró-Labore',instituicao:'Banco local'},false);
  const antes=a.estado();
  a.escolher('natureza','recorrente');
  a.escolher('irpf','isento');
  a.ctx.localStorage.setItem=()=>{throw Error('Falha no armazenamento')};
  a.gravar();
  assert.match(a.form.querySelector('[role=alert]').textContent,/armazenamento/i);
  assert.deepEqual(a.estado(),antes);
});

test('uma permuta pode ser registrada sem banco e sem enquadramento fiscal',()=>{
  const a=abrir();
  a.escolher('tipo','Permuta');
  a.escolher('natureza','permuta');
  a.escolher('instituicao','Sem instituição');
  assert.match(a.form.querySelector('[data-forma-rendimento]').textContent,/Permuta/);
  a.gravar();
  const [registro]=a.estado()[0];
  assert.equal(registro.forma,'permuta');
  assert.equal(registro.irpf,'');
});

test('duplicação descarta o identificador do crédito anterior',()=>{
  const a=abrir({_raDuplicado:true,movimentoId:'m-10',tipo:'Aluguel',instituicao:'Banco local',natureza:'recorrente'});
  a.gravar();
  assert.equal(a.estado()[0].length,1);
  assert.equal(Object.hasOwn(a.estado()[0][0],'movimentoId'),false);
});

test('a sugestão de natureza acompanha o tipo até o usuário escolher uma natureza',()=>{
  const a=abrir();
  a.escolher('tipo','Pró-labore');
  assert.equal(a.campo('natureza').value,'recorrente');
  a.escolher('tipo','Permuta');
  assert.equal(a.campo('natureza').value,'permuta');
  a.escolher('tipo','Outro');
  assert.equal(a.campo('natureza').value,'');
  a.escolher('natureza','extraordinario');
  a.escolher('tipo','Aluguel');
  assert.equal(a.campo('natureza').value,'extraordinario');
});

test('é preciso substituir a instituição inválida sem perder o tipo legado da ficha',()=>{
  const a=abrir({tipo:'Tipo antigo',instituicao:'bt',empresa:'Origem antiga'},false);
  const antes=a.estado();
  assert.equal(a.campo('tipo').value,'Tipo antigo');
  assert.equal(a.campo('instituicao').value,'');
  assert.equal(a.campo('natureza').value,'');
  assert.equal(a.run("opcoesRendimento().tipos.includes('Tipo antigo')"),false);
  a.escolher('natureza','repasse');
  a.gravar();
  assert.match(a.form.querySelector('[role=alert]').textContent,/instituição/);
  assert.deepEqual(a.estado(),antes);
  a.escolher('instituicao','BTG');
  a.gravar();
  const [registro]=a.estado()[0];
  assert.equal(registro.tipo,'Tipo antigo');
  assert.equal(registro.instituicao,'BTG');
  assert.equal(registro.forma,'repasse');
});

test('o catálogo é validado também no salvamento',()=>{
  const a=abrir({tipo:'Pró-labore',instituicao:'BTG',natureza:'recorrente'});
  const antes=a.estado();
  a.campo('instituicao').innerHTML='<option selected value="bt">bt</option>';
  a.gravar();
  assert.match(a.form.querySelector('[role=alert]').textContent,/instituição na lista/);
  assert.deepEqual(a.estado(),antes);
});

test('uma mudança concorrente na forma de recebimento não é sobrescrita pela ficha aberta',()=>{
  const a=abrir({tipo:'Aluguel',natureza:'recorrente',forma:'dinheiro',instituicao:'BTG'},false);
  a.run("E.rendimentos[0].forma='permuta'");
  const antes=a.estado();
  a.campo('obs').value='Ainda não conferido';
  a.gravar();
  assert.deepEqual(a.estado(),antes);
  assert.match(a.form.querySelector('[role=alert]').textContent,/forma mudou/);
});

test('crédito conciliado permanece vinculado e impede salvar uma permuta ou valor divergente',()=>{
  for(const novo of [true,false]){
    const a=abrir({movimentoId:'m-10',tipo:'Investimento',instituicao:'BTG Pactual',natureza:'recorrente'},novo);
    a.run("E.gastosPainel={movimentos:[{id:'m-10',date:'2026-01-30',amount:-125055,kind:'entrada',account:'banco:teste'}]}");
    const antes=a.estado();
    assert.equal(a.campo('instituicao').value,'BTG');
    a.escolher('natureza','permuta');
    a.gravar();
    assert.match(a.form.querySelector('[role=alert]').textContent,/dinheiro/);
    assert.deepEqual(a.estado(),antes);
    a.escolher('natureza','recorrente');
    a.campo('valor').value='100,00';
    a.gravar();
    assert.match(a.form.querySelector('[role=alert]').textContent,/valor/);
    assert.deepEqual(a.estado(),antes);
    a.campo('valor').value='1250,55';
    a.campo('obs').value='Conferido';
    a.gravar();
    const [registro]=a.estado()[0];
    assert.equal(registro.movimentoId,'m-10');
    assert.equal(registro.obs,'Conferido');
    assert.equal(registro.instituicao,'BTG');
    assert.equal(a.run('RendimentosConciliacao.conciliado(E,E.rendimentos[0])'),true);
  }
});

test('Criar rendimento abre a ficha com os dados do crédito e só vincula após salvar',()=>{
  const app=setup();
  app.run(`
    tela=()=>{};
    E.rendimentos=[];
    E.config.empresas=['Fonte de teste'];
    E.gastosPainel={
      accounts:[{id:'banco',type:'banco',name:'BTG Pactual · Conta fictícia'}],
      movimentos:[{id:'pix',date:'2025-12-01',amount:-12345,kind:'entrada',account:'banco',desc:'PIX de teste'}]
    };
    RendimentosConciliacao.render(document.getElementById('main'));
  `);
  const extrato=app.run('JSON.stringify(E.gastosPainel)');
  [...app.document.querySelectorAll('[data-credito] button')].find(b=>b.textContent==='Criar rendimento').click();
  const a=formulario(app);
  assert.equal(a.campo('empresa').value,'');
  assert.equal(a.campo('instituicao').value,'BTG');
  assert.equal(a.campo('valor').value,'123,45');
  assert.equal(a.campo('obs').value,'PIX de teste');
  assert.equal(a.estado()[0].length,0);
  a.escolher('empresa','Fonte de teste');
  a.escolher('tipo','Aluguel');
  a.gravar();
  assert.equal(a.estado()[0].length,1);
  assert.equal(a.estado()[0][0].movimentoId,'pix');
  assert.equal(a.run('RendimentosConciliacao.entradas(E)[0].status'),'conciliado');
  assert.equal(a.run('JSON.stringify(E.gastosPainel)'),extrato);
});
