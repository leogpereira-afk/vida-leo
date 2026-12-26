import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseHTML} from 'linkedom';
import {catalogo_skus} from '../publico/placas/crm-catalogo.mjs';
import {simularMargem as calcular,montarComercial} from '../publico/placas/crm-comercial.mjs';

const custos={producao:'21,43',embalagem:'1',fixo:'2',frete:'3',taxa:'12',tributos:'10',midia:'0'};
const metas={avulsa:47,kit:35};
const simularMargem=(sku,dados)=>calcular(sku,dados,metas);
const plano={edicao:'3mm-20261225',metas,pilotos:['KIT09','KIT10','KIT06'].map(c=>[c,'Teste','Cena']),canais:[],expansao:[],visao:'Exemplo',valores:'Texto de teste'};
function tela(missao='',op={}){
  const {document}=parseHTML('<html><body><section></section></body></html>');
  const el=document.querySelector('section');
  montarComercial(el,{...plano,missao:missao||"Exemplo"},op);
  const q=s=>el.querySelector(s);
  const selecionar=(nome,v)=>{
    const s=q('[name="'+nome+'"]');
    s.querySelector('[value="'+v+'"]').selected=true;
    s.onchange();
  };
  const preencher=d=>Object.entries(d).forEach(([nome,v])=>{
    const input=q('[name="'+nome+'"]');
    input.value=v;
    input.oninput();
  });
  return {el,q,selecionar,preencher};
}

test('Plano usa apenas os 68 SKUs, sem montar scripts, fotos, tarifas ou dados pessoais do acervo',()=>{
  const ataque='<div id="marca"><section><h3>R$ 777,12 e 2 mm</h3><img src="x"><script>alert(1)</script><p>teste@example.test</p></section></div>';
  for(const html of ['',ataque]){
    const {el,q}=tela(html);
    assert.match(el.textContent,/Missão.+Visão.+Valores em prática/s);
    assert.match(el.textContent,/Canais de venda/);
    assert.doesNotMatch(el.innerHTML,/<script|<img|<iframe/);
    assert.equal(q('script,img,iframe,object,form,a'),null);
    const opcoes=[...el.querySelectorAll('[name=sku] option')].map(o=>o.value).filter(Boolean);
    assert.deepEqual(opcoes,catalogo_skus.map(p=>p.sku));
    assert.ok([...el.querySelectorAll('input')].every(x=>x.value===''));
    const rascunhos=q('[data-rascunhos]');
    assert.deepEqual([...rascunhos.querySelectorAll('[data-acao=novo]')].map(x=>x.dataset.valor),['KIT09','KIT10','KIT06']);
    assert.doesNotMatch(rascunhos.textContent,/R\$|\bOS\b|custo|preço|24195/i);
    for(const card of rascunhos.querySelectorAll('article'))assert.match(card.textContent,/3 mm.*30 × 30 cm.*40 × 40 cm.*sob consulta/s);
  }
  assert.equal(tela(ataque,{autorizado:()=>false}).el.childElementCount,0);
});

test('Piso interno arredonda para cima para a meta privada de cada tipo de produto',()=>{
  for(const p of catalogo_skus){
    const s=simularMargem(p.sku,custos);
    assert.equal(s.meta,p.codigo.startsWith('KIT')?metas.kit:metas.avulsa);
    assert.equal(s.piso,Math.ceil(2743*100/(78-s.meta)));
    assert.ok(s.margem>=s.meta);
    assert.equal(s.atinge,true);
    const menor=simularMargem(p.sku,{...custos,preco:((s.piso-1)/100).toFixed(2)});
    assert.equal(menor.atinge,false);
    assert.ok(menor.margem<menor.meta);
  }
});

test('Sem premissas não há simulação. Valores impossíveis, 15 cm e gratuidade são recusados',()=>{
  for(const k of Object.keys(custos))assert.equal(simularMargem('KIT09-30',{...custos,[k]:''}),null);
  for(const altera of [{preco:'0'},{producao:'0'},{taxa:'-1'},{tributos:'55'},{frete:'0.004'},{midia:'abc'}])
    assert.throws(()=>simularMargem('KIT09-40',{...custos,...altera}));
  assert.throws(()=>simularMargem('KIT09-15',custos));
  const s=simularMargem('KIT09-30',{...custos,preco:'10,00'});
  assert.equal(s.atinge,false);
  assert.equal(s.contribuicao,-1963);
});

test('A simulação projeta três meses por SKU e canal sem transportar valores entre cenários',()=>{
  const {el,q,selecionar,preencher}=tela();
  selecionar('sku','KIT06-40');
  selecionar('canal','Nuvemshop');
  preencher({...custos,preco:'100,00',mes1:'1',mes2:'0',mes3:'2'});
  assert.match(q('[data-resultado]').textContent,/Meta atingida/);
  assert.match(q('[data-projecao]').textContent,/Pedidos3Placas físicas12.*300,00.*151,71/);
  preencher({mes2:'0.5'});
  assert.match(q('[data-projecao]').textContent,/inteiros/);
  selecionar('canal','Mercado Livre');
  assert.ok([...el.querySelectorAll('input')].every(x=>x.value===''));
  preencher(custos);
  selecionar('sku','PDP04-30');
  assert.match(q('[data-composicao]').textContent,/47%/);
  assert.ok([...el.querySelectorAll('input')].every(x=>x.value===''));
  preencher(custos);
  q('[data-limpar]').click();
  assert.ok([...el.querySelectorAll('input')].every(x=>x.value===''));
});
