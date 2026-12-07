import test from 'node:test';
import assert from 'node:assert/strict';
import {preparar, setContas, catalogo, PEND} from '../publico/gastos/modelo.mjs';

const account={id:'cartao-itau',type:'cartao',owner:'pessoal',name:'Itaú'};
const legacy='fatura:conferida:itau';
const doc={id:'arquivo',hash:'hash',account:account.id};
const compra={statementType:'itau-card',statementMonth:'2024-04',date:'2024-04-10',kind:'compra',amount:1500,desc:'Loja da Amostra',cardLast4:'1234',purchaseDate:'2024-02-04',installment:'02/06'};
function previa(rows, input=[compra], extra={}) {
  const db={cats:{...catalogo,'Categoria local':[]},rows,plans:[],...extra};
  setContas([account,{id:legacy,type:'cartao',owner:'sem-titular'}],db);
  return preparar(db,doc,input);
}
const historico=(extra={})=>({id:'historico',account:legacy,owner:'pessoal',date:'2024-03-06',amount:1500,
  kind:'compra',cat:'Categoria local',desc:'Loja da Amostra01/06',...extra});

test('Mesmo estabelecimento de parcelas anteriores sugere categoria, sem apontar duplicidade',()=>{
 const [r]=previa([historico()]);
 assert.equal(r.cat,'Categoria local'); assert.equal(r.similar,false);assert.ok(r.proposta.motivo.includes('histórico'));
});

test('Históricos conflitantes, de outro titular, emissor ou cartão não justificam uma categoria',()=>{
 for(const rows of [
   [historico(),historico({id:'segundo',cat:'Saúde e bem-estar'})],
   [historico({owner:'empresa:outra'})],[historico({account:'fatura:conferida:btg'})],[historico({cardLast4:'9876'})]
 ]){
   const [r]=previa(rows);assert.equal(r.cat,PEND);
 }
});

test('Conferida sem dia de compra sugere duplicata para uma única ocorrência e no mês da fatura',()=>{
 const antigo=historico({date:'2024-04-01',monthOnly:true,desc:'Loja da Amostra (2/6)'});
 const [a,b]=previa([antigo],[compra,{...compra}]);
 assert.equal(a.similar,true);assert.equal(a.dup,false);assert.equal(b.similar,false);assert.equal(b.dup,false);
 for(const alteracao of [{date:'2024-03-10',purchaseDate:compra.purchaseDate},{installment:'03/06'},{cardLast4:'9999'}, {owner:'outro'}, {purchaseDate:'2024-02-05'}]){
   const [r]=previa([{...antigo,...alteracao}]);assert.equal(r.similar,false);
 }
});

test('Reenvio do mesmo PDF preserva cartão e duas compras iguais, sem confundir outro mês ou banco',()=>{
 const outroCartao={...compra,cardLast4:'9876'};
 const importadas=previa([], [compra,outroCartao,compra]);
 assert.equal(new Set(importadas.map(x=>x.key)).size,3);
 assert.ok(previa(importadas,[compra,outroCartao,compra]).every(x=>x.dup));
 const [nova]=previa([historico({account:'fatura:conferida:btg',date:compra.date,purchaseDate:compra.purchaseDate,desc:compra.desc})]);
 assert.equal(nova.similar,false);
});

test('Imposto, estorno de tarifa, ramo informado pelo emissor, crédito indeterminado e cupom',()=>{
 const [iof,taxa,alimentacao,indeterminado,cupom]=previa([historico()],[
   {...compra,desc:'IOF sobre compras internacionais',cardCategory:'IOF',statementCharge:'iof'},
   {...compra,desc:'Estorno de anuidade',amount:-200,kind:'estorno',statementCharge:'fee'},
   {...compra,desc:'Amostra sem histórico',cardCategory:'ALIMENTAÇÃO'},
   {...compra,desc:'Crédito sem origem',amount:-300,kind:'revisar'},
   {...compra,desc:'Cupom de desconto - Loja da Amostra',kind:'estorno',amount:-300}]);
 assert.equal(iof.cat,'Impostos e despesas financeiras');assert.equal(taxa.cat,iof.cat);
 assert.equal(alimentacao.proposta.cat,'Alimentação');assert.equal(indeterminado.kind,'revisar');assert.equal(indeterminado.cat,PEND);
 assert.equal(cupom.cat,'Categoria local');
});

