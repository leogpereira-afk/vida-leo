/* Comparações usam registros realizados. Campos sem medida ficam indicados na tabela. */
const EsportesSessaoHistorico = (() => {
  const no=(tag,t='')=>{const e=document.createElement(tag);e.textContent=t;return e;};
  const chave=t=>String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
  const fmt=(v,unidade='')=>v==null?'—':v.toLocaleString('pt-BR',{maximumFractionDigits:2})+unidade;
  const cronometro=s=>EsportesSessaoDetalhes.crono(s) || '—';
  function bateria(d) {
    if (d.bateriaInicio==null || d.bateriaFim==null) return '—';
    const diferenca=d.bateriaInicio-d.bateriaFim;
    return diferenca<0?'Recarga no percurso':fmt(diferenca,' p.p.');
  }
  function comparacoes(modalidade,itens) {
    const dados=itens.filter(a=>a.modalidade===modalidade);
    if (!['mtb','hyrox','musculacao'].includes(modalidade) || !dados.length) return null;
    const caixa=no('details'), resumo=no('summary',{mtb:'Comparar pedais na mesma trilha',hyrox:'Comparar estações e provas',musculacao:'Histórico de carga por exercício'}[modalidade]);
    caixa.className='eativ-detalhes eativ-comparacao';caixa.append(resumo);
    const filtros=no('div');filtros.className='eativ-campos';
    const saida=no('div');saida.setAttribute('aria-live','polite');caixa.append(filtros,saida);
    function seletor(rotulo) {
      const label=no('label'),s=no('select');label.append(no('span',rotulo),s);filtros.append(label);return s;
    }
    function opcoes(s,op) {
      s.replaceChildren();
      for(const [valor,titulo] of op){const o=no('option',titulo);o.value=valor;s.append(o);}
      if(s.firstChild)s.firstChild.selected=true;
    }
    function tabela(cab,linhas) {
      saida.replaceChildren();
      if(!linhas.length) {saida.append(no('p','Ainda não há registros para esta comparação.'));return;}
      const t=no('table'),head=t.createTHead?t.createTHead():no('thead'),tr=no('tr');
      for (const titulo of cab) {const th=no('th',titulo);th.scope='col';tr.append(th);}
      head.append(tr);t.append(head);
      const corpo=no('tbody');
      for(const valores of linhas){const row=no('tr');for(const v of valores)row.append(no('td',v));corpo.append(row);}
      t.append(corpo);saida.append(t);
    }
    const modo=modalidade==='hyrox'?seletor('Comparar por'):null;
    const filtro=seletor(modalidade==='mtb'?'Trilha ou local':modalidade==='musculacao'?'Exercício':'Selecionar estação ou categoria');
    if(modo)opcoes(modo,[['estacao','Estação'],['categoria','Categoria da prova']]);
    function atualizarOpcoes() {
      let op;
      if(modalidade==='mtb') op=dados.filter(a=>a.local).map(a=>[chave(a.local),a.local]);
      else if(modalidade==='musculacao') op=dados.flatMap(a=>(a.detalhes?.series || []).map(s=>[s.exercicioId,s.nome]));
      else if(modo.value==='categoria') op=dados.filter(a=>a.tipoSessao==='Prova' && a.detalhes?.categoria).map(a=>[chave(a.detalhes.categoria),a.detalhes.categoria]);
      else {
        const usadas=new Set(dados.flatMap(a=>(a.detalhes?.parciais || []).map(p=>p.tipo)));
        op=EsportesSessaoDetalhes.opParciais().filter(([id])=>id.startsWith('hyrox-') && usadas.has(id));
      }
      opcoes(filtro,Array.from(new Map(op)).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')));
      atualizar();
    }
    function atualizar(){
      const v=filtro.value;
      if (!v) {tabela([],[]);return;}
      if(modalidade==='mtb'){
        const linhas=dados.filter(a=>chave(a.local)===v).map(a=>[fmtDataAno(a.data),a.nome,cronometro(a.duracaoSeg),fmt(a.distanciaKm,' km'),fmt(a.detalhes?.elevacao,' m'),bateria(a.detalhes || {})]);
        tabela(['Data','Pedal','Tempo (min:seg)','Distância','Subida','Bateria usada'],linhas);
      } else if (modalidade==='musculacao'){
        const linhas=dados.flatMap(a=>(a.detalhes?.series || []).filter(s=>s.exercicioId===v).map(s=>[fmtDataAno(a.data),fmt(s.cargaKg,' kg'),fmt(s.repeticoes),s.esforco || '—',fmt(s.rir)]));
        tabela(['Data','Carga','Repetições','Esforço','Em reserva'],linhas);
      } else if (modo.value==='categoria'){
        const linhas=dados.filter(a=>a.tipoSessao==='Prova' && chave(a.detalhes?.categoria)===v).map(a=>[fmtDataAno(a.data),a.nome,a.local || '—',cronometro(a.duracaoSeg)]);
        tabela(['Data','Prova','Local','Tempo total (min:seg)'],linhas);
      } else {
        const linhas=dados.flatMap(a=>(a.detalhes?.parciais || []).filter(p=>p.tipo===v).map(p=>[fmtDataAno(a.data),a.tipoSessao || '—',a.local || '—',cronometro(p.segundos)]));
        tabela(['Data','Sessão','Local','Parcial (min:seg)'],linhas);
      }
    }
    if(modo)modo.onchange=atualizarOpcoes;
    filtro.onchange=atualizar;atualizarOpcoes();
    return caixa;
  }
  function metricas(a) {
    const d=a.detalhes || {};
    const texto=[a.tipoSessao,a.local];
    if(a.modalidade==='corrida')texto.push(EsportesSessaoDetalhes.ritmo(a.duracaoSeg,a.distanciaKm));
    if(a.modalidade==='hyrox' && d.parciais?.length) texto.push(d.parciais.length===1?'1 parcial':d.parciais.length+' parciais');
    if(a.modalidade==='mtb'){
      if(d.eletrica==='sim')texto.push('E-bike com assistência'); else if(d.eletrica==='desligada')texto.push('E-bike sem assistência');
      if(d.elevacao!=null)texto.push(fmt(d.elevacao,' m de subida'));
    }
    if(a.modalidade==='musculacao')texto.push(d.objetivo,d.esforco);
    return texto.filter(Boolean).join(' · ');
  }
  return {comparacoes,metricas};
})();
