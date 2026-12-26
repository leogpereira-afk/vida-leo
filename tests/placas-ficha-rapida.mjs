import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {inicial,aplicar,canais,fases,passos,segmentos} from '../publico/placas/crm-dominio.mjs';
import {montar} from '../publico/placas/crm-ui.mjs';

async function tela(){
  const {document,Event}=parseHTML('<html><body><main></main></body></html>');
  const el=document.querySelector('main');
  const q=sel=>el.shadowRoot.querySelector(sel);
  let estado=inicial();
  await montar(el,{autorizado:()=>true,transacao:async c=>{if(c)estado=aplicar(estado,c);return estado}});
  const d=q('dialog');
  d.showModal=()=>{d.open=true};
  d.close=()=>{d.open=false};
  const clicar=async (cmd,k='')=>{
    const acao=q(`[data-cmd="${cmd}"]`+(k?`[data-key="${k}"]`:''));
    assert.ok(acao,cmd+' '+k);
    acao.click();
    await new Promise(r=>setImmediate(r));
    // O linkedom mantém o atributo HTML sem refletir o estado inicial da caixa.
    for(const e of d.querySelectorAll('input[type="checkbox"]'))if(e.checked===undefined)e.checked=e.hasAttribute('checked');
  };
  const campo=nome=>q(nome.startsWith('.')?nome:'dialog [name="'+nome+'"]');
  const preencher=(nome,valor)=>{
    const e=campo(nome);
    if(e.localName==='select'){
      for(const o of e.options)o.removeAttribute('selected');
      e.querySelector('[value="'+valor+'"]').selected=true;
    }else if(e.type==='checkbox')e.checked=valor;
    else e.value=valor;
    e.dispatchEvent(new Event('input',{bubbles:true}));
  };
  await clicar('novo');
  return {q,clicar,campo,preencher,ler:()=>estado};
}

test('Entrada rápida sincroniza canal, agenda e fase com uma referência de conversa',async()=>{
  const {q,clicar,campo,preencher,ler}=await tela();
  assert.equal(campo('retorno').value,campo('entrada').value);
  preencher('canal','WhatsApp');
  assert.equal(campo('origem').value,'WhatsApp');
  preencher('fase',fases[2]);
  assert.equal(campo('proximo').value,passos[7]);
  preencher('proximo',passos[6]);
  preencher('fase',fases[3]);
  assert.equal(campo('proximo').value,passos[6]);
  await clicar('sugerir');
  assert.equal(campo('proximo').value,passos[9]);
  await clicar('agendar','7');
  assert.equal(Date.parse(campo('retorno').value)-Date.parse(campo('entrada').value),7*86400000);
  await clicar('salvar');
  assert.match(q('#msg').textContent,/código interno/);
  preencher('referenciaCanal','WA-123');
  await clicar('salvar');
  assert.equal(ler().crm_oportunidades.length,1,q('#msg')?.textContent);
  const [o]=ler().crm_oportunidades;
  assert.equal(o.canal,o.origem);
  assert.equal(o.origem,canais[1]);
  assert.equal(o.aceita,false);
  assert.equal(o.pago,false);
  assert.equal(o.pedido,'');
  assert.equal(o.os,'');
  assert.deepEqual(o.linhas,[]);
});

test('Modelo, medida e quantidade definem o SKU, o segmento e a separação, sem fixar preço',async()=>{
  const {q,clicar,campo,preencher,ler}=await tela();
  preencher('referenciaCanal','IG-789');
  await clicar('linha');
  preencher('.modelo','KIT09');
  assert.equal(campo('segmento').value,segmentos[0]);
  await clicar('salvar');
  assert.match(q('#msg').textContent,/medida/);
  await clicar('medida','40');
  assert.equal(q('.sku').value,'KIT09-40');
  await clicar('mais');
  assert.match(q('#pecas').textContent,/4 placas/);
  await clicar('resumir');
  assert.match(q('#texto').value,/2 × KIT09-40/);
  assert.match(q('#texto').value,/sob consulta/);
  await clicar('medida','30');
  assert.equal(q('#texto').value,'');
  assert.equal(q('.sku').value,'KIT09-30');
  await clicar('menos');
  await clicar('menos');
  assert.equal(q('.qtd').value,'1');
  preencher('.qtd','1.5');
  await clicar('salvar');
  assert.equal(ler().crm_oportunidades.length,0);
  preencher('.qtd','3');
  preencher('segmento',segmentos[1]);
  preencher('.modelo','KIT06');
  assert.equal(campo('segmento').value,segmentos[1]);
  await clicar('salvar');
  assert.deepEqual(ler().crm_oportunidades[0]?.linhas,[{sku:'KIT06-30',qtd:3}],q('#msg')?.textContent);
});

test('Conversa encontrada abre a ficha anterior e troca de canal exige vínculo confirmado',async()=>{
  const {q,clicar,campo,preencher,ler}=await tela();
  preencher('referenciaCanal','IG-678');
  preencher('proximo',passos[10]);
  await clicar('salvar');
  const ref=ler().crm_oportunidades[0].ref;
  await clicar('novo');
  preencher('canal',canais[1]);
  preencher('referenciaCanal','ig-678');
  assert.equal(q('#duplicado').hidden,false);
  assert.equal(q('#duplicado button').dataset.key,ref);
  q('#duplicado button').click();
  await new Promise(r=>setImmediate(r));
  assert.equal(campo('ref').value,ref);
  assert.equal(campo('proximo').value,passos[10]);
  preencher('canal',canais[1]);
  preencher('referenciaCanal','WA-345');
  await clicar('salvar');
  assert.match(q('#msg').textContent,/Confirme em privado/);
  preencher('vincular',true);
  await clicar('salvar');
  assert.equal(ler().crm_oportunidades.length,1);
  const [o]=ler().crm_oportunidades;
  assert.equal(o.origem,canais[0]);
  assert.equal(o.canal,canais[1],q('#msg')?.textContent);
  assert.equal(ler().eventos.length,2);
});

