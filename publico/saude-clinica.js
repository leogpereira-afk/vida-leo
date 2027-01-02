/* A navegação é local. Os painéis leem a mesma ficha e os mesmos filtros de Saúde. */
var SaudeClinica=(()=>{
  'use strict';
  const areas={
    atleta:['Atleta','Painel do atleta','M2 12h5l3-8 4 16 3-8h5'],
    resumo:['Hoje','Saúde hoje','M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
    exames:['Exames','Exames e laudos','M8 3h8M10 3v6l-6 9q-1 3 2 3h12q3 0 2-3l-6-9V3M7 14h10M10 17h1'],
    medidas:['Medidas','Medidas e sinais vitais','M4 3h16l2 17H2L4 3ZM7 9q5-6 10 0M12 11l3-4M8 16h8'],
    queixas:['Consultas','Consultas e sintomas','M4 4h16v17H4zM4 10h16M8 2v4M16 2v4M12 12v6M9 15h6'],
    tratamentos:['Tratamentos','Tratamentos','M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12l1 1 2-2m2 1h3M8 17l1 1 2-2m2 1h3'],
    medicamentos:['Remédios','Medicamentos e suplementos','M4 12l8-8a5.66 5.66 0 0 1 8 8l-8 8a5.66 5.66 0 0 1-8-8ZM8 8l8 8'],
    cuidados:['Cuidados','Cuidados e prevenção','M12 2 4 5v6q0 7 8 11 8-4 8-11V5L12 2ZM8 11l3 3 5-6'],
    esportes:['Esportes','Esportes','M2 10v4M5 7v10M8 9v6M8 12h8M16 9v6M19 7v10M22 10v4'],
    documentos:['Arquivos','Documentos de saúde','M3 5h7l2 3h9v12H3zM3 11h18']
  };
  const icone=(d,t=20)=>`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const ic=k=>icone(areas[k][2]);
  const numero=(n,s,p=s+'s')=>n+' '+(n===1?s:p);
  const dentro=(r,de,ate)=>(!de||!r.data||r.data>=de)&&(!ate||!r.data||r.data<=ate);
  function rota(hash){
    const parte=/^#saude\/([a-z]+)$/.exec(hash||'')?.[1];
    return Object.hasOwn(areas,parte)?parte:'';
  }
  function endereco(k){return k==='atleta'?'#saude':'#saude/'+k}
  function botao(rotulo,fn,classe,simbolo=''){
    const b=document.createElement('button');
    b.type='button';b.className=classe;b.onclick=fn;
    b.setAttribute('aria-label',rotulo);b.title=rotulo;
    b.innerHTML=simbolo+'<span>'+esc(rotulo)+'</span>';
    return b;
  }
  function cabecalho(m,header,nav,mobile,corpo){
    const area=SaudeUI.area;
    if(!areas[area])return;
    m.classList.add('sc-pagina');
    const topo=el('<div class="sc-topo"><div class="sc-marca"><button type="button" aria-label="Voltar à Central">léo<span>.</span></button><span>Saúde clínica</span></div><div class="sc-atalhos"></div></div>');
    const voltar=()=>irTela('inicio');
    topo.querySelector('button').onclick=voltar;
    const atalhos=topo.lastElementChild;
    if(typeof SaudeAtleta!=='undefined')atalhos.append(botao('Painel do atleta',()=>saudeIr('atleta'),'sc-atleta',ic('atleta')));
    atalhos.append(botao('Central',voltar,'sc-sair',icone('M9 4H4v16h5M9 12h12m-5-5 5 5-5 5')));
    m.prepend(topo);
    const [curto,titulo]=areas[area];
    const data=new Date(hoje()+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
    const nome=header.firstElementChild;
    nome.innerHTML=`<span class="sc-selo">${ic(area)}</span><div><small>${esc(data)}</small><h1 tabindex="-1">${esc(titulo)}</h1></div>`;
    const tituloArea=nome.querySelector('h1');
    tituloArea.id='sc-titulo';
    corpo.setAttribute('aria-labelledby','sc-titulo');
    nav.querySelectorAll('button').forEach((b,i)=>{
      const k=SAUDE_AREAS[i]?.[0];
      if(!areas[k])return;
      const [abreviado,completo]=areas[k];
      b.dataset.clinica=k;
      b.setAttribute('aria-label',completo);b.title=completo;
      b.innerHTML=ic(k)+'<span>'+esc(abreviado)+'</span>';
      if(k===area)b.setAttribute('aria-current','page');
    });
    // No celular o seletor nativo reúne as demais áreas junto aos quatro atalhos.
    mobile.querySelectorAll('option').forEach(o=>{if(areas[o.value])o.textContent=areas[o.value][1]});
    const mais=el('<span class="sc-mais">'+icone('M4 6h16M4 12h16M4 18h16')+'<span>Áreas</span></span>');
    mobile.append(mais);
    nav.append(mobile);
    if(!['resumo','exames','tratamentos','medicamentos'].includes(area)){
      mobile.classList.add('sc-selecionada');mais.lastElementChild.textContent=curto;
    }
    // O conteúdo original permanece no lugar para preservar os eventos e atalhos.
    if(['exames','medidas','queixas'].includes(area)){
      const h=corpo.querySelector('.sui-section-head');
      if(h)h.classList.add('sc-acoes-secao');
    }
    if(area==='queixas'||area==='cuidados')resumoListas(corpo,area);
  }
  function resumoListas(corpo,area){
    const tipos=area==='queixas'?[['consultas','Consultas'],['queixas','Sintomas'],['fisio','Fisioterapia']]:
      [['vacinas','Vacinas'],['rastreios','Acompanhamentos'],['histFamiliar','Família']];
    const listas=[...corpo.querySelectorAll('.sui-lista')];
    if(!listas.length)return;
    const box=el('<div class="sc-numeros" role="group" aria-label="Histórico por categoria no período"></div>');
    tipos.forEach(([k,l],i)=>{
      const lista=listas[i];if(!lista)return;
      const itens=saudeListaDados(k).filter(r=>dentro(r,SaudeUI.de,SaudeUI.ate));
      const datas=itens.map(r=>r.data).filter(d=>dataISOValida(d)&&d<=hoje()).sort();
      const b=botao(l,()=>{lista.tabIndex=-1;lista.focus({preventScroll:true});lista.scrollIntoView({block:'start'})},'sc-numero');
      b.innerHTML=cartao(l,itens.length,datas.length?'Última data · '+saudeData(datas.at(-1)):'Ver registros',i);
      b.setAttribute('aria-label',l+' · '+numero(itens.length,'registro')+' no período');
      box.append(b);
    });
    listas[0].before(box);
  }
  function cartao(label,valor,info,i){
    const simbolos=['M3 12h5l3-7 4 14 2-7h4','M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M9 15h6','M4 19V9m5 10V5m5 14v-7m5 7V3'];
    return `<span class="sc-cab-num"><i>${icone(simbolos[i%3],17)}</i>${esc(label)}</span><strong>${esc(valor)}</strong><small>${esc(info)}</small>`;
  }
  function documentos(box,visiveis){
    let faixa=box.querySelector('.sc-numeros');
    if(!faixa){
      faixa=el('<div class="sc-numeros" aria-label="Arquivos encontrados"></div>');
      box.querySelector('.sdoc-lista').before(faixa);
    }
    const categorias=[['Documentos',visiveis.length,'Nos filtros atuais'],['Exames',visiveis.filter(a=>a.origem.tipo==='exames').length,'Anexos de exames'],['Tratamentos',visiveis.filter(a=>a.origem.tipo==='tratamentos').length,'Anexos de tratamentos']];
    faixa.innerHTML=categorias.map(([l,v,t],i)=>'<article class="sc-numero">'+cartao(l,v,t,i)+'</article>').join('');
  }

  // A série e o gráfico usam o mesmo grupo. Um valor qualitativo continua literal.
  function leitura(d,tipo){
    const hojeISO=hoje();
    const registros=d.todos.filter(p=>{
      if(!dataISOValida(p.data)||p.data>hojeISO)return false;
      if(tipo!=='peso')return true;
      // Uma avaliação parcial não substitui a última leitura deste indicador.
      return d.metrica?.chave==='peso'?p.valor>0:String(p.original??'').trim()!=='';
    });
    const data=registros.at(-1)?.data;
    const ultimos=registros.filter(p=>p.data===data);
    const p=ultimos.length===1?ultimos[0]:null;
    let valor='—',unidade='';
    if(ultimos.length>1)valor=numero(ultimos.length,'registro');
    if(p){
      const aguardando=p.registro.resultado==='Aguardando';
      const vazio=p.original==null||String(p.original).trim()==='';
      valor=aguardando?'Aguardando':vazio?'Sem valor':saudeValor(p.original);
      if(!aguardando&&!vazio)unidade=p.unidade;
    }
    return {valor,unidade,data,ultimos,p};
  }
  function indicadores(box,tipo,d,registros,periodo,selecionar){
    let grade=box.querySelector('.sc-painel-serie');
    if(!grade){
      grade=el('<div class="sc-painel-serie"><div class="sc-leituras"></div><div class="sc-grafico"></div></div>');
      const grafico=grade.lastElementChild;
      // Conservar a tabela original, os controles, as ações por teclado e os pontos.
      grafico.append(...box.children);
      box.append(grade);
    }
    const pilha=grade.firstElementChild;
    pilha.replaceChildren();
    const {p,ultimos,valor,unidade,data}=leitura(d,tipo);
    const recorte=registros.filter(r=>dentro(r,periodo.de,periodo.ate));
    const hojeISO=hoje();
    const validos=recorte.filter(r=>dataISOValida(r.data)&&r.data<=hojeISO);
    const datas=[...new Set(validos.map(r=>r.data))].sort();
    const titulo=d.metrica?.rotulo||(tipo==='exames'?'Exame':tipo==='vitais'?'Sinal vital':'Medida');
    const card=el(`<article class="sc-valor">
      <div class="sc-cab-num"><i>${ic(tipo==='exames'?'exames':'medidas')}</i>${data?'Última data':'Sem data confirmada'}</div>
      <h3>${esc(titulo)}</h3><strong>${esc(valor)} <small>${esc(unidade)}</small></strong>
      <p>${data?esc(saudeData(data)):'Sem registro no período'}</p></article>`);
    const fonte=[d.grupo?.laboratorio,d.grupo?.fonte,d.grupo?.metodo].filter(Boolean);
    if(fonte.length)card.append(el('<p>'+esc([...new Set(fonte)].join(' · '))+'</p>'));
    if(p){
      const ref=p.registro.referenciaLaudo;
      if(tipo==='exames'&&ref!=null&&String(ref).trim())card.append(el('<p class="sc-ref">Referência do laudo · '+esc(ref)+'</p>'));
      card.append(botao('Abrir registro',()=>saudeEditarRegistro(tipo,p.registro),'sc-link'));
    }else if(ultimos.length>1){
      card.append(botao('Ver todos os registros',()=>{
        const tabela=box.querySelector('.sui-evolucao-dados');
        if(tabela){tabela.open=true;tabela.querySelector('summary').focus();tabela.scrollIntoView({block:'center'})}
      },'sc-link'));
    }
    pilha.append(card);
    const contexto=el('<article class="sc-contexto"><div class="sc-cab-num"><i>'+ic('queixas')+'</i>Histórico do período</div><div class="sc-dupla"></div></article>');
    contexto.lastElementChild.innerHTML=`<div><strong>${datas.length}</strong><small>${datas.length===1?'Dia com registro':'Dias com registro'}</small></div><div><strong>${recorte.length}</strong><small>${recorte.length===1?'Registro':'Registros'}</small></div>`;
    pilha.append(contexto);
    const opcoes=SaudeEvolucaoModelo.metricas(tipo,recorte);
    if(opcoes.length>1){
      const rotulo=tipo==='exames'?'Marcadores':'Indicadores';
      const total=el('<article class="sc-escolher"><div class="sc-cab-num"><i>'+ic('resumo')+'</i>'+rotulo+' · '+opcoes.length+'</div><div></div></article>');
      const linha=total.lastElementChild;
      for(const opt of opcoes){
        const b=botao(opt.rotulo,()=>selecionar(opt.chave),'sc-chip');
        b.setAttribute('aria-pressed',String(d.metrica?.chave===opt.chave));
        linha.append(b);
      }
      pilha.append(total);
    }
  }
  function semana(itens,fim){
    const dias=Array.from({length:7},(_,i)=>{
      const dt=new Date(fim+'T12:00:00Z');
      dt.setUTCDate(dt.getUTCDate()-6+i);
      return {data:dt.toISOString().slice(0,10),nome:['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][dt.getUTCDay()],usos:[]};
    });
    const mapa=new Map(dias.map(d=>[d.data,d]));
    for(const t of itens)for(const u of Array.isArray(t.usos)?t.usos:[]){
      if(!u||u.desfeitoEm)continue;
      mapa.get(u.data)?.usos.push({nome:t.oque||'Item do plano',hora:u.hora||''});
    }
    return dias;
  }
  function painelPlano(box,grupo){
    const dias=semana(grupo.itens,hoje()),q=dias.reduce((s,d)=>s+d.usos.length,0);
    const faixa=el(`<section class="sc-semana" aria-label="Usos registrados no plano">
      <div class="sc-semana-titulo"><span>${ic('tratamentos')} Últimos 7 dias</span><strong>${numero(q,'uso')}</strong></div>
      <div class="sc-dias" role="group" aria-label="Consultar registros por dia"></div>
      <div class="sc-dia-detalhe" aria-live="polite" hidden></div>
    </section>`);
    const nav=faixa.querySelector('.sc-dias'),detalhe=faixa.lastElementChild;
    for(const d of dias){
      const n=d.usos.length;
      const b=botao(saudeData(d.data)+' · '+numero(n,'uso registrado','usos registrados'),()=>{
        const mostrar=b.getAttribute('aria-pressed')!=='true';
        for(const item of nav.children)item.setAttribute('aria-pressed',String(mostrar&&item===b));
        detalhe.hidden=!mostrar;detalhe.replaceChildren();
        if(!mostrar)return;
        detalhe.append(el('<strong>'+esc(saudeData(d.data))+'</strong>'));
        if(!n)detalhe.append(el('<span>Sem uso registrado neste dia.</span>'));
        for(const u of d.usos.slice().sort((a,b)=>String(a.hora).localeCompare(String(b.hora)))){
          detalhe.append(el('<span>'+esc([u.hora,u.nome].filter(Boolean).join(' · '))+'</span>'));
        }
      },'sc-dia');
      b.dataset.comUso=String(n>0);b.setAttribute('aria-pressed','false');
      b.innerHTML=`<span>${d.nome} ${d.data.slice(8)}</span><b>${n||'—'}</b>`;
      nav.append(b);
    }
    box.prepend(faixa);
    const grafico=box.querySelector('.trat-grafico'),seletor=box.querySelector('.trat-metrica select');
    const painel=grafico?.closest('.trat-card');
    if(!painel?.selecionarMetrica||!seletor)return;
    const metricas=[...box.querySelectorAll('.trat-kpi')];
    const atualizar=()=>metricas.forEach((card,i)=>card.querySelector('button')?.setAttribute('aria-pressed',String(tratamentoMetrica===METRICAS_TRATAMENTO[i][0])));
    metricas.forEach((card,i)=>{
      const [chave,nome]=METRICAS_TRATAMENTO[i];
      const b=botao('Ver evolução de '+nome,()=>{
        painel.selecionarMetrica(chave);atualizar();
        grafico.scrollIntoView({block:'center'});
      },'sc-ver-metrica',icone('M7 17 17 7M8 7h9v9',16));
      card.append(b);
    });
    seletor.addEventListener('change',atualizar);
    atualizar();
  }
  return {rota,endereco,cabecalho,semana,leitura,indicadores,painelPlano,documentos};
})();
