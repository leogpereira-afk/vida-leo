/* Interface executiva. O acervo operacional permanece no estado e em seus anexos. */
const fmExecM=()=>FortemaisExecutivoModelo;
const fmExecDin=v=>v==null?'—':brl(v);
const fmExecPct=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
const fmExecNum=v=>Number(v).toLocaleString('pt-BR',{maximumFractionDigits:3});
function fmExecBotao(texto,fn,ghost=true){const b=acao(texto,fn,ghost?'ghost':'');b.type='button';return b;}
function fmExecCampo(nome,rotulo,valor='',tipo='number',opcoes){
  const c=el('<label class="fme-campo"><span></span></label>');c.firstChild.textContent=rotulo;
  const input=document.createElement(opcoes?'select':'input');input.name=nome;
  if(opcoes){for(const [v,t] of opcoes){const o=document.createElement('option');o.value=v;o.textContent=t;if(String(v)===String(valor??opcoes[0]?.[0]))o.setAttribute('selected','');input.appendChild(o)}}
  else {input.type=tipo;if(tipo==='number'){input.step='any';input.min='0';input.inputMode='decimal';}}
  input.value=valor??'';c.appendChild(input);return c;
}
// Cada par mantém uma única base de cálculo. A célula editada por último
// comanda a linha e a outra exibe a conversão, sem arredondar o dado de origem.
function fmExecValor(input) {
  const texto = input.value.trim();
  const pct = input.dataset.financeiro === 'pct';
  input.removeAttribute('aria-invalid');
  if (!texto) return null;
  try {
    if (pct && !/^(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*%?$/.test(texto)) throw Error();
    const valor = pct ? Number(texto.replace(/%$/, '').trim().replace(',', '.')) : financeiroNumero(texto);
    if (!Number.isFinite(valor) || valor < 0) throw Error();
    return valor;
  } catch {
    input.setAttribute('aria-invalid', 'true');
    return null;
  }
}
function fmExecFormatar(numero, unidade, casas=2) {
  if (numero == null || !Number.isFinite(Number(numero))) return '';
  if (unidade === 'pct') return Number(numero).toLocaleString('pt-BR',{maximumFractionDigits:12,useGrouping:false});
  return Number(numero).toLocaleString('pt-BR',{minimumFractionDigits:casas,maximumFractionDigits:2});
}
function fmExecValorCampo(nome, rotulo, valor, unidade='valor') {
  const campo = fmExecCampo(nome, rotulo, '', 'text');
  const input = campo.querySelector('input');
  input.dataset.financeiro = unidade;
  input.inputMode = 'decimal';
  input.autocomplete = 'off';
  input.onfocus = () => input.select?.();
  input.setAttribute('aria-label',rotulo);
  const formatar = v => fmExecFormatar(v,unidade,nome==='capitalEstimado' && Number.isInteger(v) ? 0 : 2);
  input.value = formatar(valor);
  input.onblur = () => {
    if (input.closest('[data-custo][data-tipo-atual=pct]') && unidade === 'valor') return;
    const numero = fmExecValor(input);
    if (numero !== null) input.value = formatar(numero);
  };
  return campo;
}
function fmExecAtualizarPar(row, valor, percentual) {
  const origem = row.dataset.tipoAtual;
  const outro = row.querySelector(origem==='pct'?'[data-financeiro=valor]':'[data-financeiro=pct]');
  outro.removeAttribute('aria-invalid');
  outro.value = origem==='pct' ? fmExecFormatar(valor,'valor') :
    percentual==null ? '' : percentual.toLocaleString('pt-BR',{maximumFractionDigits:2,useGrouping:false});
}
function fmExecAssinatura(){return JSON.stringify([E.fortemaisExecutivo,E.obras,E.empreend,E.obraAportes]);}
function fmExecGravar(estado,assinatura,alterar){
  if(E!==estado||fmExecAssinatura()!==assinatura)throw Error('Os dados foram atualizados. Reabra a ficha antes de salvar; seu rascunho continua aqui.');
  const antes=E,novo=structuredClone(E);novo.fortemaisExecutivo??={schema:1,fichas:{},vinculos:{},demandas:[]};
  alterar(novo);E=novo;
  try{salvar()}catch(e){E=antes;throw Error('Não foi possível salvar. Os dados anteriores e seu rascunho foram preservados.');}
}
function fmExecIr(aba,key){if(!fmPodeNavegar())return;filtro.fmExecAba=aba;if(key)filtro.fmExecProjeto=key;tela();document.querySelector('#main .fme-marca')?.scrollIntoView?.({block:'start'});}
function fmExecCab(titulo,nota,secundario=false){
  const nivel = secundario ? 'h2' : 'h1';
  return el('<div class="fme-cab"><div><'+nivel+'>'+esc(titulo)+'</'+nivel+'><p>'+esc(nota)+'</p></div></div>');
}
function fmExecutivoPainel(m){
  m.classList.add('fme');
  const marca = el('<header class="fme-marca"><img src="./fortemais-logo.png" alt="Fortemais Construtora" width="176" height="40"></header>');
  m.appendChild(marca);
  const abas=[['obras','Obras'],['vendas','Vendas'],['marketing','Marketing'],['ficha','Estimativas'],['licitacoes','Licitações']];
  const secundarias={obra:'obras',demandas:'obras',ferramentas:'obras',carteira:'ficha',fichaCaixa:'ficha',kit:'vendas',leads:'vendas'};
  const inicio=new URLSearchParams(location.search).get('fortemais');
  const rota=filtro.fmExecAba||({previsao:'ficha',estimativas:'ficha'}[inicio]||inicio);
  const atual=abas.some(([k])=>k===rota)||Object.hasOwn(secundarias,rota)?rota:'obras';
  const nav=el('<nav class="fme-abas" aria-label="Fortemais"></nav>');
  for(const [key,t] of abas) {
    const b=fmExecBotao(t,()=>fmExecIr(key));
    b.dataset.execAba=key;
    b.setAttribute('aria-current',key===(secundarias[atual]||atual)?'page':'false');
    nav.appendChild(b);
  }
  marca.appendChild(nav);
  const pane=el('<section class="fme-pane"></section>');m.appendChild(pane);
  switch(atual) {
    case 'demandas': case 'ferramentas':
      pane.appendChild(fmPortfolioVoltar('obras'));
      return atual==='demandas'?fmExecDemandas(pane):fmExecFerramentas(pane);
    case 'carteira': return fmExecCarteira(pane);
    case 'fichaCaixa': return fmExecFicha(pane,true);
    case 'ficha': return fmExecFicha(pane);
    case 'obra': return fmPortfolioObra(pane,filtro.fmExecProjeto);
    case 'leads': return fmComercialLeads(pane,filtro.fmExecProjeto==='todos'?undefined:filtro.fmExecProjeto);
    case 'kit': return fmComercialKit(pane,filtro.fmExecProjeto);
    case 'marketing': return fmPortfolioMarketing(pane);
    case 'licitacoes': return fmPortfolioLicitacoes(pane);
    default: return fmPortfolioLista(pane,atual==='vendas');
  }
}
function fmExecDemandas(m){
  const projetos=fmExecM().projetos(E),estado=E,assinatura=fmExecAssinatura();
  m.appendChild(fmExecCab('Demandas estratégicas','O que precisa da sua decisão, com responsável e prazo.'));
  let editando=null;
  const erro=el('<p role="alert" class="fme-erro" hidden></p>');
  const form=el('<form class="fme-demanda-form" data-fm-pagina="macro"></form>');
  const projetoOpts=[['','Geral'],...projetos.map(p=>[p.key,p.nome])];
  form.append(fmExecCampo('titulo','Problema ou decisão','','text'),fmExecCampo('projeto','Empreendimento','',null,projetoOpts));
  const detalhes=el('<details class="fme-demanda-detalhes"><summary>Prazo, responsável e prioridade</summary><div class="fme-form-grid"></div></details>');
  detalhes.lastChild.append(fmExecCampo('prioridade','Prioridade','Média',null,['Alta','Média','Baixa'].map(v=>[v,v])),fmExecCampo('responsavel','Responsável','','text'),fmExecCampo('prazo','Prazo','','date'));
  const add=el('<button class="btn" type="submit">Adicionar</button>');form.append(add,detalhes);form.querySelector('[name=titulo]').required=true;
  form.oninput=()=>form._fmDirty=true;
  form.onsubmit=e=>{e.preventDefault();try{
    const v=Object.fromEntries([...form.querySelectorAll('[name]')].map(x=>[x.name,String(x.value??'').trim()]));
    if(!v.titulo)throw Error('Informe o problema ou decisão.');if(!['Alta','Média','Baixa'].includes(v.prioridade))throw Error('Escolha a prioridade.');if(v.prazo&&!FortemaisFinance.data(v.prazo))throw Error('Confira o prazo.');
    fmExecGravar(estado,assinatura,e=>{e.fortemaisExecutivo.demandas??=[];if(editando){const x=e.fortemaisExecutivo.demandas.find(x=>x.id===editando);if(!x)throw Error('Demanda não localizada.');Object.assign(x,v,{atualizadaEm:new Date().toISOString()})}else e.fortemaisExecutivo.demandas.push({...v,id:uid(),status:'Aberta',criadaEm:new Date().toISOString()})});form._fmDirty=false;tela();
  }catch(e){erro.hidden=false;erro.textContent=e.message}};
  m.append(form,erro);const cancelar=fmExecBotao('Cancelar',()=>{form._fmDirty=false;tela()});cancelar.hidden=true;form.appendChild(cancelar);
  const filtros=el('<div class="fme-filtros"></div>');
  filtros.append(fmExecCampo('situacao','Situação',filtro.fmMacroStatus||'Aberta',null,['Todas','Aberta','Resolvida'].map(v=>[v,v])),fmExecCampo('prioridadeFiltro','Prioridade',filtro.fmMacroPrioridade||'Todas',null,['Todas','Alta','Média','Baixa'].map(v=>[v,v])),fmExecCampo('projetoFiltro','Empreendimento',filtro.fmMacroProjeto||'*',null,[['*','Todos'],...projetoOpts]));
  m.appendChild(filtros);const lista=el('<div class="fme-demandas"></div>');m.appendChild(lista);
  const desenhar=()=>{
    const st=filtros.querySelector('[name=situacao]').value,pr=filtros.querySelector('[name=prioridadeFiltro]').value,proj=filtros.querySelector('[name=projetoFiltro]').value;
    filtro.fmMacroStatus=st;filtro.fmMacroPrioridade=pr;filtro.fmMacroProjeto=proj;lista.replaceChildren();
    const itens=(E.fortemaisExecutivo?.demandas||[]).filter(x=>(st==='Todas'||x.status===st)&&(pr==='Todas'||x.prioridade===pr)&&(proj==='*'||x.projeto===proj));
    if(!itens.length)lista.appendChild(el('<p class="fme-vazio">Nenhuma demanda nesta visão.</p>'));
    for(const d of itens){
      const nome=projetos.find(p=>p.key===d.projeto||p.emp&&'emp:'+p.emp.id===d.projeto)?.nome||(d.projeto?'Empreendimento não localizado':'Geral');
      const row=el('<article class="fme-demanda"><div><strong>'+esc(d.titulo)+'</strong><p>'+esc([nome,d.prioridade,d.responsavel||'Sem responsável',d.prazo?fmtDataAno(d.prazo):'Sem prazo'].join(' · '))+'</p></div><span class="fme-tag">'+esc(d.status)+'</span></article>');
      if(d.prazo&&d.prazo<hoje()&&d.status==='Aberta')row.appendChild(el('<span class="fme-erro">Prazo vencido</span>'));
      row.appendChild(fmExecBotao('Editar',()=>{if(form._fmDirty){erro.hidden=false;erro.textContent='Conclua a edição atual antes de abrir outra demanda.';return}editando=d.id;detalhes.open=true;cancelar.hidden=false;for(const c of form.querySelectorAll('[name]'))c.value=d[c.name]||'';add.textContent='Salvar demanda';form.querySelector('[name=titulo]').focus();form._fmDirty=true;}));
      row.appendChild(fmExecBotao(d.status==='Aberta'?'Resolver':'Reabrir',()=>{if(form._fmDirty){erro.hidden=false;erro.textContent='Conclua a criação antes de alterar outra demanda.';return}try{fmExecGravar(estado,assinatura,e=>{const x=e.fortemaisExecutivo.demandas.find(x=>x.id===d.id);x.status=d.status==='Aberta'?'Resolvida':'Aberta';x.atualizadaEm=new Date().toISOString()});tela()}catch(e){erro.hidden=false;erro.textContent=e.message}}));lista.appendChild(row);
    }
  };filtros.onchange=desenhar;desenhar();
}
function fmExecFerramentas(m){
  m.appendChild(fmExecCab('Ferramentas de obra','Quantidades líquidas, perdas e uma lista objetiva de compra.'));
  const nav=el('<div class="fme-abas" aria-label="Calculadoras"></div>'),area=el('<div class="fme-calculadora"></div>');m.append(nav,area);
  const drafts=filtro.fmExecFerramentas||(filtro.fmExecFerramentas={laje:{modo:'medidas',tipo:'macica',perda:10,concreto:'usinado'},tapume:{altura:2.2,espacamento:2.2,material:'osb',perda:10,travessas:3,fixadores:12,fechado:'nao'}});
  drafts.tijolo??={material:'tijolo',pecaComprimento:19,pecaAltura:19,junta:1,aberturas:0,perda:10};
  drafts.bloco??={material:'bloco',pecaComprimento:39,pecaAltura:19,junta:1,aberturas:0,perda:10};
  function abrir(tipo){
    nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tipo)));area.replaceChildren();
    const form=el('<form class="fme-inputs"></form>'),result=el('<section class="fme-resultados" aria-live="polite" aria-label="Resultado e compras"></section>');area.append(form,result);
    const dados=drafts[tipo],add=(k,t,tipo='number',opts)=>{const c=fmExecCampo(k,t,dados[k],tipo,opts);form.appendChild(c);return c};
    if(tipo==='laje'){
      add('modo','Área por',null,[['medidas','Largura × comprimento'],['area','Área em m²']]);add('largura','Largura (m)');add('comprimento','Comprimento / vão (m)');add('area','Área (m²)');
      add('tipo','Tipo de laje',null,[['macica','Maciça'],['h8','Treliçada H8'],['h12','Treliçada H12']]);add('espessura','Espessura da laje / capa treliçada (cm)');add('perda','Perda (%)');
      add('consumo','Concreto do fabricante (m³/m²)');add('intereixo','Intereixo das vigotas (m)');add('enchimentos','Enchimentos do fornecedor (un/m²)');add('aco','Aço / malha do projeto (kg/m²)');
      add('concreto','Compra do concreto',null,[['usinado','Concreto usinado'],['dosado','Dosagem aprovada na obra']]);add('cimento','Cimento por m³ de concreto (kg)');add('areia','Areia por m³ de concreto (m³)');add('brita','Brita por m³ de concreto (m³)');
    }else if(tipo==='tapume'){
      add('comprimento','Comprimento / perímetro (m)');add('altura','Altura (m)');add('material','Material',null,[['osb','OSB / madeirite 2,20 × 1,10 m'],['metal','Telha metálica']]);add('larguraUtil','Largura útil da telha (m)');add('alturaTelha','Comprimento da telha (m)');add('espacamento','Espaçamento entre postes (m)');add('fechado','Traçado',null,[['nao','Trecho aberto'],['sim','Perímetro fechado']]);add('perda','Perda (%)');add('travessas','Linhas de travessas');add('fixadores','Fixadores por chapa (estimativa)');
    }else{
      add('largura','Comprimento total das paredes (m)');add('altura','Altura das paredes (m)');
      add('pecaComprimento','Comprimento da peça (cm)');add('pecaAltura','Altura da peça (cm)');
      add('aberturas','Portas e janelas — área a descontar (m²)');add('junta','Junta de assentamento (cm)');add('perda','Perda (%)');
    }
    const ajustes=el('<details class="fme-ajustes fme-amplo"><summary>Ajustar parâmetros</summary><p class="fme-nota fme-parametros"></p><div class="fme-form-grid"></div></details>');
    const secundarios=tipo==='laje'?['modo','perda','aco','concreto','cimento','areia','brita']:tipo==='tapume'?['espacamento','fechado','perda','travessas','fixadores']:['junta','perda'];
    for(const k of secundarios)ajustes.lastChild.appendChild(form.querySelector('[name='+k+']').closest('label'));form.appendChild(ajustes);
    const padroes=el('<p class="fme-nota fme-amplo fme-padroes"></p>');form.insertBefore(padroes,ajustes);
    const atualizar=()=>{
      for(const x of form.querySelectorAll('[name]'))dados[x.name]=x.value;
      const mostrar=(k,ok)=>{form.querySelector('[name='+k+']').closest('label').hidden=!ok};
      if(tipo==='laje'){mostrar('area',dados.modo==='area');mostrar('largura',dados.modo!=='area');mostrar('comprimento',dados.modo!=='area');for(const k of ['consumo','intereixo','enchimentos'])mostrar(k,dados.tipo!=='macica');for(const k of ['cimento','areia','brita'])mostrar(k,dados.concreto==='dosado');}
      else if(tipo==='tapume')for(const k of ['larguraUtil','alturaTelha'])mostrar(k,dados.material==='metal');
      padroes.textContent=tipo==='laje'?'Perda: '+dados.perda+'% · '+(dados.concreto==='usinado'?'concreto usinado':'dosagem na obra')+'. Ajuste abaixo se precisar.':tipo==='tapume'?'Perda: '+dados.perda+'% · postes a cada '+dados.espacamento+' m · '+dados.travessas+' travessas · '+dados.fixadores+' fixadores/chapa · '+(dados.fechado==='sim'?'perímetro fechado':'trecho aberto')+'.':'Junta: '+dados.junta+' cm · perda: '+dados.perda+'%. Confira a face de assentamento da peça e ajuste as medidas.';
      try{
        const r=fmExecM()[['tijolo','bloco'].includes(tipo)?'alvenaria':tipo](dados);result.innerHTML='<h3>O que comprar</h3><p><b>'+fmExecNum(r.area)+' m²</b> · perda de '+fmExecNum(r.perda)+'%'+(r.volume!=null?' · concreto líquido '+fmExecNum(r.volume)+' m³':'')+'</p>';
        const tabela=el('<table><thead><tr><th>Material</th><th>Líquido</th><th>Perda</th><th>Comprar</th></tr></thead><tbody></tbody></table>');
        for(const x of r.compras){const row=document.createElement('tr');row.innerHTML='<th>'+esc(x.nome)+'</th><td>'+fmExecNum(x.liquido)+'</td><td>+'+fmExecNum(x.compra-x.liquido)+'</td><td><b>'+fmExecNum(x.compra)+' '+x.un+'</b></td>';tabela.lastChild.appendChild(row);}
        result.appendChild(tabela);for(const p of r.pendencias)result.appendChild(el('<p class="fme-nota">'+esc(p)+'</p>'));
        const memoria=tipo==='laje'?'Maciça: área × espessura ÷ 100. Treliçada: área × consumo informado pelo fabricante, incluindo nervuras e capa. Vigotas: área ÷ intereixo; conferir comprimentos no projeto.':tipo==='tapume'?'Chapas em pé: arredondamento por largura e altura, sem presumir reaproveitamento de recortes. Postes: comprimento ÷ espaçamento, arredondado para cima; mais um no trecho aberto. Perdas e arredondamento entram na compra.':'Peças = área líquida ÷ [(comprimento da peça + junta) × (altura da peça + junta)], em metros. Arredondamento para cima antes e depois da perda. Não inclui argamassa, meios-blocos, canaletas ou vergas.';
        result.appendChild(el('<p class="fme-nota">'+memoria+'</p>'));
      }catch(e){result.innerHTML='<h3>O que comprar</h3><p class="fme-nota">'+esc(e.message)+'</p>';}
      result.appendChild(el('<p class="fme-nota">Estimativa de quantitativos. Bitolas, vãos, escoramento, fixação e resistência do concreto devem seguir o projeto e o fornecedor.</p>'));
    };
    form.oninput=atualizar;form.onchange=atualizar;form.onsubmit=e=>e.preventDefault();atualizar();
  }
  for(const [id,nome] of [['laje','Laje'],['tapume','Tapume'],['tijolo','Tijolo'],['bloco','Bloco']]){const b=fmExecBotao(nome,()=>abrir(id));b.dataset.tool=id;nav.appendChild(b)}abrir('laje');
}
function fmExecKpi(t,v,nota){return el('<div class="fme-kpi"><span>'+esc(t)+'</span><strong class="'+(typeof v==='number'&&v<0?'fme-negativo':'')+'">'+esc(v)+'</strong><small>'+esc(nota)+'</small></div>');}
function fmExecCarteira(m){
  const dados=fmExecM().carteira(E),cab=fmExecCab('Carteira de empreendimentos','Capital, vendas e resultado previsto por obra.');
  cab.appendChild(fmExecBotao('+ Empreendimento',()=>fmExecIr('ficha','novo'),false));m.appendChild(cab);
  const avisos=dados.linhas.flatMap(x=>x.r.alertas.map(t=>x.nome+': '+t));
  for(const p of dados.linhas){const residual=p.f.patrimonial?.aporteResidual??p.emp?.aporteResidual;if(p.r.vgv!==null&&Number(residual)>p.r.vgv)avisos.push(p.nome+': aporte residual maior que o VGV.');}
  const semelhantes=dados.linhas.filter((p,i,ls)=>ls.some((q,j)=>j<i&&normaliza(p.nome)===normaliza(q.nome)));
  if(semelhantes.length)avisos.unshift('Há nomes repetidos. Confira o vínculo entre os cadastros antes de consolidar os totais.');
  if(avisos.length){const box=el('<details class="fme-alertas"><summary>'+avisos.length+(avisos.length===1?' ponto':' pontos')+' para conferir</summary></details>');for(const a of avisos)box.appendChild(el('<p>'+esc(a)+'</p>'));m.appendChild(box)}
  const kpis=el('<div class="fme-kpis" aria-label="Indicadores financeiros"></div>');
  for(const [k,t,fmt,nota] of [['vgv','VGV Total',fmExecDin,'Valor de venda'],['capital','Capital Alocado',fmExecDin,'Capital informado'],['lucro','Lucro Previsto',fmExecDin,'Após custos e encargos'],['margem','Margem Média',fmExecPct,'Ponderada pelo VGV'],['roi','ROI Consolidado',fmExecPct,'Lucro ÷ capital'],['tir','TIR Ponderada',fmExecPct,'Anual · peso pelo capital']]){
    const x=dados[k];kpis.appendChild(fmExecKpi(t,fmt(x.valor),nota+' · '+x.n+'/'+x.total+' preenchidos'));
  }m.appendChild(kpis);
  m.appendChild(el('<p class="fme-nota">Totais parciais usam apenas valores informados. Margem, ROI e TIR consideram os projetos com base completa para cada indicador. A TIR ponderada é uma média das taxas, não a TIR do fluxo consolidado.</p>'));
  if(!dados.linhas.length)m.appendChild(el('<p class="fme-vazio">Cadastre o primeiro empreendimento. Você pode preencher os valores aos poucos.</p>'));
  else {
    const wrap=el('<div class="fme-tabela" tabindex="0" role="region" aria-label="Carteira de empreendimentos"></div>');
    const tab=el('<table><thead><tr>'+['Empreendimento','Status','VGV','Capital alocado','Lucro previsto','Margem','ROI','TIR a.a.','Vendido','A receber'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody></tbody></table>');
    for(const p of dados.linhas){const r=p.r,row=document.createElement('tr'),nome=document.createElement('td');nome.appendChild(fmExecBotao(p.f.nome||p.nome,()=>fmExecIr('ficha',p.key)));row.appendChild(nome);for(const t of [p.f.status||p.status,fmExecDin(r.vgv),fmExecDin(r.capital),fmExecDin(r.lucro),fmExecPct(r.margem),fmExecPct(r.roi),fmExecPct(r.tir),fmExecPct(r.vendido),fmExecDin(r.saldoReceber)]){const td=document.createElement('td');td.textContent=t;row.appendChild(td)}tab.lastChild.appendChild(row)}wrap.appendChild(tab);m.appendChild(wrap);
  }
  m.appendChild(fmExecCab('Casas por etapa de venda','Situação comercial por empreendimento e casas cadastradas no patrimônio.',true));
  const funil=el('<div class="fme-funil"></div>');
  const statuses=[...new Set(['Em planejamento','Em andamento','Disponível','Em negociação','Vendida','Concluída',...dados.linhas.map(p=>p.f.status||p.status)])];
  for(const s of statuses)funil.appendChild(el('<span class="fme-tag">'+esc(s)+' · '+dados.linhas.filter(p=>(p.f.status||p.status)===s).length+'</span>'));m.appendChild(funil);
  const casas=el('<div class="fme-casas"></div>');
  for(const x of E.casas||[])casas.appendChild(el('<article class="fme-casa"><h3>'+esc(x.nome||'Casa sem nome')+'</h3><p>VGV <b>'+fmExecDin(fmExecM().n(x.vgv))+'</b></p><p>Aporte '+fmExecDin(fmExecM().n(x.aporte))+' · restante '+fmExecDin(fmExecM().n(x.restante))+'</p></article>'));m.appendChild(casas);
  if(!(E.casas||[]).length)m.appendChild(el('<p class="fme-nota">Nenhuma casa cadastrada em Caixa e VGV. Os empreendimentos permanecem na carteira acima.</p>'));
  m.appendChild(el('<p class="fme-nota">Casas patrimoniais não são somadas novamente aos indicadores da carteira. Compras, documentos, fotos, simulações e tarefas antigas continuam preservados.</p>'));
}
// As imagens novas ficam no rascunho até Salvar ficha. O PDF também aceita
// imagens desse rascunho. Na ficha persistem só os IDs, nunca o arquivo ou uma URL.
async function fmExecPrepararImagem(arquivo) {
  if(!['image/jpeg','image/png','image/webp'].includes(arquivo.type))
    throw Error('Escolha uma perspectiva 3D em JPG, PNG ou WebP.');
  if(arquivo.size>LIMITE_ARQ)throw Error('Cada imagem pode ter até 25 MB.');
  const url=URL.createObjectURL(arquivo);
  try {
    const imagem=new Image();
    imagem.src=url;
    try {await imagem.decode()}catch{throw Error('Não foi possível ler a imagem. Escolha outro JPG, PNG ou WebP.')}
    const k=Math.min(1,2200/Math.max(imagem.naturalWidth,imagem.naturalHeight));
    const tela=document.createElement('canvas');
    tela.width=Math.max(1,Math.round(imagem.naturalWidth*k));
    tela.height=Math.max(1,Math.round(imagem.naturalHeight*k));
    const g=tela.getContext('2d');
    g.fillStyle='white';g.fillRect(0,0,tela.width,tela.height);
    g.drawImage(imagem,0,0,tela.width,tela.height);
    const jpg=await new Promise(ok=>tela.toBlob(ok,'image/jpeg',.92));
    if(!jpg)throw Error('Não foi possível preparar esta imagem.');
    return new File([jpg],arquivo.name.replace(/\.[^.]*$/,'')+'.jpg',{type:'image/jpeg'});
  }finally{URL.revokeObjectURL(url)}
}
function fmExecGaleria(f,projeto,aoMudar) {
  const referencia=({id,nome,ampliar})=>ampliar===true?{id,nome,ampliar:true}:{id,nome};
  let itens=(f.imagens3d||[]).map(referencia);
  const sec=el(`<details class="fme-imagens" hidden><summary>Fotos e perspectivas</summary>
    <input type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Escolher imagens 3D" hidden>
    <div class="fme-fotos"></div><p class="fme-nota" role="status"></p></details>`);
  const campo=sec.querySelector('input'), grade=sec.querySelector('.fme-fotos'),aviso=sec.querySelector('p');
  const abrir=fmExecBotao('Adicionar 3D',()=>campo.click());
  abrir.title='Adicionar imagens da obra em JPG, PNG ou WebP';
  const urls=new Set();
  function liberar() {for(const url of urls)URL.revokeObjectURL(url);urls.clear()}
  let indice;
  async function arquivo(item) {
    if(item.arquivo)return item.arquivo;
    if(!projeto||!item.id)throw Error('Confira as imagens deste empreendimento.');
    indice??=arqPor('fm3d:'+projeto);
    try {
      const reg=(await indice).find(x=>x.id===item.id);
      if(!reg)throw Error();
      let blob=reg.blob;
      if(!blob){
        const url=await arqUrlDe(reg.id,false);
        try{
          const resposta=await fetch(url);
          if(!resposta.ok)throw Error();
          blob=await resposta.blob();
        }finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url)}
      }
      if(blob.type!=='image/jpeg'||blob.size>LIMITE_ARQ)throw Error();
      item.arquivo=blob;
      return blob;
    }catch{
      indice=null;
      throw Error('Não foi possível carregar o 3D “'+item.nome+'”. Confira a conexão ou retire a imagem da ficha para exportar sem ela.');
    }
  }
  let ocupado=false;
  function mensagem(t,erro=false) {
    sec.hidden=!itens.length&&!t;
    if(erro)sec.open=true;
    aviso.textContent=t;
    aviso.classList.toggle('fme-pendente',erro);
  }
  function travar(valor) {
    ocupado=valor;
    abrir.disabled=valor;
    for(const b of grade.querySelectorAll('button'))b.disabled=valor;
  }
  function desenhar() {
    liberar();grade.replaceChildren();
    sec.querySelector('summary').textContent='Fotos e perspectivas · '+itens.length;
    mensagem(itens.length?'A primeira imagem será a capa. As demais entram no relatório interno de Estimativas. Salve para manter a seleção.':'');
    itens.forEach((item,i)=>{
      const fig=el('<figure><img><figcaption></figcaption></figure>');
      const img=fig.querySelector('img');img.alt=item.nome;
      fig.querySelector('figcaption').textContent=i?'Vista '+(i+1):'Capa';
      if(i)fig.appendChild(fmExecBotao('Usar na capa',()=>{
        itens.splice(i,1);itens.unshift(item);desenhar();aoMudar();
      }));
      else {
        const ampliar=fmExecBotao('Ampliar capa',()=>{
          item.ampliar=!item.ampliar;
          atualizarZoom();aoMudar();
        });
        function atualizarZoom(){
          ampliar.setAttribute('aria-pressed',String(!!item.ampliar));
          ampliar.textContent=item.ampliar?'Restaurar enquadramento':'Ampliar capa';
          img.classList.toggle('fmp-ampliada',!!item.ampliar);
        }
        atualizarZoom();fig.appendChild(ampliar);
      }
      const remover=fmExecBotao('Retirar',()=>{itens.splice(i,1);desenhar();aoMudar()});
      remover.setAttribute('aria-label','Retirar '+item.nome+' da ficha');
      fig.appendChild(remover);grade.appendChild(fig);
      arquivo(item).then(blob=>{
        if(!img.isConnected)return;
        const url=URL.createObjectURL(blob);urls.add(url);
        img.onload=img.onerror=()=>{URL.revokeObjectURL(url);urls.delete(url)};
        img.src=url;
      }).catch(e=>{if(img.isConnected)mensagem(e.message,true)});
    });
  }
  campo.oninput=e=>e.stopPropagation();
  campo.onchange=async e=>{
    e.stopPropagation();
    const lista=[...campo.files];campo.value='';
    if(!lista.length||ocupado)return;
    sec.open=true;travar(true);mensagem('Preparando imagens…');
    try{
      const novas=[];
      for(const file of lista) {
        const jpg=await fmExecPrepararImagem(file);
        novas.push({nome:jpg.name,arquivo:jpg});
      }
      itens.push(...novas);desenhar();aoMudar();
    }catch(e){mensagem(e.message,true)}finally{travar(false)}
  };
  desenhar();
  return {sec,abrir,travar,get ocupado(){return ocupado},get pendente(){return itens.some(x=>!x.id)},
    refs:()=>itens.map(referencia),
    async anexar(destino) {
      for(const item of itens)if(!item.id){
        const gravado=await arqAdd('fm3d:'+destino,item.arquivo);
        item.id=gravado.id;
      }
    },
    async imagens(){
      const imagens=[];
      for(const [i,item] of itens.entries()){
        const blob=await arquivo(item);
        imagens.push({dados:new Uint8Array(await blob.arrayBuffer()),tipo:'jpg',legenda:'Perspectiva '+String(i+1).padStart(2,'0')});
      }
      return imagens;
    }
  };
}
async function fmExecBaixarPDF(ficha,cenario,galeria) {
  const [{relatorio},marca,imagens]=await Promise.all([
    import('./fortemais-relatorio.mjs?v=ba58f3c11045'),
    fetch(new URL('./fortemais-logo.png',location.href)),
    galeria.imagens()
  ]);
  if(!marca.ok)throw Error('Não foi possível abrir a marca da Fortemais.');
  const em=hoje();
  const pdf=await relatorio({modelo:fmExecM(),ficha,cenario,em,logo:new Uint8Array(await marca.arrayBuffer()),imagens});
  const nome=ficha.nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').slice(0,65);
  baixarBlob(new Blob([pdf],{type:'application/pdf'}),'Fortemais-'+(nome||'obra')+'-previsao-'+cenario+'-'+em+'.pdf');
}

