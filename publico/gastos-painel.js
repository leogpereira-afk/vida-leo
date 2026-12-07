/* Importação local de faturas conferidas. O arquivo não é enviado como anexo. */
const GastosImportacao=(()=>{
 const campos=['Banco','Data da compra','Descrição','Separação gerencial','Projeto','Categoria sugerida','Tipo','Parcela','Valor líquido R$','Vencimento','Competência','Conferência','Identificador de conferência'];
 const formas={'BTG':'Cartão BTG','Itaú':'Cartão Itaú','Caixa':'Cartão Caixa','Santander':'Cartão Santander','Sicoob':'Cartão Sicoob'};
 const limpo=v=>String(v??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
 const dataValida=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const inteiro=v=>Math.round(Number(v)*100);
 const moeda=rows=>rows.reduce((s,r)=>s+inteiro(r.valor),0)/100;
 const isObra=r=>r.escopoGasto==='obra'&&typeof r.projetoObra==='string'&&r.projetoObra.trim()!=='';
 function lerCsv(csv){
  if(typeof csv!=='string'||!csv||csv.length>1_000_000)throw Error('Selecione um CSV de até 1 MB.');
  const linhas=[];let row=[],s='',estado=0;
  const fimCampo=()=>{row.push(s.trim());s='';estado=0};
  const fimLinha=()=>{fimCampo();if(row.some(Boolean))linhas.push(row);row=[]};
  for(let i=csv.charCodeAt(0)===0xfeff?1:0;i<csv.length;i++){
   const c=csv[i];
   if(estado===1){if(c!=='"')s+=c;else if(csv[i+1]==='"'){s+='"';i++}else estado=2;continue}
   if(c===';'){fimCampo();continue}
   if(c==='\r'||c==='\n'){if(c==='\r'&&csv[i+1]==='\n')i++;fimLinha();continue}
   if(estado===2){if(c===' '||c==='\t')continue;throw Error('CSV com aspas inválidas.')}
   if(c==='"'){if(s)throw Error('CSV com aspas inválidas.');estado=1}else s+=c;
  }
  if(estado===1)throw Error('CSV com campo entre aspas não encerrado.');
  fimLinha();
  return linhas;
 }
 function ler(csv){
  const [header,...linhas]=lerCsv(csv);
  if(!header||new Set(header).size!==header.length||campos.some(c=>!header.includes(c)))throw Error('Use a base de faturas conferidas com todas as colunas de importação.');
  if(!linhas.length||linhas.length>2000)throw Error('O lote deve ter de 1 a 2.000 lançamentos.');
  const idx=Object.fromEntries(header.map((nome,i)=>[nome,i]));
  const ids=new Set();
  return linhas.map((row,i)=>{
   const falha=texto=>{throw Error('Registro '+(i+1)+': '+texto)};
   if(row.length!==header.length)falha('número de colunas incorreto.');
   const get=key=>row[idx[key]];
   const banco=get('Banco'),oque=get('Descrição'),valor=get('Valor líquido R$'),mes=get('Competência'),
         vencimento=get('Vencimento'),dataCompra=get('Data da compra'),idFonte=get('Identificador de conferência'),
         categoria=get('Categoria sugerida'),escopo=get('Separação gerencial'),projeto=get('Projeto'),
         parcela=get('Parcela'),tipo=get('Tipo'),conferencia=get('Conferência');
   if(/(?:pagamentodefatura|quitacaodefatura|pagamentoefetuado|obrigadopelopagamento|^pagamentoboleto|saldodafaturaanterior|saldofaturaanterior|^saldoanterior|^totaldafaturaanterior)/.test(limpo(oque)))falha('quitação de cartão ou saldo anterior não são despesas novas.');
   if(!Object.hasOwn(formas,banco)||!oque||oque.length>250||!categoria||categoria.length>100||projeto.length>100||conferencia.length>600)falha('banco, descrição ou categoria inválidos.');
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)||!dataValida(vencimento)||vencimento.slice(0,7)!==mes||(dataCompra&&(!dataValida(dataCompra)||dataCompra>vencimento)))falha('datas ou competência inválidas.');
   if(!/^-?\d{1,9},\d{2}$/.test(valor)||!inteiro(valor.replace(',','.')))falha('informe um valor não nulo com duas casas decimais.');
   const quantia=Number(valor.replace(',','.')),estorno=tipo==='Estorno/crédito';
   if(!['Estorno/crédito','Tarifa/tributo','Parcela de compra','Compra sem parcela identificada'].includes(tipo)||(quantia<0)!==estorno)falha('o sinal do valor não corresponde ao tipo.');
   if((parcela&&!/^\d{1,3}\/\d{1,3}$/.test(parcela))||(tipo==='Parcela de compra'&&!parcela))falha('parcela inválida.');
   if(!/^[a-f0-9]{16}$/.test(idFonte)||ids.has(idFonte))falha('identificador ausente ou repetido dentro do arquivo.');
   ids.add(idFonte);
   const obra=escopo==='Custo da obra';
   if((!obra&&escopo!=='Demais lançamentos')||obra!==Boolean(projeto)||obra!==(categoria==='Custo da obra'))falha('classificação gerencial ou projeto inconsistente.');
   return {id:'fatura-'+idFonte,idImportacaoFatura:idFonte,mes,oque,classe:categoria,valor:quantia,
    pago:formas[banco],situacao:'Não informado',natureza:estorno?'Estorno':'Despesa pessoal',vencimento,
    escopoGasto:obra?'obra':'demais',...(obra?{projetoObra:projeto}:{}),
    importacaoFatura:{banco,dataCompra,parcela,tipo},
    obs:[dataCompra&&'Compra: '+dataCompra,parcela&&'Parcela '+parcela,tipo,projeto&&'Projeto: '+projeto,conferencia,'ID de conferência: '+idFonte].filter(Boolean).join(' · ')};
  });
 }
 function planejar(registros,existentes){
  const ids=new Map(),semId=new Map(),chave=r=>[r.mes,inteiro(r.valor),limpo(r.pago),limpo(r.oque)].join('|');
  for(const r of existentes){
   const id=r.idImportacaoFatura||String(r.obs||'').match(/\bID de conferência:\s*([a-f0-9]{16})\b/i)?.[1]?.toLowerCase();
   if(id){const lista=ids.get(id)||[];lista.push(r);ids.set(id,lista)}
   else semId.set(chave(r),r);
  }
  const novos=[],ignorados=[],conflitos=[];
  for(const r of registros){
   const matches=ids.get(r.idImportacaoFatura)||[];
   if(matches.length){
    const x=matches[0];
    if(matches.length===1&&x.mes===r.mes&&inteiro(x.valor)===inteiro(r.valor)&&x.pago===r.pago&&isObra(x)===isObra(r)&&(!isObra(r)||x.projetoObra===r.projetoObra))ignorados.push(r);
    else conflitos.push(r);
   }else if(semId.has(chave(r))||existentes.some(x=>x.id===r.id))conflitos.push(r);
   else novos.push(r);
  }
  return {novos,ignorados,conflitos,total:moeda(novos),obra:moeda(novos.filter(isObra)),demais:moeda(novos.filter(r=>!isObra(r)))};
 }
 function abrir(aoSalvar){
  abrirModal('Importar faturas CSV','Selecione a base conferida. A prévia não altera os lançamentos.',(c,fechar)=>{
   const arquivo=el('<input type="file" accept=".csv,text/csv" aria-label="Arquivo CSV de faturas">'),
     resultado=el('<p role="status" aria-live="polite"></p>'),
     pre=el('<div></div>'),botao=acao('Confirmar importação',gravar),fecharBtn=acao('Fechar',fechar,'ghost');
   let lote=null,prev=null,emCurso=false,leitura=0;
   const resumo=p=>p.novos.length+' novo(s) · '+p.ignorados.length+' já salvo(s) · '+p.conflitos.length+' para conferir. Total novo: '+brl(p.total)+' · Obras: '+brl(p.obra)+' · Demais: '+brl(p.demais)+'.';
   const assinatura=p=>JSON.stringify([p.novos,p.ignorados,p.conflitos].map(rs=>rs.map(r=>r.id)));
   function mostrar(p){
    prev=p;resultado.textContent=resumo(p)+(p.conflitos.length?' Há possíveis duplicados ou divergências. Resolva-os antes de gravar.':'');
    pre.replaceChildren();
    const detalhes=el('<details><summary>Conferir lançamentos do arquivo</summary></details>');detalhes.open=!!p.conflitos.length;
    detalhes.appendChild(FinanceiroGraficos.tabela(['Situação','Mês','Descrição','Categoria / obra','Valor'],
      [['Conferir',p.conflitos],['Novo',p.novos],['Já salvo',p.ignorados]].flatMap(([s,rs])=>rs.map(r=>[s,r.mes,r.oque,r.projetoObra||r.classe,brl(r.valor)]))));
    pre.appendChild(detalhes);botao.disabled=!!p.conflitos.length||!p.novos.length;
   }
   arquivo.onchange=async()=>{
    const pedido=++leitura;botao.disabled=true;pre.replaceChildren();lote=prev=null;
    const f=arquivo.files?.[0];if(!f){resultado.textContent='';return}
    try{
     if(f.size>1_000_000)throw Error('Selecione um CSV de até 1 MB.');
     const dados=ler(await f.text());if(pedido!==leitura)return;
     lote=dados;mostrar(planejar(lote,E.gastos));
    }catch(e){if(pedido===leitura)resultado.textContent=e.message}
   };
   async function gravar(){
    if(emCurso||!lote||!prev||!temSessao())return;
    const agora=planejar(lote,E.gastos);
    if(assinatura(agora)!==assinatura(prev)){mostrar(agora);resultado.textContent+=' A base mudou. Confira a nova prévia.';return}
    if(agora.conflitos.length||!agora.novos.length)return;
    emCurso=true;botao.disabled=arquivo.disabled=fecharBtn.disabled=true;
    const antes=E.gastos,proposta=[...antes,...agora.novos];
    try{
     for(const g of agora.novos)financeiroValidarGasto(g);
     E.gastos=proposta;salvar();
    }catch(e){
     if(E.gastos===proposta)E.gastos=antes;
     resultado.textContent='Não foi possível salvar o lote: '+e.message;emCurso=false;botao.disabled=arquivo.disabled=fecharBtn.disabled=false;return;
    }
    resultado.textContent='Enviando '+agora.novos.length+' lançamento(s)…';
    if(await enviarNuvem()){
     fechar();aoSalvar(agora.novos);
    }else{
     const ids=new Set(E.gastos.map(x=>x.id));
     const locais=agora.novos.every(x=>ids.has(x.id));
     resultado.textContent=locais?'O lote está nesta sessão, mas ainda não foi confirmado na nuvem. Confira a sincronização antes de repetir.':'A sincronização não aceitou o lote. Confira os lançamentos atuais antes de tentar de novo.';
     arquivo.disabled=fecharBtn.disabled=false;
    }
   }
   botao.disabled=true;
   c.append(arquivo,resultado,pre,botao,fecharBtn);
  });
 }
 return{ler,planejar,isObra,abrir};
})();
/* Gastos: análise compacta sobre os mesmos lançamentos e cadastros recorrentes. */
const GastosUI=(()=>{
 const COR='#6d3bb8';
 const {botao:b,selecionar:select,tabela,linha,barras,agrupadas,dinheiro}=FinanceiroGraficos;
 const paineis=[['mensal','↗ Evolução mensal'],['empresa','▦ Por empresa'],['anos','◷ Comparar anos'],['empresas','⇄ Comparar empresas']];
 let estado=null,alvoPendente=null,ativa=null;
 function destino(alvo){alvoPendente=alvo||null;if(alvo&&estado)estado.aba=abaDoBlocoFinanceiro(alvo,'gastos')}
 function exportData(){if(!ativa)return[];const {g}=ativa,contexto=ativa.contextoExport||ativa.contexto;return [['Gastos · Central do Léo'],['Recorte',contexto],['Fonte','Lançamentos de Gastos · competência pelo campo mês'],['Consulta',ativa.consulta],['Critério','Recorrentes atuais e meses futuros não entram na evolução. Lançamento não comprova pagamento.'],[],['Mês','Empresa','Categoria','Descrição','R$','Situação'],...g.filtrar(ativa.escopoExport||{}).map(x=>[x.iso,x.empresaNome,x.categoria,x.registro.oque||'',x.valor,x.situacao])];}
 function exportar(tipo){const rows=exportData();if(tipo==='xlsx')baixarBlob(gerarXlsx([{nome:'Gastos',linhas:rows}]),'gastos-dashboard.xlsx');else{const cell=v=>'"'+(typeof v==='number'?String(v):(/^[=+@\-\t\r]/.test(String(v??''))?"'":'')+String(v??'')).replace(/"/g,'""')+'"';baixarBlob(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'gastos-dashboard.csv')}}
 function imprimir(){if(!ativa)return;abrirModal('Relatório de Gastos','Confira os gráficos e o recorte antes de imprimir.',c=>{c.classList.add('ra-print-report','db-relatorio');c.appendChild(el('<header><h1>Gastos · '+esc(ativa.titulo)+'</h1><p>'+esc(ativa.contextoExport||ativa.contexto)+'</p><p>Consulta: '+esc(ativa.consulta)+' · Fonte: lançamentos de Gastos. Recorrentes atuais não representam histórico.</p></header>'));for(const s of ativa.specs){const sec=el('<section class="db-print-secao"><h2>'+esc(s.titulo)+'</h2><p>'+esc(s.nota)+'</p></section>');sec.append(s.draw(),tabela(s.headers,s.rows));c.appendChild(sec)}const dados=exportData(),cabecalho=dados.findIndex(r=>r[0]==='Mês'&&r[1]==='Empresa');c.appendChild(tabela(dados[cabecalho],dados.slice(cabecalho+1).map(r=>r.map((v,i)=>i===4?brl(v):v))));c.appendChild(b('Imprimir / salvar PDF',()=>window.print()))})}
 function render(m,renderBase){
  const anoAtual=+hoje().slice(0,4),inicial=GastosModelo.criar(E.gastos,E.empresasPJ,hoje());
  if(!estado){const mm=filtro.gastosMes;estado={buscaLanc:'',aba:abasFinanceiras.gastos||'resumo',anos:mm==='todos'?inicial.anosDisponiveis.filter(y=>y<=anoAtual):[GastosModelo.mesValido(mm)?+mm.slice(0,4):anoAtual],meses:GastosModelo.mesValido(mm)?[+mm.slice(5,7)]:[],empresas:[],categoria:'',situacao:'',painel:'mensal',empresa:'',ano:anoAtual,modo:'equivalente',expansao:{},tabelas:[],recorrentesAbertos:[],filtros:false};}
  if(alvoPendente){estado.aba=abaDoBlocoFinanceiro(alvoPendente,'gastos');alvoPendente=null}
  const g=GastosModelo.criar(E.gastos,E.empresasPJ,hoje(),estado),n=g.resumo(),mudar=patch=>{Object.assign(estado,patch);rr('gastos')()},contexto=estado.anos.join(', ')+' · '+(estado.empresas.length?estado.empresas.map(id=>g.empresas.find(e=>e.id===id)?.nome||'Vínculo a conferir').join(', '):'Todos os grupos')+' · '+(estado.meses.length?estado.meses.map(m=>g.MESES[m-1]).join(', '):'Todos os meses')+(estado.categoria?' · '+estado.categoria:'')+(estado.situacao?' · '+estado.situacao:'');
  filtro.gastosMes=estado.anos.length===1&&estado.meses.length===1?estado.anos[0]+'-'+String(estado.meses[0]).padStart(2,'0'):'todos';
  const buscaAnterior=m.ownerDocument.querySelector('.ga-app [data-bid=gt-lista] .ff-list-filter input');if(buscaAnterior)estado.buscaLanc=buscaAnterior.value;
  const base=el('<div></div>');renderBase(base,{itens:g.filtrar({},true).map(r=>r.registro)});organizarFinanceiro(base,'gastos');
  m.classList.add('ra-app','ga-app','financeiro','ff-gastos');
  const top=cab('Gastos','Resumo, evolução e lançamentos.');top.appendChild(b('+ Novo gasto',()=>modalLancamentoGasto({id:uid(),mes:filtro.gastosMes==='todos'?mesAtual():filtro.gastosMes,classe:categoriasGasto()[0],oque:'',valor:0,pago:''},true),''));top.appendChild(b('Importar CSV',()=>GastosImportacao.abrir(novos=>{const mms=[...new Set(novos.map(r=>r.mes))];const ano=+mms[0].slice(0,4);abasFinanceiras.gastos='resumo';mudar({aba:'resumo',anos:mms.length===1?[ano]:[...new Set(mms.map(x=>+x.slice(0,4)))],meses:mms.length===1?[+mms[0].slice(5,7)]:[],empresas:[],categoria:'',situacao:'',buscaLanc:''});}), 'ghost'));m.appendChild(top);
  const filtros=el('<section class="ra-filtros" aria-label="Filtros de gastos"></section>');
  filtros.appendChild(select('Período',estado.anos.length===1?estado.anos[0]:estado.anos.length===g.anosDisponiveis.length?'todos':'selecao',[...g.anosDisponiveis.slice().reverse().map(y=>[y,y]),['todos','Todos os anos'],...(estado.anos.length>1?[['selecao','Anos selecionados']]:[])],v=>v!=='selecao'&&mudar({anos:v==='todos'?g.anosDisponiveis:[+v],meses:[]})));
  const picks=(titulo,opcoes,selecionados,fn)=>{const d=el('<details class="ra-picks"><summary></summary><div></div></details>');d.querySelector('summary').textContent=titulo;for(const [id,nome]of opcoes){const label=el('<label><input type="checkbox"><span></span></label>');label.querySelector('span').textContent=nome;const c=label.querySelector('input');c.checked=selecionados.includes(id);c.onchange=()=>fn(id,c.checked);d.lastElementChild.appendChild(label)}return d};
  filtros.appendChild(picks(estado.empresas.length?estado.empresas.length +' grupo(s)':'Empresas e pessoais',g.empresas.map(e=>[e.id,e.nome]),estado.empresas,(id,on)=>mudar({empresas:on?[...estado.empresas,id]:estado.empresas.filter(v=>v!==id)})));
  const mais=el('<details class="ra-filtros-extra"><summary>Mais filtros</summary><div></div></details>');mais.open=estado.filtros;mais.ontoggle=()=>{estado.filtros=mais.open};mais.lastElementChild.appendChild(picks('Anos selecionados',g.anosDisponiveis.map(y=>[y,y]),estado.anos,(id,on)=>mudar({anos:on?[...estado.anos,id].sort((a,b)=>a-b):estado.anos.filter(y=>y!==id)})));
  mais.lastElementChild.append(select('Categoria',estado.categoria,[['','Todas as categorias'],...g.categorias.map(c=>[c,c])],v=>mudar({categoria:v})),select('Pagamento informado',estado.situacao,[['','Todas as situações'],['Pago','Pago'],['Pendente','Pendente'],['Não informado','Não informado']],v=>mudar({situacao:v})));
  const meses=el('<nav class="ra-chips" aria-label="Meses dos gastos"></nav>');const inteiro=b('Ano inteiro',()=>mudar({meses:[]}));inteiro.setAttribute('aria-pressed',String(!estado.meses.length));meses.appendChild(inteiro);g.MESES.forEach((nome,i)=>{const bt=b(nome,()=>mudar({meses:estado.meses.includes(i+1)?estado.meses.filter(v=>v!==i+1):[...estado.meses,i+1].sort((a,b)=>a-b)}));bt.setAttribute('aria-pressed',String(estado.meses.includes(i+1)));meses.appendChild(bt)});mais.lastElementChild.append(meses,b('Limpar filtros',()=>mudar({anos:g.anosDisponiveis.filter(y=>y<=anoAtual),meses:[],empresas:[],categoria:'',situacao:''})));filtros.appendChild(mais);
  const ex=el('<details class="ra-export"><summary>Exportar</summary><div></div></details>');ex.lastElementChild.append(b('CSV do recorte',()=>exportar('csv')),b('Excel do recorte',()=>exportar('xlsx')),b('Relatório / PDF',imprimir));filtros.appendChild(ex);m.append(filtros,el('<p class="ra-contexto">'+esc(contexto)+' · Competência do lançamento</p>'));
  const areas={resumo:el('<section class="db-area ga-resumo" data-compacto="true" id="finance-resumo"></section>'),graficos:el('<section class="db-area" data-compacto="true" id="finance-graficos"></section>'),lancamentos:base.querySelector('#finance-lancamentos'),recorrentes:base.querySelector('#finance-recorrentes')};
  const nav=el('<nav class="finance-tabs" aria-label="Visões financeiras"></nav>');const abas=[['resumo','Resumo'],['graficos','Gráficos'],['lancamentos','Lançamentos'],['recorrentes','Recorrentes']];
  const selecionar=id=>{estado.aba=id;abasFinanceiras.gastos=id;for(const [k]of abas){areas[k].hidden=k!==id;areas[k].setAttribute('aria-hidden',String(k!==id));nav.querySelector('[data-aba='+k+']').setAttribute('aria-pressed',String(k===id))}ativa.specs=id==='graficos'?graficosSpecs:resumoSpecs;ativa.titulo=id==='graficos'?paineis.find(p=>p[0]===estado.painel)[1]:'Resumo';ativa.escopoExport=id==='graficos'&&estado.painel==='empresa'?{empresas:[ativa.empresaFoco]}:{};ativa.contextoExport=contexto+(ativa.escopoExport.empresas?' · Foco: '+(g.empresas.find(e=>e.id===ativa.empresaFoco)?.nome||'Sem empresa / pessoal'):'')};
  for(const [id,nome]of abas){const bt=b(nome,()=>selecionar(id));bt.dataset.aba=id;bt.setAttribute('aria-controls','finance-'+id);nav.appendChild(bt)}m.appendChild(nav);for(const [id]of abas)m.appendChild(areas[id]);
  const abrir=p=>{const escopos=p.escopos||(p.escopo?[p.escopo]:[{}]),rows=[...new Set(escopos.flatMap(s=>g.registros(s)))];abrirModal('Lançamentos de origem',contexto,c=>{c.classList.add('db-detalhe');c.appendChild(el('<p>'+rows.length+' lançamento(s). '+(p.valor===undefined?'':p.valor===null?'Sem informação neste ponto.':'Valor: '+esc(dinheiro(p.valor))+'. ')+(p.escopos?'Indicador derivado: consulte as bases e a fórmula do gráfico. ':'')+'Competência pelo mês informado; não comprova pagamento.</p>'));if(!rows.length)c.appendChild(el('<p>Sem lançamentos neste recorte. Recorrentes estimados não são registros históricos.</p>'));else c.appendChild(tabela(['Mês','Descrição','R$','Ação'],rows.map(r=>[r.mes,r.oque||'Sem descrição',brl(r.valor),b('Abrir ficha',()=>modalLancamentoGasto(r))])))})};
  const recorrentes=FIXOS().reduce((sum,f)=>sum+f.lista.reduce((s,x)=>s+valorMensal(x),0),0);
  function kpis(alvo){const box=el('<div class="db-kpis"></div>');for(const [titulo,valor,fn]of [['Gastos lançados',dinheiro(n.total),()=>abrir({valor:n.total})],['Média mensal datada',dinheiro(n.media),()=>abrir({})],['Estornos no recorte',brl(n.estornos),()=>abrir({escopos:[{}],valor:n.estornos,estornos:true})],['Recorrentes atuais / mês',brl(recorrentes),()=>selecionar('recorrentes')]]){const bt=b('',titulo==='Estornos no recorte'?()=>{const rows=g.filtrar().filter(r=>r.valor<0);abrirModal('Estornos do recorte','Valores negativos preservados nos totais.',c=>c.appendChild(tabela(['Mês','Descrição','R$'],rows.map(r=>[r.iso,r.registro.oque,brl(r.valor)]))))}:fn,'ghost db-kpi');bt.innerHTML='<span>'+esc(titulo)+'</span><strong>'+esc(valor)+'</strong>';box.appendChild(bt)}alvo.appendChild(box)}
  const resumoSpecs=[],graficosSpecs=[];
  const obras=g.ranking('empresa').filter(x=>x.id.startsWith('obra:'));
  if(obras.length){
   const grupos=el('<section class="db-kpis" aria-label="Custos de obras"></section>');
   for(const obra of obras){const bt=b('',()=>abrir(obra),'ghost db-kpi');bt.innerHTML='<span>'+esc(obra.nome)+'</span><strong>'+esc(brl(obra.valor))+'</strong>';grupos.appendChild(bt);}
   areas.resumo.appendChild(grupos);
  }
  function cartao(alvo,specs,key,titulo,nota,draw,headers,rows,opcional=false){
   const spec={titulo,nota,draw,headers,rows};specs.push(spec);const card=el('<section class="db-card"><header><div><h3></h3><p></p></div><div class="db-card-acoes"></div></header><div class="db-card-body"></div></section>');card.dataset.gaModelo=key;card.querySelector('h3').textContent=titulo;card.querySelector('p').textContent=nota;const corpo=card.lastElementChild;corpo.id='ga-'+key;corpo.hidden=estado.expansao[key]??opcional;
   let chart,table;function montar(){if(chart)return;chart=draw();table=tabela(headers,rows);table.classList.add('db-dados');table.hidden=!estado.tabelas.includes(key);chart.hidden=!table.hidden;corpo.append(chart,table)}
   const expand=b(corpo.hidden?'Expandir':'Recolher',()=>{corpo.hidden=!corpo.hidden;estado.expansao[key]=corpo.hidden;expand.textContent=corpo.hidden?'Expandir':'Recolher';expand.setAttribute('aria-expanded',String(!corpo.hidden));if(!corpo.hidden)montar()});expand.setAttribute('aria-expanded',String(!corpo.hidden));expand.setAttribute('aria-controls',corpo.id);
   const menu=el('<details class="db-menu-card"><summary>Opções</summary><div></div></details>');menu.lastElementChild.append(b('Sobre este gráfico',()=>abrirModal(titulo,nota,c=>c.appendChild(el('<p>'+esc(nota)+' '+esc(contexto)+'. Fonte: lançamentos de Gastos.</p>')))),b('Tabela',()=>{montar();corpo.hidden=false;estado.expansao[key]=false;expand.textContent='Recolher';expand.setAttribute('aria-expanded','true');table.hidden=!table.hidden;chart.hidden=!table.hidden;estado.tabelas=table.hidden?estado.tabelas.filter(x=>x!==key):[...new Set([...estado.tabelas,key])];menu.open=false}),b('Ampliar',()=>abrirModal(titulo,nota,c=>{c.classList.add('db-ampliado');c.append(draw(),tabela(headers,rows))})));const imagem=el('<details class="db-export"><summary>Imagem</summary><div></div></details>');for(const tipo of ['svg','png'])imagem.lastElementChild.appendChild(b(tipo.toUpperCase(),()=>{montar();const svg=chart.querySelector('svg');if(!svg){imagem.lastElementChild.textContent='Modelo tabular. Use Excel, CSV ou PDF.';return}FinanceiroGraficos.baixarImagem(svg,titulo,tipo,'gastos')}));menu.lastElementChild.appendChild(imagem);card.querySelector('.db-card-acoes').append(expand,menu);if(!corpo.hidden)montar();alvo.appendChild(card);
  }
  const line=(alvo,specs,key,titulo,nota,series,opcional=false)=>cartao(alvo,specs,key,titulo,nota,()=>linha(series,abrir,'R$',titulo),['Série','Período','R$','Cobertura'],series.flatMap(s=>s.pontos.map(p=>[s.nome,p.iso||p.rotulo||p.ano,dinheiro(p.valor),p.valor===null?'Sem informação':p.incompleto?'Acumulado com lacunas':'Registro disponível'])),opcional);
  const bar=(alvo,specs,key,titulo,nota,rows,opcional=false)=>cartao(alvo,specs,key,titulo,nota,()=>barras(rows,abrir,'R$',titulo),['Categoria','R$'],rows.map(r=>[r.rotulo||r.nome,dinheiro(r.valor)]),opcional);
  kpis(areas.resumo);const resumoGrade=el('<div class="db-grid"></div>');areas.resumo.appendChild(resumoGrade);
  line(resumoGrade,resumoSpecs,'resumo-evolucao','Evolução dos gastos lançados','Lacunas interrompem a linha. Recorrentes atuais não entram na série.',[{nome:'Registrado',cor:COR,pontos:g.cronologia().map(p=>({...p,rotulo:p.iso}))}]);bar(resumoGrade,resumoSpecs,'resumo-categorias','Onde se concentram os gastos','Categorias dos lançamentos. Estornos permanecem negativos.',g.ranking('categoria'));
  const explicacao=el('<details class="finance-insight"><summary>Como ler este resumo</summary><p>Os gráficos usam somente os lançamentos datados pelo mês informado. Os recorrentes são estimativas do cadastro atual, não pagamentos históricos, e permanecem separados. Não registre duas vezes a mesma despesa.</p><p></p></details>');explicacao.lastElementChild.textContent=brl(n.pagos)+' marcados como pagos · '+brl(n.pendentes)+' pendentes · '+n.semSituacao+' sem situação informada. A forma de pagamento não comprova quitação.';areas.resumo.appendChild(explicacao);
  const detalhamento=el('<details class="ga-detalhamento"><summary>Detalhamento por categoria e recorrentes estimados</summary></details>');const categorias=base.querySelector('[data-bid=gt-classe]');if(categorias)detalhamento.appendChild(categorias);areas.resumo.appendChild(detalhamento);const aviao=base.querySelector('.aviao-vinculo');if(aviao){const d=el('<details class="ga-detalhamento"><summary>Custos do avião, sem dupla contagem</summary></details>');d.appendChild(aviao);areas.resumo.appendChild(d)}
  const dn=el('<nav class="db-nav" aria-label="Dashboards de gastos"></nav>');for(const [key,titulo]of paineis){const bt=b(titulo,()=>mudar({painel:key,...(['anos','empresas'].includes(key)&&estado.anos.length===1?{anos:g.anosDisponiveis.filter(y=>y<=anoAtual)}:{})}));bt.setAttribute('aria-pressed',String(estado.painel===key));dn.appendChild(bt)}areas.graficos.appendChild(dn);
  const heading=el('<header class="db-heading"><div><h2></h2><div class="db-tools"></div></div></header>');heading.querySelector('h2').textContent=paineis.find(p=>p[0]===estado.painel)?.[1]||'Evolução mensal';const tools=heading.querySelector('.db-tools');areas.graficos.appendChild(heading);kpis(areas.graficos);const grade=el('<div class="db-grid"></div>');areas.graficos.appendChild(grade);
  const ref=g.anos.includes(estado.ano)?estado.ano:g.anos.at(-1)||anoAtual;
  if(!estado.anos.length){areas.graficos.appendChild(el('<p class="db-note">Selecione pelo menos um ano em Mais filtros.</p>'))}
  else if(estado.painel==='mensal'){
   tools.appendChild(select('Ano do ritmo mensal',ref,g.anos.map(y=>[y,y]),v=>mudar({ano:+v})));
   const pontos=g.serie(ref);line(grade,graficosSpecs,'mensal-evolucao','Evolução mês a mês','Série dos anos selecionados, com meses ausentes preservados.',[{nome:'Registrado',cor:COR,pontos:g.cronologia().map(p=>({...p,rotulo:p.iso}))}]);bar(grade,graficosSpecs,'mensal-ritmo','Meses de '+ref,'Competência informada, sem acrescentar custos recorrentes estimados.',pontos.map(p=>({...p,cor:COR,rotulo:p.rotulo+(p.futuro?' · futuro':'')})));
   line(grade,graficosSpecs,'mensal-acumulado','Acumulado conhecido de '+ref,'Após lacunas, a soma conhecida não comprova fechamento.',[{nome:String(ref),pontos:g.acumulada(pontos)}],true);bar(grade,graficosSpecs,'mensal-variacao','Mudança frente ao mês anterior','Diferença em reais. Cada ponto consulta as duas bases.',g.variacoes(pontos),true);
  }else if(estado.painel==='empresa'){
   const elegiveis=g.empresas.filter(e=>!estado.empresas.length||estado.empresas.includes(e.id)),empresa=elegiveis.find(e=>e.id===estado.empresa)||elegiveis.find(e=>g.filtrar().some(r=>r.empresa===e.id))||elegiveis[0];
   tools.appendChild(select('Empresa em foco',empresa?.id||'',[['','Selecione uma empresa'],...g.empresas.filter(e=>!estado.empresas.length||estado.empresas.includes(e.id)).map(e=>[e.id,e.nome])],v=>mudar({empresa:v})));
   const id=empresa?.id||'sem-vinculo';estado.empresaFoco=id;line(grade,graficosSpecs,'empresa-evolucao','Trajetória de '+(empresa?.nome||'Sem empresa / pessoal'),'O vínculo é lido do cadastro existente, sem atribuição automática.',[{nome:empresa?.nome||'Sem vínculo',cor:COR,pontos:g.cronologia(id).map(p=>({...p,rotulo:p.iso}))}]);bar(grade,graficosSpecs,'empresa-anual','Totais anuais da empresa','Anos selecionados e cobertura registrada; não presume fechamento.',g.anual(id));
   line(grade,graficosSpecs,'empresa-meses','Janeiro a dezembro em cada ano','Meses sem registro não viram zero.',g.anos.map(y=>({nome:String(y),pontos:g.serie(y,id)})),true);
  }else if(estado.painel==='anos'){
   tools.appendChild(select('Base de comparação',estado.modo,[['equivalente','Mesmos meses · até '+g.MESES[+hoje().slice(5,7)-1]],['completo','Anos inteiros, parciais identificados']],v=>mudar({modo:v})));
   const series=g.anos.map(y=>({nome:String(y),pontos:g.serie(y,undefined,estado.modo)}));line(grade,graficosSpecs,'anos-meses','O mesmo mês em todos os anos','Corte por mês; não supõe uma data diária quando o cadastro não a informa.',series);bar(grade,graficosSpecs,'anos-total','Totais no mesmo recorte','Anos atuais são parciais. Presença de registros não comprova fechamento.',g.anual(undefined,estado.modo));line(grade,graficosSpecs,'anos-acumulados','Acumulados anuais','Somente soma conhecida, com lacunas identificadas.',series.map(s=>({...s,pontos:g.acumulada(s.pontos)})),true);
  }else{
   const empresas=g.empresas.filter(e=>(!estado.empresas.length||estado.empresas.includes(e.id))&&g.filtrar({empresas:[e.id]}).length),ss=empresas.slice(0,6).map(e=>({nome:e.nome,pontos:g.anual(e.id)}));
   cartao(grade,graficosSpecs,'empresas-anual','Empresas em cada ano','Mesma escala para valores absolutos. Até seis empresas; a matriz contém todas. Ausência de vínculo fica separada.',()=>agrupadas(ss,abrir,'Gastos por empresa e ano'),['Empresa','Ano','R$'],ss.flatMap(s=>s.pontos.map(p=>[s.nome,p.ano,dinheiro(p.valor)])));
   cartao(grade,graficosSpecs,'empresas-matriz','Empresa por empresa, ano a ano','— significa sem registro, não despesa zero.',()=>tabela(['Empresa',...g.anos],empresas.map(e=>[e.nome,...g.anual(e.id).map(p=>p.valor===null?'—':b(brl(p.valor),()=>abrir(p)))])),['Empresa',...g.anos],empresas.map(e=>[e.nome,...g.anual(e.id).map(p=>dinheiro(p.valor))]));bar(grade,graficosSpecs,'empresas-ranking','Empresas no recorte','Inclui os lançamentos pessoais e não vinculados sem misturá-los com uma empresa.',g.ranking('empresa'),true);
  }
  const qualidade=el('<details class="db-metodo"><summary>Origem, cobertura e critérios</summary><div></div></details>');qualidade.lastElementChild.innerHTML='<p>Fonte: lançamentos de Gastos · consulta '+esc(new Date().toLocaleString('pt-BR'))+'. Competência pelo campo mês. Meses sem lançamento não comprovam ausência de despesas; não há confirmação de fechamento. Valores nominais.</p><p>'+g.invalidos.length+' registro(s) com mês ou valor inválido na base geral · '+g.futuros.length+' lançamento(s) em meses futuros · '+n.semVinculo+' sem vínculo empresarial confirmado no recorte. Recorrentes atuais não são distribuídos artificialmente pelos anos.</p>';
  qualidade.lastElementChild.appendChild(b('Conferir vínculos e registros',()=>abrirModal('Qualidade da base','Esta conferência não corrige nem exclui automaticamente.',c=>{c.appendChild(tabela(['Descrição','Mês','Conferência'],[...g.invalidos.map(r=>[r?.oque||'Sem descrição',r?.mes||'Sem mês','Mês ou valor inválido']),...g.pendenciasVinculo.map(r=>[r.registro.oque||'Sem descrição',r.iso,r.empresaNome])]));for(const r of g.invalidos.filter(Boolean))c.appendChild(b('Conferir '+(r.oque||'registro'),()=>modalLancamentoGasto(r)))})));areas.graficos.appendChild(qualidade);
  const busca=areas.lancamentos.querySelector('.ff-list-filter input');if(busca){const filtrar=busca.oninput;busca.value=estado.buscaLanc||'';filtrar();busca.oninput=()=>{estado.buscaLanc=busca.value;filtrar()}}
  for(const pane of [areas.lancamentos,areas.recorrentes]){pane.classList.add('ga-cadastros');for(const d of pane.querySelectorAll('.gasto-categoria'))d.removeAttribute('open')}
  areas.lancamentos.prepend(el('<p class="db-note">Lista conforme os filtros. Meses futuros podem aparecer aqui e ficam fora dos gráficos de gastos registrados.</p>'));
  if(typeof EsportesRotina!=='undefined')EsportesRotina.anotarVencimentosGastos(areas.recorrentes);
  areas.recorrentes.prepend(el('<p class="db-note">Cadastro atual de recorrentes. Não é filtrado por ano ou empresa e não compõe os gráficos históricos.</p>'));
  for(const block of areas.recorrentes.querySelectorAll('.bloco')){const h=block.querySelector('header'),id=block.dataset.bid,aberto=estado.recorrentesAbertos.includes(id);block.classList.toggle('fechado',!aberto);h?.setAttribute('aria-expanded',String(aberto));if(h){h.onclick=()=>{const fechado=block.classList.toggle('fechado');estado.recorrentesAbertos=fechado?estado.recorrentesAbertos.filter(x=>x!==id):[...new Set([...estado.recorrentesAbertos,id])];h.setAttribute('aria-expanded',String(!fechado))};h.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();h.onclick()}}}}
  ativa={g,contexto,empresaFoco:estado.empresaFoco,consulta:new Date().toLocaleString('pt-BR'),specs:[],titulo:'Resumo'};selecionar(estado.aba);
 }
 return{render,destino,exportData,exportar,imprimir,estado:()=>estado,reset:()=>{estado=null}};
})();
