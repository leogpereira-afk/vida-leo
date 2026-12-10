import {PEND,naturezas,money,pct,dataISO,mes,shift,ultimo,nomeMes,norm,soma,consumo,assinatura,parcelas,contas,conta,uuid,meses,mesesHistorico,coverage,filterRows,categorias,resumoComRecorrentes,competenciasDoVinculo,preparar,setContas,catalogo} from './modelo.mjs?v=da8d3a1d1e2c';
import {lerArquivo} from './leitor.mjs?v=366b9790453d';
import {painelDetalheCategoria} from './detalhe-categoria.mjs?v=821cc31a6378';
import {montarCategorias} from './categorias.mjs?v=3d96d71d197f';
const $=s=>document.querySelector(s);
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(v,t,selected)=>'<option value="'+e(v)+'" '+(v===selected?'selected':'')+'>'+e(t)+'</option>';
const options=(list,v)=>list.map(a=>opt(a,a,v)).join('');
const accountOpts=v=>contas.map(x=>opt(x.id,x.name,v)).join('');
const button=(label,act,arg='',cls='')=>'<button type="button" class="'+cls+'" data-a="'+act+'" data-id="'+e(arg)+'">'+label+'</button>';
const now=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
let db,version,tab='Gastos do mês',m=mes(now),range='mes',account='',group='',scope='todos',query='',pickerYear=Number(m.slice(0,4)),staged=[],busy=false;
let checked=new Set(),timer;
let dashboardReturn = null;
let detalheCategoriaAtivo = null;
let filtersOpen = false;
let listPage = 0;
const pageSize = 15;
const period = () => range === 'todo' ? mesesHistorico(db, '', account) : meses(m, range);
const rows=()=>filterRows(db,period(),'',account).sort((a,b)=>b.date.localeCompare(a.date)||a.desc.localeCompare(b.desc));
const data=()=>categorias(db,period(),'',account);
const cats=v=>options([PEND,...Object.keys(db.cats).sort((a,b)=>a.localeCompare(b,'pt'))],v);
const ownerOpts=v=>db.owners.map(x=>opt(x.id,x.name,v)).join('');
const dono=id=>db.owners.find(x=>x.id===id)?.name||id||'A conferir';
const dataBR=iso=>iso.split('-').reverse().join('/');
function iconeDoCartao(r) {
 const fonte = conta(r.account);
 if (fonte.type === 'banco' || !consumo(r)) return '';
 const codigo = {'itau-card':'itau','btg-card':'btg'}[r.statementType];
 const legado = /^fatura:conferida:(btg|itau)$/.exec(r.account || '');
 const cadastro = fonte.type === 'cartao' && /\b(btg|itau)\b/.exec(norm(fonte.name.split(' · ')[0]));
 const banco = codigo || legado?.[1] || cadastro?.[1];
 if (!banco) return '';
 const nome = banco === 'btg' ? 'BTG' : 'Itaú';
 const final = /^\d{4}$/.test(r.cardLast4 || '') ? String(r.cardLast4) : '';
 return '<span class="card-issuer card-issuer-'+banco+'"><i aria-hidden="true"></i><span class="sr-only">Cartão </span>'+nome+
   (final ? ' <span class="card-ending"><span class="sr-only">final </span>•• '+final+'</span>' : '')+'</span>';
}
function datasDoRegistro(r){
 const referencia=mes(r.date);
 const dia=r.monthOnly ? '' : dataISO(r.date);
 const compra=dataISO(r.purchaseDate);
 const mesFatura=/^\d{4}-(0[1-9]|1[0-2])$/.test(r.statementMonth||'')?r.statementMonth:'';
 const fatura=Boolean(compra || mesFatura || String(r.account||'').startsWith('fatura:conferida:'));
 const faturaOriginal=mesFatura && mesFatura!==referencia ? mesFatura : '';
 return {referencia,dia,compra,faturaOriginal,rotulo:fatura&&!faturaOriginal?'Mês da fatura':'Mês de referência'};
}
function quandoDoRegistro(r){
 const {referencia,dia,compra,faturaOriginal,rotulo}=datasDoRegistro(r);
 const principal=dia ? '<time datetime="'+e(dia)+'">'+dataBR(dia)+'</time>' :
   '<span class="quando-tipo">'+rotulo+' </span><time datetime="'+e(referencia)+'">'+e(nomeMes(referencia))+'</time>';
 const compraReal=compra && compra!==dia ? '<span class="quando-compra">Compra em <time datetime="'+e(compra)+'">'+dataBR(compra)+'</time></span>' : '';
 const faturaReal=faturaOriginal?'<span class="quando-compra">Fatura original de <time datetime="'+e(faturaOriginal)+'">'+e(nomeMes(faturaOriginal))+'</time></span>':'';
 return '<span class="quando-registro">'+principal+compraReal+faturaReal+'</span>';
}
const fonteImportavel=a=>['banco','cartao'].includes(a.type);
const fontePadrao=()=>contas.find(a=>a.id===account&&fonteImportavel(a))||contas.find(fonteImportavel);
const statusConta=texto=>{$('#sync-status').textContent=texto};
function note(t){if($('#modal').open){let n=$('#dialogstatus');if(!n){n=document.createElement('p');n.id='dialogstatus';n.className='notice';n.setAttribute('role','status');$('#form').prepend(n)}n.textContent=t;return}$('#msg').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#msg').textContent='',5500)}
function modal(title,body,detalheCategoria=false){const dialog=$('#modal');dialog.classList.remove('record-action-modal');dialog.classList.toggle('category-detail-modal',detalheCategoria);dialog.setAttribute('aria-labelledby','dialog-title');$('#form').innerHTML='<div class="section"><h2 id="dialog-title">'+e(title)+'</h2>'+button('Fechar','close')+'</div>'+body;if(!dialog.open)dialog.showModal()}
function close(){if($('#modal').open)$('#modal').close()}
const field=(label,html)=>'<label class="field">'+label+html+'</label>';
const card=(label,value,hint,highlight=false)=>'<div class="card '+(highlight?'highlight':'')+'"><h3>'+label+'</h3><strong>'+value+'</strong><small>'+hint+'</small></div>';
function docRows() {
  const months = period();
  if (!months.length) return [];
  const start = months[0] + '-01';
  const end = ultimo(months.at(-1));
  return db.docs.filter(d => {
    const from = dataISO(d.from), to = dataISO(d.to);
    return (!account || conta(d.account).id === account) && from && to && from <= to && from <= end && to >= start;
  });
}
function hasKnown(){return rows().length>0||docRows().length>0}
function coverageLabel() {
 const periods = period();
 if (!periods.length) return 'Sem histórico';
 const complete = data().complete.length;
 if (periods.length === 1) return complete ? 'Mês completo' : hasKnown() ? 'Mês parcial' : 'Sem fonte';
 return complete+' de '+periods.length+' meses com cobertura completa';
}
function host(){
 if(parent===window||!parent.CentralGastos)throw Error('Abra Gastos no menu da Central e entre na sua conta.');
 return parent.CentralGastos;
}
function aplicar(snapshot){
 db=snapshot.db;version=snapshot.version;
 setContas(db.accounts,db);
}
let leitura=null;
let atualizarDepois=false;
async function save(fn,{manterDetalhe=false}={}){
 if(busy)return false;
 busy=true;
 const draft=structuredClone(db);
 try{
   fn(draft);
   statusConta('Salvando na conta…');
   const salvo=await host().salvar(version,draft);
   aplicar(salvo);
   if(!manterDetalhe)close();
   render();statusConta('Salvo na conta');return true;
 } catch(err){
   const text=err.message||'Não foi possível salvar.';
   atualizarDepois=true;note(text);statusConta(text);
   return false;
 } finally{busy=false}
}
function shortMonth(key) {
  return nomeMes(key, true) + '/' + key.slice(0, 4);
}

function periodControls() {
  const choices = [['mes','Mês'], ['ano','Ano inteiro'], ['12','12 meses'], ['todo','Todo o histórico']];
  const switches = choices.map(([id, label]) =>
    '<button type="button" data-a="setRange" data-id="'+id+'" aria-pressed="'+(id === range)+'">'+label+'</button>'
  ).join('');
  const months = period();
  const first = months[0], last = months.at(-1);
  const year = m.slice(0,4);
  const current = range === 'ano' ? 'Ano de '+year : range === '12' ? 'Até '+shortMonth(m) : nomeMes(m);
  const dates = first ? dataBR(first+'-01')+' a '+dataBR(ultimo(last)) : 'Sem histórico neste filtro';
  function adjacent(step) {
    const direction = step < 0 ? 'prev' : 'next';
    const target = shift(m, step * (range === 'ano' ? 12 : 1));
    const name = range === 'ano' ? target.slice(0,4) : nomeMes(target, true);
    const caption = '<span class="near-date" aria-hidden="true">'+e(name)+'</span>';
    const label = (range === 'ano' ? 'Ver o ano de '+name : range === '12' ? 'Ver 12 meses até '+nomeMes(target) : 'Ver '+nomeMes(target));
    return '<button type="button" class="'+direction+'" data-a="'+direction+'" aria-label="'+e(label)+'" title="'+e(label)+'">'+(step<0?'‹ '+caption:caption+' ›')+'</button>';
  }
  const dateBar = range === 'todo' ? '' : '<div class="month">'+adjacent(-1)
    +button(e(current)+' ▾','picker','','period')+adjacent(1)+'</div>';
  const today = '<button type="button" class="period-today" data-a="currentMonth"'+(range==='mes'&&m===mes(now)?' disabled':'')+'>Mês atual</button>';
  const sourceName = account ? conta(account).name : '';
  const monthNav = range==='mes' || range==='ano' ? '<div class="month-strip" role="group" aria-label="Escolher um mês de '+year+'">'+meses(m,'ano').map(key=>{
    const selected=range==='mes'&&key===m;
    return '<button type="button" data-a="pick" data-id="'+key+'" aria-label="Ver '+e(nomeMes(key))+'" aria-pressed="'+selected+'" title="'+e(nomeMes(key))+'">'+e(nomeMes(key,true))+'</button>';
  }).join('')+'</div>' : '';
  return '<div class="ctrl"><div class="range-tabs" aria-label="Abrangência do período" role="group">'+switches+'</div>'+dateBar+today
    +'<button class="filter-toggle" data-a="filters" aria-expanded="'+filtersOpen+'" aria-controls="extra-filters">Filtros'
    +(sourceName?' · '+e(sourceName):'')+'</button></div>'
    +'<div class="period-context"><div class="period-dates" role="status"><strong>Período selecionado</strong><span>'+e(dates)+'</span></div>'+monthNav+'</div>'
    +'<div class="filter-fields flex" id="extra-filters" '+(filtersOpen?'':'hidden')+'>'
    +field('Conta ou cartão','<select id="account">'+opt('','Todas as fontes',account)+accountOpts(account)+'</select>')
    +(account?button('Limpar filtro','clearFilters','','textbtn'):'')+'</div>';
}

function render(){
 const tabs = ['Gastos do mês','Dashboards','Recorrentes','Conferências','Categorias'];
 $('#tabs').innerHTML=tabs.map(t=>'<button data-a="tab" data-id="'+t+'" aria-current="'+(t===tab)+'">'+(t===tabs[0]&&range!=='mes'?'Lançamentos':t)+'</button>').join('');
 $('#controls').hidden=tab==='Categorias';
 if(tab==='Categorias'){
   montarCategorias($('#page'),{db,salvar:save});
   return;
 }
 $('#controls').innerHTML=periodControls();
 const back = dashboardReturn && tab === 'Gastos do mês'
   ? '<div class="list-meta">'+button('‹ Voltar ao dashboard','backDashboard','','textbtn')+'</div>' : '';
 const semPeriodo=Number(db.semPeriodo) || 0;
 const historico=range==='todo' && tab!=='Recorrentes' && semPeriodo>0
   ? '<div class="list-meta">'+semPeriodo+(semPeriodo===1?' registro da conta precisa':' registros da conta precisam')+' de revisão para entrar nos totais por período. '+button('Ver cadastros e histórico','legacy','','textbtn')+'</div>' : '';
 $('#page').innerHTML=back+(tab==='Dashboards'?dashboard():tab==='Recorrentes'?recorrentes():tab==='Conferências'?conferencias():gastos())+historico;
}
function situacaoDoConsumo(lancamentos) {
 const consumoNoPeriodo=lancamentos.filter(consumo);
 const futuros=consumoNoPeriodo.filter(r=>mes(r.date)>mes(now));
 const ateMesAtual=consumoNoPeriodo.filter(r=>mes(r.date)<=mes(now));
 const titulo=futuros.length ? (ateMesAtual.length ? 'Consumo lançado e previsto' : 'Consumo previsto') : 'Consumo líquido';
 return {titulo,futuros,ateMesAtual,nota:futuros.length ? money(soma(futuros,r=>r.amount))+' em competências futuras' : ''};
}
const numeroEmReais = new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const percentualDoMes = new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2});
function participacaoDoMes(fracao) {
 if (!Number.isFinite(fracao)) return '—';
 if (fracao && Math.abs(fracao)<0.0001) return fracao>0 ? '<0,01%' : '>−0,01%';
 return percentualDoMes.format(fracao);
}
const rotulosPagamento = {pago:'Pago',aberto:'Em aberto',confirmar:'A confirmar',estorno:'Estorno'};
function situacaoDoItem({tipo,registro}, extratos) {
 if(tipo==='previsto')return 'aberto';
 if(registro.kind==='estorno')return 'estorno';
 const situacao=norm(registro.situacaoPagamento);
 if(situacao==='pago')return 'pago';
 if(['pendente','a vencer','em aberto','atrasado','a pagar'].includes(situacao))return 'aberto';
 return extratos.get(registro.doc)===registro.account && registro.doc ? 'pago' : 'confirmar';
}
function extratosDeGastos() {
 return new Map(db.docs.filter(doc=>conta(doc.account).type==='banco').map(doc=>[doc.id,doc.account]));
}
function valoresDaCategoria(grupo, fracao, extratos) {
 const valor = campo => numeroEmReais.format(grupo[campo] / 100);
 const percentual = e(participacaoDoMes(fracao));
 const situacoes = new Map();
 for(const item of grupo.itens){
   if(item.tipo!=='lancado'||!item.valor)continue;
   const situacao=situacaoDoItem(item,extratos);
   situacoes.set(situacao,(situacoes.get(situacao)||0)+item.valor);
 }
 const unica=situacoes.size===1 ? [...situacoes.keys()][0] : '';
 const detalhe=Object.keys(rotulosPagamento).filter(situacao=>situacoes.has(situacao))
   .map(situacao=>'<small class="month-payment payment-'+situacao+'">'+rotulosPagamento[situacao]
     +(unica?'':' '+numeroEmReais.format(situacoes.get(situacao)/100))+'</small>').join('');
 return '<td class="lancado"><span class="payment-'+unica+'">'+valor('lancado')+'</span>'+detalhe+'</td>'
  +'<td class="previsto'+(grupo.previsto?' payment-aberto':'')+'">'+valor('previsto')+'</td>'
  +'<td class="total"><span>'+valor('total')+'</span><small class="mobile-share">'+percentual+'</small></td>'
  +'<td class="month-share">'+percentual+'</td>';
}
function categoriasDoMes(resumo) {
 const {conciliados,semMesAnual}=resumo;
 if (!resumo.grupos.length) return '';
 const grupos=resumo.grupos.filter(g=>!tipoDeConferencia(g.nome));
 const emConferencia=resumo.grupos.filter(g=>tipoDeConferencia(g.nome));
 const extratos=extratosDeGastos();
 const limite = 5;
 const linha = grupo => '<tr data-a="monthCategoryDetail" data-id="'+e(grupo.nome)+'"><th scope="row">'
  +'<button type="button" class="category-open" aria-haspopup="dialog" aria-label="Ver composição de '+e(grupo.nome)+'">'+e(grupo.nome)+'</button></th>'
  +valoresDaCategoria(grupo,grupo.participacao,extratos)+'</tr>';
 const extras = grupos.slice(limite);
 const botao = extras.length ? '<button type="button" class="textbtn" data-a="monthCategories" aria-controls="mais-categorias" aria-expanded="false" data-count="'+grupos.length+'">Ver todas as '+grupos.length+' categorias</button>' : '';
 const notas = [];
 if(emConferencia.length){
   const valor=soma(emConferencia,g=>g.total);
   const parcela=resumo.total ? ' ('+e(participacaoDoMes(valor/resumo.total))+' do mês)' : '';
   notas.push('O total inclui '+money(valor)+parcela+' em '+button('Conferências','tab','Conferências','textbtn')+'.');
 }
 if (!resumo.total) notas.push('Percentuais indisponíveis porque o total do mês é zero.');
 if (conciliados) notas.push(conciliados===1 ? '1 recorrente já incluído nos lançamentos.' : conciliados+' recorrentes já incluídos nos lançamentos.');
 if (semMesAnual) notas.push(semMesAnual===1 ? '1 recorrente anual rateado por mês.' : semMesAnual+' recorrentes anuais rateados por mês.');
 return '<section class="panel monthly-category" aria-labelledby="titulo-categorias-mes"><div class="section"><h2 id="titulo-categorias-mes">Gastos por categoria</h2><small>Valores em R$</small></div>'
  +'<table aria-label="Gastos mensais por categoria em reais"><colgroup><col class="category-name"><col><col><col><col class="month-share"></colgroup>'
  +'<thead><tr><th scope="col">Categoria</th><th scope="col" class="lancado">Lançado</th><th scope="col" class="previsto payment-aberto">Em aberto<small class="month-payment">Recorrentes previstos</small></th>'
  +'<th scope="col">Total<small class="mobile-share">% do mês</small></th><th scope="col" class="month-share">% do mês</th></tr></thead>'
  +'<tbody>'+grupos.slice(0,limite).map(linha).join('')+'</tbody>'
  +(extras.length?'<tbody id="mais-categorias" hidden>'+extras.map(linha).join('')+'</tbody>':'')
  +'<tfoot><tr><th scope="row">Total do mês</th>'+valoresDaCategoria({...resumo,itens:resumo.grupos.flatMap(g=>g.itens)},resumo.total ? 1 : null,extratos)+'</tr></tfoot></table>'
  +botao+(notas.length?'<p class="category-notes">'+notas.join(' ')+'</p>':'')+'</section>';
}

