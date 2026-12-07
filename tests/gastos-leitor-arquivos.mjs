import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lerArquivo} from '../publico/gastos/leitor.mjs';

const arquivo = (name, texto) => new File([texto], name);

test('CSV bancário: diferencia compra, estorno, pagamento e PIX',async()=>{
  const csv = 'Data;Descrição;Valor;Identificador\r\n02/03/2026;"Mercado; exemplo";-1.234,56;1\r\n03/03/2026;Estorno do mercado;20,35;2\r\n03/03/2026;Pagamento de fatura;-30,00;3\r\n03/03/2026;PIX recebido;100,00;4';
  const {rows} = await lerArquivo(arquivo('extrato.csv',csv),'banco');
  assert.deepEqual(rows.map(r=>[r.amount,r.kind]),[[123456,'compra'],[-2035,'estorno'],[3000,'fatura'],[-10000,'revisar']]);
  assert.equal(rows[0].desc,'Mercado; exemplo');
  assert.equal(rows[0].date,'2026-03-02');
  assert.equal(rows[0].ref,'1');
});

test('CSV fatura em formato date,title,amount conserva sinais e não multiplica parcelas',async()=>{
  const {rows} = await lerArquivo(arquivo('fatura.csv','date,title,amount\n2026-01-09,"Compra ""A"" 02/06",121.50\n2026-01-10,Estorno,-15.00'),'cartao');
  assert.equal(rows[0].amount,12150);
  assert.equal(rows[0].desc,'Compra "A" 02/06');
  assert.equal(rows[1].amount,-1500);
});

test('lançamentos com colunas simbólicas de débito/crédito e codificação CP1252',async()=>{
  const dados = Buffer.from('Data;Histórico;Débito;Crédito\n02/03/2026;Serviço;20,80;\n03/03/2026;Depósito;;80,00','latin1');
  const {rows}=await lerArquivo(arquivo('extrato.csv',dados),'banco');
  assert.deepEqual(rows.map(r=>[r.desc,r.amount]),[['Serviço',2080],['Depósito',-8000]]);
});

test('não importa parte de um CSV com data impossível, moeda estrangeira ou campos quebrados',async()=>{
  for(const linha of ['31/02/2026;Loja;10;BRL','03/02/2026;Loja;10;USD','03/02/2026;Loja;10;BRL;extra','03/02/2026;Loja;12.345;BRL']){
    const csv='data;descricao;valor;moeda\n03/02/2026;Loja;1;BRL\n'+linha;
    await assert.rejects(()=>lerArquivo(arquivo('arquivo.csv',csv),'banco'),/Registro 3/);
  }
});

const stmt=(id,amount)=>'<STMTTRN><DTPOSTED>20260401230000[-3:BRT]<TRNAMT>'+amount+'<FITID>'+id+'<NAME>Loja &amp; Cia</STMTTRN>';
test('OFX em SGML respeita FITID, data local e sinal decimal',async()=>{
  const {rows}=await lerArquivo(arquivo('teste.ofx','<CURDEF>BRL<BANKTRANLIST>'+stmt('abc','-1.42')+'</BANKTRANLIST>'),'banco');
  assert.deepEqual(rows,[{amount:142,date:'2026-04-01',desc:'Loja & Cia',kind:'compra',ref:'abc'}]);
});

test('OFX não junta contas nem aceita duplicatas conflitantes ou outras moedas',async()=>{
  const bloco='<BANKTRANLIST>'+stmt('igual','-3.00')+stmt('igual','-4.00')+'</BANKTRANLIST>';
  for(const txt of [bloco,bloco+bloco,'<CURDEF>USD'+bloco]){
    await assert.rejects(()=>lerArquivo(arquivo('teste.ofx',txt),'banco'));
  }
});
