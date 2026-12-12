/* Visão de caixa e bens. A leitura do legado nunca grava uma classificação. */
const RendimentosGanhos=(()=>{
 const M=RendimentosModelo;
 const meses=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
 const tipos={recorrente:'Recorrente',extraordinario:'Pontual',permuta:'Permuta',repasse:'Repasse',pendente:'A classificar'};
 const formas={dinheiro:'Dinheiro',permuta:'Permuta / bem',repasse:'Fora dos ganhos',pendente:'A definir'};
 const decimal=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
 const pct=n=>decimal(n)+'%';
 const cent=n=>Math.sign(n)*Math.round(Math.abs(n)*100);
 const soma=xs=>xs.reduce((s,x)=>s+cent(x.valor),0)/100;
 const moeda=n=>n==null?'—':brl(n);
 const titulos=['Renda recorrente','Ganhos totais','Taxa de poupança real','Recebíveis previstos'];
 const desenhos=['M20 7a9 9 0 0 0-16-1L2 9m0-5v5h5M4 17a9 9 0 0 0 16 1l2-3m0 5v-5h-5',
  'M3 20h18M5 16v-4m7 4V8m7 8V4','M5 19 19 5M8 6.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M21 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18M8 15h2m3 0h2'];
 const icone=i=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${desenhos[i]}"/></svg>`;
 function classificacao(x){
  const n=M.natureza(x),f=M.forma(x),vinculado=RendimentosConciliacao.conciliado(E,x);
  return [tipos[n],formas[f],opcoesRendimento().irpf[x.irpf]||'IRPF a definir',
    vinculado?'Conciliado':n==='repasse'||n==='permuta'?'Sem conciliação bancária':M.previstoNaData(x,hoje())?'Previsto':'A conciliar'];
 }
 const abreviado={
  'Permuta / bem':'Bem','Fora dos ganhos':'Excluído','A definir':'—',
  'IRPF a definir':'IRPF ?','Ganho de capital':'G. capital','Não tributável':'Não trib.',
  'Sem conciliação bancária':'Sem extrato'
 };
 function badges(x){
  const [n,f,i,c]=classificacao(x);
  const caixa=el('<span class="rg-badges"></span>');
  caixa.title=[n,f,i,c].join(' · ');
  for(const [texto,cl,titulo] of [[n,M.natureza(x),'Natureza'],[f,'forma','Forma'],[i,'irpf','IRPF'],[c,c==='Conciliado'?'ok':'extrato','Extrato']]){
   const b=el('<span></span>');b.className='rg-'+cl;b.textContent=abreviado[texto]||texto;b.title=titulo+' · '+texto;b.setAttribute('aria-label',b.title);caixa.append(b);
  }
  return caixa;
 }
 function competencias(f,h){
  const ms=[];
  for(const a of f.anos)for(let i=1;i<=12;i++){
   const mm=a+'-'+String(i).padStart(2,'0');
   if(mm<=h.slice(0,7)&&(!f.meses.length||f.meses.includes(i))&&(!f.de||mm>=f.de.slice(0,7))&&(!f.ate||mm<=f.ate.slice(0,7)))ms.push(mm);
  }
  return ms;
 }
 function calcular(d,f,e,h,fixo){
  const {anos,meses:selecionados,empresas,de,ate}=f,ano=anos.length===1?anos[0]:null;
  const lista=d.recorte({anos,meses:selecionados,empresas,de,ate});
  const r=M.resumoGanhos(lista,h);
  const anoTodo=ano?d.recorte({anos:[ano]}):lista;
  const anual=ano?M.resumoGanhos(anoTodo,h):null;
  const temAnual=anoTodo.some(x=>d.ganho(x)&&M.natureza(x)!=='pendente');
  const recebidos=lista.filter(d.ganho);
  const confirmados=recebidos.filter(x=>M.natureza(x)!=='pendente');
  const ms=competencias(f,h);
  const datados=confirmados.filter(d.mensal);
  const recorrentes=datados.filter(x=>M.natureza(x)==='recorrente');
  const media=ms.length&&datados.length?soma(recorrentes)/ms.length:null;
  // Gastos são mensais. Não comparar gastos de um mês inteiro com dias ou uma fonte isolada.
  const anualSemMes=confirmados.some(x=>M.forma(x)==='dinheiro'&&!d.mensal(x));
  const parcial=!!(de||ate||empresas.length||anualSemMes);
  const gastos=M.resumoGastosPessoais(e,ms),despesas=gastos.valor,comGasto=gastos.n>0;
  const saldo=parcial||!comGasto||r.dinheiro<=0?null:(cent(r.dinheiro)-cent(despesas))/100;
  const taxa=saldo===null?null:100*saldo/r.dinheiro;
  const cobertura=saldo!==null&&fixo>0?Math.max(0,saldo)/fixo:null;
  const reservas=(e.reservas||[]).filter(x=>M.numero(x.valor)!==null);
  const aReceber=reservas.length?soma(reservas):null;
  const metas=ano?e.rendimentosMetas?.[ano]||{}:{};
  const modo=f.graficoForma||'todos';
  // O mesmo conjunto alimenta os gráficos e a matriz. Pendências ficam fora do caixa e das metas.
  const linhas=modo==='todos'?recebidos:recebidos.filter(x=>M.forma(x)===modo);
  const serie=meses.map((nome,i)=>{
   const itens=linhas.filter(x=>d.mensal(x)&&+x.data.slice(5,7)===i+1);
   const resumo=M.resumoGanhos(itens,h);
   return {nome,n:itens.length,...resumo,classificado:resumo.total,total:soma(itens)};
  });
  const mapa=new Map(),matriz=new Map();
  for(const x of linhas){
   const fonte=d.nome(x),centavos=cent(x.valor),anoLinha=+x.data.slice(0,4);
   mapa.set(fonte,(mapa.get(fonte)||0)+centavos);
   if(!matriz.has(anoLinha))matriz.set(anoLinha,new Map());
   const porFonte=matriz.get(anoLinha);
   if(!porFonte.has(fonte))porFonte.set(fonte,{nome:fonte,vals:Array(13).fill(null),total:0});
   const row=porFonte.get(fonte),mes=d.mensal(x)?+x.data.slice(5,7)-1:12;
   row.vals[mes]=(row.vals[mes]??0)+centavos;
   row.total+=centavos;
  }
  const base=[...mapa.values()].reduce((a,v)=>a+Math.max(0,v),0);
  const fontes=[...mapa].map(([nome,c])=>({nome,valor:c/100,pct:base>0&&c>=0?100*c/base:null})).sort((a,b)=>b.valor-a.valor);
  return {ano,r,anual,temAnual,porEmpresa:!!empresas.length,metas,media,nMeses:ms.length,taxa,cobertura,saldo,parcial,anualSemMes,comGasto,despesas,fixo,
   reservas,aReceber,serie,fontes,matriz,modo,semMes:linhas.filter(x=>!d.mensal(x)).length,
   registrado:soma(recebidos),exibido:linhas.length?soma(linhas):null,temDados:confirmados.length>0};
 }
 function editarMetas(ano){
  const antes=E.rendimentosMetas?.[ano],versao=JSON.stringify(antes);
  abrirModal('Metas de ganhos · '+ano,'Valores em reais. O total inclui dinheiro e bens. Use zero para retirar uma meta.',(c,fechar)=>{
   const campos=[['mensal','Recorrente mensal'],['anual','Recorrente anual'],['totalMensal','Total mensal (opcional)'],['totalAnual','Total anual (opcional)']];
   financeiroFormulario(c,campos.map(([k,t])=>({k,t,tipo:'moeda',min:0})),{...antes},valores=>{
    if(versao!==JSON.stringify(E.rendimentosMetas?.[ano]))throw Error('As metas mudaram. Abra novamente para conferir.');
    const anterior=E.rendimentosMetas,mt=E._mt;
    E.rendimentosMetas={...anterior,[ano]:{...antes,...Object.fromEntries(Object.entries(valores).map(([k,v])=>[k,cent(v)/100]))}};
    try{salvar()}catch(err){if(anterior===undefined)delete E.rendimentosMetas;else E.rendimentosMetas=anterior;E._mt=mt;throw err}
   },fechar);
  });
 }
 function progresso(nome,v,alvo){
  if(!(alvo>0)||v==null)return '';
  const p=100*v/alvo;
  return `<div class="rg-meta" title="${nome} · ${brl(v)} de ${brl(alvo)}"><div>${nome}<strong>${pct(p)}</strong></div><progress max="100" value="${Math.min(100,Math.max(0,p))}" aria-label="${nome}"></progress></div>`;
 }
 function indicadores(g,abrir){
  const {r,media,ano,anual,metas,taxa,cobertura,aReceber,reservas}=g;
  const grade=el('<div class="rg-indicadores"></div>');
  function k(i,valor,sub,extra=''){
   const c=el(`<article class="rg-card rg-k${i}"><h3>${icone(i)}${titulos[i]}</h3><strong class="rg-valor">${valor}</strong><div class="rg-sub">${sub}</div>${extra}</article>`);
   grade.appendChild(c);return c;
  }
  const rec=g.temAnual?(ano?anual.recorrente:r.recorrente):null;
  const labelAnual=ano?' em '+ano+(g.porEmpresa?' · todas as fontes':''):' no período';
  const metaRec=progresso('Meta anual recorrente',rec,metas.anual)||(media!==null?progresso('Meta mensal · média',media,metas.mensal):'');
  k(0,moeda(media),`Média mensal · ${g.nMeses} ${g.nMeses===1?'mês':'meses'}<br><b>${moeda(rec)}</b>${labelAnual}`,metaRec);
  const total=k(1,moeda(g.temDados?r.total:null),`<div class="rg-quebra"><span>Em dinheiro<b>${moeda(g.temDados?r.dinheiro:null)}</b></span><span>Permutas / bens<b>${moeda(g.temDados?r.permuta:null)}</b></span></div>`);
  if(r.nPendentes)total.querySelector('h3').lastChild.textContent='Ganhos classificados';
  if(g.temDados){
   total.classList.add('rg-acionavel');
   const b=el('<button type="button" aria-label="Ver os ganhos classificados do período">↗</button>');
   b.onclick=()=>abrir({forma:'classificados'});total.prepend(b);
  }
  const detalhe=taxa===null?(g.anualSemMes?'Há valores anuais sem mês de recebimento.':g.parcial?'Selecione meses inteiros e todas as empresas.':r.dinheiro<=0?'Sem base positiva de dinheiro.':'Sem gastos pessoais lançados.'):
   `Saldo ${r.nPendentes?'parcial ':''}<b>${brl(g.saldo)}</b><br>${cobertura===null?'Custo fixo indisponível':decimal(cobertura)+' meses de custo fixo'}`;
  const poupanca=k(2,taxa===null?'—':pct(taxa),detalhe);
  poupanca.title=`Dinheiro menos gastos pessoais (${brl(g.despesas)}), dividido pelo dinheiro recebido. Custo fixo mensal de referência ${brl(g.fixo)}.`;
  if(taxa!==null){
   const b=el('<button class="rg-calculo" type="button">Ver cálculo →</button>');
   b.onclick=()=>abrirModal('Taxa de poupança real','Saldo do período dividido pelos ganhos em dinheiro. A cobertura compara o saldo positivo com o custo fixo mensal atual.',c=>{
    const itens=[
     ['Recorrente',brl(r.recorrente)],['Pontual em dinheiro',brl(r.extraordinario)],['Em dinheiro',brl(r.dinheiro)],
     ['Gastos pessoais lançados',brl(g.despesas)],['Saldo',brl(g.saldo)],['Taxa de poupança',pct(taxa)],
     ['Custo fixo mensal',g.fixo>0?brl(g.fixo):'Sem informação'],['Cobertura',cobertura===null?'—':decimal(cobertura)+' meses']
    ];
    for(const [nome,valor] of itens)c.append(el(`<p class="rg-reserva"><span>${nome}</span><b>${valor}</b></p>`));
    if(r.nPendentes)c.append(el(`<p>Resultado parcial. Há ${brl(r.pendente)} em entradas a classificar.</p>`));
   });
   poupanca.append(b);
  }
  const metaTotal=progresso('Meta anual de ganhos',g.temAnual?anual?.total:null,metas.totalAnual);
  const previsto=k(3,moeda(aReceber),reservas.length?`<button class="rg-reservas" type="button">Ver ${reservas.length} ${reservas.length===1?'reserva':'reservas'} →</button>`:'Sem reservas cadastradas',metaTotal);
  if(reservas.length)previsto.querySelector('button').onclick=()=>abrirModal('Recebíveis previstos','Reservas atuais de Caixa e VGV. A meta anual considera somente os ganhos realizados de todas as empresas.',c=>{
   for(const x of reservas)c.append(el(`<p class="rg-reserva"><span>${esc(x.nome||'Reserva')}</span><b>${brl(x.valor)}</b></p>`));
   c.append(el(`<p class="rg-reserva"><b>Total previsto</b><b>${moeda(aReceber)}</b></p>`));
  });
  return grade;
 }

 const compacto=v=>v.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:Math.abs(v)<1?3:1});
 function grafico(g,abrir){
  const {modo,metas,serie}=g;
  const chaves=modo==='permuta'?['permuta']:modo==='dinheiro'?['recorrente','extraordinario']:['recorrente','extraordinario','permuta'];
  if(modo==='todos'&&g.r.nPendentes)chaves.push('pendente');
  const legenda={recorrente:'Recorrente',extraordinario:'Pontual em dinheiro',permuta:'Permutas / bens',pendente:'A classificar'};
  const metasVisiveis=[];
  if(modo!=='permuta'&&metas.mensal>0)metasVisiveis.push(['Recorrente',metas.mensal,'rec']);
  if(modo==='todos'&&metas.totalMensal>0)metasVisiveis.push([g.r.nPendentes?'Total classificado':'Total',metas.totalMensal,'tot']);
  const col=el(`<section class="rg-graf"><h3>Ganhos por mês</h3><div class="rg-legenda">${chaves.map(k=>`<span><i class="rg-${k}"></i>${legenda[k]}</span>`).join('')}</div></section>`);
  const extremos=serie.map(x=>chaves.reduce(([n,p],k)=>[n+Math.min(0,x[k]),p+Math.max(0,x[k])],[0,0]));
  const lo=Math.min(0,...extremos.map(x=>x[0])),hi=Math.max(0,...extremos.map(x=>x[1]),...metasVisiveis.map(m=>m[1]));
  const ordem=10**Math.floor(Math.log10((hi-lo||1)/4));
  const passo=([1,1.5,2,2.5,3,4,5,6,8,10].find(x=>x*ordem>=(hi-lo)/4)||10)*ordem;
  const min=Math.floor(lo/passo),max=Math.ceil(hi/passo)||(lo===0?1:0);
  const y=v=>100*(v/passo-min)/(max-min);
  if(!serie.some(x=>x.n)){
   col.append(el('<p class="rg-vazio">Sem lançamentos mensais neste recorte.</p>'));
   if(g.semMes)col.append(el('<small>Os registros anuais aparecem por origem e na coluna “Sem mês”.</small>'));
   return col;
  }
  const area=el('<div class="rg-plot" role="group" aria-label="Ganhos mensais em reais"></div>');
  for(let i=min;i<=max;i++)area.append(el(`<div class="rg-eixo" style="bottom:${y(i*passo)}%"><span>${compacto(i*passo)}</span></div>`));
  const info=el('<div class="rg-info" role="status"></div>');
  const metasHTML=metasVisiveis.map(([nome,valor,cl])=>`<span class="rg-linha-${cl}">Meta · ${nome} ${brl(valor)}</span>`).join('');
  const padrao=()=>{info.innerHTML=metasHTML||'Selecione um mês para ver os lançamentos.'};
  padrao();
  serie.forEach((x,i)=>{
   const btn=el(`<button type="button" class="rg-col" data-mes="${i+1}"><span>${x.nome}</span></button>`);
   let pos=0,neg=0;
   for(const k of chaves){
    const v=x[k];if(!v)continue;
    const de=v>0?pos:neg+v;
    btn.append(el(`<i class="rg-${k}" style="bottom:${y(de)}%;height:${y(Math.abs(v))-y(0)}%"></i>`));
    if(v>0)pos+=v;else neg+=v;
   }
   const realizado=metasVisiveis.map(([nome,alvo,cl])=>pct(100*(cl==='tot'?x.classificado:x.recorrente)/alvo)+' da meta '+nome.toLowerCase());
   const nota=x.nome+' · '+(x.n?brl(x.total)+' — '+[...chaves.map(k=>legenda[k]+' '+brl(x[k])),...realizado].join(' · '):'Sem lançamentos');
   btn.setAttribute('aria-label',nota);btn.disabled=!x.n;
   if(x.n){
    btn.onfocus=btn.onmouseenter=()=>{info.textContent=nota};
    btn.onblur=btn.onmouseleave=padrao;
    btn.onclick=()=>abrir({meses:[i+1]});
   }
   area.append(btn);
  });
  for(const [,valor,cl] of metasVisiveis)area.append(el(`<i class="rg-ref rg-linha-${cl}" style="bottom:${y(valor)}%"></i>`));
  col.append(area,info);
  if(g.semMes)col.append(el(`<small>${g.semMes} registro(s) anuais aparecem por origem e na coluna “Sem mês”.</small>`));
  return col;
 }
 function origens(g,abrir){
  const box=el('<section class="rg-graf"><h3>Participação por origem</h3><div class="rg-origens"></div></section>');
  const lista=box.lastElementChild;
  if(!g.fontes.length)lista.textContent='Sem lançamentos nesta seleção.';
  g.fontes.forEach(x=>{
   const item=el(`<button type="button" class="rg-fonte"><span>${esc(x.nome)}</span><b>${brl(x.valor)}</b><em>${x.pct===null?'—':pct(x.pct)}</em><i><i style="width:${x.pct||0}%"></i></i></button>`);
   item.onclick=()=>abrir({empresas:[x.nome]});lista.append(item);
  });
  if(g.fontes.some(x=>x.valor<0))box.append(el('<small>Participação calculada sobre as origens com saldo positivo.</small>'));
  return box;
 }
 function render(m,{d,estado:f,mudar}){
  const g=calcular(d,f,E,hoje(),fixoMensal());
  const abrir=patch=>mudar({aba:'lancamentos',situacao:'Ganhos registrados',busca:'',tipo:'',natureza:'',instituicao:'',forma:g.modo==='todos'?'':g.modo,...patch});
  const root=el('<div class="rg-dashboard"></div>');
  root.append(indicadores(g,abrir));
  if(g.r.nPendentes){
   const p=el(`<div class="rg-revisao"><span><strong>${brl(g.registrado)} registrados</strong> · ${brl(g.r.pendente)} a classificar. O filtro “Todos” inclui essas entradas. Caixa, poupança e metas usam apenas valores classificados.</span><button type="button">Revisar ${g.r.nPendentes} →</button></div>`);
   p.querySelector('button').onclick=()=>abrir({forma:'',natureza:'pendente',grupo:'nenhum'});root.append(p);
  }
  const linha=el(`<div class="rg-controles"><div role="group" class="rg-segmentos" aria-label="Forma de recebimento nos dois gráficos"></div><span class="rg-montante">${g.ano||'Anos agrupados'} · <b>${moeda(g.exibido)}</b></span></div>`);
  for(const [valor,nome] of [['todos','Todos'],['dinheiro','Só dinheiro'],['permuta','Só permutas']]){
   const b=el(`<button type="button" data-forma="${valor}" aria-pressed="${g.modo===valor}">${nome}</button>`);
   if(valor==='todos')b.title='Todos os ganhos registrados, inclusive os que aguardam classificação';
   b.onclick=()=>{mudar({graficoForma:valor});document.querySelector('[data-forma="'+valor+'"]')?.focus({preventScroll:true})};
   linha.firstElementChild.appendChild(b);
  }
  if(g.ano){
   const b=el(`<button type="button" class="rg-editar">${Object.values(g.metas).some(v=>v>0)?'Editar':'Definir'} metas · ${g.ano}</button>`);
   b.onclick=()=>editarMetas(g.ano);linha.append(b);
  }
  const grid=el('<div class="rg-graficos"></div>');
  grid.append(grafico(g,abrir),origens(g,abrir));
  root.append(linha,grid);
  if(g.anual?.nPendentes&&!g.r.nPendentes)root.append(el('<small>O acumulado e as metas anuais são parciais. Existem entradas a classificar no ano.</small>'));
  m.append(root);
  return {matriz:g.matriz,modo:g.modo,abrir};
 }
 return {render,calcular,badges,classificacao,tipos,formas,soma};
})();
