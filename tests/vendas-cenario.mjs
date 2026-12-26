import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {catalogo_skus} from '../publico/placas/crm-catalogo.mjs';
import {montarCenario} from '../publico/placas/vendas-cenario.mjs';

function tela(op={}){
  const {document}=parseHTML('<html><body><section></section></body></html>');
  const el=document.querySelector('section').attachShadow({mode:'open'});
  montarCenario(el,{metas:{kit:40,avulsa:50},...op});
  const q=s=>el.querySelector(s),campo=k=>q('[name="'+k+'"]');
  const texto=s=>q(s).textContent.replace(/\s+/g,' ').trim();
  const preencher=dados=>{
    for(const [k,v] of Object.entries(dados)){
      const e=campo(k);
      if(e.tagName==='SELECT'){
        e.querySelector('[value="'+v+'"]').selected=true;
        e.onchange();
      }else if(e.type==='checkbox'){e.checked=v;e.onchange()}
      else{e.value=String(v);e.oninput()}
    }
  };
  return {el,q,campo,texto,preencher};
}
const despesas={preco:'100,00',custo:'30',fixo:2,taxa:'10',tributos:'5',frete:'3',midia:100};
const volume={visitas:1000,conservador:1,base:2,otimista:3,perdas:10,unidades:2};

test('Catálogo oficial, cinco canais e hipóteses ilustrativas, sem valores de venda predefinidos',()=>{
  const {el,q,campo,texto}=tela();
  assert.equal(campo('sku').value,'KIT09-30');
  assert.equal(campo('horizonte').value,'30');
  assert.equal(campo('canal').value,'Mercado Livre');
  assert.deepEqual([...campo('sku').querySelectorAll('option')].map(e=>e.value),catalogo_skus.map(p=>p.sku));
  assert.deepEqual([...campo('canal').querySelectorAll('option')].map(e=>e.value),['Mercado Livre','Shopee','Amazon Brasil','Magalu','TikTok Shop']);
  assert.match(texto('section'),/ilustrativ/i);
  assert.match(texto('[data-meta]'),/40%/);
  for(const k of Object.keys(despesas))assert.equal(campo(k).value,'');
  assert.equal(q('a,script,img,form,[data-acao]'),null);
  assert.ok([...el.querySelectorAll('input,select')].every(e=>e.closest('label')));
  assert.equal(q('[data-economia] [data-margem]'),null);
});

test('Volume desconta perdas antes da produção, compara conversões e usa peças do SKU certo',()=>{
  const {preencher,texto}=tela({canal:'Shopee',sku:'KIT01-40',horizonte:90});
  preencher(volume);
  assert.equal(texto('[data-brutos]'),'60');
  assert.equal(texto('[data-liquidos]'),'54');
  assert.equal(texto('[data-unidades]'),'108');
  assert.equal(texto('[data-placas]'),'540');
  for(const sku of ['PDP12','PDP13','PDP04','PDP05','PDP09'])assert.ok(texto('[data-composicao]').includes(sku+'-40'));
  for(const [chave,total] of [['conservador','27'],['base','54'],['otimista','81']])
    assert.equal(texto('[data-hipotese="'+chave+'"] [data-qtd]'),total);
  preencher({sku:'PDP04-30',horizonte:60});
  assert.equal(texto('[data-placas]'),'72');
  assert.match(texto('[data-meta]'),/50%/);
  assert.doesNotMatch(texto('[data-composicao]'),/-40/);
});

test('Receita e margem distinguem unidades, pedidos e mídia do período. CAC e ROAS exigem atribuição',()=>{
  const {preencher,texto,q}=tela();
  preencher({...volume,...despesas});
  // 18 pedidos, 36 kits. Antes da mídia cada pedido gera R$ 105 de contribuição.
  assert.equal(texto('[data-receita]'),'R$ 3.600,00');
  assert.equal(texto('[data-contribuicao]'),'R$ 1.790,00');
  assert.equal(texto('[data-margem]'),'49,72%');
  assert.equal(q('[data-cac]'),null);
  assert.equal(q('[data-roas]'),null);
  preencher({aquisicao:true});
  assert.equal(texto('[data-roas]'),'36,00×');
  assert.equal(texto('[data-cac]'),'R$ 5,56');
  assert.equal(texto('[data-cac-max]'),'R$ 25,00');
  assert.match(texto('[data-economia]'),/Meta atingida/);
  preencher({midia:'450,01'});
  assert.match(texto('[data-economia]'),/Abaixo da meta/);
  preencher({midia:'0'});
  assert.doesNotMatch(texto('[data-economia]'),/Infinity|NaN|undefined/);
  assert.equal(q('[data-roas]'),null);
});

test('Margem indisponível sem todos os dados. Sem vendas, preserva o custo de mídia',()=>{
  const {preencher,texto,q}=tela({metas:null});
  preencher({...volume,...despesas,frete:''});
  assert.equal(q('[data-contribuicao]'),null);
  preencher({frete:'0',perdas:100,aquisicao:true});
  assert.equal(texto('[data-placas]'),'0');
  assert.equal(texto('[data-contribuicao]'),'-R$ 100,00');
  assert.equal(q('[data-cac]'),null);
  assert.equal(q('[data-cac-max]'),null);
  assert.doesNotMatch(texto('[data-economia]'),/Meta atingida|Abaixo da meta|NaN|Infinity/);
  preencher({perdas:0});
  assert.match(texto('[data-meta]'),/indisponível/i);
  assert.equal(q('[data-cac-max]'),null);
});

