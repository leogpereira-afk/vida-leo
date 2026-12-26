import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {aplicar,inicial,fases,segmentos,passos} from '../publico/placas/crm-dominio.mjs';
import {montar,contagem,filtrar} from '../publico/placas/crm-ui.mjs';

const proposta={ref:'AT-01',origem:'Instagram Direct',canal:'Instagram Direct',referenciaCanal:'CX-01',evento:'EV-01',
  entrada:'2025-01-01',retorno:'2025-01-05',fase:fases[4],segmento:'Pisos',responsavel:'Financeiro',proximo:passos[11],
  pedido:'P-01',aceita:true,fechamento:'WhatsApp',linhas:[{sku:'KIT09-30',qtd:2},{sku:'PDP12-30',qtd:1},{sku:'PDP04-40',qtd:1}]};
const origem=()=>aplicar(inicial(),{tipo:'salvar',dados:proposta});
const alvo={ref:proposta.ref,versao:1};
const migracao={...alvo,tipo:'canal',canal:'WhatsApp',evento:'EV-02',referenciaCanal:'WA-01',confirmarVinculo:true};
const pago=()=>aplicar(aplicar(origem(),migracao),{tipo:'financeiro',...alvo,dataPagamento:'2025-01-02',confirmar:true});
const aguardar=()=>new Promise(resolve=>setImmediate(resolve));

test('Filtros combinados buscam pela referência anterior e preservam o canal atual',()=>{
  const e=aplicar(origem(),migracao);
  const filtro={origem:'Instagram Direct',canal:'WhatsApp',segmento:segmentos[0],fase:fases[4],retorno:'2025-01-05'};
  for(const busca of ['cx-01','AT-01','EV-01','WA-01','KIT09','P-01'])
    assert.equal(filtrar(e,{...filtro,busca}).length,1);
  for(const campo of Object.keys(filtro))assert.equal(filtrar(e,{...filtro,[campo]:'Outro'}).length,0);
  assert.throws(()=>aplicar(e,{tipo:'salvar',dados:{...proposta,ref:'AT-02',pedido:'P-02',evento:'EV-03',canal:'WhatsApp'}}),/vinculada/);
});
test('As contagens físicas e comerciais descontam somente as unidades devolvidas',()=>{
  const e=pago(),c=contagem(e.itens_por_pedido);
  assert.equal(c.vendas.reduce((s,i)=>s+i.qtd,0),4);
  assert.equal(c.pecas.reduce((s,i)=>s+i.qtd,0),6);
  const devolucao=aplicar(e,{tipo:'item',...alvo,sku:'KIT09-30',dados:{devolvidas:1}});
  const {vendas,pecas}=contagem(devolucao.itens_por_pedido);
  assert.equal(vendas.find(i=>i.sku==='KIT09-30').qtd,1);
  assert.deepEqual(pecas.map(i=>i.qtd),[2,1,1]);
  assert.deepEqual(contagem([]),{vendas:[],pecas:[]});
});
test('Componentes reais de funil, tabela, itens e pagamento não gravam ao navegar',async()=>{
  const {document}=parseHTML('<html><body><main></main></body></html>');
  const el=document.querySelector('main');
  let chamadas=0;
  await montar(el,{autorizado:()=>true,transacao:async c=>{assert.equal(c,undefined);chamadas++;return pago()}});
  const q=s=>el.shadowRoot.querySelector(s);
  const clicar=async seletor=>{q(seletor).click();await aguardar()};
  assert.equal(el.shadowRoot.querySelectorAll('.lane').length,fases.length);
  assert.match(q('.card').textContent,/AT-01/);
  await clicar('[data-key="Tabela"]');
  assert.equal(el.shadowRoot.querySelectorAll('th').length,20);
  assert.match(q('tbody').textContent,/EV-02/);
  await clicar('[data-key="Itens pagos"]');
  assert.match(q('#lista').textContent,/Placas físicas · 6/);
  assert.equal(el.shadowRoot.querySelectorAll('tbody tr').length,3);
  const d=q('dialog');
  d.showModal=()=>{d.open=true};
  d.close=()=>{d.open=false};
  await clicar('[data-cmd="item"]');
  assert.equal(q('input[name="receita"]').value,'');
  assert.equal(q('input[name="frete"]').value,'');
  await clicar('dialog [data-cmd="fechar"]');
  await clicar('[data-cmd="abrir"]');
  assert.match(q('dialog').textContent,/Pagamento conferido/);
  assert.equal(el.shadowRoot.querySelectorAll('select.sku').length,3);
  assert.equal(el.shadowRoot.querySelectorAll('select.sku')[0].querySelectorAll('option').length,69);
  assert.equal(chamadas,1);
});
test('A interface interrompe a leitura sem sessão válida e não abre o atendimento sem servidor',async()=>{
  for(const autorizado of [false,true]){
    const {document}=parseHTML('<html><body><main></main></body></html>');
    const el=document.querySelector('main');
    let tentativas=0;
    await montar(el,{codigo:'KIT09',autorizado:()=>autorizado,transacao:async()=>{tentativas++;throw Error('falha')}});
    assert.equal(tentativas,Number(autorizado));
    assert.equal(el.shadowRoot.querySelector('dialog').childElementCount,0);
    if(autorizado)assert.match(el.shadowRoot.querySelector('#base').textContent,/indisponível/);
  }
});
test('Espessuras conflitantes não autorizam uma OS e não prendem uma proposta antes do pagamento',()=>{
  assert.throws(()=>aplicar(origem(),{...alvo,tipo:'producao',espessura:2}),/pago/);
  const e=aplicar(pago(),{...alvo,tipo:'producao',espessura:3,espessura_mm:2});
  assert.equal(e.crm_oportunidades[0].fase,fases[8]);
  assert.equal(e.crm_oportunidades[0].os,'');
});

