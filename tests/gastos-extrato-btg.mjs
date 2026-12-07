import test from 'node:test';
import assert from 'node:assert/strict';
import {utils,write} from '../publico/vendor/sheetjs-0.20.3/xlsx.mjs';
import {lerArquivo} from '../publico/gastos/leitor.mjs';

const titulo=[['Extrato de conta corrente'],['Conta:','CONTA TESTE'],['Período do','01/01/2025 a 28/02/2025']];
const col=['Data e hora','Categoria','Transação','Descrição','Valor'];
const rodape=['©BTG Pactual'];
const saldo=(date,value)=>[date,'','','Saldo Diário',value];
const tabelas=[
  ...titulo,col,saldo('31/01/2025 23:59',100),
  ['01/02/2025 09:15','Outros','Pix recebido','Exemplo',20],saldo('01/02/2025 23:59',120),
  rodape,...titulo,col,
  ['02/02/2025 16:30','Contas','Pagamento de fatura do cartão','Fatura do cartão de teste',-30.4],
  ['02/02/2025 17:00','Casa','Compra no débito autorizada','Estabelecimento de teste',-5],
  saldo('02/02/2025 23:59',84.61),rodape
];

function arquivo(rows=tabelas,nome='teste.xls',extra=false) {
  const wb=utils.book_new();
  utils.book_append_sheet(wb,utils.aoa_to_sheet(rows),'Extrato');
  if(extra)utils.book_append_sheet(wb,utils.aoa_to_sheet([['Teste']]),'Outra');
  return new File([write(wb,{type:'buffer',bookType:'biff8'})],nome);
}

test('BTG XLS lê o BIFF8 nativo, descarta rodapés e saldos e separa a liquidação da fatura',async()=>{
  const {rows,statement}=await lerArquivo(arquivo(),'banco');
  assert.equal(rows.length,3);
  const fatura=rows.filter(row=>row.kind==='fatura');
  assert.equal(fatura.length,1);
  assert.equal(fatura[0].amount,3040);
  assert.equal(fatura[0].bankTime,'16:30');
  assert.equal(fatura[0].bankCategory,'Contas');
  assert.equal(rows.find(r=>r.kind==='compra').amount,500);
  assert.equal(rows.find(r=>r.kind==='revisar').amount,-2000);
  assert.deepEqual(statement.months['2025-02'],{openingBalance:10000,calculatedBalance:8460,closingBalance:8461,
    difference:1,differences:[{date:'2025-02-02',difference:1}]});
  assert.equal(statement.months['2025-01'].openingBalance,null);
  assert.equal(statement.months['2025-01'].difference,null);
});

test('BTG XLS preserva saldo desconhecido quando faltam referências e deixa Pix para revisão',async()=>{
  const semReferencia=tabelas.filter(r=>!String(r[0]).startsWith('31/01/'));
  semReferencia.splice(-1,0,['04/02/2025 13:00','Transferência','Pix enviado','Exemplo',-1.45]);
  const result=await lerArquivo(arquivo(semReferencia),'banco');
  assert.equal(result.rows.at(-1).kind,'revisar');
  assert.equal(result.statement.months['2025-02'].openingBalance,null);
  assert.equal(result.statement.months['2025-02'].closingBalance,null);
  assert.equal(result.statement.months['2025-02'].difference,null);
});

test('BTG XLS rejeita linha ambígua, valor inválido, conta trocada, assinatura inválida e planilhas múltiplas',async()=>{
  for (const extra of [['02/02/2025','','','Teste',-1],['32/02/2025','','Pix enviado','Teste',-1],
    ['02/02/2025','','Pix enviado','Teste','A conferir'],['31/03/2025','','Pix enviado','Teste',-1]]) {
    const rows=tabelas.slice();rows.splice(-1,0,extra);
    await assert.rejects(()=>lerArquivo(arquivo(rows),'banco'));
  }
  const mistura=tabelas.map((r,i)=>i>7&&r[0]==='Conta:'?['Conta:','OUTRA CONTA']:r);
  await assert.rejects(()=>lerArquivo(arquivo(mistura),'banco'),/mais de uma conta/);
  await assert.rejects(()=>lerArquivo(arquivo(),'cartao'),/conta bancária/);
  await assert.rejects(()=>lerArquivo(arquivo(tabelas,'teste.xls',true),'banco'),/única planilha/);
  await assert.rejects(()=>lerArquivo(new File(['nada'],'teste.xls'),'banco'),/binário original/);
});

test('BTG XLS mantém competências, reconhece contas próprias somente com indicação explícita e respeita a ordem dos campos',async()=>{
  const campos=['Valor','Descrição','Transação','Categoria','Data e hora'];
  const rows=[...titulo,campos,[200,'Saldo Diário','','','31/01/2025'],
    [-1,'Instituição de teste','Transferência entre contas próprias','Transferência','04/02/2025 13:00'],
    [-0.9,'Loja de exemplo','Compra no débito não autorizada','Outra categoria','04/02/2025 14:00'],
    [198.1,'Saldo Diário','','','04/02/2025 23:59'],rodape];
  const res=await lerArquivo(arquivo(rows),'banco');
  assert.deepEqual(res.rows.map(r=>r.kind),['transferencia','revisar']);
  assert.equal(res.statement.from,'2025-01-01');
  assert.equal(res.statement.to,'2025-02-28');
  assert.equal(res.statement.months['2025-02'].difference,0);
});
