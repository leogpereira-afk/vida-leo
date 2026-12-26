import test from 'node:test';
import assert from 'node:assert/strict';
import {gerarArquivo, lerArquivo} from '../publico/placas/crm-arquivos.mjs';
import {inicial, aplicar, exportarLinhas} from '../publico/placas/crm-dominio.mjs';

// Caso do guia 02. Códigos fictícios e valores sintéticos só para a conferência dos centavos.
const ref='AT-001', pedido='PED-001', dataPagamento='2026-12-20';
const crm=[
  ref,'2026-12-18','Instagram Direct','WhatsApp','Pisos e revestimentos','PISO','Balcão',
  'Conferência financeira','Financeiro','Validar pagamento na origem','2026-12-21',
  '1','Sim','Não',pedido,'WhatsApp','',''
];
const base=[pedido,ref,'1',dataPagamento,'WhatsApp'];
const kit=[...base,'KIT09-30','2','0','','','','','','Conferir custos'];
const box=[...base,'PDP04-40','1','0','60,37','30,11','5,00','0,00','25,26','Conferido'];
const sala=[...base,'PDP12-30','1','0','10,00','12,05','0,50','2,00','-4,55','Revisão financeira'];
const confirmar={tipo:'financeiro',ref,versao:1,confirmar:true,dataPagamento};

async function converter(tabela,linhas,formato){
  const bytes=await gerarArquivo(tabela,linhas,formato);
  return lerArquivo(tabela,bytes);
}
async function importar(e,tabela,linhas,formato){
  return aplicar(e,{tipo:'importar',tabela,linhas:await converter(tabela,linhas,formato)});
}
function exportar(e,tabela,formato){
  return converter(tabela,exportarLinhas(e,tabela),formato);
}

test('Os oito segmentos do guia 02 permanecem no segmento certo do catálogo ao migrar de CSV para XLSX',async()=>{
  const mapa=[
    ['PISO','Pisos e revestimentos','Pisos e revestimentos'],
    ['MDF','Marcenarias e planejados','Marcenarias e planejados'],
    ['PEDRA','Marmorarias e bancadas','Marmorarias e bancadas'],
    ['TINTA','Lojas de tintas','Tintas'],
    ['CORTINA','Cortinas e tecidos','Cortinas e tecidos'],
    ['ENXOVAL','Cama e mesa','Enxoval de cama e mesa'],
    ['FACHADA','Revestimentos externos','Fachadas'],
    ['DECK','Áreas de piscina','Decks e áreas de piscina']
  ];
  const linhas=mapa.map(([palavra,segmento],i)=>crm.with(0,'AT-00'+(i+1))
    .with(4,segmento).with(5,palavra).with(14,'PED-00'+(i+1)));
  const e=await importar(inicial(),'crm',linhas,'csv');
  const saida=await exportar(e,'crm','xlsx');
  assert.equal(saida.length,mapa.length);
  for(const [palavra,,segmento] of mapa){
    assert.equal(saida.find(l=>l[5]===palavra)?.[4],segmento,palavra);
  }
});

test('O 06 não substitui o aceite e não pode repetir itens pendentes ou combinar datas no mesmo pedido',async()=>{
  const proposta=crm.with(7,'Proposta em análise').with(12,'Não');
  const e=await importar(inicial(),'crm',[proposta],'xlsx');
  await assert.rejects(importar(e,'itens',[kit,box.with(3,'2026-12-21')],'csv'));
  const pendente=await importar(e,'itens',[kit],'csv');
  await assert.rejects(importar(pendente,'itens',[kit],'xlsx'));
  assert.throws(()=>aplicar(pendente,confirmar));
  assert.equal(pendente.crm_oportunidades[0].pendentes.length,1);
  assert.deepEqual(await exportar(pendente,'itens','xlsx'),[]);
});

