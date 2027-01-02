/* Linha do tempo do avatar. Só o formulário clínico grava no histórico. */
function criarPainelCorpo(opcoes){
  'use strict';
  const {app,ic,dialogo,campo,pintar,selecionarMusculo}=opcoes;
  const C=SaudeCorpo,$=s=>app.querySelector('.atl-corpo '+s);
  const campos=[
    ['peso','Peso','kg'],['cintura','Cintura','cm'],['gordura','Gordura','%'],
    ...SaudePainelModelo.perimetros,['altura','Altura','cm'],['massaMuscularEsqueletica','Músculo esquelético','kg'],
    ['massaMagra','Massa livre de gordura','kg'],['massaGorda','Massa de gordura','kg']
  ];
  const grupo={
    peito:['peitoral'],costas:['peitoral','cintura'],abdomen:['cintura'],gluteos:['quadril'],
    bracos:['bracoDireito','bracoEsquerdo'],coxas:['coxaDireita','coxaEsquerda'],
    panturrilhas:['panturrilhaDireita','panturrilhaEsquerda']
  };
  const n=v=>AtletaGraficos.numero(v,2);
  const nomeData=r=>fmtDataAno(r.data)+(/^\d\d:\d\d$/.test(r.hora)?' · '+r.hora:'');
  let serie=[],indice=-1,escolha,simulacao,meta={},timer,aplicar;
  const atual=()=>simulacao||serie[indice];
  const medidasDoDia=a=>C.perimetros.filter(k=>a.fontes[k]===a.registro).length;
  function atualizar(dados,hoje){
    serie=C.historico(dados,hoje);
    indice=escolha?serie.findIndex(a=>a.registro===escolha||(escolha.id&&a.registro.id===escolha.id)):-1;
    if(indice<0)indice=serie.length-1;
    simulacao=simulacao&&serie.length?C.simular(serie.at(-1),meta):null;
  }
  function origem(a,k){
    const r=a.fontes[k];
    if(!r)return 'Sem medida';
    if(simulacao&&r===simulacao.registro)return 'Meta';
    return r===a.registro?'Nesta avaliação':nomeData(r);
  }
  function linha(a,[k,nome,u]){
    const v=a.valores[k];
    return `<div class="atl-fita-linha"><span>${nome}</span><strong>${v?n(v)+' '+u:'—'}</strong><small>${origem(a,k)}</small></div>`;
  }
  function detalhes(creditos){
    pausar();
    const a=atual();
    dialogo(simulacao?'Simulação de meta':'Minhas medidas',a&&!simulacao?nomeData(a.registro):'Como o avatar funciona',
      '<p>O avatar é uma aproximação visual. A altura define a proporção no mesmo enquadramento. As circunferências medidas nesta data têm prioridade.</p>'+
      '<p>Nas áreas sem medida, o desenho parte da última referência disponível ou das proporções do modelo. O peso e a composição corporal ajudam a estimar as mudanças. A lista mostra apenas os valores informados.</p>'+
      (a?campos.map(f=>linha(a,f)).join(''):'')+
      '<p>Para comparar avaliações, meça sempre nos mesmos pontos e registre cada lado separadamente.</p>'+creditos);
  }
  function detalheGrupo(k){
    pausar();
    const a=atual(),chaves=grupo[k]||(['quadriceps','posteriores'].includes(k)?grupo.coxas:grupo.bracos);
    return '<b>'+AtletaDados.grupos[k]+'</b>'+(a?campos.filter(f=>chaves.includes(f[0])).map(([id,nome,u])=>
      `<small>${nome} · ${a.valores[id]?n(a.valores[id])+' '+u+' · '+origem(a,id):'Sem medida'}</small>`).join(''):'')+
      '<button class="atl-link" data-acao="metodo">Ver medidas →</button>';
  }
  function resumo(a){
    const ate=serie.slice(0,indice+1);
    const prioridade=([k])=>a.fontes[k]===a.registro?2:a.valores[k]?1:0;
    return campos.slice().sort((a,b)=>prioridade(b)-prioridade(a)).slice(0,6).map(([k,nome,u])=>{
      const v=a.valores[k],antes=simulacao?serie.at(-1).valores[k]:ate.find(item=>item.valores[k])?.valores[k];
      const d=v&&antes?Math.round((v-antes)*100)/100:0;
      const anterior=a.fontes[k]&&a.fontes[k]!==a.registro;
      const detalhe=anterior?origem(a,k):d?(d>0?'+':'−')+n(Math.abs(d))+' '+(u==='%'?'p.p.':u):!v?'Sem medida':simulacao?'Meta':'';
      return `<button data-acao="metodo" class="atl-fita-valor"><span>${nome}</span><strong>${v?n(v)+' <span>'+u+'</span>':'—'}</strong><small ${d&&!anterior?'class="atl-diferenca"':''}>${detalhe}</small></button>`;
    }).join('');
  }
  function html(){
    if(!serie.length)return '<div class="atl-iniciar-corpo"><small>Registre seu peso ou uma medida para personalizar o avatar.</small><button class="atl-btn atl-primario" data-novo-corpo>Registrar medidas</button></div>';
    return `<div class="atl-evolucao-corpo">
      <div class="atl-evolucao-topo">
        <select data-avaliacao aria-label="Avaliação corporal">${serie.map(({registro:r},i)=>`<option value="${i}">${i+1} · ${nomeData(r)}</option>`).join('')}</select>
        <span data-simulacao hidden>Meta simulada</span>
        <button class="atl-link" data-acao="metodo" data-resumo-corpo></button>
      </div>
      <div class="atl-tempo-corpo">
        <button data-animar-corpo class="atl-ic" title="Reproduzir evolução" aria-label="Reproduzir evolução">${ic('play',18)}</button>
        <button data-inicio-corpo>Início</button>
        <input data-linha-corpo type="range" aria-label="Linha do tempo corporal" min="0" max="${serie.length-1}" step="1">
        <button data-atual-corpo>Atual</button>
      </div>
      <small class="atl-nota-corpo"></small>
      <div class="atl-acoes-corpo">
        <button class="atl-btn" data-editar-corpo></button>
        <button class="atl-btn atl-primario" data-novo-corpo>${ic('mais',15)} Nova avaliação</button>
        <button class="atl-link" data-meta-corpo>${ic('alvo',16)}<span>Simular meta</span></button>
      </div>
    </div>`;
  }
  function mostrar(animar=true){
    const a=atual(),fim=serie.length-1;
    if(!a)return;
    const fita=$('[data-linha-corpo]'),data=$('[data-avaliacao]');
    data.value=fita.value=indice;
    data.hidden=!!simulacao;
    fita.setAttribute('aria-valuetext',nomeData(serie[indice].registro));
    $('.atl-tempo-corpo').hidden=!fim&&!simulacao;
    for(const sel of ['[data-animar-corpo]','[data-inicio-corpo]','[data-linha-corpo]'])$(sel).hidden=!fim;
    $('[data-inicio-corpo]').setAttribute('aria-pressed',!simulacao&&indice===0);
    $('[data-atual-corpo]').setAttribute('aria-pressed',!simulacao&&indice===fim);
    $('[data-simulacao]').hidden=!simulacao;
    $('[data-resumo-corpo]').textContent=simulacao?'Ver simulação →':medidasDoDia(a)+'/9 circunferências →';
    const repete=campos.some(([k])=>a.fontes[k]&&a.fontes[k]!==a.registro);
    $('.atl-nota-corpo').textContent=simulacao?'Prévia em relação ao atual. Nada foi salvo.':!fim?'Adicione outra avaliação para acompanhar sua evolução.':
      indice?'Variação desde a primeira medida de cada item.'+(repete?' Valores anteriores mostram a data da coleta.':''):'Primeira de '+serie.length+' avaliações';
    const editar=$('[data-editar-corpo]');
    editar.hidden=!!simulacao;
    editar.textContent=medidasDoDia(a)===9&&a.valores.altura?'Editar medidas':'Completar medidas';
    $('[data-novo-corpo]').hidden=!!simulacao;
    $('[data-meta-corpo] span').textContent=simulacao?'Ajustar meta':'Simular meta';
    $('.atl-fita').innerHTML=resumo(a);
    if(animar){selecionarMusculo();aplicar(a.perfil)}
  }
  function pausar(){
    if(!timer)return;
    clearTimeout(timer);timer=null;
    const botao=$('[data-animar-corpo]');
    if(botao){botao.innerHTML=ic('play',18);botao.setAttribute('aria-label',botao.title='Reproduzir evolução')}
  }
  function ir(i,reproduzindo=false){
    if(!reproduzindo)pausar();
    indice=i;escolha=i===serie.length-1?null:serie[i].registro;simulacao=null;mostrar();
  }
  function reproduzir(){
    if(timer){pausar();return}
    if(simulacao||indice===serie.length-1)ir(0);
    const b=$('[data-animar-corpo]');
    b.innerHTML=ic('pausa',18);b.setAttribute('aria-label',b.title='Pausar evolução');
    const proxima=()=>{
      if(!app.isConnected||indice>=serie.length-1){pausar();return}
      ir(indice+1,true);
      if(indice>=serie.length-1)pausar();
      else timer=setTimeout(proxima,Math.max(530,Math.min(1500,18000/serie.length)));
    };
    timer=setTimeout(proxima,950);
  }
  function editar(nova){
    pausar();
    saudeEditarRegistro('peso',nova?null:serie[indice].registro,salvo=>{
      if(salvo){escolha=salvo;simulacao=null;pintar()}
    },{abrirMedidas:true});
  }
  function simular(){
    pausar();
    const ultima=serie.at(-1);
    const inputs=campos.filter(([k])=>['peso','gordura',...C.perimetros].includes(k)).map(([k,nome,u])=>
      campo(k,nome+' ('+u+')',meta[k]||'','type="number" min="0.1" step="any" inputmode="decimal" placeholder="'+(ultima.valores[k]?n(ultima.valores[k]):'—')+'"'+(k==='gordura'?' max="99.99"':''))).join('');
    dialogo('Simular meta','Informe só o que deseja mudar em relação à última avaliação. A prévia não altera seu histórico.',
      `<form class="atl-form"><div class="atl-meta-campos">${inputs}</div><p role="alert"></p><div class="atl-fim"><button type="button" data-cancelar>Cancelar</button><button class="atl-primario">Ver simulação</button></div></form>`,
      (c,fechar)=>{
        const form=c.querySelector('form');
        form.querySelector('[data-cancelar]').onclick=fechar;
        form.onsubmit=e=>{
          e.preventDefault();
          const dados=Object.fromEntries([...new FormData(form)].filter(([,v])=>v!==''));
          const previa=C.simular(ultima,dados);
          if(!previa){form.querySelector('[role=alert]').textContent='Preencha pelo menos uma meta.';return}
          meta=dados;simulacao=previa;indice=serie.length-1;escolha=null;fechar();mostrar();
        };
      });
  }
  function ligar(mudar){
    aplicar=mudar;
    $('[data-novo-corpo]').onclick=()=>editar(true);
    if(!serie.length)return;
    $('[data-editar-corpo]').onclick=()=>editar(false);
    $('[data-meta-corpo]').onclick=simular;
    $('[data-inicio-corpo]').onclick=()=>ir(0);
    $('[data-atual-corpo]').onclick=()=>ir(serie.length-1);
    $('[data-animar-corpo]').onclick=reproduzir;
    $('[data-avaliacao]').onchange=e=>ir(+e.target.value);
    $('[data-linha-corpo]').oninput=e=>ir(+e.target.value);
    mostrar(false);
  }
  return {atualizar,html,ligar,detalhes,detalheGrupo,pausar,temDados:()=>!!serie.length,
    perfil:pessoal=>(pessoal?atual():serie.at(-1))?.perfil};
}
