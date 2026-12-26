import {catalogo_skus,obterSKU} from './crm-catalogo.mjs';

const h=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dinheiro=centavos=>(centavos/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const percentual=v=>v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
function meta(p,metas){
  const alvo=p.componentes.length>1?metas?.kit:metas?.avulsa;
  if(!Number.isInteger(alvo)||alvo<=0||alvo>=100)throw Error('Confira as metas no plano comercial.');
  return alvo;
}
const canais=['Nuvemshop','WhatsApp','Instagram Direct','Mercado Livre','Amazon Brasil','Shopee','Magalu','TikTok Shop','Revenda direta','Outro'];
const campos=[
  ['producao','Produção da unidade (R$)'],['embalagem','Embalagem (R$)'],
  ['fixo','Tarifas fixas e outras despesas variáveis (R$)'],['frete','Frete líquido absorvido (R$)'],
  ['taxa','Comissões e pagamento (%)'],['tributos','Tributos (%)'],['midia','Mídia e perdas (%)'],
  ['preco','Preço de teste opcional (R$)']
];
const meses=['mes1','mes2','mes3'];

// Reais em centavos e percentuais em centésimos de ponto percentual.
// Os campos são somente desta simulação. Nem o histórico nem os pedidos são consultados.
function valor(v){
  if(typeof v!=='string'||!/^\d{1,7}([,.]\d{1,2})?$/.test(v.trim()))
    throw Error('Confira os valores. Use até sete dígitos e duas casas decimais, sem separador de milhar.');
  const [inteiro,fracao='']=v.trim().split(/[,.]/);
  return Number(inteiro)*100+Number(fracao.padEnd(2,'0'));
}
export function simularMargem(sku,dados,metas){
  const p=obterSKU(sku);
  const base=campos.slice(0,-1).map(([k])=>dados[k]);
  if(base.some(v=>v==null||v===''))return null;
  const [producao,embalagem,fixo,frete,taxa,tributos,midia]=base.map(valor);
  if(!producao)throw Error('Informe um custo de produção positivo.');
  const custo=producao+embalagem+fixo+frete;
  const liquido=10000-taxa-tributos-midia;
  const disponivel=liquido-meta(p,metas)*100;
  if(disponivel<=0)throw Error('Taxas, tributos, mídia e meta atingem ou ultrapassam 100%. Revise o cenário.');
  // Arredondamento para cima protege a meta no centavo. Percentuais incidem sobre a venda.
  const piso=Math.ceil(custo*10000/disponivel);
  if(piso>999999999)throw Error('O piso ultrapassa o limite do simulador. Confira custos e percentuais.');
  const preco=dados.preco==null||dados.preco===''?piso:valor(dados.preco);
  if(!preco)throw Error('O preço de teste precisa ser positivo. Deixe o campo vazio para usar o piso.');
  const contribuicao=(preco*liquido-custo*10000)/10000;
  return {piso,preco,contribuicao,margem:contribuicao*100/preco,meta:meta(p,metas),atinge:preco>=piso};
}

function rascunhos(pilotos){
  return pilotos.map(([codigo,segmento,mensagem])=>{
    const p=obterSKU(codigo+'-30');
    const composicao=p.componentes.map(s=>obterSKU(s).codigo).join(' · ');
    return `<article class="cartao bloco"><div class="rotulo">${h(codigo)} · ${h(segmento)}</div>
      <h3>${h(p.nome)} em acrílico transparente de 3 mm</h3>
      <p>${h(mensagem)}</p><p>O conjunto traz ${p.componentes.length} placas, todas de 30 × 30 cm ou todas de 40 × 40 cm. A amostra é da loja. Condições sob consulta.</p>
      <small>${h(composicao)}</small>
      <div class="acoes"><button type="button" data-acao="novo" data-valor="${codigo}">Cotar ${codigo} no CRM</button></div>
    </article>`;
  }).join('');
}

// Textos e metas vêm do pacote privado conferido pela Central.
export function montarComercial(elemento,dados,op={}){
  if(op.autorizado?.()===false)return;
  const {metas,pilotos,missao,visao,valores,canais:atendimento,expansao}=dados;
  if(dados.edicao!=='3mm-20261225'||!Array.isArray(pilotos)||pilotos.length!==3||
      !Array.isArray(atendimento)||!Array.isArray(expansao))throw Error('Plano comercial inválido.');
  for(const p of catalogo_skus)meta(p,metas);
  const plano=`<details class="cartao"><summary>Marca e atendimento</summary>
    <div class="bloco pd-duas"><div><h3>Da amostra ao ambiente.</h3>
      <b>Missão</b><p>${h(missao)}</p><b>Visão</b><p>${h(visao)}</p><b>Valores em prática</b><p>${h(valores)}</p>
    </div><div><h3>Canais de venda</h3><p>Metas internas sugeridas para dias úteis das 8h às 18h de Brasília. Confirme a escala da equipe.</p>
      ${atendimento.map(([nome,prazo])=>`<div class="pd-custo">${h(nome)} <b>${h(prazo)}</b></div>`).join('')}
      <p>Confirme o vínculo ao trocar de canal. Preserve a origem e conte a venda uma única vez pelo canal de fechamento.</p>
      <div class="acoes"><button type="button" data-acao="aba" data-valor="4">Ver canais</button><button type="button" data-acao="aba" data-valor="3">Testar o Plá</button></div>
    </div></div>
  </details>
  <details class="cartao"><summary>Expansão em 90 dias</summary>
    <ol class="bloco">${expansao.map(([titulo,texto])=>`<li><b>${h(titulo)}</b><p>${h(texto)}</p></li>`).join('')}</ol>
  </details>`;
  const campo=(nome,titulo,inteiro=false)=>`<label>${titulo}<input name="${nome}" type="text" autocomplete="off" inputmode="${inteiro?'numeric':'decimal'}" placeholder="A informar"></label>`;
  const opcoes=catalogo_skus.map(p=>`<option value="${p.sku}">${p.sku} · ${h(p.nome)} · ${p.lado} × ${p.lado} cm</option>`).join('');
  elemento.innerHTML=`<div class="dupla">
    <article class="cartao bloco"><div class="cab"><h3>Simulador de margem</h3><button type="button" data-limpar>Limpar cenário</button></div>
      <p>Uma unidade comercial por pedido. Informe o custo total da avulsa ou de todas as peças do kit em acrílico transparente de 3 mm.</p>
      <div class="grade campos"><label>Canal de fechamento<select name="canal"><option value="" selected>Escolha o canal</option>${canais.map(c=>`<option value="${c}">${c}</option>`).join('')}</select></label>
        <label>Produto e medida<select name="sku"><option value="" selected>Escolha entre ${catalogo_skus.length} SKUs</option>${opcoes}</select></label></div>
      <p data-composicao></p>
      <div class="acoes"><button type="button" data-acao="novo" data-cotar hidden>Iniciar cotação no CRM</button></div>
      <div class="grade campos">${campos.map(([k,t])=>campo(k,t)).join('')}</div>
      <p>Preencha zero apenas quando a despesa for nula. Inclua a tarifa sobre o frete em outras despesas, se houver. Evite contar o mesmo custo duas vezes.</p>
      <small>Trocar de canal ou produto limpa os valores. A simulação fica apenas nesta tela e não altera a loja ou o CRM.</small>
    </article>
    <aside><article class="cartao bloco"><div class="rotulo">CENÁRIO INTERNO</div><h3>Margem de contribuição</h3>
      <p>Meta de ${metas.avulsa}% nas avulsas e ${metas.kit}% nos kits, antes das despesas fixas.</p>
      <div data-resultado role="status" aria-live="polite"></div>
      <p>O piso cobre os custos informados e preserva a meta após os descontos percentuais. Sem preço de teste, a projeção usa o piso calculado.</p>
      <small>Venda sob consulta até aprovação comercial.</small>
    </article>
    <article class="cartao bloco"><h3>Projeção de 90 dias</h3>
      <p>Informe os pedidos pagos previstos para cada mês deste cenário.</p>
      <div class="grade campos">${meses.map((k,i)=>campo(k,'Mês '+(i+1),true)).join('')}</div>
      <div class="nota" data-projecao role="status" aria-live="polite"></div>
    </article></aside></div>
    <div class="cab indicadores"><div><h2>Mercado Livre</h2><p>Três rascunhos para revisão. Confira as peças e fotografe cada kit antes de anunciar.</p></div></div>
    <div class="pd-marcas" data-rascunhos>${rascunhos(pilotos)}</div>
    <div class="cab"></div>${plano}`;
  const q=s=>elemento.querySelector(s);
  const entrada=k=>q('[name="'+k+'"]');
  const resultado=q('[data-resultado]'),projecao=q('[data-projecao]');
  const linha=(titulo,v)=>`<div class="pd-custo">${titulo}<b>${v}</b></div>`;
  function calcular(){
    const sku=entrada('sku').value;
    projecao.textContent='Preencha os valores e os três meses para projetar.';
    const p=sku?obterSKU(sku):null;
    const atalho=q('[data-cotar]');
    atalho.hidden=!p;
    atalho.dataset.valor=p?.sku||'';
    q('[data-composicao]').textContent=p?`${p.componentes.join(' + ')} · meta de ${meta(p,metas)}%`:'Escolha a medida exata do produto.';
    if(!p||!entrada('canal').value){resultado.textContent='Escolha o canal e o SKU.';return}
    const dados=Object.fromEntries(campos.map(([k])=>[k,entrada(k).value.trim()]));
    let c;
    try{c=simularMargem(sku,dados,metas)}catch(erro){resultado.textContent=erro.message;return}
    if(!c){resultado.textContent='Informe custos, frete, taxas, tributos e mídia para calcular.';return}
    resultado.innerHTML=linha('Piso por pedido',dinheiro(c.piso))+linha('Venda simulada',dinheiro(c.preco))+
      linha('Contribuição',dinheiro(c.contribuicao))+linha('Margem',percentual(c.margem))+
      `<div class="nota">${c.atinge?'Meta atingida neste cenário.':'Abaixo da meta. Revise o cenário.'}</div>`;
    const previsao=meses.map(k=>entrada(k).value.trim());
    if(previsao.some(v=>v&&!/^\d{1,6}$/.test(v))){projecao.textContent='Use pedidos inteiros, de zero a 999.999 por mês.';return}
    if(previsao.includes(''))return;
    const total=previsao.reduce((s,n)=>s+Number(n),0);
    projecao.innerHTML=linha('Pedidos',total)+linha('Placas físicas',total*p.componentes.length)+
      linha('Faturamento',dinheiro(total*c.preco))+linha('Contribuição',dinheiro(total*c.contribuicao));
  }
  function limpar(){for(const input of elemento.querySelectorAll('input'))input.value='';calcular()}
  for(const input of elemento.querySelectorAll('input'))input.oninput=calcular;
  entrada('canal').onchange=entrada('sku').onchange=limpar;
  q('[data-limpar]').onclick=limpar;
  calcular();
}
