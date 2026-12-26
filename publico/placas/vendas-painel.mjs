import {analisar} from './vendas-metricas.mjs?v=206e1dc24990';
import {montarCenario} from './vendas-cenario.mjs?v=9c7af941932a';
import {montarTrafego} from './vendas-trafego.mjs?v=7272caa2c855';
import {obterSKU} from './crm-catalogo.mjs';
import {canais,segmentos} from './crm-dominio.mjs?v=954db7c91523';

const mercados=['Mercado Livre','Shopee','Amazon Brasil','Magalu','TikTok Shop'];
const grupos={sku:'SKU',modelo:'Modelo',segmento:'Segmento',lado:'Medida',canal:'Canal de fechamento'};
const ordens={unidades:'Unidades líquidas',pedidos:'Pedidos',placas:'Placas físicas',receita:'Receita',contribuicao:'Contribuição',margem:'Margem'};
const plano=[['KIT09-30','Pisos','Mostre sala e banheiro com duas amostras do mesmo piso.'],
  ['KIT10-30','MDF','Troque o acabamento da cozinha e do guarda-roupa.'],
  ['KIT06-30','Marmoraria','Compare os veios da pedra em quatro cenas de mesa e bancada.']];
const h=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const br=s=>s.split('-').reverse().join('/');
const num=v=>v==null?'—':v.toLocaleString('pt-BR');
const reais=v=>v==null?'—':(v/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const pct=v=>v==null?'—':v.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1});
const ticket=t=>t.pedidos&&t.receita!=null?t.receita/t.pedidos:null;
const delta=(n,ant)=>n==null||ant==null||ant<=0?'Sem comparação':(n>ant?'+':'')+pct((n-ant)/ant)+' vs. período anterior';
const opcoes=items=>items.map(([v,l])=>`<option value="${h(v)}">${h(l)}</option>`).join('');
const filtro=(k,n,items)=>`<label>${n}<select data-filtro="${k}">${opcoes(items)}</select></label>`;
const indicador=(nome,valor,legenda)=>`<div class="va-num"><small>${nome}</small><strong>${valor}</strong><small>${legenda}</small></div>`;
const fmt=(k,v)=>['receita','contribuicao'].includes(k)?reais(v):k==='margem'?pct(v):num(v);
function lider(lista,k){
  const comSaldo=lista.filter(x=>x.unidades>0);
  if(!comSaldo.length||comSaldo.some(x=>x[k]==null))return null;
  const melhor=Math.max(...comSaldo.map(x=>x[k]));
  return comSaldo.filter(x=>x[k]===melhor);
}
function chamada(lista,k){
  const itens=lider(lista,k);
  if(!itens)return k==='unidades'?'Sem vendas líquidas':'Sem base completa';
  const [x]=itens;
  const nome=itens.length===1?x.id:'Empate entre '+itens.length;
  return h(nome)+' · '+fmt(k,x[k]);
}
export function resumoCsv(r,f,linhas){
  const dinheiro=v=>v==null?'':(v/100).toFixed(2).replace('.',',');
  const cab=['Início','Fim','Canal','Segmento','Medida em cm','Tipo','Agrupamento','Código','Nome','Pedidos líquidos',
    'Unidades pagas','Canceladas ou devolvidas','Unidades líquidas','Placas físicas','Receita líquida (R$)',
    'Contribuição (R$)','Margem (%)','Linhas a conferir','Horizonte em dias','Unidades projetadas','Placas projetadas','Base da projeção'];
  const dados=linhas.map(x=>[r.inicio,r.fim,f.canal||'Todos',f.segmento||'Todos',f.lado||'Todas',f.tipo||'Todos',
    grupos[f.grupo],x.id,x.nome,x.pedidos,x.pagas,x.devolvidas,x.unidades,x.placas,dinheiro(x.receita),
    dinheiro(x.contribuicao),x.margem==null?'':(100*x.margem).toFixed(2).replace('.',','),x.pendencias,f.horizonte,
    x.previsao.unidades,x.previsao.placas,x.previsao.motivo||'Ritmo médio por dia']);
  return '\uFEFF'+[cab,...dados].map(l=>l.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n')+'\r\n';
}
function producao(skus){
  const componentes=new Map();
  for(const l of skus){
    if(!l.unidades)continue;
    for(const sku of obterSKU(l.id).componentes)componentes.set(sku,(componentes.get(sku)||0)+l.unidades);
  }
  return [...componentes].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
function curva(semanas){
  const max=Math.max(1,...semanas.map(s=>s.unidades));
  return `<div class="va-rolar"><div class="va-barras">${semanas.map(s=>`<div title="${br(s.inicio)} a ${br(s.fim)} · ${s.pedidos} pedidos · ${s.placas} placas">
    <b>${num(s.unidades)}</b><i style="height:${Math.round(72*s.unidades/max)}px"></i><small>${br(s.inicio).slice(0,5)}</small></div>`).join('')}</div></div>`;
}
function alertas(t,skus,metas){
  const avisos=[];
  if(t.pendencias)avisos.push(`Confira receita e custos de ${num(t.pendencias)} linha(s) no CRM. Os totais incompletos ficam em branco.`);
  const abaixo=skus.filter(x=>{
    const alvo=obterSKU(x.id).componentes.length>1?metas?.kit:metas?.avulsa;
    return x.margem!=null&&Number.isInteger(alvo)&&x.margem*100+1e-9<alvo;
  });
  if(abaixo.length)avisos.push('Abaixo da meta de margem no período · '+abaixo.map(x=>h(x.id)+' ('+pct(x.margem)+')').join(', ')+'. Confira comissão, embalagem, mídia e frete antes de aumentar o volume.');
  if(t.devolvidas)avisos.push('Cancelamentos e devoluções atingiram '+pct(t.devolvidas/t.pagas)+' das unidades pagas. Verifique os motivos por lote.');
  if(!avisos.length)return '';
  return `<aside class="va-aviso"><strong>Pontos para revisar</strong>${avisos.map(s=>'<p>'+s+'</p>').join('')}<button data-acao="aba" data-valor="2">Ver CRM e pedidos</button></aside>`;
}
function previsao(r,f){
  const p=r.previsao,s=r.semanas.filter(s=>s.unidades).length;
  return `<article class="va-projecao"><small>PREVISÃO · PRÓXIMOS ${f.horizonte} DIAS</small>${p.unidades==null?
    `<h3>Sem base para prever</h3><p>${h(p.motivo)}</p><div class="va-progresso">${[['Pedidos',r.total.pedidos,5],['Semanas com venda',s,3]].map(([n,v,m])=>`<div>${n} <b>${v} / ${m}</b><progress value="${Math.min(m,v)}" max="${m}"></progress></div>`).join('')}</div>`:
    `<h3>${num(p.unidades)} unidades líquidas</h3><p>${num(p.pedidos)} pedidos · ${num(p.placas)} placas físicas</p>
     <p>Receita ${reais(p.receita)}<br>Contribuição ${reais(p.contribuicao)}</p>
     <small>De ${num(p.min)} a ${num(p.max)} unidades se prevalecer o ritmo da semana mais fraca ou mais forte.</small>`}
    <button data-ir="simular">Simular volume e margem</button></article>`;
}
function comparativo(r,f,metas,skus){
  const t=r.total,a=r.anterior;
  const unidades=lider(skus,'unidades');
  const destaque=unidades?.length===1?obterSKU(unidades[0].id):null;
  return `<div class="va-faixa">
    ${indicador('Pedidos líquidos',num(t.pedidos),delta(t.pedidos,a.pedidos))}
    ${indicador('Unidades líquidas',num(t.unidades),num(t.pagas)+' pagas · '+num(t.devolvidas)+' canceladas ou devolvidas')}
    ${indicador('Placas físicas',num(t.placas),'Inclui a composição dos kits')}
    ${indicador('Receita líquida',reais(t.receita),'Por pedido · '+reais(ticket(t)))}
    ${indicador('Contribuição',reais(t.contribuicao),'Margem · '+pct(t.margem))}
    </div>${alertas(t,skus,metas)}
    <div class="va-dupla"><article class="va-papel">
      <div class="va-cab"><h3>O que mais vende</h3><small>${br(r.inicio)} a ${br(r.fim)}</small></div>
      ${t.unidades?`<strong class="va-lider">${chamada(skus,'unidades')}</strong>
      <p>${destaque?h(destaque.nome)+' · '+destaque.lado+' × '+destaque.lado+' cm':'Mais de um código atingiu o maior volume.'}</p>
      <p>Maior contribuição total entre os SKUs com saldo positivo · ${chamada(skus,'contribuicao')}</p>
      ${curva(r.semanas)}<small>Unidades por semana, agrupadas pela data de pagamento. A variação compara os ${f.dias} dias anteriores.</small>`:
      `<div class="va-vazio"><h4>${t.pagas?'Sem saldo de vendas no período':'Sem vendas validadas neste recorte'}</h4>
       <p>As vendas entram aqui quando o financeiro confere o pagamento no CRM. Experimente comparar os três kits de lançamento.</p>
       <div class="acoes"><button class="primario" data-ir="piloto">Comparar os kits</button><button data-acao="aba" data-valor="2">Abrir CRM</button></div></div>`}
    </article>${previsao(r,f)}</div>`;
}
function listaRanking(r,f,ordem,aberto){
  const ordenada=[...r.ranking].sort((a,b)=>a[ordem]==null?(b[ordem]==null?0:1):b[ordem]==null?-1:b[ordem]-a[ordem]);
  const limite=aberto?ordenada.length:8;
  const linhas=ordenada.slice(0,limite);
  const linha=x=>`<tr>
    <th scope="row">${h(x.id)}${x.nome!==x.id?'<small>'+h(x.nome)+'</small>':''}
      <div class="va-porcao"><i style="width:${r.total.unidades?100*x.unidades/r.total.unidades:0}%"></i></div></th>
    <td>${num(x.unidades)}<small>${r.total.unidades?pct(x.unidades/r.total.unidades):'—'}</small></td><td>${num(x.pedidos)}</td>
    <td>${num(x.placas)}</td><td>${num(x.devolvidas)}</td><td>${reais(x.receita)}</td>
    <td class="${x.contribuicao<0?'va-perda':''}">${reais(x.contribuicao)}</td><td>${pct(x.margem)}</td>
    <td>${num(x.previsao.unidades)}</td></tr>`;
  return {ordenada,html:linhas.length?`<div class="va-rolar" tabindex="0" role="region" aria-label="Ranking por ${grupos[f.grupo]}"><table>
    <thead><tr><th>${grupos[f.grupo]}</th><th>Unid. / fatia</th><th>Pedidos</th><th>Placas</th><th>Devol.</th><th>Receita</th>
    <th>Contribuição</th><th>Margem</th><th>Prev. ${f.horizonte} d</th></tr></thead>
    <tbody>${linhas.map(linha).join('')}</tbody></table></div>
    ${ordenada.length>8?`<button data-expandir>${aberto?'Mostrar menos':'Mostrar todos os '+ordenada.length}</button>`:''}
    <small>A fatia é a participação nas unidades líquidas. Um pedido com vários itens pode aparecer em mais de uma linha. A previsão em unidades exige base própria em cada grupo.</small>`:
    '<p>Sem itens pagos para classificar. Amplie o período ou ajuste os filtros.</p>'};
}
function pilotos(estado,f,imagens){
  const r=analisar(estado,{hoje:f.hoje,dias:f.dias,horizonte:f.horizonte,canal:'Mercado Livre'});
  return `<div class="va-papel"><div class="va-cab"><h3>Três kits para o Mercado Livre</h3><small>${br(r.inicio)} a ${br(r.fim)}</small></div>
   <p>Compare os três anúncios de 30 × 30 cm no mesmo período e com exposição parecida. O piloto interno de produção fica fora das vendas.</p>
   <div class="va-kits">${plano.map(([sku,nome,texto])=>{
    const produto=obterSKU(sku),x=r.ranking.find(l=>l.id===sku);
    const img=imagens[produto.codigo];
    return `<article>${img?`<img src="${h(img)}" alt="${h(produto.nome)}" loading="lazy">`:''}
      <div><small>${sku} · ${produto.componentes.length} placas</small><h3>${nome}</h3><p>${texto}</p>
      <strong>${x?num(x.unidades)+' kits líquidos':'Sem venda validada'}</strong><p>Margem · ${pct(x?.margem)}<br>Contribuição · ${reais(x?.contribuicao)}</p>
      <button data-simular="${sku}">Simular ${sku}</button></div></article>`;
   }).join('')}</div>
   <p>Teste primeiro a demonstração da troca de amostra. Com poucas visitas, revise capa e título. Se há visitas e poucas vendas, confira a oferta, a medida e o frete. Antes de investir mais, confirme a contribuição de cada kit.</p>
   <div class="acoes"><button data-acao="aba" data-valor="10">Ver rascunhos e custos</button><button data-ir="trafego">Comparar visitas por canal</button></div></div>`;
}
function blocoPecas(skus){
  const pecas=producao(skus);
  if(!pecas.length)return '';
  return `<details class="va-papel"><summary>Composição das vendas por placa física</summary>
   <p>Os códigos abaixo separam os kits em componentes e somam as avulsas vendidas. Confira o estoque e a produção já realizada antes de decidir o próximo lote.</p>
   <div class="va-pecas">${pecas.map(([sku,qtd])=>`<div><b>${sku}</b> · ${num(qtd)} <small>${h(obterSKU(sku).nome)}</small></div>`).join('')}</div></details>`;
}
function procura(estado,f,origem){
  const {inicio,fim}=analisar(estado,{hoje:f.hoje,dias:f.dias});
  const registros=estado.crm_oportunidades.filter(o=>o.entrada>=inicio&&o.entrada<=fim&&(!origem||origem===o.origem));
  const emCurso=registros.filter(o=>!o.pago&&!['Fechado','Perdido','Cancelado'].includes(o.fase));
  const pagas=registros.filter(o=>o.pago&&o.fase!=='Cancelado').length;
  const perdidas=registros.filter(o=>o.fase==='Perdido');
  const contar=valores=>{
    const m=new Map();
    for(const v of valores)if(v)m.set(v,(m.get(v)||0)+1);
    return [...m.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'));
  };
  const bloco=(titulo,linhas,descricao)=>`<div class="va-papel"><h3>${titulo}</h3><p>${descricao}</p>
    ${linhas.length?linhas.slice(0,8).map(([v,n])=>`<div class="va-cab"><span>${h(v)}</span><b>${num(n)}</b></div><div class="va-porcao"><i style="width:${100*n/linhas[0][1]}%"></i></div>`).join(''):'<small>Sem dados para comparar.</small>'}</div>`;
  const lista=contar(emCurso.flatMap(o=>[...new Set(o.linhas.map(l=>l.sku))]));
  return `<article class="va-papel"><div class="va-cab"><div><h3>Da consulta ao pagamento</h3><small>Fichas abertas de ${br(inicio)} a ${br(fim)}. Cada oportunidade conta uma vez, mesmo se trocar de canal.</small></div>
    <button data-acao="aba" data-valor="2">Abrir CRM</button></div></article>
    <div class="va-faixa">
    ${indicador('Consultas',num(registros.length),'Pela origem')}
    ${indicador('Em aberto',num(emCurso.length),'Ainda sem pagamento')}
    ${indicador('Com itens',num(emCurso.filter(o=>o.linhas.length).length),'Entre as abertas')}
    ${indicador('Pagas',num(pagas),'Exclui fase cancelada')}
    ${indicador('Conversão',registros.length?pct(pagas/registros.length):'—','Pagas ÷ consultas')}
    </div>
    <div class="va-dupla">
      ${bloco('Produtos em negociação',lista,'Até oito SKUs por número de fichas abertas com item. Uma ficha pode interessar a mais de um produto.')}
      ${bloco('Segmentos em aberto',contar(emCurso.map(o=>o.segmento)),'O segmento declarado em cada ficha.')}
      ${bloco('De onde vêm as consultas',contar(registros.map(o=>o.origem)),'Origem do primeiro contato, incluindo as já encerradas.')}
      ${bloco('Motivos de perda',contar(perdidas.map(o=>o.perda)),'Fichas marcadas como perdidas pela equipe.')}
    </div>`;
}

export function montarVendas(el,{estado,metas,hoje,imagens={},baixar,vigente=()=>true}){
  if(!vigente())return;
  const f={hoje,dias:28,canal:'',segmento:'',lado:0,tipo:'',horizonte:30,grupo:'sku'};
  let aba='resultado',origem='',ordem='unidades',aberto=false,exportar,cenarioAtual='',trafegoAtual='';
  el.innerHTML=`<div class="va-cab"><div><h2>Vendas e previsão</h2><small>Fonte · pagamentos conferidos no CRM. Marketplaces sem sincronização direta.</small></div>
    <button data-acao="aba" data-valor="11">Atualizar vendas</button></div>
    <div class="va-abas" role="group" aria-label="Análise de vendas">
    ${[['resultado','Resultados'],['procura','Procura no CRM'],['piloto','Kits do Mercado Livre'],['trafego','Visitas por canal'],['simular','Simular vendas']].map(([id,n])=>`<button data-ir="${id}" aria-pressed="${id===aba}">${n}</button>`).join('')}</div>
    <div class="va-controle">
      ${filtro('dias','Período',[28,56,84].map(d=>[d,'Últimos '+d+' dias']))}
      ${filtro('horizonte','Projeção',[30,60,90].map(d=>[d,'Próximos '+d+' dias']))}
      <div data-origem hidden>${filtro('origem','Origem',[['','Todas as origens'],...canais.map(c=>[c,c])])}</div><div data-selecao>${filtro('canal','Fechamento',[['','Todos os canais'],...[...mercados,...canais.filter(c=>!mercados.includes(c))].map(c=>[c,c])])}
      ${filtro('segmento','Segmento',[['','Todos'],...segmentos.map(x=>[x,x])])}
      ${filtro('lado','Medida',[[0,'Ambas'],[30,'30 × 30 cm'],[40,'40 × 40 cm']])}
      ${filtro('tipo','Formato',[['','Todos'],['kit','Kit'],['avulsa','Avulsa']])}</div>
    </div>
    <section data-modo="resultado"><div data-va-total aria-live="polite"></div>
      <div class="va-papel"><div class="va-cab"><h3>Ranking de vendas</h3><div class="acoes">
      ${filtro('grupo','Agrupar por',Object.entries(grupos))}${filtro('ordem','Ordenar por',Object.entries(ordens))}
      <button data-va-csv>Baixar CSV</button></div></div><div data-ranking></div></div>
      <div data-composicao-real></div>
      <details class="va-papel"><summary>Como a Central calcula</summary>
      <p>Uma unidade é uma avulsa ou um kit. As unidades líquidas descontam devoluções e cancelamentos. Cada pedido com saldo positivo conta uma vez no total. O canal é o do fechamento.</p>
      <p>Receita líquida menos custos variáveis, taxas, tributos e frete absorvido resulta na contribuição. A margem divide a contribuição pela receita. O traço indica dado ausente ou sem base. Se faltar um valor, o indicador afetado fica incompleto.</p>
      <p>A projeção prolonga a média diária dos <span data-va-dias></span> dias, incluindo os dias sem venda. A faixa usa os extremos das semanas observadas. Não considera sazonalidade ou mudanças de preço e tráfego.</p></details>
    </section><section data-modo="procura" hidden></section><section data-modo="piloto" hidden></section><section data-modo="trafego" hidden></section><section data-modo="simular" hidden></section>`;
  const q=s=>el.querySelector(s);
  function atualizar(){
    const r=analisar(estado,f);
    const skus=f.grupo==='sku'?r.ranking:analisar(estado,{...f,grupo:'sku'}).ranking;
    q('[data-va-total]').innerHTML=comparativo(r,f,metas,skus);
    q('[data-composicao-real]').innerHTML=blocoPecas(skus);
    q('[data-va-dias]').textContent=f.dias;
    const {ordenada,html}=listaRanking(r,f,ordem,aberto);
    q('[data-ranking]').innerHTML=html;
    q('[data-va-csv]').disabled=!ordenada.length;
    exportar=()=>baixar('Vendas-'+f.grupo+'-'+r.fim+'.csv',resumoCsv(r,f,ordenada),'text/csv;charset=utf-8');
  }
  function ver(id,sku){
    aba=id;
    el.querySelectorAll('.va-abas [data-ir]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ir===id)));
    el.querySelectorAll('[data-modo]').forEach(s=>s.hidden=s.dataset.modo!==id);
    q('[data-origem]').hidden=id!=='procura';
    q('[data-selecao]').hidden=id!=='resultado';
    q('.va-controle').hidden=id==='simular';
    q('[data-filtro=horizonte]').closest('label').hidden=id==='piloto'||id==='procura';
    const alvo=q('[data-modo='+id+']');
    if(id==='resultado')atualizar();
    if(id==='procura')alvo.innerHTML=procura(estado,f,origem);
    if(id==='piloto')alvo.innerHTML=pilotos(estado,f,imagens);
    if(id==='trafego'&&trafegoAtual!==f.dias+'-'+f.horizonte){
      alvo.innerHTML='<div class="va-papel"><h3>Previsão por visitas</h3><p>Usa todas as medidas e segmentos do canal. Trocar o período reinicia os campos.</p><div data-va-trafego></div></div>';
      montarTrafego(q('[data-va-trafego]'),{canais:mercados,dias:f.dias,horizonte:f.horizonte,baixar,
        analisarCanal:canal=>analisar(estado,{canal,hoje,dias:f.dias,horizonte:f.horizonte})});
      trafegoAtual=f.dias+'-'+f.horizonte;
    }
    if(id==='simular'){
      const canal=sku?'Mercado Livre':mercados.includes(f.canal)?f.canal:'Mercado Livre';
      const chave=canal+'-'+f.horizonte;
      if(sku||!cenarioAtual||cenarioAtual!==chave){
        alvo.innerHTML='<div data-va-cenario></div>';
        montarCenario(q('[data-va-cenario]'),{canal,sku:sku||plano[0][0],horizonte:f.horizonte,metas});
        cenarioAtual=chave;
      }
    }
  }
  el.addEventListener('change',e=>{
    if(!vigente())return;
    const k=e.target.dataset.filtro;
    if(!k)return;
    const v=e.target.value;
    if(k==='origem')origem=v;
    else if(k==='ordem')ordem=v;
    else if(Object.hasOwn(f,k))f[k]=['dias','horizonte','lado'].includes(k)?Number(v):v;
    aberto=false;ver(aba);
  });
  el.addEventListener('click',e=>{
    if(!vigente())return;
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.ir)ver(b.dataset.ir);
    if(b.dataset.simular)ver('simular',b.dataset.simular);
    if(b.hasAttribute('data-expandir')){aberto=!aberto;atualizar()}
    if(b.hasAttribute('data-va-csv'))exportar();
  });
  ver(aba);
}