test('Atalhos de fechamento e medida preservam o aceite e a validação manual do financeiro',async()=>{
  const {q,clicar,campo,preencher,ler}=await tela();
  preencher('canal',canais[1]);
  preencher('referenciaCanal','WA-009');
  await clicar('linha');
  await clicar('medida','30');
  preencher('.modelo','PDM01');
  assert.equal(q('.sku').value,'PDM01-30');
  preencher('pedido','PD-999');
  preencher('fase',fases[4]);
  await clicar('mesmoCanal');
  assert.equal(campo('fechamento').value,canais[1]);
  await clicar('salvar');
  assert.equal(ler().crm_oportunidades.length,0);
  preencher('aceita',true);
  await clicar('salvar');
  const ref=ler().crm_oportunidades[0].ref;
  await clicar('abrir',ref);
  assert.equal(campo('dataPagamento').value,'');
  assert.ok(!campo('confirmar').checked);
  preencher('dataPagamento',campo('entrada').value);
  await clicar('financeiro');
  assert.equal(ler().crm_oportunidades[0].pago,false);
  preencher('confirmar',true);
  await clicar('financeiro');
  assert.equal(ler().crm_oportunidades[0].pago,true,q('#msg')?.textContent);
  assert.equal(ler().itens_por_pedido[0].receita,null);
  assert.equal(ler().crm_oportunidades[0].os,'');
  assert.equal(campo('espessura').value,'');
  assert.equal(campo('proximo').value,passos[12]);
  assert.ok(q('[data-cmd="sugerir"]').hidden);
});

test('Código em lote rejeita frações, SKU inválido e duplicatas antes de montar a cotação',async()=>{
  const {q,clicar,campo,preencher,ler}=await tela();
  preencher('referenciaCanal','CX-99');
  for(const s of ['1.5x KIT09-30','0x KIT09-30','PDP12-30 + KIT09-15','PDP12-30 + PDP12-30','2x KIT09-40 2 mm','KIT09-40 + @nome']){
    preencher('atalhoSku',s);
    await clicar('incluirCodigos');
    assert.ok(q('#msg').textContent);
    assert.equal(q('.item'),null);
  }
  preencher('atalhoSku','2x kit09-40 + PDP12-30');
  await clicar('salvar');
  assert.equal(ler().crm_oportunidades.length,0);
  await clicar('incluirCodigos');
  assert.match(q('#pecas').textContent,/5 placas/);
  assert.equal(campo('segmento').value,segmentos[0]);
  assert.equal(campo('atalhoSku').value,'');
  assert.equal(ler().crm_oportunidades.length,0);
  await clicar('salvar');
  const [o]=ler().crm_oportunidades;
  assert.deepEqual(o.linhas,[{sku:'KIT09-40',qtd:2},{sku:'PDP12-30',qtd:1}]);
  assert.equal(o.pago,false);
  assert.ok(!('atalhoSku' in o));
});

test('Retomar com itens preserva a origem e a cotação anterior até salvar explicitamente',async()=>{
  const {q,clicar,campo,preencher,ler}=await tela();
  preencher('referenciaCanal','CX-782');
  preencher('atalhoSku','PDP12-30');
  await clicar('incluirCodigos');
  await clicar('salvar');
  const original=ler().crm_oportunidades[0];
  await clicar('novo');
  preencher('canal','WhatsApp');
  preencher('referenciaCanal','CX-782');
  preencher('atalhoSku','2x KIT09-40');
  await clicar('incluirCodigos');
  const abrir=q('#duplicado [data-cmd="aproveitar"]');
  assert.equal(abrir.dataset.key,original.ref);
  abrir.click();
  await new Promise(r=>setImmediate(r));
  assert.equal(campo('ref').value,original.ref);
  assert.equal(campo('canal').value,'Instagram Direct');
  assert.match(q('#pecas').textContent,/5 placas/);
  assert.equal(ler().crm_oportunidades.length,1);
  assert.equal(ler().crm_oportunidades[0].linhas.length,1);
  await clicar('salvar');
  assert.equal(ler().crm_oportunidades[0].versao,2,q('#msg')?.textContent);
  assert.equal(ler().crm_oportunidades[0].linhas.length,2);
  assert.equal(ler().eventos.length,1);
});

test('Indicadores e filtros recolhíveis alteram a seleção sem gravar dados',async()=>{
  const {q,clicar,preencher,ler}=await tela();
  preencher('referenciaCanal','WP-83');
  await clicar('salvar');
  const rev=ler().revisao;
  assert.ok(q('#filtros').hidden);
  await clicar('filtros');
  assert.ok(!q('#filtros').hidden);
  await clicar('indicador','tempo');
  assert.ok(q('.card'));
  await clicar('indicador','arquivo');
  assert.equal(q('.card'),null);
  await clicar('limpar');
  assert.ok(q('.card'));
  assert.equal(ler().revisao,rev);
});
