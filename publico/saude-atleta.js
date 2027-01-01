/* Painel do atleta · entrada da Saúde na Central do Léo. */
var SaudeAtleta = (() => {
  'use strict';
  const D=AtletaDados,G=AtletaGraficos,{dia,tempo,numero,pad}=G,{esportes,grupos,soma,unico,mover}=D;
  const semDados='#b2c1d0';
  const cores=['#a1e6cc','#ffb765','#ff6943'],estados=['Descansado','Recuperando','Fatigado'];
  const pessoas=['Treinador','Nutricionista','Fisioterapeuta'];
  const caminhos={
    exame:'M8 3h8M10 3v6l-6 9q-1 3 2 3h12q3 0 2-3l-6-9V3M7 14h10',
    plano:'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12h8M8 16h5',
    coracao:'M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1C-1 10 6 17 12 21 18 17 25 10 20 5ZM5 11h4l2-3 2 6 2-3h4',
    grade:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    rede:'M12 2 4 7v10l8 5 8-5V7ZM4 7l16 10M20 7 4 17M12 2v20M4 7h16M4 17h16',
    grafico:'M3 3v17h18M6 14l4-5 4 3 6-7M16 5h4v4',
    agenda:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2m4 0h2M8 17h2',
    fonte:'m16 2-3 3m9 3-3 3M9 4l11 11M11 6l-6 6a5 5 0 0 0 7 7l6-6M5 19l-3 3',
    alvo:'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l8-8M20 2v4h-4',
    ajustes:'m10 3 2-1 2 1 .8 2 2 .8 2-.4 2 3-1 2v3l1 2-2 3-2-.4-2 .8-.8 2h-4l-.8-2-2-.8-2 .4-2-3 1-2v-3l-1-2 2-3 2 .4 2-.8zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    sair:'M8 4H4v16h4m1-8h12m-5-5 5 5-5 5',
    mais:'M12 4v16M4 12h16',menos:'M4 12h16',seta:'M5 12h14m-6-6 6 6-6 6',
    expandir:'M9 15 4 20m0-5v5h5M15 9l5-5m-5 0h5v5',info:'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M12 11v6m0-10v.4',
    energia:'M2 6h17v12H2zM22 10v4M5 9h8v6H5z',
    sono:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11M16 3v5m-2-2h4m2 3v2',
    esforco:'M14 2 4 14h7l-1 8 10-13h-7z',
    corrida:'M15 4a1.5 1.5 0 1 1 3 0 1.5 1.5 0 1 1-3 0M4 11l4-4 6 1 3 4h4M14 8l-4 6 6 3-1 5M10 14l-3 5H2',
    musculacao:'M2 10v4M5 7v10M8 9v6M8 12h8M16 9v6M19 7v10M22 10v4',
    mtb:'M9 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M23 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 16l4-8 4 8H5m8 0 4-9H9M14 4h2l3 12',
    natacao:'M2 16q2-2 5 0t5 0 5 0 5 0M2 20q2-2 5 0t5 0 5 0 5 0M6 13l7-6-5-3m5 3 3 6m5-4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
    pessoa:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
    volta:'M5 7a9 9 0 1 1-2 9M5 2v6h6',ok:'m4 12 5 5L20 6',fechar:'M5 5l14 14M5 19 19 5'
  };
  const ic=(k,t=18)=>`<svg aria-hidden="true" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${caminhos[k]||caminhos.esforco}"/></svg>`;
  const botoes=(id,lista,atual)=>`<span class="atl-tabs">${lista.map(([v,n])=>`<button data-campo="${id}" data-val="${v}" aria-pressed="${v===atual}">${n}</button>`).join('')}</span>`;
  const botao=(acao,nome,icone='',classe='')=>`<button class="atl-btn ${classe}" data-acao="${acao}" title="${esc(nome)}" aria-label="${esc(nome)}">${icone?ic(icone):''}${classe.includes('atl-ic')?'':esc(nome)}</button>`;
  const ponto=(cor,txt)=>`<span class="atl-dot" style="--cor:${cor}">${esc(txt)}</span>`;
  const vazio=txt=>`<div class="atl-vazio">${txt}</div>`;
  const rotulo=(q,s,p=s+'s')=>q+' '+(q===1?s:p);
  const nomeDia=d=>D.data(d).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
  const mes=d=>D.data(d).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  const estilo=k=>`style="--cor:${esportes[k]?.[1]||'var(--tinta)'}"`;
  const ler=()=>E.saudePreferencias?.atleta||{};
  function salvarPainel(patch){
    saudeGravar(()=>{E.saudePreferencias={...E.saudePreferencias,atleta:{...ler(),...patch}}});
  }
  const fontes=()=>typeof stravaCache!=='undefined'?stravaCache:null;
  const nav=[['agora','Saúde agora','coracao'],['geral','Visão geral','grade'],['rede','Conexões de treino','rede'],['performance','Desempenho','grafico'],['calendario','Treinos','agenda'],['fontes','Fontes de dados','fonte'],['central','Sobre a Central','']];
  const modos=['corrida','mtb','natacao'];
  const metricas=[['sono','Sono','sono','var(--marca)'],['prontidao','Prontidão','coracao','var(--sucesso)'],['esforco','Esforço','esforco','var(--roxo)']];
  function abrir(pagina){
    let agora=hoje();
    const op={foco:'',camada:'',modo:'3D',metrica:'duracaoSeg',sport:'',zona:'',semanas:12,ano:+agora.slice(0,4),frequencia:'diario',rec:false,ocultos:new Set(),cal:'mes',dia:agora,angulo:0};
    const app=el('<div class="atl" aria-label="Painel do atleta"></div>');
    pagina.append(app);
    let conf,diario,todos,periodo,recorte,ultimas,planos,pararMapa,pararRede,erroStrava='',emCurso=false;
    let semana,corporal,pararAtualizacao;
    const foco=()=>op.foco||(diario.some(r=>r.energia!=null||r.sono!=null||r.prontidao!=null||r.esforco!=null)||!todos.length?'recuperacao':'treinos');
    const usandoMedidas=()=>!!corporal.mapa&&(op.camada?op.camada==='medidas':!Object.keys(ultimas).length);
    const $=s=>app.querySelector(s),$$=s=>[...app.querySelectorAll(s)];
    const abrirTreino=ref=>{const a=todos.find(x=>x.ref===ref);if(a)detalhes(a)};
    const atualiza=()=>{
      agora=hoje();conf=D.preferencias(ler());
      diario=Object.values(conf.diario||{}).filter(r=>r&&D.valida(r.data)&&r.data<=agora).sort((a,b)=>a.data.localeCompare(b.data));
      todos=D.preparar(EsportesAtividades.atividades(),fontes()?.atividades||[],conf.atividades);
      periodo=D.periodo(todos,agora,op.semanas);recorte=periodo.itens;
      ultimas=D.mapa(todos,Date.now());
      semana=D.semanaAtual(todos,agora);
      corporal=D.composicao(E.peso,agora);
    };
    function alternarIndicadores(){
      return botoes('foco',[['treinos','Treinos'],['recuperacao','Recuperação']],foco());
    }
    function faixaSemana(){
      const {ativos,dias,itens,segundos,km}=semana;
      return `<button class="atl-card atl-energia atl-semana" data-acao="verSemana">
        <span><span class="atl-label">${ic('agenda',16)} Últimos 7 dias</span>
        <span class="atl-score">${ativos.length}<small>/7 dias ativos</small><em>${rotulo(itens.length,'treino')}</em></span></span>
        <span><span class="atl-row"><span>${segundos?tempo(segundos):'Sem duração'}${km?' · '+numero(km,2)+' km':''}</span>
          <span>${dia(dias[0])} — ${dia(agora)}</span></span>
          <span class="atl-ritmo-semana">${dias.map(d=>`<span class="${ativos.includes(d)?'com-treino':''}">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][D.data(d).getDay()]} ${+d.slice(-2)}</span>`).join('')}</span>
        </span></button>`;
    }
    function desempenhoRecente(){
      const registros=todos.filter(a=>a.data<=agora);
      return [['duracaoSeg','Duração','agenda','var(--marca)',''],['fc','FC média','coracao','var(--sucesso)','bpm'],['pontos','Esforço relativo','esforco','var(--roxo)','pts']].map(([k,n,icon,cor,un])=>{
        const ultimos=registros.filter(a=>a[k]!=null&&(k==='pontos'||a[k]>0)).slice(0,8).reverse();
        const a=ultimos.at(-1),valor=!a?'—':k==='duracaoSeg'?tempo(a[k]):numero(a[k],0);
        const legenda=a?(k==='pontos'?'Strava':esportes[a.sport][0])+' · '+dia(a.data):'Sem medição';
        return `<button class="atl-card atl-metrica atl-sessao" ${a?'data-treino="'+esc(a.ref)+'"':'data-acao="atividades"'} style="--cor:${cor}">
          <span class="atl-mtop"><span class="atl-anel">${ic(icon,22)}</span><span>${n}<strong>${valor} ${a&&un?`<span>${un}</span>`:''}</strong></span>${ic('expandir',16)}</span>
          ${G.linha(ultimos,k,cor,'atl-sessao-'+k)}<small data-curto="${a?dia(a.data):'Sem dados'}">${legenda}</small></button>`;
      }).join('');
    }
    function cabecalho(){
      const hora=new Date().getHours(),saudacao=hora<12?'Bom dia':hora<18?'Boa tarde':'Boa noite';
      const ativos=unico(todos.filter(a=>a.data<=agora).map(a=>a.sport)).sort((a,b)=>Number(a==='outros')-Number(b==='outros')).slice(0,3);
      return `<div class="atl-boas">
        <div class="atl-avatar" aria-hidden="true">L</div><div class="atl-ident">
          <span class="atl-label">${nomeDia(agora)}</span><h1>${saudacao}, Léo</h1>
          <div class="atl-chips">${ativos.length?ativos.map(k=>`<span ${estilo(k)}>${ic(k,16)}${esportes[k][0]}</span>`).join(''):'<button data-acao="registrar">＋ Registrar treino</button>'}</div>
        </div>
        <div class="atl-troca">${alternarIndicadores()}</div><button class="atl-objetivo" data-acao="ajustes"><span>${ic('alvo',16)} Objetivo do atleta</span><strong>${esc(conf.objetivo||'Evoluir minha performance')}</strong></button>
      </div>`;
    }
    function energia(){
      if(foco()==='treinos')return faixaSemana();
      const r=diario.filter(x=>x.energia!=null).at(-1),v=r?.energia,hojeMesmo=r?.data===agora;
      return `<button class="atl-card atl-energia" data-acao="medir">
        <span><span class="atl-label">${ic('energia',17)} Energia ${r&&!hojeMesmo?'registrada':'agora'}</span>
        <span class="atl-score">${v??'—'}<small>/100</small><em>${v==null?'Registrar':v>=80?'Muito alta':v>=60?'Alta':v>=40?'Moderada':v>=20?'Baixa':'Muito baixa'}</em></span></span>
        <span><span class="atl-row"><span>${r?.fonte==='Garmin'?'Body Battery · Garmin':r?esc('Energia · '+r.fonte):'Body Battery · Garmin ou registro manual'}</span><span>${r?esc(dia(r.data)+', '+r.hora):'＋'}</span></span>
        <span class="atl-bateria" style="--nivel:${Number(v)||0}%"></span></span></button>`;
    }
    function metricasHTML(){
      if(foco()==='treinos')return desempenhoRecente();
      return metricas.map(([k,n,icon,cor])=>{
        const r=diario.filter(x=>x[k]!=null).at(-1),v=r?.[k];
        return `<button class="atl-card atl-metrica" data-metrica="${k}" style="--cor:${cor};--valor:${Math.min(100,(v||0)/(k==='sono'?4.8:1))}%">
          <span class="atl-mtop"><span class="atl-anel">${ic(icon,22)}</span><span>${n}<strong>${v==null?'—':k==='sono'?tempo(v*60):v+'%'}</strong></span>${ic('expandir',16)}</span>
          ${G.linha(diario,k,cor,'atl-'+k)}
          <small data-curto="${r?dia(r.data):'＋ Registrar'}">${r?'Último registro · '+dia(r.data):'＋ Adicionar registro'}</small></button>`;
      }).join('');
    }
    function corpoHTML(){
      const medidas=usandoMedidas();
      return `<div class="atl-card atl-corpo"><div class="atl-row"><h2>${medidas?'Massa magra por região':'Fadiga muscular agora'}</h2>${botoes('modo',[['3D','3D'],['2D','2D']],op.modo)}</div>
        <div class="atl-escolha">
          ${corporal.mapa?botoes('camada',[['medidas','Composição'],['fadiga','Fadiga']],medidas?'medidas':'fadiga'):''}
          <button data-acao="metodo" class="atl-metodo">${medidas?'Avaliação de '+fmtDataAno(corporal.mapa.data)+' · Toque em uma região':Object.keys(ultimas).length?'Estimativa por tempo desde a última série com carga.':'Para ver a estimativa, registre as séries com carga e repetições.'} ${ic('info',14)}</button>
        </div>
        <div class="atl-palco">
          <div class="atl-radar"></div><div class="atl-modelo"></div>
          <aside class="atl-musculo" hidden></aside>
        </div>
        <div class="atl-controle" hidden>
          <button data-vista="0">Frente</button>
          <input type="range" aria-label="Girar corpo" min="0" max="360" step="1" value="${op.angulo}">
          <button data-vista="180">Costas</button>
        </div>
        <div class="atl-legenda">${medidas?Object.entries(D.regioes).map(([k,[n,c]])=>`<button data-regiao="${k}">${ponto(c,n+' · '+valorRegiao(k))}</button>`).join(''):estados.map((s,i)=>ponto(cores[i],s)).join('')+ponto(semDados,'Sem dados')}</div>
        <button class="atl-grupos" data-acao="metodo">${medidas?'Ver avaliação completa':'Ver grupos musculares'} ${ic('seta',14)}</button>
        ${!medidas&&!Object.keys(ultimas).length?'<button data-acao="completar" class="atl-link atl-completar">Completar treino de força →</button>':''}
      </div>`;
    }
    function medidasHTML(){
      const {medidas}=corporal;
      if(!medidas.length)return '';
      const itens=[['peso','Peso','kg','var(--azul)'],['gordura','Gordura corporal','%','var(--atl-ocre)'],['musculo','Músculo esquelético','kg','var(--sucesso)']];
      return `<div class="atl-card atl-medidas"><div class="atl-row"><h3>Composição corporal</h3><button data-acao="medidas" class="atl-link">Ver medidas →</button></div>
      <div class="atl-dados-corpo">${itens.map(([k,n,un,c])=>{
        const r=medidas.filter(p=>p[k]!=null).at(-1);
        if(!r)return '';
        return `<button data-acao="medidas">${n}<strong>${numero(r[k],2)} <span>${un}</span></strong>
        ${G.linha(medidas,k,c,'atl-med-'+k)}<small>${fmtDataAno(r.data)}</small></button>`;
      }).join('')}</div></div>`;
    }
    function medicos(){
      return `<div class="atl-col2">
        <div class="atl-card"><div class="atl-row"><h3>HRV e FC de repouso</h3>${botao('medir','Registrar indicadores','mais','atl-ic')}</div><div class="atl-col2 atl-hrv">
        ${[['vfc','VFC','ms','var(--azul)'],['fc','FC de repouso','bpm','var(--vermelho)']].map(([k,n,un,c])=>{
          const r=diario.filter(x=>x[k]!=null).at(-1);
          return `<button data-metrica="${k}">${n}<strong>${r?.[k]??'—'} <small>${un}</small></strong>${G.linha(diario,k,c,'atl-'+k)}<small>${r?dia(r.data):'Registrar'}</small></button>`;
        }).join('')}</div></div>
        <div class="atl-card"><div class="atl-row"><h3>Profissionais</h3>${botao('ajustes','Editar profissionais','expandir','atl-ic')}</div>
        ${pessoas.map((nome,i)=>`<button class="atl-lista" data-acao="ajustes">${ic('pessoa')}<span>${nome}</span><small>${esc(conf.profissionais?.[i]||'Sem vínculo')}</small>${ic('seta',15)}</button>`).join('')}</div></div>`;
    }
    function selecao(id){
      return `<select data-selecao="${id}" aria-label="${id==='sport'?'Modalidade do volume':'Modalidade das zonas'}"><option value="">Todas</option>${Object.entries(esportes).filter(([k])=>recorte.some(a=>a.sport===k)).map(([k,[n]])=>`<option value="${k}" ${op[id]===k?'selected':''}>${n}</option>`).join('')}</select>`;
    }
    function resumo(){
      const comTempo=recorte.filter(a=>a.duracaoSeg>0);
      return `<div class="atl-row atl-intro"><div><span class="atl-label">Visão geral</span><h2>${comTempo.length?tempo(soma(comTempo,duracao)).trim()+' de treino.':recorte.length?'Duração não registrada.':'Seus treinos.'} <em>${rotulo(recorte.length,'atividade registrada','atividades registradas')}.</em></h2></div>
      <select data-selecao="semanas" aria-label="Período dos gráficos">${[4,8,12,24,52].map(n=>`<option value="${n}" ${op.semanas===n?'selected':''}>Últimas ${n} semanas</option>`).join('')}</select></div>
      <div class="atl-row atl-datas"><span>${dia(periodo.inicio)} — ${dia(agora)} · ${agora.slice(0,4)}</span><span><b>${recorte.length}</b> atividades　<b>${periodo.dias}</b> dias ativos</span></div>`;
    }
    const duracao=a=>a.duracaoSeg;
    function volume(){
      const k=op.metrica,filtrar=l=>l.filter(a=>(!op.sport||a.sport===op.sport)&&a[k]>0);
      const itens=filtrar(recorte),ids=Object.keys(esportes).filter(id=>itens.some(a=>a.sport===id));
      const valor=v=>k==='duracaoSeg'?tempo(v):numero(v)+(k==='peso'?' kg':' km');
      const blocos=periodo.blocos.map(b=>({...b,valores:ids.map(id=>soma(filtrar(b.itens).filter(a=>a.sport===id),a=>a[k]))}));
      const max=Math.max(1,...blocos.map(b=>soma(b.valores)));
      return `<div class="atl-card atl-volume"><div class="atl-row"><h3>Volume semanal</h3><div class="atl-controles">
        ${botoes('metrica',[['duracaoSeg','Tempo'],['distanciaKm','Distância'],['peso','Peso']],k)}${selecao('sport')}</div></div>
        <strong class="atl-total">${itens.length?valor(soma(itens,a=>a[k])):'—'}</strong><small>${rotulo(itens.length,'atividade','atividades')} com ${k==='peso'?'carga × repetições':k==='distanciaKm'?'distância':'duração'}</small>
        <div class="atl-barras"><div class="atl-escala">${[1,.75,.5,.25,0].map(p=>`<span>${itens.length?valor(max*p):'—'}</span>`).join('')}</div>
        <div class="atl-colunas">${blocos.map((b,i)=>{
          const txt=[dia(b.de)+' – '+dia(b.ate),...ids.map((id,j)=>b.valores[j]?esportes[id][0]+' '+valor(b.valores[j]):'').filter(Boolean)].join(' · ');
          return `<button data-data="${b.de}" data-dica="${txt}" aria-label="${txt}">${b.valores.map((v,j)=>v?`<i style="height:${100*v/max}%;background:${esportes[ids[j]][1]}"></i>`:'').join('')}
            ${i%Math.ceil(blocos.length/5)===0?`<small>${dia(b.de)}</small>`:''}</button>`;
        }).join('')}</div></div>
        <div class="atl-legenda">${ids.map(id=>ponto(esportes[id][1],esportes[id][0])).join('')||'Sem registros neste período'}</div></div>`;
    }
    function medias(){
      const itens=recorte.filter(a=>a.duracaoSeg>0),total=soma(itens,duracao);
      const linhas=Object.keys(esportes).map(id=>{
        const lista=itens.filter(a=>a.sport===id),v=soma(lista,duracao);
        return [id,...esportes[id],v,tempo(v),Math.round(v/60/lista.length)+' min'];
      }).filter(l=>l[3]>0);
      const lista=i=>linhas.map(([,n,c],j)=>`<div class="atl-lista">${ponto(c,n)}<span>${linhas[j][i]}</span></div>`).join('');
      return `<div class="atl-card"><h3>Duração média por sessão</h3><strong class="atl-total">${itens.length?Math.round(total/60/itens.length):'—'} <small>min</small></strong>
        <small>${rotulo(itens.length,'sessão','sessões')}</small>${lista(5)}</div>
        <div class="atl-card atl-dist"><h3>Distribuição do volume</h3><small>Tempo registrado por modalidade</small>
        ${G.rosca(linhas,total,tempo(total))}${lista(4)}</div>`;
    }
    function zonas(){
      const itens=recorte.filter(a=>a.zonas&&(!op.zona||a.sport===op.zona));
      const linhas=['Muito leve','Leve','Moderada','Intensa','Muito intensa'].map((n,i)=>[n,['var(--azul)','var(--marca)','var(--sucesso)','var(--atl-ocre)','var(--vermelho)'][i],soma(itens,a=>a.zonas[i])]);
      const total=soma(linhas,l=>l[2]);
      return `<div class="atl-row"><h3>Distribuição por zonas</h3>${selecao('zona')}</div><small>Tempo por faixa de frequência cardíaca · ${rotulo(itens.length,'treino')}</small>
        ${linhas.map(([n,c,v],i)=>`<div class="atl-zona"><span>Z${i+1} · ${n}</span><span class="atl-trilho"><i style="width:${total?100*v/total:0}%;background:${c}"></i></span><span>${total?numero(100*v/total)+'%':'—'}<small>${total?tempo(v):'—'}</small></span></div>`).join('')}
        <button class="atl-link" data-acao="atividades">${total?'Editar tempos por atividade':'Informar tempos por zona'} →</button>`;
    }
    const listaTreinos=itens=>itens.map(a=>`<button class="atl-lista atl-atividade" data-treino="${esc(a.ref)}" ${estilo(a.sport)}>
      <span class="atl-simbolo">${ic(a.sport)}</span><span><small>${esportes[a.sport][0]}</small><b>${esc(a.nome)}</b><small>${dia(a.data)} · ${tempo(a.duracaoSeg)} · ${esc(a.fonte)}</small></span>${ic('seta',16)}</button>`).join('')||vazio('Ainda não há atividades no período.');
    function visao(){
      return `${resumo()}<div class="atl-col3"><div id="atl-volume">${volume()}</div>${medias()}</div>
      <div class="atl-col21"><div id="atl-zonas" class="atl-card">${zonas()}</div><div class="atl-card"><div class="atl-row"><h3>Últimas atividades</h3><button class="atl-link" data-acao="atividades">Ver mais</button></div>
      ${listaTreinos(recorte.slice(0,3))}${botao('registrar','Registrar treino','mais')}</div></div>
      <div class="atl-card" id="atl-constancia">${constancia()}</div>`;
    }
    function constancia(){
      const ano=op.ano,semana=op.frequencia==='semanal',inicio=ano+'-01-01',fim=ano+'-12-31';
      const itens=todos.filter(a=>a.data>=inicio&&a.data<=fim&&a.data<=agora),dias=unico(itens.map(a=>a.data)).length;
      const indice=new Map();
      for(const a of itens){
        const chave=semana?D.segunda(a.data):a.data;
        if(!indice.has(chave))indice.set(chave,[]);
        indice.get(chave).push(a);
      }
      const paleta=['var(--linha)',...[30,53,76,100].map(n=>
        `color-mix(in srgb,var(--leo-ui,var(--marca)) ${n}%,var(--card))`)];
      const colunas=[];
      let anterior='';
      for(let d=D.segunda(inicio);d<=fim;d=mover(d,7)){
        const rotuloMes=MESES[+mover(d,3).slice(5,7)-1];
        const cab=rotuloMes!==anterior&&mover(d,3).slice(0,4)===String(ano)?rotuloMes:'';
        anterior=rotuloMes;
        const celulas=Array.from({length:semana?1:7},(_,i)=>{
          const data=mover(d,i),l=indice.get(data)||[],min=soma(l,duracao)/60;
          if(!semana&&(data<inicio||data>fim))return '<span></span>';
          const nivel=l.length?Math.min(4,1+Math.floor(min/(semana?90:30))):0;
          const txt=(semana?'Semana de ':'')+dia(data)+' · '+rotulo(l.length,'treino')+(l.length?' · '+tempo(min*60)+' · '+numero(soma(l,a=>a.distanciaKm))+' km · '+numero(soma(l,a=>a.peso))+' kg':'');
          return `<button data-data="${data}" title="${txt}" data-dica="${txt}" aria-label="${txt}" style="background:${paleta[nivel]}"></button>`;
        }).join('');
        colunas.push(`<div><small>${cab}</small>${celulas}</div>`);
      }
      return `<div class="atl-row"><h3>Constância</h3><div class="atl-controles">${botoes('frequencia',[['diario','Diário'],['semanal','Semanal']],op.frequencia)}
      <button data-ano="-1" aria-label="Ano anterior">‹</button>${ano}<button data-ano="1" aria-label="Ano seguinte">›</button></div></div>
      <small>${rotulo(dias,'dia ativo','dias ativos')} · ${rotulo(itens.length,'treino')} em ${ano}</small>
      <div class="atl-rolar"><div class="atl-heat ${semana?'atl-semanal':''}">${colunas.join('')}</div></div>
      <div class="atl-fim"><span>Menos</span>${paleta.map(c=>`<i style="background:${c}"></i>`).join('')}<span>Mais</span></div>`;
    }
    function rede(){
      const ids=Object.keys(esportes).filter(k=>recorte.some(a=>a.sport===k));
      return `<div class="atl-card"><div class="atl-row"><h2>Conexões de treino</h2><button class="atl-switch" data-acao="rec" role="switch" aria-checked="${op.rec}">Recuperação <i></i></button></div>
      <p>As cores ligam treinos do mesmo esporte. As linhas claras conectam modalidades na mesma semana.</p><small data-contagem></small>
      <div class="atl-universo">
        <canvas tabindex="0" aria-label="Gire arrastando ou use as setas para selecionar um treino e Enter para abrir"></canvas>
        <output hidden></output><div hidden class="atl-vazio">${recorte.length?'Ative uma modalidade para ver os treinos.':'A rede aparece após seu primeiro treino no período.'}</div>
        <div class="atl-zoom"><button data-zoom="1" aria-label="Aproximar">${ic('mais')}</button><button data-zoom="-1" aria-label="Afastar">${ic('menos')}</button><button data-zoom="0" aria-label="Restaurar posição">${ic('volta')}</button></div>
      </div><div class="atl-legenda">${ids.map(k=>`<button data-filtro="${k}" aria-pressed="${!op.ocultos.has(k)}">${ponto(esportes[k][1],esportes[k][0]+' · '+recorte.filter(a=>a.sport===k).length)}</button>`).join('')}
      ${op.rec?'<span data-rec-dias class="atl-dot" style="--cor:var(--tinta)"></span>':''}</div></div>`;
    }
    function montarRede(){
      pararRede?.();
      const box=$('#atl-rede');box.innerHTML=rede();
      pararRede=G.galaxia(box,recorte.filter(a=>!op.ocultos.has(a.sport)),op.rec?diario.filter(d=>d.data>=periodo.inicio):[],a=>a.sport==='recuperacao'?medir(a.data):detalhes(a));
    }
    function porMusculo(){
      const itens=recorte.filter(a=>a.sport==='musculacao'),series=itens.flatMap(a=>a.series);
      const paleta=[
        'var(--marca)','var(--sucesso)','var(--atl-ocre)','var(--azul)','var(--roxo)','var(--vermelho)',
        'var(--atl-oliva)','light-dark(#996627,#eabe76)','light-dark(#007d91,#6bcedc)',
        'light-dark(#a62b79,#eb89c3)','light-dark(#654837,#d6bca3)','var(--suave)'
      ];
      const linhas=Object.entries({...grupos,outros:'Sem grupo'}).map(([k,n],i)=>{
        const v=series.filter(s=>(s.grupo||'outros')===k).length;
        return [k,n,paleta[i],v,rotulo(v,'série')];
      }).filter(l=>l[3]).sort((a,b)=>b[3]-a[3]);
      return {linhas,series,itens};
    }
    const faixa=(k,n)=>`<div class="atl-row atl-modalidade"><span ${estilo(k)}>${ic(k,20)} ${esportes[k][0]}</span><small>${rotulo(n,'atividade')}</small></div>`;
    function desempenho(){
      const {linhas,series,itens}=porMusculo();
      return `<div class="atl-row"><h2>Desempenho por modalidade</h2><small>${dia(periodo.inicio)} — ${dia(agora)}</small></div>
        ${faixa('musculacao',itens.length)}<div class="atl-card atl-forca"><div class="atl-row"><h3>Histórico de séries</h3><button class="atl-link" data-acao="exercicios">Ver por exercício →</button></div>
        <small>${rotulo(itens.length,'treino')} · ${rotulo(unico(series.map(s=>s.exercicioId)).length,'exercício')} · ${rotulo(linhas.filter(l=>l[0]!=='outros').length,'grupo muscular','grupos musculares')}</small>
        <div class="atl-col12">${G.rosca(linhas,series.length,rotulo(series.length,'série'))}
          <div>${linhas.map(([k,n,c,v,txt])=>`<button data-grupo="${k}" data-fatia="${k}" class="atl-lista">${ponto(c,n)}<span>${txt}</span><span>${numero(100*v/series.length)}%</span>${ic('seta',15)}</button>`).join('')||vazio('Registre as séries do treino de musculação para ver a distribuição.')}</div>
        </div></div>
        ${modos.map(k=>{
          const lista=recorte.filter(a=>a.sport===k),nome=k==='mtb'?'velocidade':'ritmo';
          return `${faixa(k,lista.length)}<div class="atl-col2">
            <div class="atl-card"><h3>Tendência de ${nome}</h3><small>Cada ponto é um treino. A linha mostra a média dos últimos três.</small>${G.dispersao(lista,k,false)}</div>
            <div class="atl-card"><h3>Eficiência aeróbica</h3><small>${k==='mtb'?'Velocidade':'Ritmo'} e frequência cardíaca média por treino.</small>${G.dispersao(lista,k,true)}</div></div>`;
        }).join('')}`;
    }
    function calendario(){
      const semana=op.cal==='semana',faixa=D.calendario(op.dia,semana);
      planos=[];
      const mapa=EsportesCalendario.porData(faixa,'',todos);
      return `<div class="atl-card"><div class="atl-row"><h2>Treinos</h2><div class="atl-controles">${botao('plano','Planejar','mais')}${botao('registrar','Registrar','mais')}${botoes('cal',[['semana','Semana'],['mes','Mês']],op.cal)}</div></div>
        <div class="atl-row atl-mes"><h3>${semana?dia(faixa.inicio)+' — '+dia(faixa.fim)+' · '+faixa.fim.slice(0,4):mes(op.dia)}</h3><div class="atl-controles">${botao('hoje','Hoje')}<button data-mover="-1" aria-label="Período anterior">‹</button><button data-mover="1" aria-label="Próximo período">›</button></div></div>
        <div class="atl-cal ${semana?'atl-cal-sem':''}">${[...mapa].map(([d,l],i)=>{
          const fora=!semana&&d.slice(0,7)!==op.dia.slice(0,7);
          return `<div class="atl-dia ${fora?'atl-fora':''} ${d===agora?'atl-hoje':''}"><button data-novo="${d}" aria-label="Planejar em ${d}"><small>${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'][i%7]}</small> <b>${+d.slice(8)}</b></button>
          ${[...l.realizados,...l.planejados].map(a=>{
            const feito=!!a.ref,k=a.sport||a.modalidade;
            const attr=feito?'data-treino="'+esc(a.ref)+'"':'data-plano="'+(planos.push(a)-1)+'"';
            return `<button ${attr} ${estilo(k)} class="atl-evento ${feito?'atl-feito':''}" title="${esc(a.nome)}" aria-label="${esc(d+' · '+a.nome+' · '+(feito?'Concluído':'Planejado'))}">
              <span>${ic(k,16)}${feito?ic('ok',14):''}</span><b>${esc(a.nome)}</b><small>${feito?tempo(a.duracaoSeg):esc(a.hora||'Planejado')}</small></button>`;
          }).join('')}</div>`;
        }).join('')}</div><div class="atl-legenda">${ic('ok',14)} Concluído　 ◻ Planejado</div></div>`;
    }
    function origens(){
      const recentes=diario.filter(r=>r.data>=mover(agora,-29));
      return `<h2>Fontes de dados</h2><p>Cobertura dos últimos 30 dias</p>
        <div class="atl-col2">${['Garmin','Health Connect'].map((fonte,i)=>{
          const l=recentes.filter(d=>d.fonte===fonte);
          return `<div class="atl-card"><div class="atl-row"><span class="atl-marca" style="--cor:${i?'var(--roxo)':'var(--azul)'}">${ic(i?'coracao':'volta',22)}</span><small>${l.length?'Via arquivo ou manual':'Sem conexão direta'}</small></div>
          <h3>${fonte}</h3><small>${l.length?'Último registro · '+dia(l.at(-1).data):'Sem registros nos últimos 30 dias'}</small>
          ${[['sono','Sono'],['vfc','VFC'],['fc','FC em repouso']].map(([k,n])=>{
            const count=l.filter(r=>r[k]!=null).length;
            return `<div class="atl-zona"><span>${n}</span><span class="atl-trilho"><i style="width:${100*count/30}%;background:var(--sucesso)"></i></span><span>${count} d</span></div>`;
          }).join('')}
          <button class="atl-link" data-fonte="${fonte}">Adicionar registro →</button></div>`;
        }).join('')}</div>
        <div class="atl-card atl-row atl-strava"><div><h3>Strava</h3><small role="status">${esc(statusFonte())}</small></div>
          <div class="atl-controles">${botao('strava','Abrir Strava')}${naNuvem()?botao('sincronizar','Sincronizar','volta'):''}</div></div>
        <div class="atl-outras">${['Apple Saúde','Oura','WHOOP','Zwift','Rouvy','Hevy','TrainingPeaks','COROS','Intervals.icu'].map((n,i)=>`<div class="atl-card atl-row"><span class="atl-marca" style="--cor:${['var(--roxo)','var(--marca)','var(--azul)'][i%3]}">${ic(i<3?'coracao':i<6?'mtb':'grafico')}</span><b>${n}</b>${D.fontes.includes(n)?`<button data-fonte="${n}" class="atl-link">Manual</button>`:'<small>Sem conexão</small>'}</div>`).join('')}</div>
        <div class="atl-fim">${botao('csv','Importar indicadores por CSV')}${botao('medir','Registrar indicadores','mais')}</div>`;
    }
    function estrutura(){
      return `<div class="atl-topo"><div><button data-acao="sair" class="atl-logo" aria-label="Ir para a Central do Léo">léo<span>.</span></button><span>Painel do atleta</span></div>
        <div><button class="atl-status" data-ir="fontes" title="${esc(statusFonte())}">${DEV?'Prévia local':rotulo(todos.length,'atividade')}</button>
        ${botao('clinica','Saúde clínica','coracao','atl-clinica')}${botao('sair','Sair do painel','sair','atl-sair')}${botao('ajustes','Configurar painel','ajustes','atl-ic')}</div></div>
        <nav class="atl-nav" aria-label="Seções do painel">${nav.map(([id,n,k])=>`<button data-ir="${id}" aria-label="${n}" title="${n}">${k?ic(k,20):'L.'}</button>`).join('')}</nav>
        <div class="atl-conteudo">
          <section id="atl-agora">${cabecalho()}
            <nav class="sc-atalhos-atleta" aria-label="Atalhos de Saúde">
              ${botao('exames','Exames','exame')}${botao('tratamentos','Tratamentos','plano')}${botao('medidas','Medidas','grafico')}${botao('medicamentos','Medicamentos','mais')}${botao('consultas','Consultas','agenda')}${botao('documentos','Documentos','grade')}
            </nav>
            ${energia()}<div class="atl-col12 atl-hoje-grid"><div class="atl-pilha">${metricasHTML()}</div>${corpoHTML()}</div>${medidasHTML()}${medicos()}</section>
          <section id="atl-geral">${visao()}</section>
          <section id="atl-rede"></section>
          <section id="atl-performance">${desempenho()}</section>
          <section id="atl-calendario">${calendario()}</section>
          <section id="atl-fontes">${origens()}</section>
          <section id="atl-central" class="atl-card"><h2>Central do Léo</h2><p>Os treinos de Esportes e do Strava aparecem aqui com os registros de Saúde.</p>
          <div class="atl-controles">${botao('clinica','Saúde clínica','coracao')}${botao('esportes','Esportes','musculacao')}${botao('emergencia','Ficha de emergência')}${botao('sair','Sair do painel','sair')}</div></section>
        </div><div class="atl-dica" role="tooltip" hidden></div>`;
    }
    function dialogo(titulo,sub,conteudo,montar=()=>{}){
      abrirModal(esc(titulo),esc(sub),(c,fechar)=>{
        c.closest('.fundo').classList.add('atl-fundo');c.classList.add('atl-modal');
        c.innerHTML=conteudo;montar(c,fechar);
      },null,{recarregar:false});
    }
    const campo=(k,n,v='',attrs='')=>`<label>${n}<input name="${k}" value="${esc(v)}" ${attrs}></label>`;
    function formulario(titulo,sub,campos,gravar,iniciar=()=>{},texto='Salvar'){
      dialogo(titulo,sub,`<form class="atl-form">${campos}<p role="alert"></p><div class="atl-fim"><button type="button" data-cancelar>Cancelar</button><button class="atl-primario">${texto}</button></div></form>`,(c,fechar)=>{
        const f=c.querySelector('form');
        f.querySelector('[data-cancelar]').onclick=fechar;
        f.onsubmit=e=>{
          e.preventDefault();
          try{gravar(Object.fromEntries(new FormData(f)),f)}
          catch(err){f.querySelector('[role=alert]').textContent=err.message;return}
          fechar();pintar();
        };
        iniciar(f,fechar);
      });
    }
    function ajustes(){
      formulario('Meu painel','Escolha o objetivo e os profissionais que acompanham você.',
        campo('objetivo','Objetivo do atleta',conf.objetivo||'Evoluir minha performance','maxlength="80" required')+
        pessoas.map((n,i)=>campo('p'+i,n,conf.profissionais?.[i],'maxlength="80"')).join('')+
        '<small>O arco do sono usa oito horas como referência visual.</small><div class="atl-controles"><button type="button" data-diario>Meus indicadores</button><button type="button" data-csv>Importar CSV</button></div>',
        d=>salvarPainel({objetivo:d.objetivo.trim(),profissionais:pessoas.map((_,i)=>d['p'+i].trim())}),(f,fechar)=>{
          f.querySelector('[data-diario]').onclick=()=>{fechar();historico()};
          f.querySelector('[data-csv]').onclick=()=>{fechar();importar()};
        });
    }
    const titulos={energia:'Energia',sono:'Sono',prontidao:'Prontidão',esforco:'Esforço',vfc:'VFC',fc:'FC de repouso'};
    const leitura=(r,k)=>r[k]==null?'—':k==='sono'?tempo(60*r[k]):r[k]+({vfc:' ms',fc:' bpm',energia:'/100'}[k]||'%');
    function historico(k){
      const l=diario.filter(d=>!k||d[k]!=null).reverse();
      dialogo(titulos[k]||'Meus indicadores','Um registro por dia. Toque numa data para editar.',
        `<div class="atl-controles">${botao('novo','Registrar hoje','mais')}${botao('importar','Importar CSV')}</div>`+
        (l.map(r=>`<button class="atl-lista" data-registro="${r.data}"><span>${fmtDataAno(r.data)}<small>${esc(r.fonte+' · '+r.hora)}</small></span><span>${esc(k?leitura(r,k):Object.keys(titulos).filter(k=>r[k]!=null).map(k=>titulos[k]+' '+leitura(r,k)).join(' · '))}</span>${ic('seta',14)}</button>`).join('')||vazio('Nenhum registro disponível.')),
        (c,fechar)=>{c.onclick=e=>{
          const b=e.target.closest('button');if(!b)return;fechar();
          if(b.dataset.acao==='importar')importar();else medir(b.dataset.registro||agora);
        }});
    }
    function medir(data=agora,fonte='Manual'){
      const padrao=new Date().toTimeString().slice(0,5);
      formulario('Indicadores do dia','Preencha apenas o que foi medido. Deixe em branco os demais campos.',
        `<div class="atl-col2">${campo('data','Data',data,`type="date" required max="${agora}"`)}${campo('hora','Hora',padrao,'type="time" required')}</div>
        <label>Fonte<select name="fonte">${D.fontes.map(n=>`<option>${n}</option>`).join('')}</select></label>
        <div class="atl-col2">${Object.entries(titulos).map(([k,n])=>campo(k,n+' '+({energia:'(0 a 100)',sono:'(minutos)',prontidao:'(%)',esforco:'(%)',vfc:'(ms)',fc:'(bpm)'}[k]),'',`type="number" min="0" step="1" max="${D.limites[k]}" inputmode="numeric"`)).join('')}</div>
        <small data-estado></small><div><button type="button" data-historico>Ver histórico</button> <button type="button" data-apagar hidden>Excluir dia</button></div>`,
        d=>{
          const r=D.validar(d,agora);salvarPainel({diario:{...ler().diario,[r.data]:r}});
        },(f,fechar)=>{
          const lerDia=()=>{
            const r=conf.diario[f.elements.data.value];
            for(const k of Object.keys(titulos))f.elements[k].value=r?.[k]??'';
            f.elements.hora.value=r?.hora||padrao;f.elements.fonte.value=r?.fonte||fonte;
            f.querySelector('[data-estado]').textContent=r?'Você está editando um registro existente.':'Novo registro';
            f.querySelector('[data-apagar]').hidden=!r;
          };
          f.elements.data.onchange=lerDia;lerDia();
          f.querySelector('[data-historico]').onclick=()=>{fechar();historico()};
          f.querySelector('[data-apagar]').onclick=()=>{
            if(!confirm('Excluir os indicadores desta data?'))return;
            const registros={...ler().diario};delete registros[f.elements.data.value];
            try{salvarPainel({diario:registros})}catch(err){f.querySelector('[role=alert]').textContent=err.message;return}
            fechar();pintar();
          };
        });
    }
    function importar(){
      let registros=[];
      formulario('Importar indicadores','Use o modelo com ponto e vírgula, data AAAA-MM-DD, hora HH:MM e sono em minutos. Os dias já registrados serão preservados.',
        `<a download="indicadores.csv" href="data:text/csv;charset=utf-8,${encodeURIComponent(D.cabecalho+'\n')}">Baixar modelo CSV</a>
        <small>Fontes aceitas · ${D.fontes.join(', ')}.</small><label>Selecionar arquivo CSV<input type="file" name="arquivo" accept=".csv,text/csv" required></label><div data-previa></div>`,
        ()=>{
          const dados={...ler().diario},novos=registros.filter(r=>!dados[r.data]);
          if(!novos.length)throw Error('Nenhum dia novo disponível para importar.');
          for(const r of novos)dados[r.data]=r;
          salvarPainel({diario:dados});
        },f=>{
          const b=f.querySelector('.atl-primario'),campo=f.elements.arquivo;b.disabled=true;
          campo.onchange=async()=>{
            const file=campo.files[0];registros=[];b.disabled=true;
            const alerta=f.querySelector('[role=alert]'),resumo=f.querySelector('[data-previa]');alerta.textContent=resumo.textContent='';
            if(!file)return;
            try{
              if(file.size>1024*1024)throw Error('O limite é 1 MB por arquivo.');
              const csv=await file.text();if(file!==campo.files[0])return;
              registros=D.lerCSV(csv,agora);const novos=registros.filter(r=>!ler().diario?.[r.data]);
              resumo.textContent=rotulo(novos.length,'dia novo','dias novos')+' · '+(registros.length-novos.length)+' já registrados';
              b.disabled=!novos.length;
            }catch(e){alerta.textContent=e.message}
          };
        },'Importar');
    }
    function atividades(){
      dialogo('Atividades','Treinos realizados · '+dia(periodo.inicio)+' — '+dia(agora),botao('registrar','Registrar treino','mais')+listaTreinos(recorte),(c,fechar)=>{
        c.onclick=e=>{
          const b=e.target.closest('button');if(!b)return;fechar();
          if(b.dataset.treino)abrirTreino(b.dataset.treino);else registrar();
        };
      });
    }
    function exercicios(grupo){
      const itens=porMusculo().itens;
      const porNome=new Map();
      for(const a of itens)for(const s of a.series){
        if(grupo&&(s.grupo||'outros')!==grupo)continue;
        if(!porNome.has(s.nome))porNome.set(s.nome,new Map());
        const m=porNome.get(s.nome);if(!m.has(a))m.set(a,[]);m.get(a).push(s);
      }
      dialogo(grupos[grupo]||'Histórico por exercício',dia(periodo.inicio)+' — '+dia(agora),
        [...porNome].map(([nome,treinos])=>`<details><summary>${esc(nome)} · ${rotulo(treinos.size,'treino')}</summary>${[...treinos].map(([a,series])=>`<button class="atl-lista" data-treino="${esc(a.ref)}"><span>${fmtDataAno(a.data)}</span><span>${series.map(serieTexto).join(' · ')}</span></button>`).join('')}</details>`).join('')||vazio('Sem séries para exibir.'),
        (c,fechar)=>c.onclick=e=>{const b=e.target.closest('[data-treino]');if(b){fechar();abrirTreino(b.dataset.treino)}});
    }
    function planejar(dia,anterior=null){
      EsportesCalendario.editarPlano(dia,'',anterior,d=>{op.dia=d;pintar()});
    }
    function registrar(a=null){
      const plano=a&&!a.ref?a:null;
      abrirModal('Atividade','Registro de Esportes',(c,fechar)=>{
        const mod=a?.modalidade,atividade=a?.ref?a:null;
        EsportesAtividades.abrirRegistro(c,{modalidade:['corrida','mtb','hyrox','musculacao'].includes(mod)?mod:'',
          atividade,data:a?.data||agora,local:a?.local||'',nome:a?.nome||'',planejadoId:a?.planejadoId||plano?.id||'',
          aoCancelar:fechar,aoSalvar:treino=>{op.dia=treino.data;fechar();pintar()}});
      },null,{recarregar:false});
    }
    const serieTexto=s=>esc([s.repeticoes!=null?s.repeticoes+' rep.':'',s.cargaKg!=null?s.cargaKg+' kg':'',s.esforco].filter(Boolean).join(' × ')||'Série registrada');
    function ficha(a){
      if(!a.series?.length)return '';
      const biblioteca=EsportesExercicios.listar('musculacao');
      const ids=unico(a.series.map(s=>s.exercicioId));
      return `<div class="atl-row"><h4>Ficha · ${rotulo(ids.length,'exercício')}</h4>${rotulo(a.series.length,'série')}</div>`+
      ids.map(id=>{
        const l=a.series.filter(s=>s.exercicioId===id),img=biblioteca.find(e=>e.id===id)?.imagem;
        return `<details><summary>${img?`<img alt="" src="${esc(img)}">`:''}${esc(l[0].nome)} · ${rotulo(l.length,'série')}</summary>${l.map((s,i)=>`<p>${pad(i+1)}　${serieTexto(s)}</p>`).join('')}</details>`;
      }).join('');
    }
    function editarZonas(a){
      const extra=conf.atividades?.[a.ref]||conf.atividades?.['s/'+a.stravaId]||{};
      const original=fontes()?.atividades?.find(x=>String(x.id)===a.stravaId)?.fcMedia;
      formulario('Frequência cardíaca','Informe os tempos em minutos e segundos (mm:ss) ou deixe em branco. A soma não pode ultrapassar a duração do treino.',
        campo('fc','FC média (bpm)',original||extra.fc||'','type="number" min="1" max="400" step="any" '+(original?'readonly':''))+
        Array.from({length:5},(_,i)=>{
          const v=extra.zonas?.[i];return campo('z'+i,'Zona '+(i+1),v?Math.floor(v/60)+':'+pad(v%60):'','placeholder="00:00"');
        }).join(''),d=>{
          const z=Array.from({length:5},(_,i)=>{
            const v=d['z'+i].trim();if(!v)return 0;
            if(!/^\d{1,5}:[0-5]\d$/.test(v))throw Error('Confira o tempo da zona '+(i+1)+'.');
            const [m,s]=v.split(':').map(Number);return m*60+s;
          });
          if(a.duracaoSeg&&soma(z)>a.duracaoSeg)throw Error('A soma excede a duração registrada de '+tempo(a.duracaoSeg)+'.');
          salvarPainel({atividades:{...ler().atividades,[a.ref]:{...extra,zonas:z,fc:!original&&d.fc?+d.fc:null}}});
        });
    }
    function editarEtapas(plano){
      const etapas=Object.hasOwn(conf.etapas,plano.id)?conf.etapas[plano.id]:[];
      formulario('Etapas planejadas','Uma etapa por linha. Escreva a distância em km, um espaço e o ritmo em min/km. Exemplo de formato 2,5 6:30.',
        `<label>Distância e ritmo<textarea rows="6" name="etapas">${esc(etapas.map(t=>t.km+' '+t.ritmo).join('\n'))}</textarea></label>`,d=>{
          const l=d.etapas.trim().split('\n').filter(x=>x.trim()).map((x,i)=>{
            const m=x.trim().match(/^(\d{1,3}(?:[.,]\d{1,3})?)\s+(\d{1,2}):([0-5]\d)$/);
            if(!m||!+m[1].replace(',','.')||!(+m[2]||+m[3]))throw Error('Confira a etapa '+(i+1)+'.');
            return {km:+m[1].replace(',','.'),ritmo:m[2]+':'+m[3],seg:+m[2]*60+ +m[3]};
          });
          salvarPainel({etapas:{...ler().etapas,[plano.id]:l}});
        });
    }
    function detalhes(a){
      const feito=!!a.ref,plano=feito?(E.esportes?.planejados||[]).find(p=>p.id===a.planejadoId):a;
      const etapas=plano&&Object.hasOwn(conf.etapas,plano.id)?conf.etapas[plano.id]:[],min=Math.min(...etapas.map(t=>t.seg));
      const extras=[a.fc?numero(a.fc)+' bpm de média':'',a.pico?numero(a.pico)+' bpm de pico':'',a.pontos!=null?'Esforço relativo · '+numero(a.pontos)+' pts no Strava':'',a.calorias?a.calorias+' kcal':'',a.local,a.hora].filter(Boolean).join(' · ');
      const parciais=Array.isArray(a.detalhes?.parciais)?a.detalhes.parciais.filter(Boolean):[];
      dialogo(a.nome,nomeDia(a.data)+' · '+(feito?'Concluído':'Planejado'),
        (feito?`<div class="atl-col2 atl-valores"><span>${tempo(a.duracaoSeg)}<small>Duração registrada</small></span><span>${a.distanciaKm!=null?numero(a.distanciaKm,2)+' km':'—'}<small>Distância registrada</small></span></div>`:'')+
        `<p>${esc(extras)}</p>${ficha(a)}${parciais.length?'<h4>Parciais registradas</h4>'+parciais.map(p=>`<p>${esc(p.tipo)} · ${tempo(p.segundos)}</p>`).join(''):''}
        ${etapas.length?`<h4>Etapas planejadas</h4><div class="atl-etapas">${etapas.map(t=>`<i style="flex:${t.km};height:${100*(min/t.seg)**3}%"></i>`).join('')}</div>
        ${etapas.map((t,i)=>`<p>${pad(i+1)}　${numero(t.km,3)} km · ${esc(t.ritmo)} /km</p>`).join('')}`:''}
        <div class="atl-controles">${plano?.modalidade==='corrida'?botao('etapas','Editar etapas'):''}
        ${feito?botao('fc','FC e zonas'):!a.recorrente?botao('editar','Editar plano'):''}
        ${a.modalidade!=='outros'&&a.data<=agora?botao('registro',feito?'Ver detalhes':'Registrar treino','seta','atl-primario'):''}</div>`,
        (c,fechar)=>c.onclick=e=>{
          const b=e.target.closest('[data-acao]');if(!b)return;
          fechar();({etapas:()=>editarEtapas(plano),fc:()=>editarZonas(a),editar:()=>planejar(a.data,a),registro:()=>registrar(a)})[b.dataset.acao]();
        });
    }
    function regiao(k){
      return Object.keys(D.regioes).find(id=>D.regioes[id][2].includes(k));
    }
    function valorRegiao(id){
      const lista=corporal.mapa.valores[id];
      return lista.every(v=>v!=null)?numero(soma(lista),2)+' kg':'—';
    }
    function detalheRegiao(id){
      const [nome,cor]=D.regioes[id],lista=corporal.mapa.valores[id];
      const linhas=lista.map((v,i)=>`<small>${lista.length===1?'Massa magra':i===0?'Lado direito':'Lado esquerdo'} · ${v==null?'Sem dados':numero(v,2)+' kg'}</small>`).join('');
      return `<b>${ponto(cor,nome)}</b>${linhas}`;
    }
    function corCorpo(k){
      if(!usandoMedidas())return cores[ultimas[k]?.nivel]||semDados;
      const id=regiao(k);
      return id&&corporal.mapa.valores[id].some(Boolean)?D.regioes[id][1]:semDados;
    }
    function situacao(k){
      const u=ultimas[k];
      return `<b>${grupos[k]}</b>${ponto(corCorpo(k),u?estados[u.nivel]:'Sem dados')}
        ${u?`<small>${esc(u.a.nome)} · ${dia(u.a.data)} ${esc(u.a.hora||'')}</small><button class="atl-link" data-treino="${esc(u.a.ref)}">Ver treino →</button>`:''}`;
    }
    function metodo(){
      const creditos='<p><a class="atl-link" href="./atlas/CREDITOS.md" target="_blank" rel="noopener">Modelo 3D · Atlas do movimento e créditos (CC BY-SA 4.0)</a></p>';
      if(usandoMedidas()){
        dialogo('Massa magra por região','Avaliação de '+fmtDataAno(corporal.mapa.data),
          '<p>As cores identificam as regiões da avaliação. Os totais de braços e pernas somam os dois lados.</p>'+
          Object.keys(D.regioes).map(id=>`<div class="atl-lista atl-linha-grupo">${detalheRegiao(id)}</div>`).join('')+botao('medidas','Histórico de medidas','seta','atl-primario')+creditos,
          (c,fechar)=>c.querySelector('[data-acao="medidas"]').onclick=()=>{fechar();saudeIr('medidas')});
        return;
      }
      dialogo('Fadiga muscular agora','Estimativa visual por grupo muscular',
        '<p>As cores mostram o tempo desde a última série com carga e repetições. O painel usa o início do dia quando falta a hora do treino.</p><p>Até 24 h em vermelho, de 24 a 48 h em laranja e a partir de 48 h em verde. Cinza indica falta de dados. Esses intervalos são uma convenção gráfica e não medem a recuperação do corpo.</p>'+
        Object.keys(grupos).map(k=>`<div class="atl-lista atl-linha-grupo">${situacao(k)}</div>`).join('')+creditos,
        (c,fechar)=>c.onclick=e=>{const b=e.target.closest('[data-treino]');if(b){fechar();abrirTreino(b.dataset.treino)}});
    }
    function selecionarMusculo(k){
      const pop=$('.atl-musculo');
      if(usandoMedidas()){
        const id=Object.hasOwn(D.regioes,k)?k:regiao(k);
        pop.hidden=!id;
        pop.innerHTML=id?botao('fecharMusculo','Fechar','fechar','atl-ic')+detalheRegiao(id)+'<button class="atl-link" data-acao="metodo">Ver avaliação →</button>':'';
        return;
      }
      pop.hidden=!k;
      pop.innerHTML=k?botao('fecharMusculo','Fechar','fechar','atl-ic')+situacao(k):'';
    }
    function silhueta(costas){
      const forma=(k,d)=>`<path data-musculo="${k}" fill="${corCorpo(k)}" d="${d}"><title>${grupos[k]}</title></path>`;
      // As duas vistas compartilham o contorno. Cada grupo tem uma única área clicável por lado.
      const contorno=`M74 43 Q75 54 69 57 L47 64 Q30 65 28 84 L26 101
        C23 111 24 122 21 132 C14 144 15 162 10 177 L5 188
        Q3 193 5 203 L8 212 Q12 218 15 211 L18 199 L20 201
        Q23 202 21 191 L19 181 C26 166 35 155 36 139
        Q44 123 46 104 C52 118 57 133 55 149 L49 172
        C43 192 45 219 51 242 L56 269 Q57 281 54 293
        C48 316 59 345 58 367 L56 381 Q55 386 46 394
        Q40 402 51 403 L67 402 Q73 402 73 395 L71 376
        C69 352 80 324 77 304 Q74 284 77 268 L81 238 Q82 213 85 208`;
      const bracos=forma('ombros',costas
        ?'M50 66 Q30 64 29 91 Q40 89 47 95 Q54 84 50 66Z'
        :'M52 66 C38 64 29 73 29 94 Q42 92 48 84 Q48 74 52 66Z')
        +forma(costas?'triceps':'biceps',costas
          ?'M29 93 Q37 90 45 97 Q45 116 36 131 L33 117 L26 130 Q22 112 29 93Z'
          :'M31 95 Q41 92 45 89 C47 104 41 125 34 131 Q22 121 31 95Z')
        +forma('antebracos',costas
          ?'M24 132 Q30 135 34 130 C37 146 25 167 18 178 L14 177 Q23 155 24 132Z M22 135 Q15 145 12 174 Q20 157 22 135Z'
          :'M22 132 Q27 140 34 135 C32 152 25 163 18 177 Q24 156 22 132Z M20 136 Q15 147 12 176 L15 177 Q22 152 20 136Z');
      const tronco=costas
        ?forma('costas',`M84 53 L74 50 Q72 59 53 65 Q70 78 84 105Z
          M53 69 Q58 86 47 97 Q54 117 65 121 L82 109 Q72 87 53 69Z
          M50 108 Q59 125 66 124 L83 112 L81 151 L73 163 Q58 145 50 108Z
          M57 137 Q56 153 53 164 L72 167 Q62 155 57 137Z`)
        :forma('peito','M54 68 Q65 66 78 71 Q84 73 84 79 L84 99 Q76 108 60 102 L46 93 Q52 88 54 68Z')
          +forma('abdomen',`M84 104 Q73 108 66 106 L68 119 Q75 121 84 118Z
            M84 121 Q76 123 68 122 L69 135 Q77 137 84 134Z
            M84 137 Q76 139 69 138 L70 151 Q77 154 84 151Z
            M84 154 Q77 157 70 154 Q72 172 84 182Z
            M49 99 Q56 104 63 105 L66 130 Q56 121 49 99Z
            M55 120 Q66 131 66 139 L68 157 L54 149 Q57 136 55 120Z
            M54 152 Q64 157 77 178 L51 166Z`);
      const pernas=costas
        ?forma('gluteos','M52 167 Q68 165 82 174 Q85 185 83 201 C76 216 55 213 47 201 Q46 183 52 167Z')
          +forma('posteriores',`M48 205 Q56 213 65 213 Q65 245 58 268 Q47 232 48 205Z
            M68 213 Q76 213 82 207 Q79 244 74 272 Q62 250 68 213Z`)
        :forma('quadriceps',`M51 170 Q61 186 60 214 L60 257 Q42 218 51 170Z
          M55 171 Q72 178 76 194 Q78 221 64 257 Q62 244 62 219 Q63 192 55 171Z
          M80 205 Q82 226 75 263 Q71 275 66 264 Q75 234 80 205Z`);
      const gemeos=forma('panturrilhas',costas
        ?`M59 286 Q66 292 64 316 L62 334 C54 327 49 305 59 286Z
          M73 284 Q63 297 67 327 L69 342 C75 332 82 304 73 284Z`
        :`M56 292 Q59 302 58 329 Q50 309 56 292Z
          M74 288 Q81 312 70 346 Q68 310 74 288Z`);
      const lado=`<path d="${contorno} L85 44Z" fill="#adbbcd" stroke="none"/>
        <path d="${contorno}" fill="none" stroke="#8597ad" stroke-width="1"/>
        ${bracos}${tronco}${pernas}${gemeos}
        <path d="M73 54 Q74 61 83 68 M11 182 L18 184 M10 197 L9 210 M14 197 L12 212
          M58 378 Q64 382 70 378 M51 394 Q60 397 70 393
          ${costas?'M59 274 Q67 280 74 274 M81 155 L84 170':'M57 272 Q68 266 74 273 Q74 283 67 286 Q60 283 57 272Z M52 82 Q64 74 82 78'}"
          stroke="#768da8" stroke-width="1.1" stroke-opacity=".65" fill="none" pointer-events="none"/>`;
      return `<svg viewBox="0 0 170 410" role="img" aria-label="${costas?'Costas':'Frente'}" stroke-linecap="round" stroke-linejoin="round">
        <g stroke="var(--card)" stroke-width="1.45">${lado}<g transform="translate(170 0) scale(-1 1)">${lado}</g></g>
        <path fill="#c0ccda" stroke="#8597ad" stroke-width="1" d="M67 25 Q66 5 85 5 Q104 5 103 25
          Q107 23 104 34 L101 36 Q100 44 93 49 Q85 55 77 49 Q70 44 69 36 L66 34 Q63 23 67 25Z"/>
        <path fill="#677f98" opacity=".85" d="${costas?'M68 26 Q67 7 85 7 Q103 7 102 26 L99 36 Q85 44 71 36Z':'M69 24 Q69 7 85 7 Q101 7 101 24 L96 18 Q85 21 74 18Z'}"/>
        ${costas?'':'<path d="M72 26 Q77 24 81 27 M89 27 Q94 24 98 26 M75 29 H80 M90 29 H95 M85 30 L83 36 L86 37 M80 42 Q85 43 90 42" fill="none" stroke="#6c849c" stroke-width="1.2"/>'}
      </svg>`;
    }
    async function montarMapa(){
      pararMapa?.();
      const host=$('.atl-modelo'),slider=$('.atl-controle input');
      let mapa,inativo=false;
      pararMapa=()=>{inativo=true;mapa?.sair()};
      const plano=()=>{
        host.innerHTML=silhueta(false)+silhueta(true);slider.parentElement.hidden=true;
      };
      if(op.modo==='2D'){plano();return}
      host.innerHTML=silhueta(false)+silhueta(true)+'<canvas hidden aria-label="Modelo muscular. Arraste para girar e toque em uma região para ver os detalhes."></canvas>';
      const canvas=host.lastElementChild;
      try{
        const modulo=await import('./saude-atleta-corpo.js?v=e31fc8cf48bf');
        if(inativo)return;
        mapa=await modulo.montarCorpo(canvas,corCorpo,selecionarMusculo);
        if(inativo){mapa?.sair();return}
        host.replaceChildren(canvas);canvas.hidden=false;slider.parentElement.hidden=false;
        const vistas=slider.parentElement.querySelectorAll('[data-vista]');
        const girar=n=>{
          op.angulo=n===360?360:(Math.round(n)%360+360)%360;
          slider.value=op.angulo;
          vistas.forEach(b=>b.setAttribute('aria-pressed',+b.dataset.vista===op.angulo%360));
          mapa.girar(op.angulo);
        };
        vistas.forEach(b=>b.onclick=()=>{selecionarMusculo();girar(+b.dataset.vista)});
        slider.oninput=()=>girar(+slider.value);girar(op.angulo);
        let origem;
        canvas.onpointerdown=e=>{origem=[e.clientX,e.clientY,op.angulo];canvas.setPointerCapture(e.pointerId)};
        canvas.onpointermove=e=>{if(origem)girar(origem[2]+(e.clientX-origem[0])*1.1)};
        canvas.onpointercancel=()=>{origem=null};
        canvas.onpointerup=e=>{if(origem&&Math.hypot(e.clientX-origem[0],e.clientY-origem[1])<6)mapa.tocar(e.clientX,e.clientY);origem=null};
      }catch{
        if(inativo)return;
        mapa?.sair();mapa=null;
        plano();op.modo='2D';$$('[data-campo="modo"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.val==='2D'));
        slider.parentElement.insertAdjacentHTML('afterend','<small class="atl-fallback">3D indisponível neste navegador. Mapa em 2D.</small>');
      }
    }

    function rolar(id){
      const t=$('#atl-'+id);
      app.scrollTo({top:Math.max(0,t.getBoundingClientRect().top+app.scrollTop-78),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
    function barra(){
      let ativo='agora';
      for(const [id] of nav)if($('#atl-'+id).getBoundingClientRect().top<Math.min(250,app.clientHeight*.32))ativo=id;
      if(app.scrollTop+app.clientHeight>=app.scrollHeight-3)ativo='central';
      $$('.atl-nav [data-ir]').forEach(b=>{if(b.dataset.ir===ativo)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
    }
    function atualizarGraficos(){
      $('#atl-geral').innerHTML=visao();montarRede();
      $('#atl-performance').innerHTML=desempenho();
      G.ligarRosca($('.atl-forca'),porMusculo().linhas);
    }
    function pintar(){
      if(!app.isConnected)return;
      const y=app.scrollTop;
      atualiza();app.innerHTML=estrutura();
      montarMapa();montarRede();G.ligarRosca($('.atl-forca'),porMusculo().linhas);
      app.scrollTop=y;barra();
    }
    function atualizarInicio(){
      $('.atl-boas').outerHTML=cabecalho();
      $('.atl-energia').outerHTML=energia();
      $('.atl-pilha').innerHTML=metricasHTML();
    }
    function atualizarTreinos(){
      const anterior=JSON.stringify(ultimas);
      atualiza();atualizarInicio();atualizarGraficos();
      $('#atl-calendario').innerHTML=calendario();
      if(anterior!==JSON.stringify(ultimas)){
        $('.atl-corpo').outerHTML=corpoHTML();montarMapa();
      }
    }
    function statusFonte(){
      const cache=fontes();
      if(emCurso)return 'Consultando a Central…';
      if(!cache)return erroStrava||'Sem consulta ativa';
      const status=EsportesAtividades.situacao(cache,erroStrava);
      return rotulo(cache.atividades.length,'atividade')+' na Central · '+status;
    }
    function atualizarFonte(){
      $('#atl-fontes').innerHTML=origens();
      const status=$('.atl-status');
      status.textContent=DEV?'Prévia local':emCurso?'Consultando…':erroStrava?'Conferir Strava':rotulo(todos.length,'atividade');
      status.title=statusFonte();
    }
    async function carregar(forcar){
      if(emCurso||!naNuvem())return;
      const anterior=fontes();
      emCurso=true;erroStrava='';atualizarFonte();
      try{await stravaCarregar(forcar,forcar)}
      catch{erroStrava='Não foi possível consultar o Strava.'}
      finally{emCurso=false}
      if(!app.isConnected)return;
      if(anterior!==fontes()||agora!==hoje())atualizarTreinos();
      atualizarFonte();
      // Reutiliza a leitura passiva compartilhada com Esportes, sem iniciar outra importação.
      if(!pararAtualizacao)pararAtualizacao=EsportesAtividades.acompanharImportacoes(app,(mudou,erro)=>{
        if(!app.isConnected||emCurso)return;
        erroStrava=erro?'Não foi possível consultar o Strava.':'';
        if(mudou||agora!==hoje())atualizarTreinos();
        atualizarFonte();
      });
    }
    const acoes={
      sair:()=>irTela('inicio'),clinica:()=>saudeIr('resumo'),esportes:()=>irTela('esportes'),emergencia:()=>saudeEmergencia(),
      strava:()=>irTela('strava'),sincronizar:()=>carregar(true),ajustes,medir:()=>medir(),csv:importar,atividades,metodo,
      registrar:()=>registrar(),plano:()=>planejar(op.dia),exercicios:()=>exercicios(),fecharMusculo:()=>selecionarMusculo(),
      verSemana:()=>dialogo('Últimos sete dias',dia(semana.dias[0])+' — '+dia(agora),listaTreinos(semana.itens),(c,fechar)=>{
        c.onclick=e=>{const b=e.target.closest('[data-treino]');if(b){fechar();abrirTreino(b.dataset.treino)}};
      }),
      medidas:()=>saudeIr('medidas'),exames:()=>saudeIr('exames'),tratamentos:()=>tratamentoAbrirVisaoGeral(),
      medicamentos:()=>saudeIr('medicamentos'),consultas:()=>saudeIr('queixas'),documentos:()=>saudeIr('documentos'),
      completar:()=>{const a=todos.find(t=>t.sport==='musculacao'&&t.data<=agora);registrar(a||{modalidade:'musculacao',data:agora,nome:'Musculação'})},
      hoje:()=>{op.dia=agora;$('#atl-calendario').innerHTML=calendario()},
      rec:()=>{op.rec=!op.rec;montarRede()}
    };
    function controle(k,v){
      if(k==='semanas'){op.semanas=+v;op.sport=op.zona='';op.ocultos.clear();atualiza();atualizarGraficos();return}
      op[k]=v;
      if(k==='foco')atualizarInicio();
      if(k==='modo'||k==='camada'){$('.atl-corpo').outerHTML=corpoHTML();montarMapa()}
      if(k==='sport'||k==='metrica')$('#atl-volume').innerHTML=volume();
      if(k==='zona')$('#atl-zonas').innerHTML=zonas();
      if(k==='frequencia'||k==='ano')$('#atl-constancia').innerHTML=constancia();
      if(k==='cal'||k==='dia')$('#atl-calendario').innerHTML=calendario();
    }
    app.onclick=e=>{
      $('.atl-dica').hidden=true;
      const b=e.target.closest('button,[data-treino],[data-musculo]');if(!b)return;
      const d=b.dataset;
      if(d.acao)acoes[d.acao]?.();
      if(d.ir)rolar(d.ir);
      if(d.campo)controle(d.campo,d.val);
      if(d.metrica)diario.some(r=>r[d.metrica]!=null)?historico(d.metrica):medir();
      if(d.musculo||d.regiao)selecionarMusculo(d.musculo||d.regiao);
      if(d.grupo)exercicios(d.grupo);
      if(d.treino)abrirTreino(d.treino);
      if(d.plano!=null)detalhes(planos[+d.plano]);
      if(d.fonte)medir(agora,d.fonte);
      if(d.ano)controle('ano',Math.max(1000,Math.min(9998,op.ano+(+d.ano))));
      if(d.data){op.cal='semana';controle('dia',d.data);rolar('calendario')}
      if(d.novo)planejar(d.novo);
      if(d.filtro){if(op.ocultos.has(d.filtro))op.ocultos.delete(d.filtro);else op.ocultos.add(d.filtro);montarRede()}
      if(d.mover){
        const dt=D.data(op.dia.slice(0,8)+'01');dt.setMonth(dt.getMonth()+Number(d.mover));
        controle('dia',op.cal==='semana'?mover(op.dia,7*Number(d.mover)):D.local(dt));
      }
    };
    app.onchange=e=>{const k=e.target.dataset.selecao;if(k)controle(k,e.target.value)};
    app.onkeydown=e=>{
      if(e.key==='Escape')selecionarMusculo();
      if((e.key==='Enter'||e.key===' ')&&e.target.matches('circle[data-treino]')){e.preventDefault();abrirTreino(e.target.dataset.treino)}
    };
    const dicaAlvo=e=>{
      const dica=$('.atl-dica'),b=e.target.closest('[data-dica]');
      dica.hidden=!b;if(!b)return;
      dica.textContent=b.dataset.dica;
      const r=b.getBoundingClientRect();
      dica.style.left=Math.max(8,Math.min(innerWidth-dica.offsetWidth-8,r.left+r.width/2-dica.offsetWidth/2))+'px';
      dica.style.top=Math.max(62,r.top-dica.offsetHeight-8)+'px';
    };
    app.onpointerover=dicaAlvo;app.addEventListener('focusin',dicaAlvo);
    app.onscroll=()=>{barra();$('.atl-dica').hidden=true};
    pagina._atletaDispose=()=>{pararAtualizacao?.();pararMapa?.();pararRede?.();delete pagina._atletaDispose};
    pintar();carregar(false);
  }
  return {abrir};
})();
