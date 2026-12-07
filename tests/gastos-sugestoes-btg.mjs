import test from 'node:test';
import assert from 'node:assert/strict';
import {sugerirCategoriaBtg} from '../publico/gastos/sugestoes-btg.mjs';
import {catalogo, sugestao, PEND} from '../publico/gastos/modelo.mjs';

const compra=desc=>({kind:'compra',amount:100,desc});

test('Tipos identificáveis, acentos e plurais dão sugestões do catálogo',()=>{
  for(const [texto,cat] of [['Farmácia de exemplo','Saúde e bem-estar'],['Pousada da amostra','Viagens'],['Moda Fitness Exemplo','Compras e uso pessoal']]){
    const item=sugerirCategoriaBtg(compra(texto));
    assert.equal(item.cat,cat);assert.equal(item.confianca,'alta');
    assert.ok(!item.sub||catalogo[cat].includes(item.sub));
  }
});

test('Shopping ou locação não comprovam a finalidade da compra',()=>{
  const shopping=sugerirCategoriaBtg(compra('Shopping ilustrativo'));
  assert.ok(shopping.pergunta);assert.equal(shopping.confianca,'baixa');
  assert.ok(shopping.alternativas.includes('Operação da empresa'));
  const locacao=sugerirCategoriaBtg(compra('Locação de exemplo'));
  assert.equal(locacao.cat,'A classificar');
  assert.equal(sugerirCategoriaBtg(compra('Vendedor exemplo')).confianca,'insuficiente');
});

test('Créditos, PIX a conferir e pagamento da fatura não recebem categoria de compra',()=>{
  for(const kind of ['estorno','revisar','transferencia','fatura','entrada'])
    assert.equal(sugerirCategoriaBtg({...compra('Farmácia teste'),kind}),null);
  assert.equal(sugerirCategoriaBtg({...compra('Farmácia teste'),amount:-100}),null);
});

test('Sugestões de baixa confiança ficam pendentes e a regra da conta tem prioridade',()=>{
  const db={cats:catalogo}, item={...compra('Shopping ilustrativo'),statementMonth:'2024-05',owner:'teste',account:'amostra'};
  const fraca=sugestao(db,item);
  assert.equal(fraca.cat,PEND);
  assert.equal(fraca.proposta.cat,'Compras e uso pessoal');
  assert.equal(sugestao({...db,rules:[{key:'shopping ilustrativo',owner:item.owner,account:item.account,cat:'Alimentação'}]},item).cat,'Alimentação');
});

test('Categoria do banco é sugestão apenas para despesas reconhecidas',()=>{
  const db={cats:catalogo}, row={...compra('Débito amostra'),bankType:'Compra',bankCategory:'Alimentação'};
  const result=sugestao(db,row);
  assert.equal(result.cat,PEND);
  assert.equal(result.proposta.cat,'Alimentação');
  assert.equal(sugestao(db,{...row,kind:'fatura'}).proposta,undefined);
  assert.equal(sugestao(db,{...row,bankCategory:'Outra categoria'}).proposta,undefined);
});
