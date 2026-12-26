import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CABECALHOS,gerarArquivo,lerArquivo} from '../publico/placas/crm-arquivos.mjs';
import * as XLSX from '../publico/vendor/sheetjs-0.20.3/xlsx.mjs';

const crm=['AT-001','2026-12-25','Instagram Direct','WhatsApp','Marcenarias','MDF','Balcão','Em definição','Comercial','Conferir "Cozinha"; ver medida','2027-01-08','1','Não','Não','PED-001','','',''];
const item=['PED-001','AT-001','1','2026-12-27','WhatsApp','KIT10-30','2','0','10,12','14,30','1,00','0,00','-5,18','Revisar'];
const encode=texto=>new TextEncoder().encode(texto);

function xlsxCom(tipo,linhas,alterar=()=>{}){
  const pasta=XLSX.utils.book_new();
  const folha=XLSX.utils.aoa_to_sheet([CABECALHOS[tipo],...linhas]);
  XLSX.utils.book_append_sheet(pasta,folha,'Dados');
  alterar(folha,pasta);
  return XLSX.write(pasta,{type:'array',bookType:'xlsx'});
}

// Arquivos 05 e 06 de "00 - Inteligência da marca • 3 mm • 25-12-2026", sem registros.
for(const [tipo,linha,hash] of [
  ['crm',crm,'0d9cffae1f56195ffd56de4e960f4046ebef49b27747fe6a18fe09dd3e80196f'],
  ['itens',item,'19db8b3c03edc367bc700440811639dffe1eb5084d98eb45b2f258083f239835']
]){
  test('Modelo CSV oficial reproduzido byte a byte para '+tipo,async()=>{
    const arquivo=await gerarArquivo(tipo,[],'csv');
    assert.equal(createHash('sha256').update(arquivo).digest('hex'),hash);
    assert.deepEqual(await lerArquivo(tipo,arquivo),[]);
    assert.equal(CABECALHOS[tipo].length,linha.length);
    assert.ok(Object.isFrozen(CABECALHOS[tipo]));
  });
  for(const formato of ['csv','xlsx']){
    test(tipo+' em '+formato+' preserva valores, datas, referências, aspas, centavos e ausências',async()=>{
      const segunda=linha.slice();
      segunda[0]='000073';
      if(tipo==='itens')segunda.fill('',8,13);
      if(tipo==='crm')segunda[10]='';
      const entrada=[linha,segunda];
      const bytes=await gerarArquivo(tipo,entrada,formato);
      assert.ok(bytes instanceof Uint8Array);
      assert.deepEqual(await lerArquivo(tipo,bytes),entrada);
      assert.deepEqual(await lerArquivo(tipo,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),entrada);
      await assert.rejects(lerArquivo(tipo==='crm'?'itens':'crm',bytes),/modelo|colun/i);
      assert.deepEqual(await lerArquivo(tipo,await gerarArquivo(tipo,[],formato)),[]);
      if(formato==='xlsx'){
        const pasta=XLSX.read(bytes,{type:'array'});
        const folha=pasta.Sheets[pasta.SheetNames[0]];
        assert.equal(pasta.SheetNames.length,1);
        assert.deepEqual(XLSX.utils.sheet_to_json(folha,{header:1})[0],CABECALHOS[tipo]);
        assert.equal(folha.A3.t,'s');
        if(tipo==='itens'){
          assert.equal(folha.I2.v,10.12);
          assert.equal(folha.G2.v,2);
          assert.equal(folha.M2.v,-5.18);
        }
      }
    });
  }
}

test('Aceita dia/mês/ano, anos bissextos e os dois calendários do Excel sem converter fuso',async()=>{
  const data=async (valor,calendario=false)=>{
    const linha=crm.slice();
    linha[1]=valor;
    const arq=xlsxCom('crm',[linha],(_,pasta)=>{pasta.Workbook={WBProps:{date1904:calendario}}});
    return (await lerArquivo('crm',arq))[0][1];
  };
  assert.equal(await data('29/02/2028'),'2028-02-29');
  assert.equal(await data(45292),'2024-01-01');
  assert.equal(await data(45292-1462,true),'2024-01-01');
  for(const v of ['29/02/2026','2026-04-31',60,45292.5])await assert.rejects(data(v),/data/i);
  const linha=crm.slice();
  linha[10]='02/12/2027';
  linha[9]='Conferir';
  const tabela=[CABECALHOS.crm,linha].map(l=>l.join(';')).join('\n');
  assert.equal((await lerArquivo('crm',encode(tabela)))[0][10],'2027-12-02');
});

test('Bloqueia fórmulas nos dois sentidos e omite conteúdo das mensagens de erro',async()=>{
  for(const entrada of ['=1+1',' +1','-1+1','@SUM(B2)','\t=1','\u200B=1']){
    const linha=crm.slice();
    linha[9]=entrada;
    const validar=erro=>/fórmula|inválido/i.test(erro.message)&&!erro.message.includes(entrada);
    for(const fmt of ['csv','xlsx'])await assert.rejects(gerarArquivo('crm',[linha],fmt),validar);
    const csv=encode([CABECALHOS.crm,linha].map(l=>l.join(';')).join('\r\n'));
    await assert.rejects(lerArquivo('crm',csv),validar);
    await assert.rejects(lerArquivo('crm',xlsxCom('crm',[linha])),validar);
  }
  const formula=xlsxCom('itens',[item],f=>{f.M2={t:'n',v:4,f:'2+2'}});
  await assert.rejects(lerArquivo('itens',formula),/fórmula/i);
});

test('Recusa arquivo inválido, cabeçalho alterado, colunas excedentes e mais de uma aba',async()=>{
  const titulo=CABECALHOS.itens.join(';');
  for(const texto of ['',titulo+';Extra',titulo.replace('Pedido','Dado'),titulo+'\n"aspa aberta',titulo+'\nx;y',titulo+'\n'+item.join(';')+';extra']){
    await assert.rejects(lerArquivo('itens',encode(texto)));
  }
  await assert.rejects(lerArquivo('crm',new Uint8Array([80,75,3,4])));
  await assert.rejects(lerArquivo('crm',new Uint8Array([255,254,253])));
  await assert.rejects(lerArquivo('crm',new Uint8Array(8*1024*1024+1)));
  await assert.rejects(lerArquivo('crm',xlsxCom('crm',[crm],(_,p)=>XLSX.utils.book_append_sheet(p,XLSX.utils.aoa_to_sheet([['x']]),'Outra'))));
  await assert.rejects(lerArquivo('itens',xlsxCom('itens',[[...item,'excedente']])));
  await assert.rejects(gerarArquivo('crm',[item],'csv'));
  await assert.rejects(gerarArquivo('crm',[crm],'xls'));
  await assert.rejects(gerarArquivo('qualquer',[crm],'xlsx'));
});
