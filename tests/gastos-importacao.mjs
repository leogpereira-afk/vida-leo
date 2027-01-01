import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

const cols=['Banco','Data da compra','Descrição','Separação gerencial','Projeto','Categoria sugerida','Tipo','Parcela','Valor líquido R$','Vencimento','Competência','Conferência','Identificador de conferência'];
const linhas=[
 ['BTG','2026-10-15','Fornecedor; "A"','Custo da obra','Obra Demo','Custo da obra','Parcela de compra','02/05','150,27','2026-11-08','2026-11','Exemplo\ncom quebra','0000000000000010'],
 ['Itaú','2026-10-16','Feira','Demais lançamentos','','Mercado','Compra sem parcela identificada','','10,07','2026-11-06','2026-11','','0000000000000011'],
 ['BTG','','Estorno Demo','Custo da obra','Obra Demo','Custo da obra','Estorno/crédito','','-0,27','2026-11-08','2026-11','','0000000000000012']
];
const gerar=rs=>'\ufeff'+[cols,...rs].map(r=>r.map(v=>'"'+v.replace(/"/g,'""')+'"').join(';')).join('\r\n');
const obter=()=>{const a=setup(),mod=a.run('GastosImportacao');return {a,mod};};
test('CSV suporta aspas e novas linhas, preservando competência, centavos, estornos, datas e parcelas',()=>{
 const {mod}=obter(),r=mod.ler(gerar(linhas)),p=mod.planejar(r,[]);
 assert.equal(r[0].oque,'Fornecedor; "A"');assert.match(r[0].obs,/Exemplo\ncom quebra/);
 assert.equal(r[0].valor,150.27);assert.equal(r[0].mes,'2026-11');assert.equal(r[0].data,undefined);
 assert.equal(r[0].importacaoFatura.dataCompra,'2026-10-15');assert.equal(r[0].importacaoFatura.parcela,'02/05');
 assert.equal(r[0].situacao,'Não informado');assert.equal(r[2].natureza,'Estorno');
 assert.equal(p.total,160.07);assert.equal(p.obra,150);assert.equal(p.demais,10.07);
});
test('Reimportação e IDs de conferência legados não duplicam, valores alterados bloqueiam',()=>{
 const {mod}=obter(),r=mod.ler(gerar(linhas));
 const legado={mes:r[1].mes,valor:r[1].valor,pago:r[1].pago,oque:'Descrição revisada',obs:'ID de conferência: '+r[1].idImportacaoFatura};
 let p=mod.planejar(r,[r[0],legado]);assert.equal(p.novos.length,1);assert.equal(p.ignorados.length,2);
 p=mod.planejar(r,[...r]);assert.equal(p.novos.length,0);assert.equal(p.ignorados.length,3);
 p=mod.planejar(r,[{...legado,valor:10.09}]);assert.equal(p.conflitos.length,1);
 p=mod.planejar(r,[{mes:r[1].mes,valor:r[1].valor,pago:r[1].pago,oque:r[1].oque}]);assert.equal(p.conflitos.length,1);
});
test('Arquivo inválido ou inconsistente é rejeitado integralmente',()=>{
 const {mod}=obter();assert.throws(()=>mod.ler(gerar([linhas[0],linhas[0]])),/identificador/i);
 for(const [i,v] of [[1,'2026-02-30'],[8,'-150,27'],[4,''],[9,'2026-12-08']]){
  const copia=linhas[0].slice();copia[i]=v;assert.throws(()=>mod.ler(gerar([copia])));
 }
 assert.throws(()=>mod.ler('Banco;Descrição\r\nBTG;Falta'),/colunas/);
});
test('Gastos reúne pessoais e obras importadas no mesmo resumo e preserva a identificação de origem',()=>{
 const {a,mod}=obter();a.ctx.importados=mod.ler(gerar(linhas));
 const model=a.run("GastosModelo.criar(importados,[],'2026-12-15',{anos:[2026]})");
 assert.equal(model.resumo().total,160.07);
 assert.equal(model.filtrar({empresas:['sem-vinculo']}).length,1);
 assert.equal(model.filtrar({empresas:['obra:Obra Demo']}).length,2);
 a.run("E.gastos=importados;atual='gastos';filtro.gastosMes='2026-11';tela()");
 assert.ok(!a.document.querySelector('[aria-label="Custos de obras"]'));
 assert.match(a.document.querySelector('#finance-resumo .db-kpis').textContent,/160,07/);
 assert.deepEqual(Array.from(a.run('E.gastos'),g=>g.projetoObra||''),['Obra Demo','','Obra Demo']);
});
test('Prévia não grava e confirmação usa uma única sincronização',async()=>{
 const {a}=obter();a.run("E.gastos=[];atual='gastos';tela();let nSyncImport=0;enviarNuvem=async()=>{nSyncImport++;return true}");
 [...a.document.querySelectorAll('button')].find(b=>b.textContent==='Importar CSV').onclick();
 const modal=a.document.querySelector('[role=dialog]'),input=modal.querySelector('input[type=file]'),bt=[...modal.querySelectorAll('button')].find(b=>b.textContent==='Confirmar importação');
 assert.equal(bt.disabled,true);Object.defineProperty(input,'files',{value:[{size:100,text:async()=>gerar(linhas)}]});
 await input.onchange();
 assert.match(modal.querySelector('[role=status]').textContent,/3 novo/);assert.equal(a.run('E.gastos.length'),0);
 await bt.onclick();
 assert.equal(a.run('E.gastos.length'),3);assert.equal(a.run('nSyncImport'),1);
 assert.equal(a.run('GastosUI.estado().meses[0]'),11);
});
test('Mais emissores preservam a origem sem comprovar pagamento',()=>{
 const {mod}=obter(),r=linhas[1].slice();
 for(const b of ['Caixa','Santander','Sicoob']){
  r[0]=b;const a=mod.ler(gerar([r]))[0];
  assert.equal(a.pago,'Cartão '+b);assert.equal(a.situacao,'Não informado');
 }
});
test('Pagamentos de cartão e saldos anteriores não viram despesa',()=>{
 const {mod}=obter(),r=linhas[1].slice();
 for(const d of ['Pagamento de fatura do cartão','Obrigado pelo pagamento','Pagamento efetuado','Saldo anterior','PAGAMENTO-BOLETO BANCARIO']){
  r[2]=d;assert.throws(()=>mod.ler(gerar([r])),/não são despesas/);
 }
});
