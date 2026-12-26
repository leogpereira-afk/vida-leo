import {catalogo_skus} from './crm-catalogo.mjs';

const canais=['Mercado Livre','Shopee','Amazon Brasil','Magalu','TikTok Shop'];
const periodos=['30','60','90'];
const hipoteses=[['conservador','Conservador'],['base','Base'],['otimista','Otimista']];
const exemplo={visitas:'1000',unidades:'1',perdas:'0',conservador:'0,5',base:'1',otimista:'1,5'};
const custos=[
  ['preco','Preço por unidade (R$)'],['custo','Custo por unidade (R$)'],
  ['taxa','Comissão e pagamento (%)'],['tributos','Tributos (%)'],
  ['fixo','Tarifas fixas por pedido (R$)'],['frete','Frete absorvido por pedido (R$)'],
  ['midia','Mídia no período (R$)']
];
const h=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inteiro=n=>n.toLocaleString('pt-BR');
const duas=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function reais(centavos){
  const n=centavos<0n?-centavos:centavos;
  return (centavos<0n?'-':'')+'R$ '+inteiro(n/100n)+','+String(n%100n).padStart(2,'0');
}

// Conversões em centésimos de ponto percentual. Arredonda uma vez por horizonte,
// sem tratar unidades de kit como placas isoladas.
function projetar(dias,dados,produto){
  const visitas=dados.visitas*(dias/30);
  return hipoteses.map(([chave])=>{
    const volume=visitas*dados[chave];
    const brutos=Math.round(volume/10000);
    const liquidos=Math.round(volume*(10000-dados.perdas)/100000000);
    const unidades=liquidos*dados.unidades;
    return {chave,visitas,brutos,liquidos,unidades,placas:unidades*produto.componentes.length};
  });
}

// Contas em centavos. Percentuais aplicados sobre os produtos e arredondados
// por pedido. O orçamento de mídia é descontado uma única vez por período.
function economia(base,dados,meta,atribuido){
  const {preco,custo,fixo,taxa,tributos,frete,midia}=Object.fromEntries(custos.map(([k])=>[k,BigInt(dados[k])]));
  const pedidos=BigInt(base.liquidos),quantidade=BigInt(dados.unidades);
  const valor=quantidade*preco;
  const percentual=p=>(valor*p+5000n)/10000n;
  const antes=valor-quantidade*custo-fixo-frete-percentual(taxa)-percentual(tributos);
  const receita=valor*pedidos,contribuicao=antes*pedidos-midia;
  const margem=receita?Number(contribuicao)*100/Number(receita):null;
  const linha=(k,t,v)=>`<div><dt>${t}</dt><dd data-${k}>${v}</dd></div>`;
  const resumo=[linha('receita','Receita dos produtos',reais(receita)),
    linha('contribuicao','Contribuição após mídia',reais(contribuicao)),
    linha('margem','Margem de contribuição',margem===null?'Sem receita':duas(margem)+'%')];
  const notas=[];
  if(meta&&pedidos){
    const atinge=contribuicao*100n>=receita*BigInt(meta);
    notas.push(atinge?'Meta atingida.':'Abaixo da meta.');
    // O limite por cliente é arredondado para baixo para preservar a meta.
    const disponivel=antes*100n-valor*BigInt(meta);
    if(disponivel>=0n){
      const teto=disponivel/100n;
      resumo.push(atribuido?linha('cac-max','CAC máximo',reais(teto)):linha('limite','Teto de mídia por pedido',reais(teto)));
    }else notas.push('Mesmo sem mídia, a margem ficaria abaixo da meta.');
  }
  if(atribuido){
    if(pedidos)resumo.push(linha('cac','CAC simulado',reais((midia+pedidos/2n)/pedidos)));
    if(midia)resumo.push(linha('roas','ROAS simulado',duas(Number(receita)/Number(midia))+'×'));
    else notas.push('Sem gasto de mídia, o ROAS não se aplica.');
  }
  if(!pedidos)notas.push('Nenhum pedido líquido. A verba de mídia continua como despesa.');
  return `<dl>${resumo.join('')}</dl><strong>${notas.join(' ')}</strong>`;
}