test('Trocar prazo invalida a verba. Trocar oferta ou canal limpa todos os dados comerciais',()=>{
  const {campo,preencher,q}=tela({canal:'ML',horizonte:'60'});
  assert.equal(campo('canal').value,'Mercado Livre');
  assert.equal(campo('horizonte').value,'60');
  preencher({...despesas,horizonte:90});
  assert.equal(campo('midia').value,'');
  assert.equal(campo('preco').value,'100,00');
  for(const troca of [{sku:'KIT06-30'},{canal:'Amazon Brasil'}]){
    preencher({...despesas,aquisicao:true,...troca});
    for(const k of Object.keys(despesas))assert.equal(campo(k).value,'');
    assert.equal(campo('aquisicao').checked,false);
    assert.equal(q('[data-margem]'),null);
  }
});

test('Não aceita frações de unidade, valores inválidos, excesso de taxas nem conversões invertidas',()=>{
  const {campo,preencher,q,texto}=tela();
  for(const [k,v] of [['unidades','0,5'],['visitas','1e2'],['unidades',0],['perdas','100,01'],['base','4'],['otimista','-1']]){
    preencher({...volume,[k]:v});
    assert.equal(q('[data-placas]'),null,k);
    assert.ok(texto('[data-aviso]'),k);
  }
  preencher(volume);
  for(const [k,v] of [['preco',0],['custo','0,00'],['midia','0.004'],['tributos','95'],['taxa',-1],['frete','<script>x</script>']]){
    preencher({...despesas,[k]:v});
    assert.equal(q('[data-receita]'),null,k);
    assert.equal(campo(k).getAttribute('aria-invalid'),'true');
    assert.ok(q('[data-placas]'));
    assert.equal(q('script'),null);
  }
});

test('Dados externos nunca montam HTML, produtos antigos ou metas não numéricas',()=>{
  const ataque='"><img src=x onerror=alert(1)>';
  const {q,campo,texto}=tela({canal:ataque,sku:'KIT09-15',horizonte:ataque,metas:{kit:ataque}});
  assert.equal(q('img,script'),null);
  assert.equal(campo('sku').value,'KIT09-30');
  assert.equal(campo('canal').value,'Mercado Livre');
  assert.equal(campo('horizonte').value,'30');
  assert.match(texto('[data-meta]'),/indisponível/i);
});

test('Usar exemplo restaura 1.000 visitas, 1% de conversão, uma unidade e zero perdas sem números financeiros',()=>{
  const {preencher,texto,q,campo}=tela();
  preencher({...volume,...despesas,aquisicao:true});
  assert.equal(texto('[data-restaurar]'),'Usar exemplo');
  q('[data-restaurar]').click();
  assert.equal(campo('visitas').value,'1000');
  assert.equal(campo('perdas').value,'0');
  assert.equal(campo('base').value,'1');
  assert.equal(campo('unidades').value,'1');
  assert.equal(texto('[data-liquidos]'),'10');
  assert.equal(texto('[data-placas]'),'20');
  for(const k of Object.keys(despesas))assert.equal(campo(k).value,'');
  assert.equal(campo('aquisicao').checked,false);
  assert.match(texto('section'),/exemplo não representa uma previsão real da loja/);
});

test('As 68 variantes simulam placas físicas pela composição e pela medida oficiais',()=>{
  const {el,preencher,texto}=tela();
  for(const p of catalogo_skus){
    preencher({sku:p.sku});
    assert.equal(texto('[data-placas]'),String(10*p.componentes.length),p.sku);
    assert.equal(texto('[data-unidades]'),'10');
    const placas=[...el.querySelectorAll('[data-composicao] span')].map(e=>e.textContent);
    assert.deepEqual(placas,p.componentes.map(sku=>'10 × '+sku),p.sku);
    assert.ok(texto('[data-volume]').includes(p.lado+' × '+p.lado+' cm'));
  }
});

test('Baixa conversão arredonda só no fim, custo deficitário não gera limite de aquisição fictício',()=>{
  const {preencher,texto,q}=tela();
  preencher({visitas:51,perdas:20});
  assert.equal(texto('[data-brutos]'),'1');
  assert.equal(texto('[data-liquidos]'),'0');
  preencher({horizonte:90,...despesas,custo:120,aquisicao:true});
  assert.equal(texto('[data-brutos]'),'2');
  assert.equal(texto('[data-liquidos]'),'1');
  assert.equal(texto('[data-contribuicao]'),'-R$ 140,00');
  assert.equal(q('[data-cac-max]'),null);
  assert.match(texto('[data-economia]'),/Mesmo sem mídia/);
});

test('Comissão em meio centavo, custo alto e custo mínimo conservam a precisão monetária',()=>{
  const {preencher,texto}=tela();
  preencher({preco:'1,05',custo:'0,01',taxa:10,tributos:0,frete:0,fixo:0,midia:0});
  assert.equal(texto('[data-contribuicao]'),'R$ 9,30');
  preencher({visitas:9999999,unidades:9999999,otimista:100,base:100,horizonte:90,preco:'9999999,99',taxa:0,midia:0});
  const esperado=9999999n*3n*9999999n*999999999n;
  assert.equal(texto('[data-receita]').replace(/\D/g,''),String(esperado));
  assert.doesNotMatch(texto('[data-economia]'),/NaN|Infinity/);
});