test('Atalho do Plá abre cotações por canal sem iniciar nova ficha e permite limpar',async()=>{
  const {document}=parseHTML('<html><body><main></main></body></html>');
  const el=document.querySelector('main'),e=origem();
  e.crm_oportunidades.push({...e.crm_oportunidades[0],ref:'AT-02',fase:fases[2]},
    {...e.crm_oportunidades[0],ref:'AT-03',fase:fases[2],canal:'WhatsApp'});
  await montar(el,{autorizado:()=>true,cotacoesCanal:'Instagram Direct',transacao:async c=>{assert.equal(c,undefined);return e}});
  const q=s=>el.shadowRoot.querySelector(s);
  assert.equal(el.shadowRoot.querySelectorAll('.card').length,1);
  assert.match(q('.card').textContent,/AT-02/);
  assert.ok(!q('dialog').open);
  q('[data-cmd=limpar]').click();await aguardar();
  assert.equal(el.shadowRoot.querySelectorAll('.card').length,3);
});

test('Ficha paga exibe perfis, revisões e trava o texto do PCP assim que a espessura diverge',async()=>{
  const {document,Event}=parseHTML('<html><body><main></main></body></html>');
  const el=document.querySelector('main'),e=pago(),o=e.crm_oportunidades[0];
  o.versao=2;
  e.itens_por_pedido.forEach(i=>i.versao=2);
  await montar(el,{autorizado:()=>true,transacao:async c=>{assert.equal(c,undefined);return e},
    pla:async (acao,dados)=>{
      assert.equal(acao,'versoes');assert.deepEqual(dados,{ref:o.ref});
      return {versoes:[{ref:o.ref,versao:1,linhas:[{sku:'PDP12-40',qtd:1}],entrega:false,substituida:'2026-12-26T11:00Z'}]};
    }});
  const q=s=>el.shadowRoot.querySelector(s);
  const clicar=async cmd=>{q('[data-cmd="'+cmd+'"]').click();await aguardar()};
  const d=q('dialog');
  d.showModal=()=>{d.open=true};
  d.close=()=>{d.open=false};
  await clicar('abrir');
  assert.match(q('#volume').textContent,/30 × 30 cm · 5 placas.*40 × 40 cm · 1 placa/);
  for(const nome of ['peso30','peso40','prevTabela','prevFrete'])assert.equal(q('[name='+nome+']').value,'');
  await clicar('versoes');
  assert.match(q('#versoes').textContent,/v1.*PDP12-40/s);
  const esp=q('[name=espessura]'),itens=q('[name=itens]');
  const digitar=el=>el.dispatchEvent(new Event('input',{bubbles:true}));
  esp.value='3';digitar(esp);
  assert.equal(q('#textoPCP'),null);
  itens.checked=true;digitar(itens);
  assert.match(q('#textoPCP').textContent,/PDP12-30.*3 mm|3 mm.*PDP12-30/s);
  assert.equal(el.shadowRoot.querySelectorAll('#pcp .good').length,3);
  esp.value='2';digitar(esp);
  assert.equal(q('#textoPCP'),null);
  assert.equal(q('[data-cmd=copiarPCP]'),null);
});