const css=`
.pd-cenario{container-type:inline-size;display:grid;gap:12px;grid-template-columns:minmax(0,1fr);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pd-cenario .pc-box,.pd-cenario details{background:var(--papel,#fff);border:1px solid var(--borda,#dfe6e8);border-radius:13px;min-width:0}
.pd-cenario .pc-box,.pd-cenario .pc-conteudo{padding:16px;display:grid;gap:12px;align-content:start}
.pd-cenario h3,.pd-cenario dl,.pd-cenario dd{margin:0}
.pd-cenario .pc-titulo,.pd-cenario summary,.pd-cenario .pc-legenda{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.pd-cenario .pc-titulo small{margin-top:4px}.pd-cenario .pc-legenda{font-size:12px;color:var(--muted,#555)}
.pd-cenario .pc-filtros,.pd-cenario .pc-entradas,.pd-cenario .pc-corpo,.pd-cenario .pc-custos,.pd-cenario dl{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
.pd-cenario .pc-filtros{grid-template-columns:1fr 2fr minmax(105px,.55fr)}
.pd-cenario .pc-corpo{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}
.pd-cenario .pc-custos,.pd-cenario dl{grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))}
.pd-cenario input:not([type=checkbox]),.pd-cenario select{font-size:14px;font-weight:500;min-height:39px;padding:8px 10px;border-radius:8px}
.pd-cenario .pc-entradas,.pd-cenario .pc-custos{align-items:end}
.pd-cenario .pc-conv{display:grid;grid-template-columns:156px minmax(0,1fr) minmax(40px,auto);gap:10px;align-items:center}
.pd-cenario .pc-conv label{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px}
.pd-cenario .pc-conv input{width:63px;text-align:right;margin:0;padding-inline:6px}
.pd-cenario .pc-conv b{text-align:right}
.pd-cenario .pc-trilho{background:#eff2f4;border-radius:8px;height:11px;overflow:hidden}
.pd-cenario .pc-trilho i{display:block;height:100%;border-radius:8px;background:#8499a9}
.pd-cenario [data-hipotese=base] i{background:#126657}
.pd-cenario [data-hipotese=otimista] i{background:#ddac16}
.pd-cenario .pc-destaque{background:#123e3b;color:#fff;border-color:transparent;align-content:space-between}
.pd-cenario .pc-destaque :is(small,dt){color:#cee2df}
.pd-cenario .pc-destaque dl{grid-template-columns:1fr 1fr;gap:16px}
.pd-cenario .pc-destaque dd{font-size:clamp(21px,3cqi,31px);font-weight:680;letter-spacing:-.8px}
.pd-cenario dt{font-size:12px}.pd-cenario dd{font-size:17px;font-weight:650}
.pd-cenario [data-composicao]{display:flex;flex-wrap:wrap;gap:6px}
.pd-cenario [data-composicao] span{background:#ffffff16;border:1px solid #ffffff29;padding:4px 8px;border-radius:6px;font-size:12px}
.pd-cenario [data-periodo]{color:#ffe49b;font-weight:600;font-size:12px}
.pd-cenario .pc-equipe{display:flex;gap:9px;align-items:center;font-weight:500}
.pd-cenario [data-meta]{font-size:12px;font-weight:600;color:#124f46;margin-right:auto;background:#e9f5ef;padding:5px 9px;border-radius:8px}
.pd-cenario [data-economia]{background:#f3f6f6;color:#183e39;border-radius:9px;padding:13px;font-size:13px;display:grid;gap:9px}
.pd-cenario [data-aviso]:empty,.pd-cenario [data-economia] strong:empty{display:none}
.pd-cenario [data-aviso],.pd-cenario [data-economia].pc-erro{font-size:13px;color:#903916}
.pd-cenario [aria-invalid=true]{border-color:#b14319}
@container (max-width:770px){
 .pd-cenario .pc-corpo{grid-template-columns:minmax(0,1fr)}
 .pd-cenario .pc-filtros{grid-template-columns:minmax(0,1fr) 110px}
 .pd-cenario .pc-filtros label:nth-child(2){grid-column:1/-1;grid-row:2}
 .pd-cenario .pc-destaque dl{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@container (max-width:520px){
 .pd-cenario .pc-destaque dl{grid-template-columns:1fr 1fr}
 .pd-cenario .pc-filtros,.pd-cenario .pc-entradas{gap:7px}
 .pd-cenario .pc-box,.pd-cenario .pc-conteudo{padding:12px}
 .pd-cenario label{font-size:12px}
 .pd-cenario input:not([type=checkbox]),.pd-cenario select{font-size:16px;min-height:44px;padding-inline:7px}
 .pd-cenario .pc-conv{gap:6px;grid-template-columns:154px minmax(10px,1fr) minmax(20px,auto)}
 .pd-cenario .pc-conv input{width:66px}
}
`;