function fmExecFicha(m,somenteCaixa=false){
  const projetos=somenteCaixa?fmExecM().projetosCaixa(E):fmExecM().projetos(E);
  const alvo=filtro.fmExecProjeto;
  const p=alvo==='novo'?null:projetos.find(x=>x.key===alvo)??(somenteCaixa?null:projetos[0]);
  const key=p?.key||'novo';
  if(somenteCaixa&&!p&&alvo!=='novo'){
    m.appendChild(el('<p class="fme-vazio">Cadastro de Caixa e VGV não localizado.</p>'));
    return;
  }
  const estado=E,assinatura=fmExecAssinatura(),f=p?fmExecM().ficha(E,p):{nome:'',status:'Em planejamento',outros:0,documentacao:0,documentacaoTipo:'valor',investidores:[],custosAdicionais:[],distribuicaoModo:'percentual',comissao:0,imposto:0,comissaoTipo:'pct',impostoTipo:'pct',fluxos:[]};
  const cab = el('<div class="fme-cab"><h1>Estimativas</h1></div>');
  m.appendChild(cab);
  if(somenteCaixa){
    cab.firstChild.textContent='Caixa e VGV';
    cab.appendChild(fmExecBotao('← Caixa e VGV',()=>{
      if(!fmPodeNavegar())return;
      filtro.fmExecAba='obras';delete filtro.fmExecProjeto;
      irTela('caixavgv');
    }));
  }else{
    const seletor=fmExecCampo('projetoSelecionado','Empreendimento',p?.key||'novo',null,[...projetos.map(x=>[x.key,x.nome]),['novo','+ Novo empreendimento']]);
    seletor.querySelector('select').onchange=e=>{if(fmPodeNavegar())fmExecIr('ficha',e.target.value);else e.target.value=key};cab.appendChild(seletor);
    fmPortfolioResumoEstimativa(m,p);
  }
  const form=el('<form class="fme-ficha" data-fm-pagina="executivo"></form>');m.appendChild(form);
  const grid=el('<div class="fme-ficha-layout"></div>'),inputs=el('<div></div>'),result=el('<aside class="fme-resultados" aria-label="Retornos previstos" aria-live="polite"></aside>');grid.append(inputs,result);form.appendChild(grid);
  const galeria=fmExecGaleria(f,p?.key,mudou);
  const ferramentas=el('<div class="fme-exportar"></div>');
  const icone=d=>el('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>');
  galeria.abrir.insertBefore(icone('M4 8v12h16v-8M4 8V4h8M4 16l5-5 6 6 2-2 3 3M18 2v7M14.5 5.5h7'),galeria.abrir.firstChild);
  const exportar=fmExecBotao('Salvar PDF',exportarPDF,false);
  exportar.insertBefore(icone('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'),exportar.firstChild);
  exportar.dataset.fmePdf='';exportar.title='Baixar o relatório do cenário atual sem alterar a ficha';
  ferramentas.append(galeria.abrir,exportar);cab.appendChild(ferramentas);
  const informacaoPDF=el('<p class="fme-nota fme-info-pdf" role="status" hidden></p>');
  form.insertBefore(informacaoPDF,grid);
  form.insertBefore(galeria.sec,grid);
  const identidade=el('<div class="fme-projeto fme-form-grid"></div>');form.insertBefore(identidade,grid);
  const status=[...new Set(['Em planejamento','Em andamento','Parada','Concluída',f.status].filter(Boolean))];
  identidade.append(fmExecCampo('nome','Nome da obra',f.nome,'text'),fmExecCampo('status','Status',f.status,null,status.map(x=>[x,x])),fmExecCampo('meses','Prazo (meses)',f.meses));
  const campos=el(`<section class="fme-orcamento">
    <div class="fme-section-head"><h3>Valores do projeto</h3></div>
    <div class="fme-custo-head" aria-hidden="true"><span>Descrição</span><span>%<span> da venda</span></span><span>Valor (R$)</span></div>
    <div class="fme-custos-fixos"></div><div class="fme-custos-extras"></div>
    <div class="fme-custo-total"><strong>Custo total</strong><output></output></div>
  </section>`);
  inputs.appendChild(campos);
  const fixos=campos.querySelector('.fme-custos-fixos'),extras=campos.querySelector('.fme-custos-extras');
  const custosArquivados=structuredClone(f.custosArquivados||[]),investidoresArquivados=structuredClone(f.investidoresArquivados||[]);
  // Fixar em reais na abertura os custos que a versão anterior permitia indexar.
  // O registro de origem permanece no histórico quando a ficha é salva.
  const anteriores=fmExecM().custos(f);
  const indexados=new Set(['documentacao','comissao','imposto']);
  const convertidos=anteriores.filter(x=>x.tipo==='pct'&&!indexados.has(x.id));
  function lerLinha(row) {
    const tipo = row.dataset.tipoAtual;
    return {tipo,valor:fmExecValor(row.querySelector('[data-financeiro='+tipo+']'))};
  }
  function lerExtra(row) {
    return {id:row.dataset.id,nome:row.querySelector('[name=extraNome]').value.trim(),...lerLinha(row)};
  }
  function linhaCusto(k,t,v,tipo='valor',id) {
    const extra = id !== undefined, temTaxa=indexados.has(k);
    if(!temTaxa && tipo==='pct') {
      v=convertidos.find(x=>x.id===(extra?'extra:'+id:k))?.dinheiro;
      tipo='valor';
    }
    const row=el('<div class="fme-custo-row"><div class="fme-custo-label"></div></div>');
    row.dataset.custo=extra?'extra:'+id:k;
    row.dataset.tipoAtual=tipo;
    const rotulo = extra ? 'Custo adicional' : t;
    const reais=fmExecValorCampo(extra?'extraValor':k,rotulo+' em reais',tipo==='valor'?v:null);
    const taxa=temTaxa?fmExecValorCampo(k+'Pct',rotulo+' em % da venda',tipo==='pct'?v:null,'pct'):null;
    reais.classList.add('fme-cifra');
    if(taxa)taxa.classList.add('fme-taxa');
    for(const campo of [reais,taxa].filter(Boolean)) {
      const input=campo.querySelector('input');
      input.placeholder='–';
      input.setAttribute('aria-describedby','fme-base-ajuda');
    }
    if(extra) {
      row.classList.add('fme-custo-custom');
      row.dataset.id=id;
      const nome=fmExecCampo('extraNome','Nome do custo',t,'text');
      nome.querySelector('input').placeholder='Nome do custo';
      const retirar=fmExecBotao('×',()=>{
        custosArquivados.push({...lerExtra(row),arquivadoEm:new Date().toISOString()});
        row.remove();mudou();
      });
      retirar.title='Retirar custo';
      retirar.setAttribute('aria-label','Retirar custo adicional');
      row.firstChild.append(nome,retirar);
    } else row.firstChild.textContent=t;
    if(taxa)row.appendChild(taxa);
    row.appendChild(reais);
    (extra?extras:fixos).appendChild(row);
    return row;
  }
  const linhaVenda=linhaCusto('vgv','Venda',f.vgv);
  linhaCusto('terreno','Terreno',f.terreno,f.terrenoTipo);
  linhaCusto('obra','Construção',f.obra,f.obraTipo);
  linhaCusto('documentacao','Documentação',f.documentacao!==undefined?f.documentacao:(f.documentacaoPct??0),f.documentacao!==undefined?(f.documentacaoTipo||'valor'):'pct');
  linhaCusto('comissao','Comissão',f.comissao,f.comissaoTipo||'pct');
  linhaCusto('imposto','Impostos',f.imposto,f.impostoTipo||'pct');
  linhaCusto('outros','Outros custos',f.outros,f.outrosTipo);
  for(const x of f.custosAdicionais||[])linhaCusto('extra',x.nome,x.valor,x.tipo,x.id);
  campos.appendChild(fmExecBotao('+ Adicionar custo',()=>{
    const row=linhaCusto('extra','',null,'valor',uid());
    mudou();row.querySelector('[name=extraNome]').focus();
  }));
  if(f.precoAnuncio!=null&&f.precoAnuncio!==f.vgv){
    campos.appendChild(fmExecBotao('Usar preço anunciado · '+fmExecDin(f.precoAnuncio),()=>{
      linhaVenda.querySelector('[name=vgv]').value=fmExecFormatar(f.precoAnuncio,'valor');
      mudou();
    }));
  }
  if(f.areas?.length){
    const orc=fmPortfolioTotais(f.areas);
    if(orc.orcado!=null) {
      const aplicar=fmExecBotao('Usar orçamento de Obras',()=>{
        for(const k of ['terreno','obra'])if(orc[k]!=null)fixos.querySelector('[name='+k+']').value=fmExecFormatar(orc[k],'valor');
        mudou();
      });
      campos.append(aplicar,el('<p class="fme-nota">Substitui no rascunho apenas '+[orc.terreno!=null?'terreno ('+fmExecDin(orc.terreno)+')':'',orc.obra!=null?'construção ('+fmExecDin(orc.obra)+')':''].filter(Boolean).join(' e ')+'. Confira os valores antes de salvar.</p>'));
    }
  }
  const resumoCustos=el('<p id="fme-base-ajuda" class="fme-nota fme-resumo-custos"></p>');
  campos.appendChild(resumoCustos);
  const investimentoSec=el('<details class="fme-complementar fme-investimento"><summary>Capital e início do investimento</summary><div class="fme-form-grid"></div><p class="fme-nota"></p></details>');
  investimentoSec.querySelector('.fme-form-grid').append(fmExecValorCampo('capitalEstimado','Capital investido (R$)',f.capitalEstimado),fmExecCampo('inicioInvestimento','Data inicial do investimento',f.inicioInvestimento||'','date'));
  inputs.appendChild(investimentoSec);
  const complementar=el('<details class="fme-complementar"><summary>Complementar análise <small>Fluxos, andamento e patrimônio</small></summary><div class="fme-complemento"></div></details>');inputs.appendChild(complementar);
  const extra=complementar.lastChild;
  const fluxoSec=el('<section class="fme-bloco"><h3>Capital e fluxos</h3><p class="fme-nota">Aportes por sócio e recebimentos líquidos ao capital, após todos os custos. A TIR usa as datas informadas, base de 365 dias. Não some venda bruta e devolução de capital como dois recebimentos.</p><div class="fme-fluxos"></div></section>');extra.appendChild(fluxoSec);
  const linhas=fluxoSec.querySelector('.fme-fluxos');
  function fluxoRow(x){
    const row=el('<div class="fme-fluxo"></div>');row.dataset.id=x.id||uid();
    row.append(fmExecCampo('tipoFluxo','Movimento',x.tipo||'aporte',null,[['aporte','Aporte'],['recebimento','Recebimento líquido']]),fmExecCampo('socioFluxo','Sócio / origem',x.socio||'','text'),fmExecCampo('dataFluxo','Data',x.data||'','date'),fmExecValorCampo('valorFluxo','Valor (R$)',x.valor));
    const origem = row.querySelector('[name=socioFluxo]').closest('label');
    const vinculado = fmExecCampo('investidorFluxo','Investidor',x.investidorId || '',null,[
      ['', 'Sem vínculo'], ...(x.investidorId ? [[x.investidorId,x.socio || 'Investidor']] : [])
    ]);
    row.insertBefore(vinculado, origem);
    row.appendChild(fmExecBotao('Retirar',()=>{row.remove();mudou()}));linhas.appendChild(row);
  }
  for(const x of f.fluxos||[])fluxoRow(x);
  fluxoSec.appendChild(fmExecBotao('+ Fluxo',()=>{fluxoRow({});mudou();linhas.lastChild.querySelector('input').focus()}));
  const realizado=el('<section class="fme-bloco"><h3>Realizado e comercial · opcional</h3><div class="fme-form-grid"></div></section>');
  for(const [k,t] of [['realizado','Custo realizado total (R$)'],['executado','Execução física (%)'],['vendido','Vendido (% do VGV)'],['saldoReceber','Saldo contratual a receber (R$)']])realizado.lastChild.appendChild(fmExecValorCampo(k,t,f[k],['executado','vendido'].includes(k)?'pct':'valor'));extra.appendChild(realizado);
  if(f.areas?.length && fmPortfolioTotais(f.areas).realizado!=null){
    const campo=realizado.querySelector('[name=realizado]');
    campo.readOnly=true;campo.closest('label').querySelector('span').textContent='Realizado por área · editar em Obras';
  }
  extra.appendChild(el('<p class="fme-nota">Saldo a receber é informado separadamente: recebimentos líquidos aos sócios não equivalem aos pagamentos dos compradores. O realizado não substitui automaticamente o orçamento.</p>'));
  let vinculo;
  if(p?.obra){
    const usados=new Set(Object.entries(E.fortemaisExecutivo?.vinculos||{}).filter(([id])=>id!==p.obra.id).map(([,v])=>v));
    const portfolio=E.fortemaisExecutivo?.portfolio;
    const elegiveis=(E.empreend||[]).filter(x=>!usados.has(x.id)&&(!portfolio||portfolio.includes('emp:'+x.id)||x.id===p.emp?.id));
    const opcoes=[['','Sem cadastro anterior em Caixa e VGV'],...elegiveis.map(x=>[x.id,x.nome||'Sem nome'])];
    const detalhe=el('<details class="fme-bloco"><summary>Vincular cadastro anterior de Caixa e VGV</summary><p class="fme-nota">Selecione apenas se for o mesmo empreendimento. Os registros originais serão preservados; esta ficha passa a definir os valores exibidos nas duas áreas.</p></details>');
    vinculo=fmExecCampo('vinculo','Cadastro correspondente',p.emp?.id||'',null,opcoes);detalhe.appendChild(vinculo);extra.appendChild(detalhe);
  }
  const patrimonial=el('<details class="fme-bloco"><summary>Valores patrimoniais de Caixa e VGV</summary><p class="fme-nota">Compromissos patrimoniais. Aporte total contratado não substitui o capital dos fluxos usado no ROI.</p><div class="fme-form-grid"></div></details>');
  for(const [k,t] of [['aporteTotal','Aporte total contratado (R$)'],['aporteResidual','Aporte ainda a fazer (R$)'],['previsao','Previsão patrimonial de recebimento (R$)']])patrimonial.lastChild.appendChild(fmExecCampo('cx_'+k,t,f.patrimonial?.[k]??p?.emp?.[k]));extra.appendChild(patrimonial);
  const investidoresSec=el(`<section class="fme-investidores">
    <div class="fme-section-head">
      <div><h3>Investidores</h3><span class="fme-simulacao" hidden></span></div>
      <div class="fme-invest-toolbar"></div>
    </div>
    <div class="fme-invest-head" aria-hidden="true"><span>Investidor</span><span>Aporte (R$)</span><span>Cota (%)</span><span>Lucro</span><span>Total a receber</span><span></span></div>
    <div class="fme-invest-list"></div>
    <div class="fme-distribuicao-resumo" aria-live="polite"></div>
  </section>`);form.appendChild(investidoresSec);
  const investidoresLista=investidoresSec.querySelector('.fme-invest-list'),toolbar=investidoresSec.querySelector('.fme-invest-toolbar');
  const criterioInicial=f.distribuicaoModo||'percentual';
  const modo=fmExecCampo('distribuicaoModo','Critério de distribuição',criterioInicial,null,[['percentual','Percentuais acordados'],['aportes','Proporcional aos aportes']]);
  modo.querySelector('select').dataset.anterior=criterioInicial;
  toolbar.appendChild(modo);
  function investidorRow(x) {
    const row=el('<article class="fme-invest-row"></article>');
    row.dataset.id=x.id;
    const cota=x.participacao!==undefined?x.participacao:x.pct;
    const nome=fmExecCampo('invNome','Nome do investidor',x.nome||'','text');
    nome.querySelector('input').placeholder='Nome do investidor';
    const capital=fmExecValorCampo('invAporte','Aporte (R$)',x.aporte);
    const participacao=fmExecValorCampo('invPct','Participação no lucro (%)',cota,'pct');
    participacao.classList.add('fme-taxa');
    participacao.firstChild.textContent='Cota (%)';
    participacao.querySelector('input').dataset.acordado=cota??'';
    row.append(nome,capital,participacao,el('<div class="fme-aporte-fluxo" hidden><span>Aporte por fluxos</span><strong></strong></div>'),
      el('<div class="fme-invest-lucro"><span>Lucro</span><strong></strong></div>'),
      el('<div class="fme-invest-receber"><span>Total a receber</span><strong></strong></div>'));
    const retirar=fmExecBotao('Retirar',()=>{
      const dados=ler().investidores.find(i=>i.id===x.id);
      investidoresArquivados.push({...dados,arquivadoEm:new Date().toISOString()});
      row.remove();mudou();
    });
    row.appendChild(retirar);
    investidoresLista.appendChild(row);
  }
  for(const x of f.investidores||[])investidorRow(x);
  toolbar.appendChild(fmExecBotao('+ Adicionar investidor',()=>{investidorRow({id:uid(),nome:'',aporte:null,participacao:null});mudou();investidoresLista.lastChild.querySelector('[name=invNome]').focus()},false));
  const arquivados=el('<details class="fme-arquivados"><summary>Participantes retirados</summary><div></div></details>');investidoresSec.appendChild(arquivados);
  function renderArquivados(){arquivados.hidden=!investidoresArquivados.length;const area=arquivados.lastChild;area.replaceChildren();for(const x of investidoresArquivados){const linha=el('<p></p>');linha.textContent=(x.nome||'Sem nome')+' · histórico preservado ';linha.appendChild(fmExecBotao('Restaurar',()=>{investidoresArquivados.splice(investidoresArquivados.indexOf(x),1);investidorRow(x);mudou()}));area.appendChild(linha)}}
  const erro=el('<p role="alert" class="fme-erro" hidden></p>'),statusSave=el('<span class="fme-nota" role="status"></span>'),acoes=el('<div class="fme-acoes"></div>');
  const salvarB=el('<button type="submit" class="btn">Salvar ficha</button>');acoes.append(salvarB,fmExecBotao('Cancelar alterações',()=>{form._fmDirty=false;tela()}),statusSave);form.append(erro,acoes);
  let scenario='base',analise=filtro.fmExecRetorno||'resumo',tirModo=filtro.fmExecTirModo||((f.fluxos||[]).length?'fluxos':'simples');
  function atualizarVinculos(investidores) {
    const opcoes = new Map(investidores.map((x,i) => [x.id,x.nome || 'Investidor ' + (i+1)]));
    for (const row of linhas.children) {
      const select = row.querySelector('[name=investidorFluxo]');
      const id = select.value || '';
      const origem = row.querySelector('[name=socioFluxo]');
      const itens = [['','Sem vínculo'], ...opcoes];
      if (id && !opcoes.has(id)) {
        const retirado = investidoresArquivados.find(x => x.id === id);
        itens.push([id,(retirado?.nome || origem.value || 'Participante') + ' (retirado)']);
      }
      const assinatura = JSON.stringify(itens);
      if (select.dataset.opcoes !== assinatura) {
        select.replaceChildren();
        for (const [chave,nome] of itens) {
          const option = document.createElement('option');
          option.value = chave;
          option.textContent = nome;
          if (id === chave) option.setAttribute('selected','');
          select.appendChild(option);
        }
        select.dataset.opcoes = assinatura;
      }
      select.closest('label').hidden = !opcoes.size && !id;
      origem.closest('label').hidden = Boolean(id);
    }
  }
  function ler(){
    const novo={...f,fluxos:[]};
    for (const c of form.querySelectorAll('.fme-form-grid [name]')) {
      if (c.name.startsWith('cx_')) continue;
      novo[c.name]=c.hasAttribute('data-financeiro')?fmExecValor(c):c.type==='number'?fmExecM().n(c.value):c.value;
    }
    novo.vgv=lerLinha(linhaVenda).valor;
    delete novo.vgvReferencia;
    delete novo.vgvPct;
    for (const row of fixos.children) {
      if (row===linhaVenda) continue;
      const chave=row.dataset.custo,{valor,tipo}=lerLinha(row);
      novo[chave]=valor;
      novo[chave+'Tipo']=tipo;
    }
    novo.custosAdicionais=[...extras.children].map(lerExtra);
    novo.custosArquivados=structuredClone(custosArquivados);
    novo.distribuicaoModo=toolbar.querySelector('select').value;
    novo.investidores=[...investidoresLista.children].map(row=>{
      const anterior=(f.investidores||[]).find(x=>x.id===row.dataset.id);
      const cota=row.querySelector('[name=invPct]');
      const participacao=novo.distribuicaoModo==='aportes'?fmExecM().n(cota.dataset.acordado):fmExecValor(cota);
      return {...anterior,id:row.dataset.id,nome:row.querySelector('[name=invNome]').value.trim(),aporte:fmExecValor(row.querySelector('[name=invAporte]')),participacao};
    });
    novo.investidoresArquivados=structuredClone(investidoresArquivados);
    novo.patrimonial={...f.patrimonial};for(const k of ['aporteTotal','aporteResidual','previsao'])novo.patrimonial[k]=fmExecM().n(form.querySelector('[name=cx_'+k+']').value);
    for (const row of linhas.children) {
      const id = row.dataset.id;
      const original = (f.fluxos || []).find(x => x.id === id);
      const investidorId = row.querySelector('[name=investidorFluxo]').value;
      const socio = novo.investidores.find(x => x.id === investidorId);
      const fluxo = {
        ...original, id, tipo:row.querySelector('[name=tipoFluxo]').value,
        socio:socio?.nome || row.querySelector('[name=socioFluxo]').value.trim(),
        data:row.querySelector('[name=dataFluxo]').value,
        valor:fmExecValor(row.querySelector('[name=valorFluxo]'))
      };
      if (investidorId) fluxo.investidorId = investidorId;
      else delete fluxo.investidorId;
      novo.fluxos.push(fluxo);
    }
    return novo;
  }
  function atualizar(){
    const valores=ler(),base=fmExecM().calcular(valores),cenarios={base:[1,0],menos:[.9,0],mais:[1.1,0],prazo:[1,3]},args=cenarios[scenario],r=scenario==='base'?base:fmExecM().cenario(valores,...args);
    const aviso=base.percentual>=100 ? 'Documentação, comissão e impostos devem somar menos de 100% da venda.' :
      base.falta.length?'Informe '+base.falta.join(', ')+'. Zero significa sem custo.':'';
    resumoCustos.classList.toggle('fme-pendente',Boolean(aviso));
    resumoCustos.textContent=aviso || 'Valores atualizados automaticamente. Use R$ para fixar o custo ou % para acompanhar a venda.';
    if(convertidos.length)resumoCustos.textContent+=' Confira os custos convertidos em reais ao abrir a ficha.';
    for(const row of campos.querySelectorAll('[data-custo]')){
      if(indexados.has(row.dataset.custo)) {
        const x=base.linhasCustos.find(x=>x.id===row.dataset.custo);
        fmExecAtualizarPar(row,x.dinheiro,x.percentual);
      }
      if(row.dataset.id) {
        const nome=row.querySelector('[name=extraNome]').value.trim()||'Custo adicional';
        row.querySelector('[data-financeiro=valor]').setAttribute('aria-label',nome+' em reais');
        row.querySelector('.btn').setAttribute('aria-label','Retirar custo '+nome);
      }
    }
    campos.querySelector('.fme-custo-total output').textContent=fmExecDin(base.custo);
    atualizarVinculos(valores.investidores);
    const distrib=fmExecM().distribuir(valores,r);
    const proporcional = valores.distribuicaoModo==='aportes';
    investidoresSec.querySelector('.fme-invest-head span:nth-child(4)').textContent=r.lucro<0?'Prejuízo':'Lucro';
    for(const row of investidoresLista.children){
      const i=distrib.linhas.find(x=>x.id===row.dataset.id);
      if(!i)continue;
      const percentual=row.querySelector('[name=invPct]'),aporte=row.querySelector('[name=invAporte]');
      if(proporcional) {
        percentual.dataset.proporcao=fmExecFormatar(i.pct,'pct');
        percentual.value=i.pct==null?'':i.pct.toLocaleString('pt-BR',{maximumFractionDigits:2});
        percentual.removeAttribute('aria-invalid');
      }
      percentual.title=proporcional?'Editar a cota muda o critério para percentuais acordados.':'Cota do resultado da obra';
      aporte.disabled=i.porFluxos;
      aporte.closest('label').hidden=i.porFluxos;
      row.querySelector('.fme-aporte-fluxo').hidden=!i.porFluxos;
      row.querySelector('.fme-aporte-fluxo strong').textContent=fmExecDin(i.aporte);
      row.querySelector('.fme-invest-lucro span').textContent=r.lucro<0?'Prejuízo':'Lucro';
      row.querySelector('.fme-invest-lucro strong').textContent=fmExecDin(i.lucro);
      row.querySelector('.fme-invest-receber strong').textContent=fmExecDin(i.totalReceber);
      row.querySelector('.btn').setAttribute('aria-label','Retirar '+(i.nome||'investidor'));
      row.classList.toggle('fme-negativo',i.lucro<0);
    }
    const dr=investidoresSec.querySelector('.fme-distribuicao-resumo');
    dr.classList.toggle('fme-erro',distrib.excedido);
    const semCota=distrib.linhas.some(i=>i.pct===null);
    dr.textContent=!distrib.linhas.length?'Adicione um investidor para dividir o resultado.':
      distrib.excedido?'As cotas somam '+fmExecPct(distrib.total)+'. Ajuste para no máximo 100%.':
      proporcional&&!(distrib.capital>0)?'Informe os aportes para calcular as cotas.':
      semCota?'Preencha as cotas restantes. Já distribuído · '+fmExecPct(distrib.total):
      distrib.completo?'100% do resultado distribuído · '+fmExecDin(distrib.distribuido):
      'Distribuído · '+fmExecPct(distrib.total)+'   /   Saldo · '+fmExecPct(distrib.pendente)+' ('+fmExecDin(distrib.naoDistribuido)+')';
    if(proporcional&&distrib.linhas.length)dr.appendChild(el('<span>Editar uma cota ativa os percentuais acordados.</span>'));
    renderArquivados();
    const foco=document.activeElement && result.contains(document.activeElement) && document.activeElement.dataset;
    const detalhesAbertos=result.querySelector('.fme-detalhe-retorno')?.open;
    result.replaceChildren(el('<h3>Resultado previsto</h3>'));
    const analisar=el('<div class="fme-abas" aria-label="Análise de retorno"></div>');
    for(const [id,t] of [['resumo','Resumo'],['roi','ROI'],['tir','TIR']]){const b=fmExecBotao(t,()=>{analise=id;filtro.fmExecRetorno=id;if(id==='roi'&&r.capital===null||id==='tir'&&tirModo==='simples')investimentoSec.open=true;atualizar()});b.dataset.analise=id;b.setAttribute('aria-pressed',String(id===analise));analisar.appendChild(b)}result.appendChild(analisar);
    const buttons=el('<div class="fme-abas" aria-label="Cenários"></div>');
    const nomes = {base:'Base',menos:'Venda −10%',mais:'Venda +10%',prazo:'Prazo +3 meses'};
    const simulado = scenario !== 'base';
    const indicador = investidoresSec.querySelector('.fme-simulacao');
    indicador.hidden = !simulado;
    indicador.textContent = simulado ? 'Simulação · ' + nomes[scenario] : '';
    salvarB.textContent = simulado ? 'Salvar valores da base' : 'Salvar ficha';
    for(const [k,t] of Object.entries(nomes)){const b=fmExecBotao(t,()=>{scenario=k;atualizar()});b.setAttribute('aria-pressed',String(k===scenario));b.dataset.cenario=k;buttons.appendChild(b)}result.appendChild(buttons);
    const hero=el('<div class="fme-lucro"><span>Lucro líquido previsto</span><strong>'+fmExecDin(r.lucro)+'</strong><small>Valor de venda menos custos e encargos</small></div>');if(r.lucro<0)hero.classList.add('fme-prejuizo');
    if(simulado){
      hero.querySelector('span').textContent = 'Lucro simulado · ' + nomes[scenario];
      hero.querySelector('small').textContent = scenario === 'prazo'
        ? 'O prazo aumenta sem acréscimo de custos.'
        : 'Lucro na base · ' + fmExecDin(base.lucro);
    }
    if (r.margem!=null && r.margem>=0 && r.margem<=100 && !simulado) {
      const barra=el('<div class="fme-barra" aria-hidden="true"><i></i></div>');
      barra.firstChild.style.width=r.margem+'%';
      hero.appendChild(barra);
      hero.querySelector('small').textContent=fmExecPct(r.margem)+' da venda em lucro';
    }
    result.appendChild(hero);
    const kpis=el('<div class="fme-kpis"></div>');
    kpis.append(fmExecKpi('Margem sobre a venda',fmExecPct(r.margem),'Lucro ÷ venda'),fmExecKpi('Retorno sobre o custo',fmExecPct(r.roiCusto),'Lucro ÷ custo total'));if(analise==='resumo')result.appendChild(kpis);
    const detalheRetorno=el('<details class="fme-detalhe-retorno"><summary>Entender os indicadores</summary><p class="fme-nota">Margem mede a parcela da venda que vira lucro. Retorno sobre custo compara lucro e orçamento. ROI usa o capital investido. A TIR considera as datas dos movimentos.</p></details>');
    const resumo = el('<dl class="fme-resumo-financeiro"></dl>');
    const prazo = r.meses > 0 ? ' em ' + fmExecNum(r.meses) + (r.meses === 1 ? ' mês' : ' meses') : ' no período';
    const itens = [
      ['Venda prevista',fmExecDin(r.vgv)],
      ['Custo total',fmExecDin(r.custo)],
      ['Venda mínima para equilíbrio',fmExecDin(r.equilibrio)],
      [r.capitalPendente ? 'Aportes a conferir' : 'Capital investido',fmExecDin(r.capital)]
    ];
    if(analise === 'resumo') itens.push(['ROI' + prazo, fmExecPct(r.roi)],['ROI anualizado',fmExecPct(r.anual)]);
    for(const [titulo,valor] of itens) resumo.appendChild(el('<div><dt>'+esc(titulo)+'</dt><dd>'+esc(valor)+'</dd></div>'));
    if(analise==='resumo') {
      result.appendChild(resumo);
      detalheRetorno.open=Boolean(detalhesAbertos);
      result.appendChild(detalheRetorno);
    }
    if (r.avisoCapital) result.appendChild(el('<p class="fme-alertas">'+esc(r.avisoCapital)+'</p>'));
    if(r.falta.length)result.appendChild(el('<p class="fme-nota">Para fechar custo e lucro: '+esc(r.falta.join(', '))+'.</p>'));
    if(r.roi===null)detalheRetorno.appendChild(el('<p class="fme-nota">ROI precisa de lucro e capital aportado maior que zero.</p>'));
    if(r.anual===null)detalheRetorno.appendChild(el('<p class="fme-nota">ROI anualizado precisa de prazo positivo e ROI calculável.</p>'));
    if(r.tir===null)detalheRetorno.appendChild(el('<p class="fme-nota">'+esc(r.tirMotivo)+'</p>'));
    if(base.recebido!==null&&!base.conciliado)detalheRetorno.appendChild(el('<p class="fme-nota">Confira os fluxos: recebimentos líquidos devem reconciliar com capital + lucro da previsão para simular a TIR.</p>'));
    if(simulado)result.appendChild(el('<p class="fme-nota">Apenas os valores da base serão salvos. A simulação inclui a distribuição entre os investidores.</p>'));
    const aportesAtivos=valores.fluxos.some(x=>x.tipo==='aporte'),temInvestidores=valores.investidores.length>0;
    investimentoSec.querySelector('[name=capitalEstimado]').closest('label').hidden=aportesAtivos||temInvestidores;
    investimentoSec.querySelector('p').textContent=aportesAtivos?(r.capitalPendente?r.avisoCapital:'Capital apurado por investidor e movimento de '+fmExecDin(r.capital)+'. Edite os movimentos em “Complementar análise”.'):temInvestidores?'Capital calculado pelos investidores: '+fmExecDin(r.capital)+'.':'Informe o total investido. Ao cadastrar aportes individuais, a soma deles passa a ser usada, sem duplicar o capital.';
    if(analise!=='resumo'){
      const inv=fmExecM().investimento({...valores,...(scenario!=='base'?{vgv:r.vgv,meses:r.meses}:{})});
      const painel=el('<section class="fme-analise"><h3>'+ (analise==='roi'?'Retorno pelo tempo investido':'Taxa interna de retorno')+'</h3></section>');result.appendChild(painel);
      if(analise==='roi'){
        const cards=el('<div class="fme-kpis"></div>');
        for(const [t,v,nota] of [['ROI no período',inv.roi,'Lucro ÷ capital'],['Equivalente mensal',inv.mensal,'Capitalização composta'],['Equivalente anual',inv.anual,'Prazo: '+(inv.meses??'—')+' meses']])cards.appendChild(fmExecKpi(t,fmExecPct(v),nota));painel.appendChild(cards);
        painel.appendChild(el('<p>Capital: <b>'+fmExecDin(inv.capital)+'</b> · capital + lucro: <b>'+fmExecDin(inv.retorno)+'</b></p>'));
        if(r.capitalPendente)painel.appendChild(fmExecBotao('Vincular aportes',()=>{complementar.open=true;fluxoSec.scrollIntoView({block:'center'})}));
        else if(inv.roi===null)painel.appendChild(fmExecBotao('Informar capital investido',()=>{if(temInvestidores){investidoresSec.scrollIntoView({block:'center'});investidoresLista.querySelector('[name=invAporte]')?.focus()}else{investimentoSec.open=true;investimentoSec.querySelector('[name=capitalEstimado]').focus()}}));
        const tabela=el('<table aria-label="Retorno por prazo"><thead><tr><th scope="col">Prazo</th><th scope="col">ROI total</th><th scope="col">ROI anualizado</th></tr></thead><tbody></tbody></table>');
        for(const x of inv.comparacao){
          const row=document.createElement('tr');
          if(x.meses===inv.meses) row.setAttribute('aria-current','true');
          row.innerHTML='<th scope="row">'+fmExecNum(x.meses)+(x.meses===1?' mês':' meses')+'</th><td>'+fmExecPct(x.roi)+'</td><td>'+fmExecPct(x.anual)+'</td>';
          tabela.lastChild.appendChild(row);
        }
        painel.appendChild(tabela);
        painel.appendChild(el('<p class="fme-nota">Comparação mantém o mesmo capital e lucro. O prazo altera a taxa equivalente; não cria lucro adicional nem representa pagamentos mensais. ROI sobre custo: '+fmExecPct(r.roiCusto)+'.</p>'));
      }else{
        const modos=el('<div class="fme-abas" aria-label="Método da TIR"></div>');
        for(const [id,t] of [['simples','Retorno no final'],['fluxos','Fluxos datados']]){const b=fmExecBotao(t,()=>{tirModo=id;filtro.fmExecTirModo=id;if(id==='simples')investimentoSec.open=true;atualizar()});b.dataset.tirModo=id;b.setAttribute('aria-pressed',String(id===tirModo));modos.appendChild(b)}painel.appendChild(modos);
        if(tirModo==='simples'){
          painel.appendChild(fmExecKpi('TIR simulada · a.a.',fmExecPct(inv.tirSimulada),'XIRR · base de 365 dias'));
          painel.appendChild(el('<p class="fme-nota">Hipótese: todo o capital na data inicial e capital + lucro recebidos uma única vez ao fim do prazo. Não substitui a TIR dos fluxos cadastrados.</p>'));
          if(inv.fim)painel.appendChild(el('<p>'+esc(fmtDataAno(inv.inicio))+' → '+esc(fmtDataAno(inv.fim))+' · '+fmExecNum(inv.meses)+' meses<br>Aporte: '+fmExecDin(inv.capital)+' · recebimento: '+fmExecDin(inv.retorno)+'</p>'));
          else painel.appendChild(el('<p class="fme-nota">'+esc(inv.motivo)+'</p>'));
        }else{
          painel.appendChild(fmExecKpi('TIR dos fluxos · a.a.',fmExecPct(r.tir),'Calculada com as datas de cada movimento'));
          painel.appendChild(el('<p class="fme-nota">'+esc(r.tir===null?r.tirMotivo:'O prazo real é definido pelas datas dos aportes e recebimentos. Alterar apenas o campo de meses não muda esses fluxos.')+'</p>'));
          if(inv.diasFluxo!==null)painel.appendChild(el('<p>Intervalo cadastrado entre movimentos: '+fmExecNum(inv.diasFluxo)+' dias.</p>'));
          painel.appendChild(fmExecBotao('Editar aportes e recebimentos',()=>{complementar.open=true;fluxoSec.scrollIntoView({block:'center',behavior:'smooth'})}));
        }
      }
    }
    if(valores.realizado!=null)result.appendChild(el('<p class="fme-nota">Realizado: '+fmExecDin(valores.realizado)+' · execução '+fmExecPct(valores.executado)+(base.custo!==null?' · saldo do orçamento '+fmExecDin(base.custo-valores.realizado):'')+'</p>'));
    if(foco) {
      const chave=['analise','cenario','tirModo'].find(k=>foco[k]);
      if (chave) [...result.querySelectorAll('button')].find(b=>b.dataset[chave]===foco[chave])?.focus({preventScroll:true});
    }
  }
  async function exportarPDF() {
    informacaoPDF.hidden=false;
    informacaoPDF.classList.remove('fme-erro');
    if(galeria.ocupado){informacaoPDF.textContent='Aguarde o preparo das imagens.';return}
    try {
      const ficha=conferirFicha();
      galeria.travar(true);
      exportar.disabled=true;salvarB.disabled=true;
      informacaoPDF.textContent='Preparando o relatório…';
      await fmExecBaixarPDF(structuredClone(ficha),scenario,galeria);
      informacaoPDF.textContent='PDF gerado. Confira os downloads do navegador.';
    }catch(e){
      informacaoPDF.classList.add('fme-erro');
      informacaoPDF.textContent=e.message;
    }finally{
      galeria.travar(false);exportar.disabled=false;salvarB.disabled=false;
    }
  }
  function mudou(){revisao++;informacaoPDF.hidden=true;form._fmDirty=true;statusSave.textContent='Alterações não salvas';erro.hidden=true;atualizar()}
  function alterarCampo(e) {
    const campo=e?.target;
    if(campo?.type==='file')return;
    const row=campo?.closest('[data-custo]');
    if(row && campo.dataset.financeiro && indexados.has(row.dataset.custo)) {
      row.dataset.tipoAtual=campo.dataset.financeiro;
    }
    const criterio=toolbar.querySelector('select');
    const cotas=[...investidoresLista.querySelectorAll('[name=invPct]')];
    if(campo===criterio && criterio.dataset.anterior!==criterio.value) {
      for(const cota of cotas) {
        if(criterio.value==='aportes') cota.dataset.acordado=fmExecValor(cota)??'';
        else cota.value=cota.dataset.acordado?fmExecFormatar(cota.dataset.acordado,'pct'):'';
      }
      criterio.dataset.anterior=criterio.value;
    }
    if(campo?.name==='invPct' && criterio.value==='aportes') {
      // Congelar as cotas dos demais na proporção integral, sem redistribuir o saldo.
      for(const cota of cotas) if(cota!==campo) cota.value=cota.dataset.proporcao||'';
      for(const option of criterio.options) {
        if(option.value==='percentual') option.setAttribute('selected','');
        else option.removeAttribute('selected');
      }
      if(criterio.value!=='percentual') criterio.value='percentual';
      criterio.dataset.anterior='percentual';
    }
    mudou();
  }
  form.oninput=alterarCampo;form.onchange=alterarCampo;
  function conferirFicha() {
    const ficha = ler();
    const invalido = form.querySelector('[data-financeiro][aria-invalid=true]:not(:disabled)');
    if (invalido) {
      invalido.closest('details')?.setAttribute('open','');
      invalido.focus();
      throw Error(invalido.dataset.financeiro==='pct'?'Confira o percentual destacado. Use um número como 5,85%.':'Confira o valor destacado. Use um número como 1.250,50.');
    }
    for(const x of convertidos) {
      if(x.dinheiro!==null)continue;
      const linha=fmExecM().custos(ficha).find(c=>c.id===x.id);
      if(linha && linha.dinheiro===null)throw Error('Informe em reais o custo de '+x.nome+'. A ficha anterior não tinha preço de venda para a conversão.');
    }
    return fmExecM().validar(ficha);
  }
  const destinoNovo='emp:'+uid();
  let revisao=0;
  form.onsubmit=async e=>{e.preventDefault();if(salvarB.disabled)return;try{
    if(galeria.ocupado)throw Error('Aguarde o preparo das imagens antes de salvar.');
    const valor=conferirFicha(),link=vinculo?.querySelector('select').value;
    const destino=p?.key||destinoNovo;
    const versao=revisao;
    if(galeria.pendente) {
      if(E!==estado||fmExecAssinatura()!==assinatura)throw Error('A ficha mudou. Confira os dados antes de salvar.');
      salvarB.disabled=true;exportar.disabled=true;galeria.travar(true);
      acoes.querySelector('.ghost').disabled=true;
      statusSave.textContent='Salvando imagens…';
      try{
        await galeria.anexar(destino);
        if(versao!==revisao||!form.isConnected)throw Error('A ficha mudou. Confira os dados e salve novamente.');
      }finally{
        salvarB.disabled=false;exportar.disabled=false;galeria.travar(false);acoes.querySelector('.ghost').disabled=false;
        statusSave.textContent='Alterações não salvas';
      }
    }
    valor.imagens3d=galeria.refs();
    fmExecGravar(estado,assinatura,novo=>{
      const ex=novo.fortemaisExecutivo;ex.fichas??={};ex.vinculos??={};
      if(!p)fmPortfolioCriarCadastro(novo,destino,valor.nome,somenteCaixa);
      if(p?.obra){
        if(link){const legado=novo.empreend.find(x=>x.id===link);if(!legado)throw Error('Cadastro a vincular não localizado.');for(const k of ['aporteTotal','aporteResidual','previsao'])if(valor.patrimonial[k]===null&&!p.emp)valor.patrimonial[k]=fmExecM().n(legado[k]);if(Object.entries(ex.vinculos).some(([id,v])=>id!==p.obra.id&&v===link))throw Error('Cadastro já vinculado a outra obra.');ex.vinculos[p.obra.id]=link;}
        else delete ex.vinculos[p.obra.id];
      }
      fmPortfolioGravarFicha(ex,destino,valor);
    });form._fmDirty=false;filtro.fmExecProjeto=destino;tela();
  }catch(e){erro.hidden=false;erro.textContent=e.message;erro.focus()}};
  atualizar();
}
/* Projeção compartilhada: nenhuma cópia de valores é gravada nos registros legados. */
function fmExecCaixaEmpreendimentos(){
  return fmExecM().projetosCaixa(E).map(p=>{
    const f=fmExecM().ficha(E,p),raw=E.fortemaisExecutivo?.fichas?.[p.key];
    return {...p.emp,id:p.key,nome:f.nome||p.nome,vgv:f.vgv,...(raw?.patrimonial||{}),_fmKey:p.key};
  });
}
function fmExecCaixaCadastro(){
  const c=el('<div class="corpo"><p>Cadastro único com a Fortemais. Edite os valores e retornos na mesma ficha do empreendimento.</p></div>');
  const portfolio=E.fortemaisExecutivo?.portfolio;
  const abrir=key=>{
    filtro.fmExecAba=portfolio&&!portfolio.includes(key)?'fichaCaixa':'ficha';
    filtro.fmExecProjeto=key;
    irTela('fortemais');
  };
  for(const p of fmExecM().projetosCaixa(E)){
    const f=fmExecM().ficha(E,p),row=el('<p></p>');
    row.dataset.ffEmpreendimento=p.key;
    row.appendChild(fmExecBotao((f.nome||p.nome)+' · '+fmExecDin(f.vgv),()=>abrir(p.key)));
    c.appendChild(row);
  }
  c.appendChild(fmExecBotao('+ Empreendimento',()=>abrir('novo'),false));
  return c;
}