test('O confronto com uma recorrência exige titular, valor e competência e fica apenas como sugestão',()=>{
 const plano={id:'plano',owner:account.owner,account:'sem-fonte',amount:1500,desc:'Loja da Amostra',cycle:'Mensal'};
 const [r]=previa([],undefined,{plans:[plano]});
 assert.deepEqual(r.recorrentePossivel,{id:'plano',desc:'Loja da Amostra'});assert.equal(r.cycle,'Avulsa');
 for(const extra of [{amount:222},{owner:'outro'},{account:'outra'},{startMonth:'2024-07'}]){
   assert.equal(previa([],undefined,{plans:[{...plano,...extra}]})[0].recorrentePossivel,undefined);
 }
});

test('quatro descrições diferentes dos cadastros sugerem os planos pelos valores únicos e nunca os confirmam',()=>{
  const buys=[1000,2000,3000,4000].map((amount,i)=>({...compra,desc:'Loja de teste '+i,amount}));
  const plans=buys.map((r,i)=>({id:'r'+i,desc:'Compromisso de teste '+i,cat:'Casa',account:'sem-fonte',owner:'pessoal',amount:r.amount,cycle:'Mensal'}));
  const resultado=previa([],buys,{plans});
  assert.deepEqual(resultado.map(r=>r.recorrentePossivel.id),plans.map(p=>p.id));
  assert.ok(resultado.every(r=>!r.recorrenteId&&!r.recorrenteCompetencia));
  assert.equal(previa([],[buys[0]],{plans:[...plans,{...plans[0],id:'outro'}]})[0].recorrentePossivel,undefined);
});

test('fonte legada conserva a chave do PDF após atribuir compra a uma obra e alerta sobre reemissão no mesmo cartão físico',()=>{
  const contaLegada={id:legacy,type:'cartao',name:'Itaú',owner:'sem-titular'};
  const db={cats:catalogo,rows:[],plans:[],owners:[{id:'sem-titular'},{id:'pessoal'},{id:'obra:teste'}]};
  setContas([contaLegada],db);
  const docLegado={...doc,account:legacy};
  const [comTitular]=preparar(db,{...docLegado,owner:'pessoal'},[compra]);
  const [semTitular]=preparar(db,docLegado,[compra]);
  assert.equal(comTitular.owner,'pessoal');assert.equal(semTitular.owner,'sem-titular');
  assert.equal(comTitular.key,semTitular.key);
  db.rows=[{...comTitular,owner:'obra:teste'}];
  assert.equal(preparar(db,docLegado,[compra])[0].dup,true);
  const diferente={...docLegado,owner:'pessoal',hash:'arquivo-regenerado'};
  assert.equal(preparar(db,diferente,[compra])[0].similar,true);
  for(const mudanca of [{purchaseDate:'2024-02-05'}, {installment:'03/06'},{cardLast4:'0001'}]){
    assert.equal(preparar(db,diferente,[{...compra,...mudanca}])[0].similar,false);
  }
});

test('salvar só uma parcela de duas ocorrências iguais não impede completar o mesmo arquivo',()=>{
  const entrada=[compra,{...compra}];
  const iniciais=previa([],entrada);
  for(const i of [0,1]){
    const relidas=previa([iniciais[i]],entrada);
    assert.equal(relidas[i].dup,true);
    assert.equal(relidas[1-i].dup,false);
    assert.equal(relidas[1-i].similar,false);
  }
});