export function montarCenario(el,{canal,sku,horizonte,metas}={}){
  const selecionado=catalogo_skus.some(p=>p.sku===sku)?sku:'KIT09-30';
  const prazo=periodos.includes(String(horizonte))?String(horizonte):'30';
  const canalInicial=canais.includes(canal)?canal:canais[0];
  const opcao=(valor,rotulo,atual)=>`<option value="${h(valor)}"${valor===atual?' selected':''}>${h(rotulo)}</option>`;
  const campo=(nome,titulo,acessivel=titulo)=>`<label>${h(titulo)}<input type="text" name="${nome}" aria-label="${h(acessivel)}" autocomplete="off" inputmode="${['visitas','unidades'].includes(nome)?'numeric':'decimal'}" value="${exemplo[nome]??''}" placeholder="A informar"></label>`;
  el.innerHTML=`<style>${css}</style><section class="pd-cenario" aria-label="Simulador de vendas em marketplaces">
    <div class="pc-box">
      <div class="pc-titulo"><div><h3>Previsão por anúncio</h3>
        <small>Hipóteses ilustrativas e editáveis. O exemplo não representa uma previsão real da loja.</small></div>
        <button type="button" data-restaurar>Usar exemplo</button></div>
      <div class="pc-filtros">
        <label>Marketplace<select name="canal">${canais.map(c=>opcao(c,c,canalInicial)).join('')}</select></label>
        <label>Produto e medida<select name="sku">${catalogo_skus.map(p=>opcao(p.sku,`${p.sku} · ${p.nome} · ${p.lado} × ${p.lado} cm`,selecionado)).join('')}</select></label>
        <label>Período<select name="horizonte">${periodos.map(d=>opcao(d,d+' dias',prazo)).join('')}</select></label>
      </div>
    </div>
    <div class="pc-corpo">
      <div class="pc-box">
        <div class="pc-entradas">${campo('visitas','Visitas por mês')}${campo('unidades','Unid. por pedido')}${campo('perdas','Perdas (%)')}</div>
        <div class="pc-legenda"><span>Conversão (%)</span><span>Pedidos líquidos</span></div>
        ${hipoteses.map(([k,t])=>`<div class="pc-conv" data-hipotese="${k}">${campo(k,t,t+' · conversão em %')}
          <div class="pc-trilho" aria-hidden="true"><i></i></div><b data-qtd aria-label="Pedidos líquidos"></b></div>`).join('')}
        <div role="alert" data-aviso></div>
        <small>Cada mês tem 30 dias. As perdas representam pedidos cancelados antes da produção, sem custo. Arredondamos o resultado do período para pedidos inteiros.</small>
      </div>
      <div class="pc-box pc-destaque" aria-live="polite" aria-atomic="true" data-volume></div>
    </div>
    <details><summary>Margem e mídia no cenário base <span data-meta></span></summary>
      <div class="pc-conteudo">
        <small>Use o preço e o custo da unidade completa, incluindo a embalagem. No kit, some todas as placas. Preço e frete seguem sob consulta.</small>
        <div class="pc-custos">${custos.map(([k,t])=>campo(k,t)).join('')}</div>
        <small>Os percentuais incidem sobre os produtos. Inclua eventuais taxas sobre o frete nas tarifas fixas. Use zero apenas para despesas inexistentes.</small>
        <label class="pc-equipe"><input type="checkbox" name="aquisicao">Neste cenário, cada pedido líquido vem de um novo cliente captado pela mídia.</label>
        <div data-economia role="status" aria-live="polite"></div>
        <small>CAC é o custo por novo cliente. ROAS é a receita atribuída a cada real de mídia. A contribuição já desconta a verba do período, antes das despesas fixas da empresa.</small>
      </div>
    </details>
    <small>Simulação apenas nesta tela. Mudar canal ou produto limpa os valores financeiros. Mudar o período limpa a verba. A loja e o CRM permanecem inalterados.</small>
  </section>`;
  const q=s=>el.querySelector(s),entrada=k=>q('[name="'+k+'"]');
  function erro(k,msg){
    entrada(k).setAttribute('aria-invalid','true');
    throw Error(msg);
  }
  function ler(k){
    const v=entrada(k).value.trim();
    if(k==='unidades'||k==='visitas'){
      if(!/^\d{1,7}$/.test(v)||k==='unidades'&&!Number(v))
        erro(k,k==='unidades'?'Informe uma quantidade inteira e positiva por pedido, com até sete dígitos.':'Informe visitas inteiras, de zero a 9.999.999.');
      return Number(v);
    }
    if(!/^\d{1,7}([,.]\d{1,2})?$/.test(v))erro(k,'Use até sete dígitos e duas casas decimais, sem sinal nem separador de milhar.');
    const [parte,fracao='']=v.split(/[,.]/);
    const n=Number(parte)*100+Number(fracao.padEnd(2,'0'));
    if(['conservador','base','otimista','perdas','taxa','tributos'].includes(k)&&n>10000)erro(k,'Use percentuais de 0 a 100%.');
    if((k==='preco'||k==='custo')&&!n)erro(k,'Informe preço e custo maiores que zero.');
    return n;
  }
  function atualizar(){
    const volume=q('[data-volume]'),resultado=q('[data-economia]'),aviso=q('[data-aviso]');
    const p=catalogo_skus.find(p=>p.sku===entrada('sku').value);
    const kit=p?.componentes.length>1;
    const alvo=kit?metas?.kit:metas?.avulsa;
    const meta=Number.isInteger(alvo)&&alvo>0&&alvo<100?alvo:null;
    q('[data-meta]').textContent=meta?`Meta de ${meta}% · ${kit?'kit':'avulsa'}`:'Meta do plano indisponível';
    aviso.textContent='';
    resultado.classList.remove('pc-erro');
    for(const input of el.querySelectorAll('[aria-invalid]'))input.removeAttribute('aria-invalid');
    const dados={};
    let cenarios;
    try{
      const prazo=entrada('horizonte').value;
      if(!p||!canais.includes(entrada('canal').value)||!periodos.includes(prazo))throw Error('Confira o produto, o canal e o período.');
      for(const k of Object.keys(exemplo))dados[k]=ler(k);
      if(dados.conservador>dados.base||dados.base>dados.otimista)erro('base','A conversão base deve ficar entre a conservadora e a otimista.');
      cenarios=projetar(Number(prazo),dados,p);
    }catch(e){
      aviso.textContent=e.message;
      volume.textContent='Revise as hipóteses para visualizar a previsão.';
      resultado.textContent='Aguardando uma previsão válida.';
    }
    const maximo=cenarios?.[2].liquidos||1;
    for(const [i,[k]] of hipoteses.entries()){
      const linha=q('[data-hipotese="'+k+'"]'),n=cenarios?.[i].liquidos;
      linha.querySelector('[data-qtd]').textContent=n===undefined?'—':inteiro(n);
      linha.querySelector('i').style.width=100*(n||0)/maximo+'%';
    }
    if(!cenarios)return;
    const base=cenarios[1];
    volume.innerHTML=`<div class="pc-titulo"><h3>Cenário base</h3><span data-periodo>${h(entrada('canal').value)} · ${h(entrada('horizonte').value)} dias</span></div>
      <small>${inteiro(base.visitas)} visitas no período · ${inteiro(base.brutos-base.liquidos)} cancelamentos</small>
      <dl>${[['brutos','Pedidos brutos'],['liquidos','Pedidos líquidos'],['unidades',kit?'Kits vendidos':'Unidades avulsas'],['placas','Placas para produzir']].map(([k,t])=>`<div><dt>${t}</dt><dd data-${k}>${inteiro(base[k])}</dd></div>`).join('')}</dl>
      <small>Peças do período · ${p.lado} × ${p.lado} cm · acrílico transparente de 3 mm</small>
      <div data-composicao>${p.componentes.map(c=>`<span>${inteiro(base.unidades)} × ${h(c)}</span>`).join('')}</div>`;
    try{
      const faltam=[];
      for(const [k,titulo] of custos){
        if(entrada(k).value.trim())dados[k]=ler(k);
        else faltam.push(titulo);
      }
      if(dados.taxa+dados.tributos>=10000){
        entrada('taxa').setAttribute('aria-invalid','true');
        erro('tributos','Comissões, pagamento e tributos devem somar menos de 100%.');
      }
      if(faltam.length){resultado.textContent=`Para calcular, preencha ${faltam.length} ${faltam.length===1?'campo':'campos'}. Comece por “${faltam[0]}”.`;return}
      resultado.innerHTML=economia(base,dados,meta,entrada('aquisicao').checked);
    }catch(e){resultado.classList.add('pc-erro');resultado.textContent=e.message}
  }
  function limparValores(){
    for(const [k] of custos)entrada(k).value='';
    entrada('aquisicao').checked=false;
    atualizar();
  }
  for(const input of el.querySelectorAll('input[type=text]'))input.oninput=atualizar;
  entrada('aquisicao').onchange=atualizar;
  entrada('canal').onchange=entrada('sku').onchange=limparValores;
  entrada('horizonte').onchange=()=>{entrada('midia').value='';atualizar()};
  q('[data-restaurar]').onclick=()=>{
    for(const [k,v] of Object.entries(exemplo))entrada(k).value=String(v);
    limparValores();
  };
  atualizar();
}