for(const formato of ['csv','xlsx']){
  test(formato+' · 05 e 06 preservam os itens e só registram a venda após conferência manual',async()=>{
    const e1=await importar(inicial(),'crm',[crm],formato);
    assert.deepEqual(await exportar(e1,'crm',formato),[crm]);
    const e2=await importar(e1,'itens',[kit,box,sala],formato);
    assert.equal(e2.crm_oportunidades.length,1);
    assert.equal(e2.crm_oportunidades[0].pendentes.length,3);
    assert.equal(e2.crm_oportunidades[0].pago,false);
    assert.deepEqual(e2.itens_por_pedido,[]);
    assert.deepEqual(await exportar(e2,'itens',formato),[]);
    for(const alteracao of [{confirmar:false},{confirmar:'paguei'},{versao:2},{dataPagamento:'2026-12-21'}]){
      assert.throws(()=>aplicar(e2,{...confirmar,...alteracao}));
    }
    const pago=aplicar(e2,confirmar);
    assert.equal(pago.crm_oportunidades[0].pago,true);
    assert.equal(pago.crm_oportunidades[0].os,'');
    assert.deepEqual(pago.crm_oportunidades[0].pendentes,[]);
    assert.equal(pago.itens_por_pedido.length,3);
    const [linha]=await exportar(pago,'crm',formato);
    assert.equal(linha.length,18);
    assert.equal(linha[0],ref);
    assert.equal(linha[13],'Sim');
    assert.equal(linha[14],pedido);
    assert.equal(linha[16],'');
    const saida=await exportar(pago,'itens',formato);
    assert.deepEqual(saida.sort((a,b)=>a[5].localeCompare(b[5])),[kit,box,sala]);
    await assert.rejects(importar(pago,'itens',saida,formato));
    assert.equal(pago.itens_por_pedido.length,3);
  });

  test(formato+' · uma marca de pagamento ou OS no 05 exige revisão e não autoriza produção',async()=>{
    for(const linha of [crm.with(13,'Sim'),crm.with(7,'Produção').with(13,'Sim').with(16,'12345')]){
      const e=await importar(inicial(),'crm',[linha],formato);
      const [o]=e.crm_oportunidades;
      assert.equal(o.fase,'Atendimento humano');
      assert.equal(o.pago,false);
      assert.equal(o.os,'');
      const [saida]=await exportar(e,'crm',formato);
      assert.equal(saida[7],'Atendimento humano');
      assert.equal(saida[13],'Não');
      assert.equal(saida[16],'');
      await assert.rejects(importar(e,'crm',[linha],formato));
      assert.equal(e.crm_oportunidades.length,1);
    }
  });

  test(formato+' · rejeita dados pessoais e evita gravação parcial no 05',async()=>{
    const e=inicial();
    for(const linha of [
      crm.with(0,'AT-002').with(14,'PED-002').with(8,'Nome Sobrenome'),
      crm.with(0,'AT-003').with(14,'PED-003').with(9,'contato@example.invalid'),
      crm.with(0,'00000000000').with(14,'PED-004'),
      crm.with(0,'AT-005').with(14,'PED-005').with(13,'paguei')
    ]){
      await assert.rejects(importar(e,'crm',[crm,linha],formato));
      assert.deepEqual(e,inicial());
    }
  });

  test(formato+' · recusa 06 sem vínculo, duplicado, com divergência ou observação pessoal',async()=>{
    await assert.rejects(importar(inicial(),'itens',[kit],formato));
    const e=await importar(inicial(),'crm',[crm],formato);
    const antes=structuredClone(e);
    for(const invalida of [
      kit,box.with(0,'PED-002'),box.with(1,'AT-002'),box.with(2,'2'),
      box.with(4,'Nuvemshop'),box.with(5,'PDP04-15'),box.with(5,'KIT99-30'),
      box.with(7,'2'),box.with(8,'0,00').with(12,''),box.with(12,'25,27'),
      box.with(13,'Rua Exemplo 123')
    ]){
      await assert.rejects(importar(e,'itens',[kit,invalida],formato));
      assert.deepEqual(e,antes);
    }
    await assert.rejects(importar(e,'itens',[kit.with(6,'0,5')],formato),/inteira/);
  });
}