const fonteDaCategoria = item => String(item.registro.account || 'sem-fonte');
function podeEditarCategoria(item) {
 return item.tipo==='previsto' || !item.registro.locked || item.registro.classificacaoEditavel;
}
function itemDaCategoria(item,editor) {
 const {registro:r,valor,competencia,sub} = item;
 const detalhes = [];
 const fonte = conta(r.account);
 if (item.tipo === 'previsto') {
   detalhes.push(nomeMes(competencia),item.rateioAnual ? 'Rateio anual' : r.cycle);
   if (fonte.type !== 'desconhecido') detalhes.push(fonte.name);
 } else {
   if (r.kind==='estorno') detalhes.push('Estorno');
   const original = dataISO(r.purchaseDate) ? dataBR(r.purchaseDate) : r.purchaseDayMonth;
   if (original) detalhes.push((r.kind==='estorno'?'Data original ':'Compra em ')+original);
   if (original || r.statementMonth || String(r.account||'').startsWith('fatura:conferida:')) {
     const {faturaOriginal}=datasDoRegistro(r);
     detalhes.push('Fatura de '+nomeMes(faturaOriginal||competencia));
     if(faturaOriginal)detalhes.push('Referência em '+nomeMes(competencia));
   }
   else detalhes.push(r.monthOnly ? nomeMes(competencia) : dataBR(r.date));
   detalhes.push(fonte.name);
   if (r.installment) detalhes.push('Parcela '+r.installment);
   if (valor !== r.amount) detalhes.push('Parte de '+money(r.amount));
 }
 if (sub) detalhes.push(sub);
 const nome='<strong>'+e(r.desc)+'</strong>';
 const clicavel=podeEditarCategoria(item)?'<button type="button" class="category-edit-open" data-a="categoryDetailEdit" data-id="'+item.indice+'" aria-label="Mudar categoria de '+e(r.desc)+'" title="Mudar categoria">'+nome+'</button>':nome;
 const situacao = item.situacao;
 return '<li><div>'+clicavel+' '+(item.tipo==='lancado'?iconeDoCartao(r):'')+'<small>'+detalhes.filter(Boolean).map(e).join(' · ')+'</small></div>'
  +'<span class="item-amount payment-'+situacao+'">'+money(valor)+'<span class="month-payment">'+rotulosPagamento[situacao]+'</span></span>'+(item.indice===editor?formularioCategoria(item):'')+'</li>';
}

function lancamentosDaCategoria(itens,editor) {
 const porFonte = new Map();
 for (const item of itens) {
   const id = fonteDaCategoria(item);
   if (!porFonte.has(id)) porFonte.set(id,[]);
   porFonte.get(id).push(item);
 }
 return [...porFonte].map(([id,lista])=>{
   const cabecalho = porFonte.size>1 ? '<div class="category-source"><span>'+e(conta(id).name)+'</span><b>'+money(soma(lista,i=>i.valor))+'</b></div>' : '';
   lista.sort((a,b)=>b.registro.date.localeCompare(a.registro.date)||a.registro.desc.localeCompare(b.registro.desc,'pt-BR'));
   return cabecalho+'<ul class="category-detail-items">'+lista.map(item=>itemDaCategoria(item,editor)).join('')+'</ul>';
 }).join('');
}

function formularioCategoria(item) {
 return '<form id="category-edit-form" class="category-edit-form"><p>'+e(item.tipo==='previsto'?'Categoria do recorrente':'Categoria do lançamento')+'</p>'
  +'<div class="grid2">'+field('Categoria','<select name="cat">'+cats(detalheCategoriaAtivo.nome)+'</select>')
  +field('Subcategoria','<input name="sub" maxlength="120" list="category-edit-subs" value="'+e(item.sub)+'"><datalist id="category-edit-subs"></datalist>')+'</div>'
  +'<div class="actions">'+button('Cancelar','categoryDetailCancel')+'<button type="submit" class="primary">Salvar categoria</button></div></form>';
}

function itensDoDetalhe(grupo) {
 const usadas=new Map();
 const extratos=extratosDeGastos();
 return (grupo?.itens||[]).map((item,indice)=>{
   const r=item.registro;
   let parte=-1;
   if(item.tipo==='lancado' && r.parts?.length){
     if(!usadas.has(r.id))usadas.set(r.id,new Set());
     const anteriores=usadas.get(r.id);
     parte=r.parts.findIndex((p,i)=>!anteriores.has(i)&&p.cat===grupo.nome&&p.amount===item.valor&&(p.sub||'')===item.sub);
     if(parte>=0)anteriores.add(parte);
   }
   return {...item,indice,parte,situacao:situacaoDoItem(item,extratos)};
 });
}

function abrirCategoriaDoMes(nome,{fonte='',editor=-1,aviso='',destino=''}={}) {
 const resumo = resumoComRecorrentes(db,[m],'',account);
 const grupo = resumo.grupos.find(g=>g.nome===nome);
 if(!grupo&&!aviso)return;
 const itens=itensDoDetalhe(grupo);
 if(fonte&&!itens.some(item=>fonteDaCategoria(item)===fonte))fonte='';
 detalheCategoriaAtivo={nome,fonte,itens};
 const visiveis=itens.filter(item=>!fonte||fonteDaCategoria(item)===fonte);
 const listas = [['lancado','Lançamentos'],['previsto','Recorrentes previstos']].map(([tipo,titulo])=>{
   const doTipo=visiveis.filter(item=>item.tipo===tipo);
   if (!doTipo.length) return '';
   const lista = tipo==='lancado' ? lancamentosDaCategoria(doTipo,editor)
    : '<ul class="category-detail-items">'+doTipo.map(item=>itemDaCategoria(item,editor)).join('')+'</ul>';
   return '<section class="category-detail-section"><div class="category-detail-heading"><h3>'+titulo+'</h3><b>'+money(soma(doTipo,item=>item.valor))+'</b></div>'+lista+'</section>';
 }).join('');
 const participacao = !resumo.total ? 'Total do mês zerado' : participacaoDoMes((grupo?.total||0)/resumo.total)+' do total do mês';
 const contexto = [nomeMes(m),account ? conta(account).name : '',participacao].filter(Boolean).map(e).join(' · ');
 const fonteHistorico=fonte||account;
 const serie=Array.from({length:6},(_,i)=>{
   const mm=shift(m,i-5);
   const conhecido=categorias(db,[mm],'',fonteHistorico).groups.find(g=>g.name===nome);
   return {mes:mm,valor:conhecido?.total??(coverage(db,mm,'',fonteHistorico).ok?0:null)};
 });
 const lateral=painelDetalheCategoria({itens,serie,fonteAtiva:fonte,nomeDaFonte:id=>conta(id).name,money,nomeMes});
 const sucesso=aviso?'<p class="category-detail-status" role="status">'+e(aviso)+(destino?' '+button('Ver '+e(destino),'monthCategoryDetail',destino,'textbtn'):'')+'</p>':'';
 modal(nome,'<div class="category-detail-summary"><strong>'+money(grupo?.total||0)+'</strong><small>'+contexto+'</small></div>'+sucesso+
   '<div class="category-detail-layout"><div class="category-detail-list">'+(listas||'<p class="category-detail-empty">Nenhum lançamento ou recorrente nesta categoria no mês.</p>')+'</div>'+lateral+'</div>',true);
 const form=$('#category-edit-form');
 if(!form)return;
 const atualizarSubcategorias=()=>{
   const cat=form.querySelector('[name="cat"]').value;
   form.querySelector('#category-edit-subs').innerHTML=options(db.cats[cat]||[],'');
 };
 atualizarSubcategorias();
 form.querySelector('[name="cat"]').addEventListener('change',()=>{
   form.querySelector('[name="sub"]').value='';
   atualizarSubcategorias();
 });
 form.querySelector('[name="cat"]').focus();
 form.addEventListener('submit',ev=>{
   ev.preventDefault();
   const campos=new FormData(form);
   return salvarCategoriaDoDetalhe(itens[editor],campos.get('cat'),String(campos.get('sub')||'').trim());
 });
}

