import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

const origem={id:'origem',data:'2024-01-31',empresa:'Empresa teste',empresaId:'pj-teste',instituicao:'Banco teste',tipo:'Retirada',valor:-20.5,obs:'Ajuste'};
function app(registros=[origem]){
  const a=setup();
  a.run(`E.rendimentos=${JSON.stringify(registros)};atual='rendimentos';tela();Object.assign(RendimentosUI.estado(),{aba:'lancamentos',anos:[2024],meses:[]});tela();`);
  return a;
}
const base=a=>JSON.parse(a.run('JSON.stringify(E.rendimentos)'));
const copiar=a=>a.document.querySelector('[data-ra-lanc="origem"] [data-ra-proximo-mes]');
const enviar=f=>f.onsubmit({preventDefault(){}});
function classificar(form){[...form.querySelector('[name=natureza]').options].find(o=>o.value==='extraordinario').selected=true}
function situacao(form,valor){
  const opcoes=form.querySelector('[name=situacao]').options;
  [...opcoes].forEach(o=>o.selected=o.value===valor);
}

test('atalho lateral cria uma previsão individual, persistida e excluída dos recebidos mesmo depois da data',()=>{
  const a=app(),historico=a.run('JSON.stringify(E.rendHist)');
  let salvo,propagou=false;
  a.ctx.localStorage.setItem=(key,value)=>{if(key===a.run('CHAVE'))salvo=JSON.parse(value)};
  const inicial=copiar(a);assert.ok(inicial);
  inicial.onclick({stopPropagation(){propagou=true}});
  assert.ok(propagou);assert.equal(a.document.querySelector('[role=dialog]'),null);
  const registros=base(a);assert.equal(registros.length,2);assert.deepEqual(registros[0],origem);
  const x=registros[1];assert.ok(x.id);assert.notEqual(x.id,origem.id);
  assert.deepEqual(x,{...origem,id:x.id,copiadoDeId:origem.id,copiadoParaMes:'2024-02',data:'2024-02-29',situacao:'Previsto'});
  assert.deepEqual(salvo.rendimentos,registros);assert.equal(a.run('JSON.stringify(E.rendHist)'),historico);
  assert.equal(a.run("RendimentosModelo.construir(E.rendimentos,{},'2026-12-07').celula(2024,[],[2]).valor"),null);
  assert.match(copiar(a).textContent,/já copiado/i);inicial.onclick();assert.equal(base(a).length,2);
  const todos=a.document.querySelector('[data-ra-copiar="2024-01"]');todos.onclick();
  assert.equal(a.document.querySelectorAll('.ra-copia-item').length,0);
});

test('falha ao salvar pelo atalho reverte a operação e permite tentar novamente',()=>{
  const a=app(),bt=copiar(a),mt=a.run('E._mt');assert.ok(bt);
  a.ctx.localStorage.setItem=()=>{throw Error('Armazenamento indisponível')};bt.onclick();
  assert.deepEqual(base(a),[origem]);assert.equal(a.run('E._mt'),mt);assert.equal(bt.disabled,false);
  assert.match(bt.parentNode.textContent,/armazenamento indisponível/i);
  a.ctx.localStorage.setItem=()=>{};bt.onclick();assert.equal(base(a).length,2);
});

test('origem removida ou alterada depois da renderização não gera uma cópia desatualizada',()=>{
  for(const mutar of ["E.rendimentos[0].valor=5","E.rendimentos.length=0"]){
    const a=app(),bt=copiar(a);assert.ok(bt);a.run(mutar);const antes=base(a);bt.onclick();
    assert.deepEqual(base(a),antes);assert.match(bt.parentNode.textContent,/mudou|atualiz|removid/i);
  }
});

