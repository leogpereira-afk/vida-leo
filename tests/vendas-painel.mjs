import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {montarVendas} from '../publico/placas/vendas-painel.mjs';
import {inicial,aplicar} from '../publico/placas/crm-dominio.mjs';

function venda(e,numero,fechamento,dia){
  const ref='VV-'+numero,versao=1,entrada='2025-11-'+dia;
  const dados={ref,versao,entrada,origem:'Instagram Direct',canal:fechamento,fechamento,
    referenciaCanal:'CX-'+numero,evento:'EM-'+numero,segmento:'Pisos',palavra:'PISO',aplicacao:'Balcão',
    fase:'Conferência financeira',responsavel:'Financeiro',proximo:'Validar pagamento na origem',
    retorno:entrada,pedido:'PD-'+numero,aceita:true,linhas:[{sku:'KIT09-30',qtd:2},{sku:'PDP12-30',qtd:1}]};
  const atual=aplicar(e,{tipo:'salvar',dados});
  return aplicar(atual,{tipo:'financeiro',ref,versao,dataPagamento:entrada,confirmar:true});
}
function abrir(estado=inicial()){
  const {document,Event}=parseHTML('<html><body><section></section></body></html>');
  const el=document.querySelector('section');
  let arquivos=[],ativo=true;
  montarVendas(el,{estado,metas:{avulsa:47,kit:41},hoje:'2025-11-28',vigente:()=>ativo,baixar:(...args)=>arquivos.push(args)});
  const q=s=>el.querySelector(s);
  function filtro(k,v){
    const b=q('[data-filtro='+k+']');
    b.querySelector('option[value="'+v+'"]').selected=true;b.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const clicar=s=>q(s).click();
  return {el,q,arquivos,clicar,filtro,sair:()=>{ativo=false}};
}
test('Sem vendas reais não há campeão, projeção de vendas ou exportação de números hipotéticos',()=>{
  const {q,el,clicar}=abrir();
  assert.match(q('[data-va-total]').textContent,/Sem base para prever/);
  assert.ok(q('[data-va-csv]').disabled);
  clicar('[data-ir=piloto]');
  assert.equal(el.querySelectorAll('[data-simular]').length,3);
  clicar('[data-simular="KIT06-30"]');
  assert.equal(q('[name=sku]').value,'KIT06-30');
  assert.equal(q('[data-placas]').textContent,'40');
  assert.ok(q('[data-modo=resultado]').hidden);
  clicar('[data-ir=trafego]');
  assert.equal(el.querySelectorAll('.pd-tr-canal').length,5);
  clicar('[data-ir=resultado]');
  assert.match(q('[data-va-total]').textContent,/Sem vendas validadas/);
});
test('Cada marketplace entra como fechamento, somando os componentes sem criar vendas na origem',()=>{
  let e=inicial();
  for(const [i,v] of ['Mercado Livre','Shopee','Amazon Brasil','Magalu','TikTok Shop'].entries())
    e=venda(e,i+1,v,['01','08','15','22','25'][i]);
  const antes=structuredClone(e);
  const {el,q,clicar,filtro,arquivos,sair}=abrir(e);
  assert.match(q('.va-lider').textContent,/KIT09-30 · 10/);
  assert.match(q('[data-composicao-real]').textContent,/PDP12-30 · 15/);
  assert.match(q('.va-projecao').textContent,/16 unidades/);
  assert.match(q('.va-aviso').textContent,/10 linha/);
  filtro('grupo','canal');
  assert.equal(el.querySelectorAll('[data-ranking] tbody tr').length,5);
  clicar('[data-va-csv]');
  assert.equal(arquivos.length,1);
  assert.doesNotMatch(arquivos[0][1],/VV-|PD-|CX-|Instagram Direct/);
  filtro('canal','Shopee');
  assert.equal(el.querySelectorAll('[data-ranking] tbody tr').length,1);
  assert.match(q('.va-projecao').textContent,/Sem base/);
  filtro('lado','40');
  assert.ok(q('[data-va-csv]').disabled);
  assert.deepEqual(e,antes);
  sair();clicar('[data-ir=simular]');
  assert.equal(q('[name=sku]'),null);
});
test('A contribuição negativa aciona a revisão. Filtros e dados de cenário permanecem isolados',()=>{
  const e=venda(inicial(),1,'Amazon Brasil','04');
  for(const i of e.itens_por_pedido)Object.assign(i,{receita:10000,custos:11000,taxas:0,frete:0,contribuicao:-1000});
  const {q,clicar,filtro}=abrir(e);
  assert.match(q('.va-aviso').textContent,/Abaixo da meta/);
  assert.ok(q('.va-perda'));
  filtro('tipo','kit');filtro('horizonte',60);
  assert.equal(q('[data-ranking] tbody tr th').textContent.includes('KIT09-30'),true);
  clicar('[data-ir=simular]');
  assert.equal(q('[name=horizonte]').value,'60');
  clicar('[data-ir=resultado]');
  assert.match(q('.va-num strong').textContent,/1/);
});

test('Procura separa origem de fechamento e preserva o funil sem revelar referências',()=>{
  const e=venda(inicial(),1,'Shopee','02');
  e.crm_oportunidades.push({entrada:'2025-11-05',ref:'INVISIVEL',fase:'Em definição',origem:'WhatsApp',segmento:'Pisos',linhas:[{sku:'PDP04-40',qtd:2}]});
  const {q,clicar,filtro}=abrir(e);
  clicar('[data-ir=procura]');
  const tela=q('[data-modo=procura]');
  assert.match(tela.textContent,/50%/);
  assert.match(tela.textContent,/PDP04-40/);
  assert.doesNotMatch(tela.textContent,/INVISIVEL|Shopee/);
  filtro('origem','Instagram Direct');
  assert.match(tela.textContent,/100%/);
  assert.doesNotMatch(tela.textContent,/PDP04-40/);
});