async function salvarCategoriaDoDetalhe(item,cat,sub){
 const estado=detalheCategoriaAtivo;
 if(!item||!estado||!podeEditarCategoria(item)||(cat!==PEND&&!Object.hasOwn(db.cats,cat)))return;
 const salvo=await save(d=>{
   const lista=item.tipo==='previsto'?d.plans:d.rows;
   const r=lista.find(registro=>registro.id===item.registro.id);
   if(!r)throw Error('Esse lançamento mudou. Abra novamente a categoria.');
   if(item.tipo==='lancado'&&r.parts?.length){
     const parte=r.parts[item.parte];
     if(!parte)throw Error('Confira a divisão antes de mudar a categoria.');
     Object.assign(parte,{cat,sub});
     if(!r.parts.some(p=>p.cat===r.cat))Object.assign(r,{cat,sub});
   }else Object.assign(r,{cat,sub});
 },{manterDetalhe:true});
 if(!salvo||!$('#modal').open)return;
 const mapeado=cat!==estado.nome;
 const aviso=mapeado?'Categoria alterada para '+cat+'.':'Categoria atualizada.';
 abrirCategoriaDoMes(estado.nome,{fonte:estado.fonte,aviso,destino:mapeado?cat:''});
}
function tipoDeConferencia(categoria) {
 const nome=norm(categoria);
 if(nome==='obra a conferir')return 'obra';
 if(!nome || nome==='a classificar' || nome==='a conferir')return 'categoria';
 return '';
}
function partesVisiveis(r){
 const partes=parcelas(r);
 if(tab!=='Conferências')return partes.filter(p=>!tipoDeConferencia(p.cat));
 return partes.filter(p=>{
   const tipo=tipoDeConferencia(p.cat);
   if(scope==='obra')return tipo==='obra';
   if(scope==='pendentes')return tipo==='categoria';
   return Boolean(tipo);
 });
}
function resumoDasConferencias(rs) {
 const pendentes=rs.filter(r=>consumo(r)&&parcelas(r).some(p=>tipoDeConferencia(p.cat)));
 const valor=soma(pendentes,r=>soma(parcelas(r).filter(p=>tipoDeConferencia(p.cat)),p=>p.amount));
 const natureza=rs.filter(r=>r.kind==='revisar');
 const bancarios=natureza.filter(r=>conta(r.account).type==='banco');
 return {pendentes,valor,natureza,
   saidas:soma(bancarios.filter(r=>r.amount>0),r=>r.amount),
   entradas:soma(bancarios.filter(r=>r.amount<0),r=>-r.amount)};
}
function atalhoDeConferencias(resumo,total){
 const percentual=total ? participacaoDoMes(resumo.valor/total)+' do consumo lançado' : 'Total lançado zerado';
 const qtd=resumo.pendentes.length+resumo.natureza.length;
 return '<div class="card conferencias-atalho"><h3>'+button('Abrir conferências','tab','Conferências','textbtn')+'</h3>'
   +'<strong>'+qtd+'</strong><small>'+money(resumo.valor)+' em consumo · '+e(percentual)+'</small></div>';
}
function listaDoPeriodo(titulo,scopes,contagem){
 return '<section class="panel"><div class="section"><div><h2>'+titulo+'</h2><small>'+contagem+'</small></div><div class="actions">'+button('Categorias','tab','Categorias')+button('Cobertura','coverage')+'</div></div><div class="list-tools"><label class="searchbox"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/></svg><input type="search" aria-label="Buscar lançamento" id="q" placeholder="Buscar nome, categoria ou valor" value="'+e(query)+'"><kbd aria-hidden="true">/</kbd></label><div class="flex scope-tabs">'+scopes.map(([v,t])=>'<button type="button" data-a="scope" data-id="'+v+'" aria-pressed="'+(scope===v)+'" class="'+(scope===v?'active':'')+'">'+t+'</button>').join('')+'</div></div><div id="table">'+listArea()+'</div></section>';
}
function gastos(){
 const rs=rows(),ds=data();
 const situacao=situacaoDoConsumo(rs);
 const resumo=range==='mes' ? resumoComRecorrentes(db,[m],'',account) : null;
 const conhecido=hasKnown();
 const primeiroCard=resumo
   ? card('Total do mês',money(conhecido || resumo.temPrevisao ? resumo.total : null),
       (conhecido ? coverageLabel() : 'Sem lançamentos')+(resumo.temPrevisao ? ' · inclui recorrentes' : ''),true)
   : card(situacao.titulo,money(conhecido?ds.total:null),coverageLabel()+' · '+(situacao.nota||'compras menos estornos'),true);

 const scopes=[['todos','Todos'],['assinaturas','Assinaturas'],['banco','Extrato bancário']];
 if(scope==='consumo')scopes.splice(1,0,['consumo','Compras e estornos']);
 const apresentaveis=rs.filter(r=>consumo(r) ? partesVisiveis(r).length : r.kind!=='revisar');
 const count=scope==='consumo'?apresentaveis.filter(consumo).length:apresentaveis.length;
 const countLabel=scope==='consumo'?' de consumo no período':' no período';
 const bank=rs.filter(r=>conta(r.account).type==='banco');
 const bankPresent=bank.length||docRows().some(d=>conta(d.account).type==='banco');
 const out=soma(bank.filter(r=>r.amount>0),r=>r.amount);

 return '<div class="cards">'+primeiroCard+card('Saídas bancárias',money(bankPresent?out:null),'Débitos em extratos, incluindo faturas')
   +atalhoDeConferencias(resumoDasConferencias(rs),ds.total)+'</div>'+(resumo?categoriasDoMes(resumo):'')
   +listaDoPeriodo('Lançamentos',scopes,count+(count===1?' lançamento':' lançamentos')+countLabel);
}
function conferencias(){
 const rs=rows(),revisao=resumoDasConferencias(rs), total=soma(rs.filter(consumo),r=>r.amount);
 const percentual=total ? ' · '+participacaoDoMes(revisao.valor/total)+' do consumo lançado' : '';
 const cards='<div class="cards">'+card('Consumo em revisão',money(revisao.valor),revisao.pendentes.length+' lançamentos'+percentual,true)
   +card('Saídas bancárias a conferir',money(revisao.saidas),'Débitos de natureza pendente')
   +card('Entradas bancárias a conferir',money(revisao.entradas),'Créditos de natureza pendente')+'</div>';
 let previstos='';
 if(range==='mes' && scope!=='natureza'){
   const grupos=resumoComRecorrentes(db,[m],'',account).grupos.filter(g=>{
     const tipo=tipoDeConferencia(g.nome);
     return tipo && (scope==='todos' || tipo===(scope==='obra'?'obra':'categoria'));
   });
   const itens=grupos.flatMap(g=>g.itens.filter(i=>i.tipo==='previsto'));
   if(itens.length)previstos='<details class="panel"><summary>Recorrentes previstos em revisão · '+money(soma(itens,i=>i.valor))+'</summary><ul class="category-detail-items">'+itens.map(itemDaCategoria).join('')+'</ul>'+button('Ver recorrentes','tab','Recorrentes','textbtn')+'</details>';
 }
 const n=revisao.pendentes.length+revisao.natureza.length;
 const scopes=[['todos','Todos'],['pendentes','Categoria'],['obra','Obra'],['natureza','Natureza']];
 return cards+listaDoPeriodo('Conferências',scopes,n+(n===1?' lançamento':' lançamentos')+' no período')+previstos;
}
function listRows() {
 const padraoDia=/\b(?:\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})\b/g;
 const diasExatos=(query.match(padraoDia)||[]).map(dataISO);
 const tokens = norm(query.replace(padraoDia,' ')).split(' ').filter(Boolean);
 return rows().filter(r => {
   const parts = consumo(r) ? partesVisiveis(r) : [];
   if(consumo(r) ? !parts.length : (tab==='Conferências') !== (r.kind==='revisar'))return false;
   if (scope === 'consumo' && !consumo(r)) return false;
   if (group && (!consumo(r) || !parts.some(p => p.cat === group))) return false;
   if ((scope==='pendentes'||scope==='obra') && !consumo(r))return false;
   if (scope === 'natureza' && r.kind !== 'revisar') return false;
   if (scope === 'assinaturas' && !(consumo(r) && assinatura(r))) return false;
   if (scope === 'banco' && conta(r.account)?.type !== 'banco') return false;
   if (!tokens.length && !diasExatos.length) return true;
   const {referencia,dia,compra,faturaOriginal}=datasDoRegistro(r);
   if (!diasExatos.every(d=>d && (d===dia || d===compra))) return false;
   const fields = [r.desc, dono(r.owner), conta(r.account)?.name, referencia, dataBR(referencia), nomeMes(referencia), dia, dataBR(dia), compra, dataBR(compra), faturaOriginal, faturaOriginal?nomeMes(faturaOriginal):'', r.cycle,
     naturezas[r.kind], assinatura(r)?'assinatura':'', money(r.amount), money(amountInGroup(r)), ...parts.flatMap(p => [p.cat,p.sub])];
   if (parts.some(p => p.cat === 'Inteligência artificial')) fields.push('IA', 'I.A.');
   const searchable = norm(fields.join(' '));
   return tokens.every(t => searchable.includes(t));
 });
}
function amountInGroup(r){
 if(!consumo(r))return r.amount;
 const partes=partesVisiveis(r);
 return soma(group ? partes.filter(p=>p.cat===group) : partes,p=>p.amount);
}
function breakdown(rs){
 if(!group)return '';
 const subcategories=new Map();
 for(const r of rs)for(const p of parcelas(r).filter(p=>p.cat===group)){
   const name=p.sub||'Sem subcategoria';subcategories.set(name,(subcategories.get(name)||0)+p.amount);
 }
 return '<div class="notice"><div class="section"><strong>'+e(group)+' · '+money(soma(rs,amountInGroup))+'</strong>'+button('Limpar filtro ×','clearGroup','','textbtn')+'</div><div class="flex">'+[...subcategories].sort((a,b)=>b[1]-a[1]).map(([name,amount])=>'<span class="chip">'+e(name)+' · '+money(amount)+'</span>').join('')+'</div></div>';
}
function listArea(){const rs=listRows();
 const pages=Math.max(1,Math.ceil(rs.length/pageSize));
 listPage=Math.min(listPage,pages-1);
 const visible=rs.slice(listPage*pageSize,(listPage+1)*pageSize);
 const resultLabel=rs.length===1?'1 lançamento':rs.length+' lançamentos';
 const searchInfo=query?'<div class="list-meta" id="result-count">'+resultLabel+' para “'+e(query)+'” '+button('Limpar busca','clearSearch','','textbtn')+(range!=='todo'?button('Buscar em todo o histórico','setRange','todo','textbtn'):'')+'</div>':'';
 const pager=pages>1?'<div class="list-meta pager"><span>'+String(listPage*pageSize+1)+'–'+Math.min((listPage+1)*pageSize,rs.length)+' de '+rs.length+'</span><button data-a="pagePrev" '+(listPage===0?'disabled':'')+'>Anterior</button><button data-a="pageNext" '+(listPage===pages-1?'disabled':'')+'>Próxima</button></div>':'';
 return searchInfo+breakdown(rs)+
 (checked.size?'<div class="notice">'+checked.size+' selecionados · '+button('Classificar em lote','batch','','textbtn')+'</div>':'')+
 (rs.length?'<table class="list"><thead><tr><th></th><th scope="col" class="desktop">Data / referência</th><th scope="col">Lançamento</th><th scope="col" class="desktop">Categoria / natureza</th><th scope="col" class="num">Valor</th><th scope="col" class="row-actions-heading">Ações</th></tr></thead><tbody>'+visible.map(r=>{
   const quando=quandoDoRegistro(r);
   const categoria=consumo(r)?[...new Set(partesVisiveis(r).map(p=>p.cat||PEND))].join(' · '):naturezas[r.kind];
   const parcial=r.parts?.length && amountInGroup(r)!==r.amount ? '<small class="sub">de '+money(r.amount)+'</small>' : '';
   return '<tr><td><label class="pick"><input type="checkbox" '+(r.locked?'disabled ':'')+'aria-label="Selecionar '+e(r.desc)+'" data-check="'+e(r.id)+'" '+(checked.has(r.id)?'checked':'')+'></label></td>'+
     '<td class="desktop data-linha">'+quando+'</td><td><span class="data-no-celular">'+quando+'</span>'+button(e(r.desc),'edit',r.id,'textbtn')+' '+iconeDoCartao(r)+
     '<span class="sub">'+e(conta(r.account).name)+' · '+e(dono(r.owner))+'</span><span class="mobilecat">'+e(categoria)+'</span></td>'+
     '<td class="desktop">'+e(categoria)+'<span class="sub">'+e(consumo(r)?[r.sub,r.cycle==='Avulsa'?'':r.cycle].filter(Boolean).join(' · '):'')+
     '</span></td><td class="num">'+money(amountInGroup(r))+parcial+'</td><td class="row-actions-cell"><button type="button" class="row-actions" data-a="rowActions" data-id="'+e(r.id)+'" aria-label="Ações de '+e(r.desc)+'" aria-haspopup="dialog"><span class="row-actions-label">Ações</span><span aria-hidden="true">⋯</span></button></td></tr>';
 }).join('')+'</tbody></table>'+pager:query?'<p class="empty">Tente outra palavra, categoria ou data.</p>':tab==='Conferências'?'<p class="empty">Nenhuma pendência neste recorte.</p>':'<p class="empty">Nenhum lançamento neste recorte. '+button('Importar arquivo','import','','textbtn')+'</p>');
}
function previousCompare(){
 if(range!=='mes')return '';
 const before=shift(m,-1),lastDay=m===mes(now)?now.slice(-2):ultimo(m).slice(-2);
 const priorEnd=before+'-'+(m===mes(now)?String(Math.min(Number(lastDay),Number(ultimo(before).slice(-2)))).padStart(2,'0'):ultimo(before).slice(-2));
 const currentEnd=m+'-'+lastDay;
 const comparable=(k,end)=>{const c=coverage(db,k,'',account);return c.statuses.length&&c.statuses.every(x=>x.last&&x.last>=end)};
 if(!comparable(m,currentEnd)||!comparable(before,priorEnd))return '<p class="muted">Comparação com o mês anterior pendente de cobertura das fontes.</p>';
 const currentRows=filterRows(db,[m],'',account).filter(consumo);
 const priorRows=filterRows(db,[before],'',account).filter(consumo);
 if ((currentEnd<ultimo(m)&&currentRows.some(r=>r.monthOnly)) || (priorEnd<ultimo(before)&&priorRows.some(r=>r.monthOnly))) {
   return '<p class="muted">Comparação até o dia '+currentEnd.slice(-2)+' indisponível. Há lançamentos com apenas o mês de referência.</p>';
 }
 const sumUntil=(records,end)=>soma(records.filter(r=>r.date<=end),r=>r.amount);
 const previous=sumUntil(priorRows,priorEnd),current=sumUntil(currentRows,currentEnd);
 return '<p class="muted">Comparação até '+currentEnd.slice(-2)+'/'+m.slice(5)+' · '+money(current)+' neste mês e '+money(previous)+' no anterior'+(previous>0?' ('+pct((current-previous)/previous)+' de variação)':'')+'.</p>';
}
function dashboardBase() {
  const months = period();
  const movements = rows();
  const year = m.slice(0, 4);
  const fullHistory = range === 'todo';
  const averageMonths = fullHistory || range === '12' ? months : meses(m, 'ano');
  const closed = averageMonths.filter(k => coverage(db, k, '', account).ok);
  const averageRows = filterRows(db, closed, '', account).filter(consumo);
  const averageTitle = fullHistory ? 'Média mensal do histórico' :
    range === '12' ? 'Média dos últimos 12 meses' : 'Média mensal de ' + year;
  const docs = docRows();
  const known = Boolean(movements.length || docs.length);
  const bank = r => conta(r.account)?.type === 'banco';
  const bankKnown = movements.some(bank) || docs.some(bank);
  const observed = movements.filter(consumo);
  const observedSource = a => movements.some(r => r.account === a.id) || docs.some(d => d.account === a.id);
  const records = new Map();

  function metric(id, name, list, options = {}) {
    const value = options.value || (r => r.amount);
    const usedRows = options.known === false ? [] : list;
    const total = options.known === false ? null : soma(usedRows, value);
    const amount = options.divisor ? Math.round(total / options.divisor) : total;
    records.set(id, {name, list: usedRows, value, amount, total, divisor: options.divisor, hint: options.hint});
  }
  const situacao=situacaoDoConsumo(observed);
  metric('consumo', situacao.titulo, observed, {known, hint:situacao.nota});
  if(situacao.futuros.length){
    metric('futuros','Previsto em competências futuras',situacao.futuros,{known});
    metric('ateAtual','Lançado até o mês atual',situacao.ateMesAtual,{known});
  }
  metric('media', averageTitle, averageRows, {known: closed.length > 0, divisor: closed.length, hint: 'Média dos meses completos, incluindo os meses sem gastos.'});
  metric('assinaturas', 'Assinaturas no período', observed.filter(assinatura), {known});
  metric('media-assinaturas', 'Média mensal das assinaturas', averageRows.filter(assinatura), {known: closed.length > 0, divisor: closed.length, hint: averageTitle + ' considerando apenas as assinaturas.'});
  metric('compras', 'Compras e despesas', movements.filter(r => r.kind === 'compra'), {known});
  metric('estornos', 'Estornos de compras', movements.filter(r => r.kind === 'estorno'), {known, hint: 'Estornos reduzem o consumo do período.'});
  metric('saidas', 'Saídas bancárias', movements.filter(r => bank(r) && r.amount > 0), {known: bankKnown, hint: 'Inclui todos os débitos identificados nos extratos filtrados.'});
  metric('entradas', 'Entradas bancárias', movements.filter(r => bank(r) && r.amount < 0), {known: bankKnown, value: r => -r.amount, hint: 'Créditos nos extratos filtrados.'});
  metric('faturas', 'Pagamentos de fatura', movements.filter(r => bank(r) && r.kind === 'fatura' && r.amount > 0), {known: bankKnown, hint: 'Débitos bancários usados para liquidar a fatura. O consumo já aparece nas compras do cartão.'});
  metric('transferencias', 'Transferências próprias de saída', movements.filter(r => bank(r) && r.kind === 'transferencia' && r.amount > 0), {known: bankKnown});
  metric('reembolsos', 'Reembolsos recebidos no banco', movements.filter(r => bank(r) && r.kind === 'reembolso' && r.amount < 0), {known: bankKnown, value: r => -r.amount});
  const accounts = contas.filter(a => !account || a.id === account);
  for (const a of accounts) {
    metric('conta-' + a.id, a.name, observed.filter(r => r.account === a.id), {known: observedSource(a), hint: 'Consumo líquido pago por esta fonte.'});
  }
  return {months, movements, averageTitle, closed, averageRows, accounts, records, known};
}

