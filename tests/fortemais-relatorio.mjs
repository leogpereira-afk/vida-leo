import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PDFDocument,decodePDFRawStream} from '../publico/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs';
import '../publico/fortemais-executivo-modelo.js';
import '../publico/fortemais-financeiro.js';
import {relatorio} from '../publico/fortemais-relatorio.mjs';

const modelo=globalThis.FortemaisExecutivoModelo;
const f={nome:'Obra demonstrativa',status:'Em planejamento',vgv:1240000,terreno:99200,obra:850000,
  documentacao:8,documentacaoTipo:'pct',imposto:7,impostoTipo:'pct',comissao:72540,comissaoTipo:'valor',
  outros:0,meses:24,fluxos:[],distribuicaoModo:'percentual',
  investidores:[{id:'a',nome:'Exemplo A',aporte:600000,participacao:60},{id:'b',nome:'Exemplo B',aporte:400000,participacao:40}]};
const logo=readFileSync(new URL('../publico/fortemais-logo.png',import.meta.url));
const gerar=async(ficha=f,extra={})=>PDFDocument.load(await relatorio({modelo,ficha,logo,em:'2026-12-11',...extra}));
function texto(doc){
  return doc.getPages().map(p=>p.node.Contents().asArray().map(ref=>{
    const raw=Buffer.from(decodePDFRawStream(doc.context.lookup(ref)).decode()).toString('latin1');
    return [...raw.matchAll(/<([A-Fa-f0-9]+)> Tj/g)].map(m=>Buffer.from(m[1],'hex').toString('latin1')).join(' ');
  }).join(' ')).join('\n');
}
test('relatório da captura fecha o custo, o lucro e o rateio, sem mudar a ficha',async()=>{
  const antes=structuredClone(f),doc=await gerar(),str=texto(doc);
  assert.deepEqual(f,antes);
  assert.equal(doc.getPageCount(),2);
  for (const valor of ['1.207.740,00','32.260,00','19.356,00','12.904,00','5,85%','ROI','TIR','Exemplo B'])assert.ok(str.includes(valor),valor);
  assert.ok(!str.includes('NaN'));
});
test('capa opcional, simulação identificada e comparação com a base',async()=>{
  const doc=await gerar(f,{cenario:'menos',imagens:[{dados:logo,tipo:'png',legenda:'Imagem de teste'}]});
  assert.equal(doc.getPageCount(),3);
  const str=texto(doc);
  for(const valor of ['Imagem de teste','1.116.000,00','1.240.000,00','-R$ 73.140,00'])assert.ok(str.includes(valor),valor);
});
test('distribuição e lançamentos extensos paginam com a última linha legível',async()=>{
  const muitos={...f,investidores:Array.from({length:47},(_,i)=>({id:'i'+i,nome:'Participante '+(i+1),participacao:2,aporte:100})),
    custosAdicionais:Array.from({length:30},(_,i)=>({id:'e'+i,nome:'Projeto de interiores '+i,tipo:'valor',valor:10})),
    fluxos:[{id:'1',tipo:'aporte',investidorId:'i1',data:'2026-01-31',valor:500}]};
  const doc=await gerar(muitos),str=texto(doc);
  assert.ok(doc.getPageCount()>3);
  assert.match(str,/Participante 47/);
  assert.match(str,/interiores 29/);
  assert.match(str,/31\/01\/2026/);
});
test('campos ausentes ficam em aberto e percentual inválido impede exportação',async()=>{
  const str=texto(await gerar({...f,vgv:null,meses:null,investidores:[]}));
  assert.doesNotMatch(str,/undefined|NaN|Infinity/);
  assert.match(str,/incompleta/i);
  await assert.rejects(()=>gerar({...f,imposto:101}),/imposto/);
});