test('cópia respeita o limite do ano, datas válidas e o histórico sem mês',()=>{
  const a=app();
  for(const ajuste of [{granularidade:'anual'},{obs:'Lançado em 31/12'},{data:'2024-02-31'},{data:'9999-12-01'},{id:''}]){
    assert.equal(a.run(`RendimentosUI.acaoProximoMes(${JSON.stringify({...origem,...ajuste})})`),null);
  }
  const dez={...origem,data:'2024-12-31'};
  const b=app([dez]);copiar(b).onclick();assert.equal(base(b)[1].data,'2025-01-31');
});

test('ficha confirma o recebimento explicitamente, rejeita data futura e restaura a previsão em falha',()=>{
  const a=app();copiar(a).onclick();a.run('modalRendimento(E.rendimentos[1])');
  const form=a.document.querySelector('.ff-form');classificar(form);situacao(form,'Registrado');form.querySelector('[name=data]').value='2099-02-01';enviar(form);
  assert.match(form.querySelector('[role=alert]').textContent,/futura|futuro/i);assert.equal(base(a)[1].situacao,'Previsto');
  form.querySelector('[name=data]').value='2024-03-01';a.ctx.localStorage.setItem=()=>{throw Error('Falha de armazenamento')};enviar(form);
  assert.equal(base(a)[1].situacao,'Previsto');assert.equal(base(a)[1].data,'2024-02-29');
  a.ctx.localStorage.setItem=()=>{};enviar(form);assert.equal(base(a)[1].situacao,'Registrado');assert.equal(base(a)[1].data,'2024-03-01');
  assert.match(copiar(a).textContent,/já copiado/i);
  assert.equal(a.run("RendimentosModelo.construir(E.rendimentos,{},'2026-12-07').celula(2024,[],[3]).valor"),origem.valor);
});

test('ficha usa o mesmo atalho e reconhece cópia antiga sem competência gravada',()=>{
  const a=app();a.run('modalRendimento(E.rendimentos[0])');
  const bt=a.document.querySelector('[role=dialog] [data-ra-proximo-mes]');assert.ok(bt);bt.onclick();
  assert.equal(base(a)[1].situacao,'Previsto');assert.equal(base(a)[1].obs,'Ajuste');
  const b=app([origem,{...origem,id:'anterior',copiadoDeId:origem.id,data:'2024-02-16'}]);
  assert.match(copiar(b).textContent,/já copiado/i);assert.ok(copiar(b).disabled);
  b.run('modalRendimento(E.rendimentos[1])');
  const form=b.document.querySelector('.ff-form');classificar(form);form.querySelector('[name=data]').value='2024-03-01';enviar(form);
  assert.equal(base(b)[1].copiadoParaMes,'2024-02');assert.ok(copiar(b).disabled);
});

test('dois atalhos para a mesma origem não duplicam destino nem disparam retorno duas vezes',()=>{
  const a=app(),listagem=copiar(a);
  const outro=a.run('let retornos=[];RendimentosUI.acaoProximoMes(E.rendimentos[0],x=>retornos.push(x.id))');
  outro.onclick();listagem.onclick();outro.onclick();
  assert.deepEqual(JSON.parse(a.run('JSON.stringify(retornos)')),[base(a)[1].id]);
  assert.equal(base(a).length,2);assert.ok(outro.disabled);assert.ok(listagem.disabled);
});

test('lote futuro também permanece previsto ao passar o vencimento',()=>{
  const a=app([{...origem,data:'2090-04-30'}]);
  a.run('Object.assign(RendimentosUI.estado(),{anos:[2090]});tela()');
  a.document.querySelector('[data-ra-copiar="2090-04"]').onclick();
  const form=a.document.querySelector('.ra-copia-form');
  form.querySelector('[data-copia-todos]').onclick();form.querySelector('[data-copia-valor]').value='15';enviar(form);
  assert.equal(base(a)[1].situacao,'Previsto');
  assert.equal(a.run("RendimentosModelo.construir(E.rendimentos,{},'2091-01-01').celula(2090,[],[5]).valor"),null);
});