function dashboardDetailButton(id, label, css = 'textbtn') {
  return button(e(label), 'dashDetail', id, css);
}

function showDashboardDetail(id) {
  const item = dashboardBase().records.get(id);
  if (!item) return;
  const missingAverage = item.divisor === 0;
  const unavailable = missingAverage ? 'Nenhum mês com cobertura completa para calcular a média.' : 'Sem fonte disponível para este recorte.';
  const table = item.list.length ? '<div class="scroll"><table class="list"><thead><tr><th>Data / fonte</th><th>Lançamento</th><th class="num">Valor</th></tr></thead><tbody>' +
    item.list.slice().sort((a,b) => b.date.localeCompare(a.date)).map(r => '<tr><td>' + quandoDoRegistro(r) +
      '<span class="sub">' + e(conta(r.account)?.name || '') + '</span></td><td>' + button(e(r.desc), 'edit', r.id, 'textbtn') +
      '<span class="sub">' + e(dono(r.owner)) + '</span></td><td class="num">' + money(item.value(r)) + '</td></tr>').join('') +
    '</tbody></table></div>' : '<p class="empty">' + (item.amount === null ? unavailable : 'Nenhum lançamento compõe este indicador no período.') + '</p>';
  const explanation = item.divisor ? money(item.total) + ' ÷ ' + item.divisor + (item.divisor === 1 ? ' mês completo' : ' meses completos') : item.list.length + ' lançamentos';
  modal(item.name, '<div class="section"><strong>' + (item.amount === null ? 'Indisponível' : money(item.amount)) + '</strong>' +
    (item.amount === null ? '' : '<small>' + explanation + '</small>') + '</div>' +
    (item.hint ? '<p class="muted">' + e(item.hint) + '</p>' : '') + table);
}

function dashboardSeries(months) {
  const visibleMonths = range === 'mes' ? meses(m, 'ano') : months;
  const totals = new Map();
  for (const r of filterRows(db, visibleMonths, '', account)) {
    const key = mes(r.date);
    totals.set(key, (totals.get(key) || 0) + (consumo(r) ? r.amount : 0));
  }
  const points = visibleMonths.map(key => {
    const cov = coverage(db, key, '', account);
    const known = totals.has(key) || cov.statuses.some(s => s.docs.length);
    return {key, amount: known ? (totals.get(key) || 0) : null, complete: cov.ok};
  });
  const max = points.reduce((largest, p) => Math.max(largest, Math.abs(p.amount || 0)), 1);
  const signed = points.some(p => p.amount < 0);
  const years = new Map();
  for (const p of points) {
    const year = p.key.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(p);
  }
  function monthButton(p) {
    const state = p.amount === null ? 'missing' : p.complete ? 'complete' : 'partial';
    const status = {complete:'Completo', partial:'Parcial', missing:'Sem fonte'}[state];
    const selected = range === 'mes' && p.key === m;
    const value = p.amount === null ? 'Sem valor' : money(p.amount);
    const month = nomeMes(p.key, true);
    const label = nomeMes(p.key) + ' · ' + value + ' · ' + status +
      (selected ? ' · Mês selecionado' : '') + ' · Abrir lançamentos';
    const fill = p.amount ? '<i style="width:' + (Math.abs(p.amount) / max * (signed ? 50 : 100)) + '%"></i>' : '';
    return '<button type="button" class="dash-month-row ' + state + (p.amount < 0 ? ' credit' : '') +
      '" data-a="drillMonth" data-id="' + p.key + '" aria-label="' + e(label) + '"' +
      (selected ? ' aria-current="true"' : '') + '><span class="dash-month-name">' + month +
      (selected ? '<small>Selecionado</small>' : '') + '</span><strong class="dash-month-value">' + value +
      '</strong><span class="dash-month-status">' + status +
      '</span><span aria-hidden="true" class="dash-month-meter">' + fill + '</span></button>';
  }
  function monthGrid(items) {
    return '<div class="dash-month-grid' + (signed ? ' signed' : '') + '">' + items.map(monthButton).join('') + '</div>';
  }
  let content = '';
  if (years.size === 1) content = monthGrid(points);
  else if (years.size > 1) {
    const latest = visibleMonths.at(-1).slice(0, 4);
    for (const [year, items] of years) {
      content += '<details class="dash-trend-year"' + (year === latest || range !== 'todo' ? ' open' : '') +
        '><summary>' + year + '</summary>' + monthGrid(items) + '</details>';
    }
  } else content = '<p class="empty">Nenhum mês disponível para este filtro.</p>';
  const span = points.length ? nomeMes(points[0].key) + ' a ' + nomeMes(points.at(-1).key) : 'Sem histórico';
  return '<section class="panel dash-trend"><div class="section"><div><h2>Evolução mensal</h2><small>Consumo líquido · ' +
    span + '</small></div>' + button('Ver cobertura', 'coverage', 'evolucao', 'link') + '</div>' + content +
    (signed ? '<p class="muted">Barras à esquerda indicam meses com mais estornos que compras.</p>' : '') + previousCompare() + '</section>';
}

function dashboard() {
  const b = dashboardBase();
  const ds = data();
  const {records} = b;
  const averageByCat = new Map();
  for (const row of b.averageRows) {
    for (const p of parcelas(row).filter(p=>!tipoDeConferencia(p.cat))) averageByCat.set(p.cat, (averageByCat.get(p.cat) || 0) + p.amount);
  }
  const annualValue = name => b.closed.length ? Math.round((averageByCat.get(name) || 0) / b.closed.length) : null;
  const gruposConfirmados=ds.groups.filter(g=>!tipoDeConferencia(g.name));
  const visibleCategories = new Map(gruposConfirmados.map(g => [g.name, g]));
  for (const name of averageByCat.keys()) {
    if (!visibleCategories.has(name)) visibleCategories.set(name, {name, total: b.known ? 0 : null, share: ds.total > 0 ? 0 : null});
  }
  function metricCard(id, hint, badge = '') {
    const item = records.get(id);
    const missing = item.amount === null;
    return '<div class="card dash-metric dash-metric-' + id + '"><div class="dash-metric-head"><h3>' + e(item.name) + '</h3>' + badge + '</div>' +
      dashboardDetailButton(id, missing ? (id === 'media' ? 'Sem média' : 'Sem dados') : money(item.amount), 'dash-amount' + (missing ? ' dash-unavailable' : '')) +
      '<small>' + hint + '</small></div>';
  }
  function metricRows(ids) {
    return '<div class="dash-lines">' + ids.map(id => {
      const item = records.get(id);
      return '<button type="button" data-a="dashDetail" data-id="' + e(id) + '"><span>' + e(item.name) + '</span><span>' +
        '<b>' + money(item.amount) + '</b></span></button>';
    }).join('') + '</div>';
  }
  function disclosure(title, subtitle, contents) {
    return '<details class="dash-disclosure"><summary><span>' + title + '</span><small>' + subtitle + '</small></summary>' + contents + '</details>';
  }
  const complete = b.known && ds.complete.length === b.months.length;
  const coverageText = !b.known ? 'Sem fonte' : complete ? 'Cobertura completa' : 'Cobertura parcial';
  const coverageBadge = button(coverageText, 'coverage', '', 'dash-coverage ' + (!b.known ? 'missing' : complete ? 'complete' : 'partial'));
  const coverageHint = b.known && b.months.length > 1 ? ds.complete.length + ' de ' + b.months.length + ' meses completos' : '';
  const averageHint = b.closed.length ? 'Calculada com ' + b.closed.length + (b.closed.length === 1 ? ' mês completo.' : ' meses completos.') :
    'Nenhum mês com cobertura completa.';
  const subs = records.get('assinaturas');
  const subAverage = records.get('media-assinaturas').amount;
  const subHint = [subs.amount !== null && !subs.list.length ? 'Nenhuma cobrança identificada.' : '',
    subAverage === null ? '' : dashboardDetailButton('media-assinaturas', 'Média mensal ' + money(subAverage)),
    button('Ver cobranças', 'subscriptionRows', '', 'textbtn')].filter(Boolean).join(' ');
  const top = '<div class="cards dash-cards">' +
    metricCard('consumo', [b.known ? 'Compras menos estornos' : 'Sem movimentos ou documentos no período', coverageHint, records.get('consumo').hint].filter(Boolean).join(' · '), coverageBadge) +
    metricCard('media', averageHint) + metricCard('assinaturas', subHint) + '</div>';
  const positiveGroups = gruposConfirmados.filter(g => g.total > 0);
  const ranked = positiveGroups.slice(0, 4);
  const showShare = ds.total > 0;
  const scale = Math.max(1, ranked[0]?.share || 0);
  const shareDescription = showShare ? 'Participação no consumo líquido do período.' : 'Percentuais exigem consumo líquido positivo.';
  function categoryTone(name) {
    if (norm(name) === 'outros') return ' other';
    return '';
  }
  const rank = '<section class="panel dash-ranking"><div class="section"><div><h2>Onde mais gastei</h2>' +
    (ranked.length ? '<small>' + (positiveGroups.length > ranked.length ? 'As 4 maiores categorias. ' : '') + shareDescription + (scale > 1 ? ' Estornos em outras categorias elevam a participação acima de 100%.' : '') + '</small>' : '') + '</div></div><div class="rank">' +
    ranked.map(g => '<button type="button" class="dash-category' + categoryTone(g.name) + '" data-a="drill" data-id="' + e(g.name) + '"><span class="dash-cat-name">' + e(g.name) + '</span>' +
      '<strong>' + money(g.total) + '</strong>' + (showShare ? '<span class="dash-share"><span class="bar" aria-hidden="true"><i style="width:' + (100 * g.share / scale) + '%"></i></span><span>' +
      pct(g.share) + '</span></span>' : '') + '</button>').join('') +
    (ranked.length ? '' : '<p class="empty">' + (b.known ? 'Sem categoria com consumo positivo no período.' : 'Sem dados para comparar as categorias.') + '</p>') + '</div></section>';
  const showAverage = b.closed.length > 0;
  const categoryRows = [...visibleCategories.values()].map(g => {
    const average = showAverage ? money(annualValue(g.name)) : '';
    return '<tr class="dash-category' + categoryTone(g.name) + '"><th scope="row">' + button(e(g.name), 'drill', g.name, 'textbtn dash-cat-name') +
      '</th><td class="num">' + (g.total === null ? '<small>Sem dados</small>' : money(g.total)) +
      (showAverage ? '<small class="dash-average-mobile">Média ' + average + '</small>' : '') +
      '</td>' + (showAverage ? '<td class="num dash-average-col">' + average + '</td>' : '') +
      (showShare ? '<td class="num">' + pct(g.share) + '</td>' : '') + '</tr>';
  }).join('');
  const revisao=resumoDasConferencias(b.movements);
  const participacao=ds.total ? ' ('+e(participacaoDoMes(revisao.valor/ds.total))+' do consumo líquido)' : '';
  const notaRevisao=revisao.pendentes.length ? '<p class="category-notes">O consumo inclui '+money(revisao.valor)+participacao+' em '+button('Conferências','tab','Conferências','textbtn')+'.</p>' : '';
  const categories = '<section class="panel"><div class="section"><div><h2>Gastos por categoria</h2><small>Selecione uma categoria para ver suas subcategorias e compras.</small></div></div>' +
    (categoryRows ? '<div class="scroll"><table class="list dash-category-table"><thead><tr><th scope="col">Categoria</th><th scope="col" class="num">Total no período</th>' +
    (showAverage ? '<th scope="col" class="num dash-average-col">' + e(b.averageTitle) + '</th>' : '') +
    (showShare ? '<th scope="col" class="num">Participação</th>' : '') + '</tr></thead><tbody>' + categoryRows + '</tbody></table></div>' :
    '<p class="empty">' + (b.known ? 'Nenhuma categoria classificada nesta seleção.' : 'Sem dados para este período.') + '</p>') + notaRevisao + '</section>';
  const more = '<section class="panel dash-details">' +
    disclosure('Movimentação bancária', 'Entradas, saídas e faturas', metricRows(['entradas','saidas','faturas','transferencias','reembolsos'])) +
    disclosure('Composição do consumo', 'Compras e estornos', metricRows(['compras','estornos',...(records.has('futuros')?['ateAtual','futuros']:[]),'consumo'])) +
    disclosure('Contas e cartões', 'Consumo por fonte de pagamento', metricRows(b.accounts.map(a => 'conta-' + a.id))) + '</section>';
  return '<div class="dash-board">' + top + '<div class="grid2">' + dashboardSeries(b.months) + rank + '</div>' + categories + more + '</div>';
}
function recorrentes(){
 const plans=db.plans.filter(p=>!account||p.account===account);
 const hits=rows().filter(r=>consumo(r)&&['Mensal','Anual'].includes(r.cycle));
 return '<div class="cards">'+card('Previsto por mês',money(soma(plans,p=>p.cycle==='Anual'?Math.round(p.amount/12):p.amount)),plans.length+' compromissos cadastrados',true)+card('Cobrado no período',money(hasKnown()?soma(hits,r=>r.amount):null),'Já incluído no consumo')+card('Cobranças identificadas',String(hits.length),'Nos lançamentos filtrados')+'</div><section class="panel"><h2>Assinaturas e compromissos</h2><div class="scroll"><table class="list"><thead><tr><th>Serviço</th><th>Frequência</th><th>Categoria</th><th class="num">Valor previsto</th><th class="num">Cobrado no período</th></tr></thead><tbody>'+plans.map(p=>{const match=hits.filter(r=>norm(r.desc)===norm(p.desc)&&r.owner===p.owner&&r.account===p.account);return '<tr><td>'+e(p.desc)+'<span class="sub">'+e(dono(p.owner))+' · '+e(conta(p.account).name)+'</span></td><td>'+e(p.cycle)+'</td><td>'+e(p.cat)+'</td><td class="num">'+money(p.amount)+'</td><td class="num">'+(match.length?money(soma(match,r=>r.amount)):'Sem cobrança identificada')+'</td></tr>'}).join('')+'</tbody></table></div></section>';
}
function picker(){
 const rolling=range==='12';
 const title=rolling?'Escolher o mês final dos 12 meses':'Escolher mês ou ano';
 const grid=Array.from({length:12},(_,i)=>{
   const key=pickerYear+'-'+String(i+1).padStart(2,'0');
   return button(e(nomeMes(key).split(' de ')[0]),rolling?'pickEnd':'pick',key,key===m&&range!=='ano'?'active':'');
 }).join('');
 const yearNav='<div class="section"><button type="button" data-a="year" data-id="-1" aria-label="Ano anterior">‹</button><strong>'+pickerYear+'</strong><button type="button" data-a="year" data-id="1" aria-label="Próximo ano">›</button></div>';
 const footer=rolling?'':button('Ver o ano inteiro de '+pickerYear,'pickYear',String(pickerYear));
 modal(title,yearNav+'<div class="monthgrid">'+grid+'</div>'+footer);
}
function showCoverage(months=period()){
 const byMonth=months.map(key=>({key,bySource:new Map(coverage(db,key,'',account).statuses.map(s=>[s.account.id,s]))}));
 const present=new Set(byMonth.flatMap(m=>[...m.bySource.keys()]));
 const sources=contas.filter(a=>present.has(a.id));
 const table=byMonth.length&&sources.length
   ? '<div class="scroll"><table class="list"><thead><tr><th>Mês</th>'+sources.map(a=>'<th>'+e(a.name)+'</th>').join('')+'</tr></thead><tbody>'
     +byMonth.map(m=>'<tr><td>'+e(nomeMes(m.key))+'</td>'+sources.map(a=>{
       const s=m.bySource.get(a.id);
       return '<td>'+(!s?'—':s.ok?'Completo':s.docs.length?'Parcial':'Sem documento')+'</td>';
     }).join('')+'</tr>').join('')+'</tbody></table></div>'
   : '<p class="empty">Nenhuma fonte para conferir neste período.</p>';
 modal('Fontes e cobertura','<p class="muted">Um mês fica completo quando os documentos confirmados cobrem todos os dias das fontes selecionadas. Meses completos sem compras entram na média com valor zero.</p>'+table);
}
function removerVinculoRecorrente(linha){
 delete linha.recorrenteId;
 delete linha.recorrenteCompetencia;
 delete linha.recorrenteCompetenciasAdicionais;
}
function acoesDoRegistro(r){
 return r.acoes || (r.locked?{}:{editar:'painel',data:'painel',excluir:'painel'});
}
function resumoDoRegistro(r){
 return '<div class="record-summary"><strong>'+e(r.desc)+'</strong><b>'+money(r.amount)+'</b>'+quandoDoRegistro(r)+'<small>'+e(conta(r.account).name)+'</small></div>';
}
function acoesDoLancamento(id){
 const r=db.rows.find(x=>x.id===id);if(!r)return;
 const acoes=acoesDoRegistro(r);
 const item=(label,action,route,hint,danger=false)=>'<button type="button" data-a="'+action+'" data-id="'+e(id)+'"'+(action==='edit'?' data-full-edit="true"':'')+' class="record-action'+(danger?' danger':'')+'"'+(!route?' disabled':'')+'><strong>'+label+'</strong><small>'+e(hint)+'</small><span aria-hidden="true">›</span></button>';
 modal('Ações do lançamento',resumoDoRegistro(r)+'<div class="record-actions">'
   +item('Editar','edit',acoes.editar,'Descrição, valor e demais informações.')
   +item('Mudar data','changeDate',acoes.data,r.monthOnly?'Alterar o mês de referência ou informar o dia.':'Alterar a data deste lançamento.')
   +item('Excluir','deleteRow',acoes.excluir,'Conferir e confirmar a exclusão.',true)+'</div>'
   +(acoes.origem?'<p class="muted">Cadastro de origem: '+e(acoes.origem)+'.</p>':'')
   +(acoes.motivo?'<p class="notice">'+e(acoes.motivo)+'</p>':''));
 $('#modal').classList.add('record-action-modal');
 $('#form .record-action:not(:disabled)')?.focus();
}
async function abrirOrigemDoLancamento(id,acao){
 if(busy)return;
 busy=true;
 const reabrirAcoes=$('#modal').open;
 try{
   if(typeof host().abrirOrigem!=='function')throw Error('Atualize a Central para abrir o cadastro deste lançamento.');
   statusConta('Abrindo o lançamento…');
   close();
   await host().abrirOrigem(version,id,acao);
   statusConta('Dados da conta');
 }catch(err){atualizarDepois=true;if(reabrirAcoes)acoesDoLancamento(id);note(err.message||'Não foi possível abrir o lançamento.');statusConta(err.message||'Não foi possível abrir o lançamento.')}
 finally{busy=false}
}
function camposDeData(r){
 return r.monthOnly
   ?field(datasDoRegistro(r).rotulo,'<input type="month" name="month" required value="'+e(mes(r.date))+'">')
     +field('Data da transação (opcional)','<input type="date" name="date" value="">')
   :field('Data da transação','<input type="date" name="date" required value="'+e(r.date)+'">');
}
function dataDoFormulario(r,form){
 const dia=form.querySelector('[name="date"]').value;
 if(dia && dataISO(dia)!==dia)throw Error('Informe uma data válida.');
 if(!r.monthOnly){if(!dia)throw Error('Informe a data.');return {date:dia,monthOnly:false}}
 const month=form.querySelector('[name="month"]').value;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Informe o mês de referência.');
 if(dia && mes(dia)!==month)throw Error('A data precisa pertencer ao mês de referência informado.');
 return {date:dia||month+'-01',monthOnly:!dia};
}
function mudarDataDoLancamento(id){
 const r=db.rows.find(x=>x.id===id);if(!r)return;
 const rota=acoesDoRegistro(r).data;
 if(rota==='origem')return abrirOrigemDoLancamento(id,'data');
 if(rota!=='painel')return note('Abra o cadastro de origem para alterar a data deste lançamento.');
 modal('Mudar data',resumoDoRegistro(r)+'<form id="dateform"><div class="grid2">'+camposDeData(r)+'</div>'
   +(r.monthOnly?'<p class="muted">Este lançamento tem apenas o mês informado. Preencha o dia somente se souber a data da transação.</p>':'')
   +'<p class="muted">Ao mudar o mês, o lançamento passa para o novo período e os totais são atualizados.</p>'
   +(r.recorrenteId?'<label class="pick"><input type="checkbox" name="removerVinculo">Remover vínculo com o recorrente</label><p class="muted">Para mover esta cobrança para outro mês, remova o vínculo. O recorrente continuará ativo e poderá voltar a aparecer como previsão.</p>':'')
   +'<div class="actions">'+button('Cancelar','close')+'<button type="submit" class="primary">Salvar data</button></div></form>');
 $('#modal').classList.add('record-action-modal');
 $('#dateform [name="'+(r.monthOnly?'month':'date')+'"]').focus();
 $('#dateform').onsubmit=async ev=>{
   ev.preventDefault();if(busy)return;
   let dates;try{dates=dataDoFormulario(r,ev.target)}catch(err){return note(err.message)}
   const removerVinculo=ev.target.querySelector('[name="removerVinculo"]')?.checked;
   if(r.recorrenteId && mes(dates.date)!==mes(r.date) && !removerVinculo)return note('Marque “Remover vínculo com o recorrente” para mover esta cobrança para outro mês.');
   const submit=ev.target.querySelector('[type="submit"]');submit.disabled=true;
   const ok=await save(d=>{const row=d.rows.find(x=>x.id===id);if(!row)throw Error('Este lançamento não está mais disponível.');Object.assign(row,dates);if(removerVinculo)removerVinculoRecorrente(row)});
   submit.disabled=false;
   if(ok)note('Data atualizada'+(mes(dates.date)!==mes(r.date)?' · '+nomeMes(mes(dates.date)):'')+'.');
 };
}
function excluirLancamento(id){
 const r=db.rows.find(x=>x.id===id);if(!r)return;
 const rota=acoesDoRegistro(r).excluir;
 if(rota==='origem')return abrirOrigemDoLancamento(id,'excluir');
 if(rota!=='painel')return note('Abra o cadastro de origem para excluir este lançamento.');
 modal('Excluir lançamento?',resumoDoRegistro(r)+'<form id="deleteform">'
   +'<p>Este lançamento será retirado da lista e dos totais. O histórico e os comprovantes serão preservados.</p>'
   +(r.recorrenteId?'<p class="notice">O recorrente continuará ativo. Sem este lançamento, a cobrança pode voltar a aparecer como previsão.</p>':'')
   +'<div class="actions">'+button('Cancelar','close')+'<button type="submit" class="danger danger-solid">Excluir lançamento</button></div></form>');
 $('#modal').classList.add('record-action-modal');
 $('#deleteform [data-a="close"]').focus();
 $('#deleteform').onsubmit=async ev=>{
   ev.preventDefault();if(busy)return;
   const submit=ev.target.querySelector('[type="submit"]');submit.disabled=true;busy=true;
   try{
     if(typeof host().excluir!=='function')throw Error('Atualize a Central para excluir este lançamento.');
     statusConta('Excluindo lançamento…');
     aplicar(await host().excluir(version,id));checked.delete(id);atualizarDepois=false;
     close();render();statusConta('Salvo na conta');note('Lançamento excluído.');
   }catch(err){atualizarDepois=true;note(err.message||'Não foi possível excluir.');statusConta(err.message||'Não foi possível excluir.')}
   finally{busy=false;submit.disabled=false}
 };
}
function editor(id,{completo=false}={}){
 const existing=db.rows.find(x=>x.id===id);
 if(existing?.acoes?.editar==='origem' && (completo || tab!=='Conferências' || !existing.classificacaoEditavel))return abrirOrigemDoLancamento(id,'editar');
 if(!completo && tab==='Conferências' && existing?.classificacaoEditavel===true){
   modal('Classificar lançamento','<p><strong>'+e(existing.desc)+'</strong> · '+money(existing.amount)+'</p><p>'+quandoDoRegistro(existing)+' · '+e(conta(existing.account).name)+'</p>'
    +'<form id="classificar-historico">'+field('Categoria','<select name="cat">'+cats(existing.cat)+'</select>')
    +field('Subcategoria','<input name="sub" maxlength="120" value="'+e(existing.sub)+'" list="subs"><datalist id="subs"></datalist>')
    +'<button type="submit" class="primary">Salvar classificação</button></form>');
   const form=$('#classificar-historico'),categoria=form.querySelector('[name="cat"]'),sub=form.querySelector('[name="sub"]');
   const atualizarSugestoes=()=>{$('#subs').innerHTML=options(db.cats[categoria.value]||[],'')};
   atualizarSugestoes();
   categoria.onchange=()=>{sub.value='';atualizarSugestoes()};
   form.onsubmit=ev=>{
     ev.preventDefault();
     const cat=categoria.value,detalhe=sub.value.trim();
     save(d=>{
       const registro=d.rows.find(r=>r.id===id);
       if(!registro?.classificacaoEditavel)throw Error('Atualize a conta para conferir a origem deste lançamento.');
       registro.cat=cat;
       registro.sub=detalhe;
     });
   };
   return;
 }
 if(existing?.locked){
   modal(existing.desc,'<p>'+quandoDoRegistro(existing)+'</p><p>'+e(dono(existing.owner))+'</p><strong>'+money(existing.amount)+'</strong><p>Os detalhes e a edição deste registro ficam no cadastro de origem.</p>'+button('Abrir cadastros','legacy'));
   return;
 }
 if(!existing&&!fontePadrao()){novaFonte(()=>editor(''));return}
 const r=db.rows.find(x=>x.id===id)||{id:'',account:fontePadrao()?.id,owner:'pessoal',desc:'',date:m===mes(now)?now:m+'-01',kind:'compra',cycle:'Avulsa',cat:PEND,sub:''};
 const planoVinculado=r.recorrenteId&&db.plans.find(plano=>plano.id===r.recorrenteId);
 const mesesVinculados=competenciasDoVinculo(r).sort().map(mm=>nomeMes(mm)).join(', ');
 const desfazerVinculo=r.recorrenteId?'<label class="pick"><input type="checkbox" name="removerVinculo">Remover vínculo com o recorrente'+(planoVinculado?' · '+e(planoVinculado.desc):'')+(mesesVinculados?' · '+e(mesesVinculados):'')+'</label>':'';
 const vinculoOpcional='<details class="dash-disclosure"><summary>Vínculo do lançamento'
   +(r.owner&&r.owner!=='pessoal'?' · '+e(dono(r.owner)):'')+'</summary>'
   +field('Vincular a','<select name="owner">'+ownerOpts(r.owner)+'</select>')+'</details>';
 modal(r.id?'Editar lançamento':'Novo gasto','<form id="editform">'
   +field('Estabelecimento ou descrição','<input name="desc" required value="'+e(r.desc)+'">')
   +'<div class="grid2">'+camposDeData(r)
   +field('Valor em reais','<input type="number" step=".01" required name="amount" value="'+(r.amount==null?'':r.amount/100)+'">')
   +field('Quem pagou','<select name="account">'+accountOpts(r.account)+'</select>')
   +field('Natureza','<select name="kind">'+Object.entries(naturezas).map(([v,t])=>opt(v,t,r.kind)).join('')+'</select>')
   +field('Frequência','<select name="cycle">'+options(['Avulsa','Mensal','Anual'],r.cycle)+'</select>')
   +field('Categoria','<select name="cat" id="editcat">'+cats(r.cat)+'</select>')
   +field('Subcategoria','<input name="sub" id="editsub" list="subs" value="'+e(r.sub)+'"><datalist id="subs">'+(db.cats[r.cat]||[]).map(s=>opt(s,s,'')).join('')+'</datalist>')+'</div>'
   +(r.monthOnly?'<p class="muted">Preencha a data somente se souber o dia da transação. O mês pode ser mantido sem um dia específico.</p>':'')
   +vinculoOpcional+desfazerVinculo
   +'<label class="pick"><input type="checkbox" name="subscription" '+(assinatura(r)?'checked':'')+'>É uma assinatura</label>'
   +'<label class="pick"><input type="checkbox" name="remember">Usar esta classificação nas próximas compras deste fornecedor nesta conta e para este responsável</label>'
   +(r.parts?.length?'<p class="notice">Este gasto está dividido. Use “Dividir gasto” para editar as partes.</p>':'')
   +'<div class="actions">'+(r.id&&acoesDoRegistro(r).excluir?button('Excluir','deleteRow',r.id,'danger'): '')
   +(r.id&&consumo(r)?button('Dividir gasto','split',r.id):'')+button('Cancelar','close')+'<button type="submit" class="primary">Salvar lançamento</button></div></form>');
 $('#editcat').onchange=()=>{$('#editsub').value='';$('#subs').innerHTML=(db.cats[$('#editcat').value]||[]).map(s=>opt(s,s,'')).join('')};
 $('#editform').onsubmit=ev=>{ev.preventDefault();if(busy)return;const {removerVinculo,month,...f}=Object.fromEntries(new FormData(ev.target));const amount=Math.round(Number(f.amount)*100);
 let dates;try{dates=dataDoFormulario(r,ev.target)}catch(err){return note(err.message)}
 if(r.recorrenteId && mes(dates.date)!==mes(r.date) && !removerVinculo)return note('Marque “Remover vínculo com o recorrente” para mover esta cobrança para outro mês.');
 if(!f.desc?.trim() || !f.amount?.trim() || !Number.isSafeInteger(amount))return note('Confira a descrição e o valor do lançamento.');
 if((f.kind==='compra'&&amount<0)||(f.kind==='estorno'&&amount>0))return note('Informe compra positiva e estorno negativo.');
 if(r.parts?.length&&consumo(f)&&amount!==r.amount)return note('Ajuste a divisão antes de alterar o valor.');
 save(d=>{const row={...r,...f,...dates,id:r.id||uuid(),amount,subscription:!!f.subscription};if(!consumo(row))delete row.parts;delete row.remember;
 if(removerVinculo&&r.recorrenteId)removerVinculoRecorrente(row);
 if(r.id)d.rows[d.rows.findIndex(x=>x.id===r.id)]=row;else d.rows.push(row);
 if(f.remember&&consumo(row)&&row.cat!==PEND){const key=norm(f.desc);d.rules=d.rules.filter(v=>v.key!==key||v.owner!==f.owner||v.account!==f.account);d.rules.unshift({key,owner:f.owner,account:f.account,cat:f.cat,sub:f.sub,cycle:f.cycle,subscription:!!f.subscription})}
 if(consumo(row)&&['Mensal','Anual'].includes(row.cycle)&&!d.plans.some(p=>norm(p.desc)===norm(row.desc)&&p.owner===row.owner&&p.account===row.account))d.plans.push({...row,id:uuid()});
 })};
}
function split(id){const r=db.rows.find(x=>x.id===id);let parts=structuredClone(parcelas(r));const line=p=>'<div class="flex slice"><select aria-label="Categoria da parte">'+cats(p.cat)+'</select><input aria-label="Valor da parte" required type="number" step=".01" value="'+p.amount/100+'"><input aria-label="Subcategoria da parte" placeholder="Subcategoria" value="'+e(p.sub)+'"></div>';
 modal('Dividir '+r.desc,'<p>Total do lançamento <strong>'+money(r.amount)+'</strong></p><form id="splitform"><div id="slices">'+parts.map(line).join('')+'</div>'+button('Adicionar parte','addpart')+'<button class="primary">Salvar divisão</button></form>');
 $('[data-a="addpart"]').onclick=()=>$('#slices').insertAdjacentHTML('beforeend',line({cat:PEND,amount:0}));
 $('#splitform').onsubmit=ev=>{ev.preventDefault();parts=[...document.querySelectorAll('.slice')].map(x=>({cat:x.children[0].value,amount:Math.round(Number(x.children[1].value)*100),sub:x.children[2].value})).filter(p=>p.amount);
 if(soma(parts,p=>p.amount)!==r.amount||parts.some(p=>Math.sign(p.amount)!==Math.sign(r.amount)))return note('A soma das partes deve fechar com o valor do gasto, usando o mesmo sinal.');
 save(d=>{const x=d.rows.find(y=>y.id===id);x.parts=parts;x.cat=parts[0]?.cat||PEND;x.sub=parts[0]?.sub||''})};
}
function batch(){const ids=[...checked];if(!ids.length)return;
 if(ids.some(id=>{const r=db.rows.find(x=>x.id===id);return r.locked||!consumo(r)||r.parts?.length}))return note('Selecione compras ou estornos editáveis sem divisão.');
 modal('Classificar '+ids.length+' lançamentos','<form id="batchform">'+field('Categoria','<select name="cat">'+cats('')+'</select>')+field('Subcategoria','<input name="sub">')+'<button class="primary">Aplicar aos selecionados</button></form>');
 $('#batchform').onsubmit=ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));save(d=>{d.rows.forEach(r=>{if(ids.includes(r.id))Object.assign(r,f)});checked.clear()})};
}
function novaFonte(depois){
 modal('Nova conta ou cartão','<form id="account-form">'+field('Nome para identificar','<input name="name" maxlength="80" required placeholder="Ex.: Cartão de trabalho">')
   +field('Tipo','<select name="type">'+opt('cartao','Cartão de crédito','cartao')+opt('banco','Conta bancária','cartao')+'</select>')
   +field('Responsável','<select name="owner">'+ownerOpts('pessoal')+'</select>')
   +'<button class="primary">Salvar conta</button></form>');
 $('#account-form').onsubmit=async ev=>{
   ev.preventDefault();
   const {name,type,owner:idOwner}=Object.fromEntries(new FormData(ev.target));
   if(!name.trim())return note('Informe o nome.');
   if(contas.some(a=>a.type===type&&a.owner===idOwner&&norm(a.name)===norm(name)))return note('Esta fonte já está cadastrada.');
   const source={id:'fonte:'+uuid(),name:name.trim(),type,owner:idOwner};
   if(await save(d=>d.accounts.push(source)))depois(source.id);
 };
}
function importer(preferida){
 staged=[];
 const fontes=contas.filter(fonteImportavel);
 const seletor=(id,escolhida)=>'<select id="'+id+'"><option value="">Selecione a origem</option>'+fontes.map(a=>opt(a.id,a.name+' · '+dono(a.owner),escolhida)).join('')+'</select>';
 const titularLegado=n=>'<div id="titular-legado'+n+'" hidden>'+field('Responsável por esta fatura Itaú',
   '<select id="titular-fatura'+n+'"><option value="">Manter titular não informado</option>'+db.owners.filter(o=>o.id!=='sem-titular').map(o=>opt(o.id,o.name,'')).join('')+'</select>')+'</div>';
 const arquivos='<input type="file" multiple accept=".csv,.ofx,.pdf,.xls"';
 modal('Importar extrato ou fatura','<form id="upload">'
   +field('Conta ou cartão deste arquivo',seletor('source',preferida||account))+titularLegado('')
   +button('Cadastrar conta ou cartão','addSource','','textbtn')
   +'<div class="upload">'+field('Fatura em PDF (Itaú ou BTG), extrato XLS do BTG, CSV ou OFX',arquivos+' id="files" required>')+'</div>'
   +'<details class="second-source"><summary>Conferir junto com outra conta ou cartão</summary>'
   +field('Origem do segundo arquivo',seletor('source2',''))+titularLegado('2')+field('Arquivo da segunda origem',arquivos+' id="files2">')+'</details>'
   +field('Mês do extrato XLS sem fatura','<input id="bank-month" type="month" value="'+e(m)+'">')
   +'<small>Ao enviar um extrato XLS junto com a fatura do mesmo titular, o extrato abre no mês de vencimento. Confira a prévia antes de salvar.</small>'
   +'<div class="actions"><button class="primary">Conferir arquivos</button></div></form>'
   +(parent.abrirFaturaConferidaDaConta?button('Importar CSV de faturas conferidas por obra','faturaConferida','','textbtn'):''));
 for(const n of ['','2']){
   const fonte=$('#source'+n),campoTitular=$('#titular-legado'+n);
   fonte.onchange=()=>{campoTitular.hidden=fonte.value!=='fatura:conferida:itau';};
   fonte.onchange();
 }
 $('#upload').onsubmit=async ev=>{
   ev.preventDefault();
   const form=ev.target;
   const items=[];
   for(const n of ['','2']){
     const files=[...$('#files'+n).files],acc=$('#source'+n).value;
     if(n==='2'&&!files.length&&!acc)continue;
     if(!files.length||!fontes.some(a=>a.id===acc))return note('Selecione a origem e o arquivo de cada grupo.');
     if(n==='2'&&acc===$('#source').value)return note('Escolha origens diferentes para os dois grupos.');
     const owner=acc==='fatura:conferida:itau' ? $('#titular-fatura'+n).value : '';
     items.push(...files.map(file=>({file,account:acc,owner})));
   }
   const submit=form.querySelector('button.primary');submit.disabled=true;submit.textContent='Lendo arquivos…';
   try{await readFiles(items,form,$('#bank-month').value)}finally{submit.disabled=false;submit.textContent='Conferir arquivos'}
 };
}
async function readFiles(items,form,bankMonth){
 if(items.length>20)return note('Selecione até 20 arquivos por lote.');
 const sources=[];
 try{
   for(const {file,account,owner} of items){
     let result;
     try{result=await lerArquivo(file,conta(account).type)}
     catch(err){throw Error(file.name+' · '+err.message)}
     if(!form.isConnected||!$('#modal').open)return;
     const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
     const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
     sources.push({account,name:file.name,hash,...result,owner:result.statement?.type==='itau-card' ? owner : ''});
   }
   const temp={...db,rows:[...db.rows]};
   const next=[];
   for(const source of sources){
     const {statement}=source;
     let rows=source.rows,hash=source.hash,periodo='';
     const fonte=conta(source.account);
     if(statement?.type==='itau-card' && (fonte.type!=='cartao' || /\bbtg\b/.test(norm(fonte.name.split(' · ')[0])) ||
       fonte.id.startsWith('fatura:conferida:') && fonte.id!=='fatura:conferida:itau')){
       throw Error('Selecione o cartão Itaú correspondente à fatura.');
     }
     if(statement?.type==='btg-bank'){
       const months=new Set(sources.filter(s=>['btg-card','itau-card'].includes(s.statement?.type) && (s.owner||conta(s.account).owner)===fonte.owner).map(s=>s.statement.month));
       if(months.size>1)throw Error('Confira um mês de fatura por vez ao combinar com o extrato.');
       periodo=months.size?[...months][0]:bankMonth;
       if(!periodo)throw Error('Escolha o mês que deseja conferir no extrato XLS.');
       rows=rows.filter(row=>mes(row.date)===periodo);
       if(!rows.length)throw Error('O extrato não traz movimentos em '+nomeMes(periodo)+'. Confira o mês e o arquivo.');
       hash+=':'+periodo;
     }
     const dates=rows.map(r=>r.date).sort();
     const doc={id:uuid(),name:source.name,account:source.account,hash,from:dates[0],to:dates.at(-1)};
     if(source.owner)doc.owner=source.owner;
     const lines=preparar(temp,doc,rows);
     for(const r of lines){
       r.include=!r.dup&&!r.similar;
       if(r.include)temp.rows.push(r);
     }
     next.push({doc,lines,statement,periodo});
   }
   if(!form.isConnected||!$('#modal').open)return;
   staged=next;
   review();
 }catch(err){
   if(form.isConnected&&$('#modal').open)note(err.message);
 }
}
function pagamentoDoDocumento(s,doc){
 const titular=doc.owner||conta(doc.account).owner;
 const extratos=staged.filter(x=>titular && titular!=='sem-titular' && conta(x.doc.account).type==='banco' && conta(x.doc.account).owner===titular);
 if(!extratos.length)return 'Para conferir o pagamento desta fatura, inclua também o extrato da conta usada para pagá-la.';
 const candidatos=extratos.flatMap(x=>x.lines).filter(r=>r.kind==='fatura' && r.amount===s.total && r.amount>0);
 if(!candidatos.length)return 'Nenhum pagamento de fatura com esse valor foi identificado no extrato selecionado.';
 const exatos=candidatos.filter(r=>r.date===s.dueDate);
 if(exatos.length===1)return 'Possível pagamento no extrato em '+dataBR(exatos[0].date)+', com o mesmo valor e vencimento. Confira a correspondência. O pagamento fica fora do consumo.';
 return 'Há pagamento de fatura com o mesmo valor no extrato. Confira as datas e a origem.';
}
function previaItau(s,lines){
 const debitos=lines.filter(r=>r.amount>0);
 const tarifa=soma(debitos.filter(r=>r.statementCharge==='fee'),r=>r.amount);
 const iof=soma(debitos.filter(r=>r.statementCharge==='iof'),r=>r.amount);
 const linha=(rotulo,valor)=>'<div><dt>'+rotulo+'</dt><dd>'+money(valor)+'</dd></div>';
 return '<section aria-label="Resumo da fatura Itaú"><h3>Itaú · Fatura de '+e(nomeMes(s.month))+'</h3>'
   +'<p>Emissão em '+e(dataBR(s.periodEnd))+' · Vencimento em '+e(dataBR(s.dueDate))+'</p>'
   +'<dl class="import-categories">'+linha('Compras',s.purchases-tarifa-iof)+linha('Tarifas',tarifa)+linha('IOF',iof)
   +linha('Créditos e estornos',s.credits)+linha('Lançamentos do período',s.current)
   +(s.financed ? linha('Saldo financiado',s.financed) : '')
   +linha('Total da fatura',s.total)+'</dl>'
   +'<details><summary>Fatura anterior</summary><dl class="import-categories">'+linha('Saldo anterior',s.priorBalance)
   +linha('Pagamento da fatura anterior',Math.abs(s.priorPayment))+'</dl></details></section>';
}
function resumoDocumentos(){
 const blocks=[];
 for(const {statement:s,periodo,lines,doc} of staged){
   if(s?.type==='itau-card')blocks.push(previaItau(s,lines));
   if(s?.type==='btg-card'){
     blocks.push('<p><b>Fatura de '+e(nomeMes(s.month))+'</b> · '+money(s.purchases)+' em compras e '+money(Math.abs(s.credits))+' em créditos. Total do documento: <strong>'+money(s.total)+'</strong>.</p>');
   }
   if(s?.type==='itau-card' || s?.type==='btg-card')blocks.push('<p>'+e(pagamentoDoDocumento(s,doc))+'</p>');
   if(s?.type==='btg-bank'){
     const saldo=s.months?.[periodo];
     blocks.push('<p><b>Extrato de '+e(nomeMes(periodo))+'</b> · '+lines.length+' movimentos. Entradas '+money(soma(lines.filter(r=>r.amount<0),r=>-r.amount))+' · Saídas '+money(soma(lines.filter(r=>r.amount>0),r=>r.amount))+'.</p>');
     if(saldo && Number.isSafeInteger(saldo.difference))blocks.push('<p>Saldo calculado '+money(saldo.calculatedBalance)+' · Saldo no extrato '+money(saldo.closingBalance)+' · Diferença <strong>'+money(saldo.difference)+'</strong>.</p>');
     else blocks.push('<p>Saldo inicial ou final indisponível para conciliar este mês.</p>');
   }
 }
 return blocks.join('');
}
function saldoDaSelecao(){
 const catsMap=new Map();
 let compras=0,encargos=0,estornos=0,faturas=0,quantidade=0;
 let creditosPendentes=0,qtdCreditosPendentes=0;
 for(const {lines,statement} of staged){
   for(const r of lines){
     if(!r.include)continue;
     quantidade++;
     if(r.kind==='fatura')faturas+=r.amount;
     if(statement?.type==='itau-card' && r.kind==='revisar' && r.amount<0){
       creditosPendentes+=r.amount;
       qtdCreditosPendentes++;
     }
     if(!consumo(r))continue;
     if(r.kind==='estorno')estornos+=r.amount;
     else if(r.statementCharge)encargos+=r.amount;
     else compras+=r.amount;
     catsMap.set(r.cat,(catsMap.get(r.cat)||0)+r.amount);
   }
 }
 const ranks=[...catsMap].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const pendencia=qtdCreditosPendentes ? '<p>'+qtdCreditosPendentes+(qtdCreditosPendentes===1?' crédito aguarda':' créditos aguardam')+' revisão ('+money(creditosPendentes)+'). O total da fatura já inclui esse valor. Confira a natureza para apurar o consumo.</p>' : '';
 return '<p><strong>'+quantidade+' selecionados</strong> · Compras '+money(compras)+(encargos?' · Tarifas e IOF '+money(encargos):'')+' · Estornos classificados '+money(estornos)+' · Consumo líquido classificado '+money(compras+encargos+estornos)+' · Pagamentos de fatura fora do consumo '+money(faturas)+'.</p>'+pendencia
 +'<details><summary>Categorias da seleção</summary><dl class="import-categories">'+ranks.map(([cat,valor])=>'<div><dt>'+e(cat)+'</dt><dd>'+money(valor)+'</dd></div>').join('')+'</dl></details>';
}
function linhaDeRevisao(r,key){
 const prop=r.proposta;
 const sugestao=prop ? '<small class="sub">'+(prop.cat!==PEND?'Sugestão: '+e(prop.cat)+' · ':'')+e(prop.motivo||'')+(prop.alternativas?.length?' Opções: '+e(prop.alternativas.join(' / '))+'.':'')+(prop.pergunta?' '+e(prop.pergunta):'')+'</small>' : '';
 const original=r.purchaseDate?dataBR(r.purchaseDate):r.purchaseDayMonth;
 const rotuloData=r.kind==='compra'&&!r.statementCharge?'Compra em ':'Lançamento em ';
 const datas=r.statementMonth?(original?rotuloData+e(original)+' · ':'')+'Competência '+e(nomeMes(r.statementMonth)):e(r.monthOnly ? nomeMes(mes(r.date)) : dataBR(r.date));
 const info=[r.cardLast4?'Cartão final '+e(r.cardLast4):'',r.statementCharge==='iof'?'IOF':r.statementCharge==='fee'?'Tarifa':'',
   r.installment?'Parcela '+e(r.installment):'',r.dup?'Já importado':r.similar?'Possível duplicado':''].filter(Boolean).join(' · ');
 const podeVincular=r.statementType==='itau-card' && r.recorrentePossivel?.id;
 const recorrente=podeVincular ? '<label class="pick"><input type="checkbox" data-vinculo="'+key+'">Vincular recorrente neste mês · '+e(r.recorrentePossivel.desc)+'</label><small class="sub" data-status-vinculo="'+key+'"></small>' : '';
 return '<tr><td><input aria-label="Incluir '+e(r.desc)+'" type="checkbox" data-inc="'+key+'" '+(r.include?'checked ':'')+(r.dup?'disabled':'')+'></td><td>'+e(r.desc)+' '+iconeDoCartao(r)
   +'<span class="sub">'+datas+(info?' · '+info:'')+'</span>'+sugestao+recorrente+'<select aria-label="Categoria da importação" data-categ="'+key+'">'+cats(r.cat)+'</select></td>'
   +'<td><select aria-label="Natureza da importação" data-kind="'+key+'">'+Object.entries(naturezas).map(([v,t])=>opt(v,t,r.kind)).join('')+'</select></td><td class="num">'+money(r.amount)+'</td></tr>';
}
function review(){
 const flat=staged.flatMap(s=>s.lines);
 const docView=({doc,lines},si)=>'<section><h3>'+e(doc.name)+'</h3><small>'+e(conta(doc.account).name)+(doc.owner?' · '+e(dono(doc.owner)):'')+'</small><div class="scroll"><table class="list"><thead><tr><th>Incluir</th><th>Descrição / categoria</th><th>Natureza</th><th class="num">Valor</th></tr></thead><tbody>'+lines.map((r,ri)=>linhaDeRevisao(r,si+'-'+ri)).join('')+'</tbody></table></div>'
   +'<details><summary>Informar período completo do documento</summary><p class="muted">Confira o intervalo coberto antes de incluí-lo nas médias.</p><div class="flex"><input aria-label="Data inicial" type="date" id="from'+si+'" value="'+e(doc.from)+'"><input aria-label="Data final" type="date" id="to'+si+'" value="'+e(doc.to)+'"><label class="pick"><input id="confirm'+si+'" type="checkbox">Confirmo a cobertura</label></div></details></section>';
 modal('Conferir importação','<div class="notice">'+flat.length+' movimentos lidos · '+flat.filter(r=>r.dup).length+' já importados · '+flat.filter(r=>r.similar).length+' possíveis duplicados</div>'
   +resumoDocumentos()+'<form id="commit"><div id="review-totals" aria-live="polite">'+saldoDaSelecao()+'</div>'+staged.map(docView).join('')+'<div class="actions">'+button('Cancelar','close')+'<button class="primary">Confirmar importação</button></div></form>');
 const confirmadosNaConta=new Set(db.rows.flatMap(r=>competenciasDoVinculo(r)
   .map(mm=>JSON.stringify([r.recorrenteId,mm]))));
 const opcoes=Array.from($('#commit').querySelectorAll('[data-vinculo]'),controle=>{
   const key=controle.dataset.vinculo;
   const [si,ri]=key.split('-').map(Number),r=staged[si].lines[ri];
   return {controle,r,aviso:$('#commit [data-status-vinculo="'+key+'"]'),chave:JSON.stringify([r.recorrentePossivel.id,r.statementMonth])};
 });
 function atualizarVinculos(){
   const noLote=new Set(opcoes.filter(({r})=>r.recorrenteId).map(o=>o.chave));
   for(const {controle,r,aviso,chave} of opcoes){
     const ocupado=confirmadosNaConta.has(chave)||(noLote.has(chave)&&!r.recorrenteId);
     controle.disabled=ocupado||!r.include||r.kind!=='compra';
     controle.checked=Boolean(r.recorrenteId);
     aviso.textContent=ocupado?'Outra cobrança já está vinculada neste mês.':
       norm(r.desc)!==norm(r.recorrentePossivel.desc)?'O valor coincide. Confira se a cobrança corresponde a esse serviço.':'';
   }
 }
 atualizarVinculos();
 $('#commit').onchange=ev=>{
   const t=ev.target,key=t.dataset.inc||t.dataset.categ||t.dataset.kind||t.dataset.vinculo;
   if(!key)return;
   const [si,ri]=key.split('-').map(Number),r=staged[si].lines[ri];
   if(t.dataset.inc)r.include=t.checked&&!r.dup;
   if(t.dataset.kind)r.kind=t.value;
   if(t.dataset.categ){r.cat=t.value;r.sub=r.cat===r.proposta?.cat?r.proposta.sub||'':''}
   if(t.dataset.vinculo && t.checked && !t.disabled && r.recorrentePossivel){
     r.recorrenteId=r.recorrentePossivel.id;
     r.recorrenteCompetencia=r.statementMonth;
   }
   if(!r.include || r.kind!=='compra' || (t.dataset.vinculo && !t.checked)){
     removerVinculoRecorrente(r);
   }
   atualizarVinculos();
   const aberto=$('#review-totals details')?.open;
   $('#review-totals').innerHTML=saldoDaSelecao();
   if(aberto)$('#review-totals details').open=true;
 };
 $('#commit').onsubmit=ev=>{ev.preventDefault();const accepted=[],documents=[];for(const [si,{doc,lines}] of staged.entries()){
 const from=$('#from'+si).value,to=$('#to'+si).value,confirmed=$('#confirm'+si).checked;
 if(confirmed&&(!from||!to||from>to||from>doc.from||to<doc.to||to>now))return note('Confira o intervalo e as datas das compras.');
 const included=[];
 for(const r of lines){
   if(!r.include||r.dup)continue;
   if(r.kind==='compra'&&r.amount<0||r.kind==='estorno'&&r.amount>0)return note('Confira o sinal do lançamento e sua natureza.');
   const {proposta,recorrentePossivel,bankCategory,bankType,bankTime,...row}=r;
   included.push({...row,doc:doc.id});
 }
 const existing=[...db.docs,...documents].find(v=>v.account===doc.account&&v.hash===doc.hash);
 if(existing)included.forEach(r=>r.doc=existing.id);
 if(included.length||confirmed)documents.push({...doc,id:existing?.id||doc.id,from:confirmed?from:doc.from,to:confirmed?to:doc.to,confirmed});
 accepted.push(...included);
 }if(!accepted.length&&!documents.length){close();return note('Nenhum lançamento novo.')}
 save(d=>{for(const doc of documents){const prev=d.docs.find(x=>x.id===doc.id);if(!prev)d.docs.push(doc);else if(doc.confirmed)Object.assign(prev,doc)}
 const keys=new Set(d.rows.map(r=>r.key).filter(Boolean));for(const r of accepted){if(keys.has(r.key))continue;keys.add(r.key);d.rows.push(r)}if(accepted.length){m=mes(accepted[0].date);range='mes';tab='Gastos do mês';scope='todos';group='';query='';checked.clear()}})};
}
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,id=b.dataset.id;
 if(a==='faturaConferida'){close();parent.abrirFaturaConferidaDaConta();return}
 if(a==='legacy'){if(parent!==window)parent.abrirGastosCadastros?.(true);return}
 if(a==='retry')return load();
 if(a==='refresh'){
   if(busy||b.disabled)return;
   b.disabled=true;statusConta('Sincronizando…');
   try{
     const estado=await parent.sincronizarGastosDaConta();
     await load();statusConta(estado);
   }catch(err){statusConta(err.message)}
   finally{b.disabled=false}
   return;
 }
 if(!db||busy)return;
 if(a==='backDashboard' && dashboardReturn){
   ({m, range, account} = dashboardReturn);
   tab='Dashboards';group='';scope='todos';query='';checked.clear();dashboardReturn=null;render();return
 }
 if(tab==='Dashboards' && ['drill','drillMonth','subscriptionRows'].includes(a)){
   dashboardReturn={m,range,account}
 }
 if(a==='tab')dashboardReturn=null;
 if(a==='dashDetail')return showDashboardDetail(id);
 if(a==='filters'){filtersOpen=!filtersOpen;$('#controls').innerHTML=periodControls();$('[data-a="filters"]').focus();return}
 if(a==='monthCategoryDetail'){
   b.querySelector('button')?.focus({preventScroll:true});
   abrirCategoriaDoMes(id);
   return;
 }
 if(a==='categoryDetailSource'&&detalheCategoriaAtivo){
   abrirCategoriaDoMes(detalheCategoriaAtivo.nome,{fonte:id});
   [...$('#form').querySelectorAll('[data-a="categoryDetailSource"]')].find(x=>x.dataset.id===id)?.focus();
   return;
 }
 if(a==='categoryDetailCancel'&&detalheCategoriaAtivo)return abrirCategoriaDoMes(detalheCategoriaAtivo.nome,{fonte:detalheCategoriaAtivo.fonte});
 if(a==='categoryDetailEdit'&&detalheCategoriaAtivo){
   const {nome,fonte,itens}=detalheCategoriaAtivo,editor=Number(id);
   if(itens[editor]&&podeEditarCategoria(itens[editor]))abrirCategoriaDoMes(nome,{fonte,editor});
   return;
 }
 if(a==='monthCategories'){
   const extras=$('#mais-categorias');
   extras.hidden=!extras.hidden;
   b.setAttribute('aria-expanded',String(!extras.hidden));
   b.textContent=extras.hidden?'Ver todas as '+b.dataset.count+' categorias':'Mostrar menos categorias';
   return;
 }
 if(a==='clearFilters')account=''
 if(a==='setRange'){range=id;close()}
 if(a==='clearSearch'){query=''}
 if(a==='pagePrev'||a==='pageNext'){listPage=Math.max(0,listPage+(a==='pagePrev'?-1:1));$('#table').innerHTML=listArea();$('#q')?.scrollIntoView({block:'nearest'});return}
 if(a==='close')return close();
 if(a==='rowActions')return acoesDoLancamento(id);
 if(a==='changeDate')return mudarDataDoLancamento(id);
 if(a==='deleteRow')return excluirLancamento(id);
 if(a==='edit')return editor(id,{completo:b.dataset.fullEdit==='true'});
 listPage=0;
 if(a==='picker'){pickerYear=Number(m.slice(0,4));return picker()}if(a==='year'){pickerYear+=Number(id);return picker()}
 if(a==='coverage')return showCoverage(id==='evolucao' && range==='mes' ? meses(m,'ano') : period());if(a==='novo')return editor(id);if(a==='split')return split(id);if(a==='batch')return batch();if(a==='import')return importer();if(a==='addSource')return novaFonte(importer);if(a==='addpart')return;
 if(a==='tab'){tab=id;scope='todos';group='';query=''}if(range!=='todo'&&(a==='prev'||a==='next'))m=shift(m,(a==='prev'?-1:1)*(range==='ano'?12:1));
 if(a==='currentMonth'){m=mes(now);range='mes'}
 if(a==='pickEnd'){m=id;range='12';close()}
 if(a==='pick'||a==='drillMonth'){m=id;range='mes';if(a==='drillMonth'){tab='Gastos do mês';scope='consumo';group='';query=''}close()}
 if(a==='pickYear'){m=id+'-'+m.slice(5);range='ano';close()}if(a==='subscriptionRows'){tab='Gastos do mês';scope='assinaturas';group='';query=''}if(a==='scope')scope=id;if(a==='drill'){tab='Gastos do mês';group=id;scope='todos';query=''}if(a==='clearGroup')group='';
 checked.clear();render();
 if(a==='tab')$('#tabs [aria-current="true"]')?.focus();
 if(a==='scope')$('.scope-tabs [aria-pressed="true"]')?.focus();
 if(a==='pick'||a==='currentMonth')$('.month-strip [aria-pressed="true"]')?.focus();
 if(a==='pickYear'||a==='pickEnd')$('.month .period')?.focus();
 if(a==='clearSearch')$('#q')?.focus();if(a==='prev'||a==='next'||a==='setRange')$(a==='setRange'?'[data-a="setRange"][aria-pressed="true"]':'[data-a="'+a+'"]')?.focus();
});
document.addEventListener('change',ev=>{const t=ev.target;if(t.dataset.check){if(t.checked)checked.add(t.dataset.check);else checked.delete(t.dataset.check);$('#table').innerHTML=listArea();return}
 if(t.id!=='account')return;listPage=0;account=t.value;checked.clear();render()});
document.addEventListener('input',ev=>{if(ev.target.id==='q'){query=ev.target.value;listPage=0;checked.clear();$('#table').innerHTML=listArea()}});
document.addEventListener('keydown',ev=>{
 if(ev.target.closest('.month') && ['ArrowLeft','ArrowRight'].includes(ev.key)){
   ev.preventDefault();$('.month .'+(ev.key==='ArrowLeft'?'prev':'next')).click();return
 }
 if(ev.key==='/' && !$('#modal').open && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.target.closest('input,textarea,select,[contenteditable]') && $('#q')){
   ev.preventDefault();$('#q').focus()
 }
});
async function load(){
 if(leitura)return leitura;
 if(busy||$('#modal').open){atualizarDepois=true;return}
 atualizarDepois=false;
 leitura=(async()=>{
   try{
     aplicar(await host().ler(catalogo));
     render();statusConta('Dados da conta');
   } catch(err){
     statusConta(err.message);
     if(!db)$('#page').innerHTML='<p class="notice">'+e(err.message)+'</p>'+button('Tentar novamente','retry');
   }
 })();
 try{await leitura}finally{leitura=null}
}
$('#modal').addEventListener('close',()=>{detalheCategoriaAtivo=null;if(atualizarDepois)load()});
window.atualizarGastosDaCentral=load;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')load()});
load();
