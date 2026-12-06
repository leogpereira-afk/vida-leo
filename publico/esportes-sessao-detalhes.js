/* Campos esportivos opcionais. Tempos são guardados em segundos e cargas em kg. */
const EsportesSessaoDetalhes = (() => {
  const tipos = {corrida:['Treino','Prova'], hyrox:['Treino','Simulado','Prova'], mtb:['Pedal','Prova'], musculacao:['Treino']};
  const objetivos = ['Ganho de massa muscular','Força','Resistência muscular','Apoio ao emagrecimento'];
  const esforcos = ['Leve','Moderado','Alto'];
  const texto = (v, limite=100) => String(v || '').trim().slice(0,limite);
  function no(tag, conteudo) {
    const el = document.createElement(tag);
    if (conteudo) el.textContent = conteudo;
    return el;
  }
  function rotular(host, titulo, controle) {
    const label = no('label');
    label.append(no('span',titulo),controle);
    host.append(label);
    return controle;
  }
  function entrada(host, titulo, nome, tipo, valor, opcoes={}) {
    const c = no('input');
    c.name=nome; c.type=tipo;
    for (const [k,v] of Object.entries(opcoes)) c.setAttribute(k,v);
    if (valor != null) c.value=valor;
    return rotular(host,titulo,c);
  }
  function selecao(host,titulo,nome,valores,atual,vazio='Selecionar') {
    const c=no('select'); c.name=nome;
    const adicionar=(id,rotulo)=>{
      const o=no('option',rotulo); o.value=id;
      if (id===(atual || '')) o.selected=true;
      c.append(o);
    };
    adicionar('',vazio);
    for(const v of valores) Array.isArray(v) ? adicionar(v[0],v[1]) : adicionar(v,v);
    return rotular(host,titulo,c);
  }
  function botao(rotulo,click) {
    const b=no('button',rotulo); b.type='button'; b.onclick=click;
    return b;
  }
  function grupo(host,titulo) {
    const caixa=no('details'), grade=no('div');
    grade.className='eativ-campos'; caixa.className='eativ-detalhes';
    caixa.append(no('summary',titulo),grade); host.append(caixa);
    return grade;
  }
  function numerico(c,min=0,max=Infinity,inteiro=false) {
    if (c.value==='') return null;
    const n=Number(c.value);
    if (!Number.isFinite(n) || n<min || n>max || (inteiro && !Number.isInteger(n))) throw Error('Confira o valor de '+c.closest('label').querySelector('span').textContent+'.');
    return n;
  }
  function crono(seg) {
    if (seg == null) return '';
    const s=Math.round(seg);
    const mm=Math.floor(s/60),ss=String(s%60).padStart(2,'0');
    return mm+':'+ss;
  }
  function segundos(valor) {
    if (!valor.trim()) return null;
    const m=valor.trim().match(/^(?:(\d{1,2}):([0-5]\d):([0-5]\d)|(\d{1,4}):([0-5]\d))$/);
    if (!m) throw Error('Informe as parciais em min:seg ou h:min:seg.');
    return m[1] ? (+m[1]*3600 + +m[2]*60 + +m[3]) : +m[4]*60 + +m[5];
  }
  function ritmo(seg,km) {
    if (!(seg>0 && km>0)) return '';
    return crono(Math.round(seg/km))+' min/km';
  }
  function opParciais() {
    const estacoes=EsportesExercicios.listar('hyrox').map(a=>[a.id,a.nome]);
    return [...estacoes,...Array.from({length:8},(_,i)=>['run-'+(i+1),'Corrida '+(i+1)]),['roxzone','Roxzone · transições']];
  }
  function editorHyrox(host,dados) {
    const grade=grupo(host,'Adicionar parciais e categoria');
    const categoria=entrada(grade,'Categoria da prova','categoria','text',dados.categoria,{maxlength:80,placeholder:'Ex.: Singles Open, Doubles Mixed'});
    const op=opParciais(), lista=no('div'); lista.className='eativ-series';
    grade.append(lista);
    const linhas=[];
    function adicionar(p={}) {
      const row=no('div'); row.className='eativ-linha-serie';
      const parte=selecao(row,'Estação ou trecho','parcialTipo',op,p.tipo);
      const tempo=entrada(row,'Tempo da parcial','parcialTempo','text',crono(p.segundos),{placeholder:'min:seg'});
      row.append(botao('Remover parcial',()=>{linhas.splice(linhas.indexOf(item),1);row.remove();}));
      const item={parte,tempo};
      linhas.push(item);lista.append(row);
      return parte;
    }
    for (const p of dados.parciais || []) adicionar(p);
    grade.append(botao('Adicionar parcial',()=>adicionar().focus()));
    return ()=>{
      const parciais=linhas.filter(l=>l.parte.value || l.tempo.value).map(l=>{
        if (!op.some(([id])=>id===l.parte.value)) throw Error('Escolha a estação ou trecho da parcial.');
        return {tipo:l.parte.value,segundos:segundos(l.tempo.value)};
      });
      return {categoria:texto(categoria.value,80),parciais};
    };
  }
  function editorBike(host,dados) {
    const grade=grupo(host,'Detalhes do pedal');
    const eletrica=selecao(grade,'Bicicleta','eletrica',[['sim','E-bike · com assistência'],['nao','Mountain bike convencional'],['desligada','E-bike · assistência desligada']],dados.eletrica,'Tipo não informado');
    const subida=entrada(grade,'Subida acumulada (m)','elevacao','number',dados.elevacao,{min:0,step:'any'});
    const terreno=entrada(grade,'Terreno','terreno','text',dados.terreno,{maxlength:100,placeholder:'Ex.: trilha, estradão, misto'});
    const modo=selecao(grade,'Modo de assistência','assistencia',['Eco','Trail','Turbo','Vários modos'],dados.assistencia);
    const inicial=entrada(grade,'Bateria no início (%)','bateriaInicio','number',dados.bateriaInicio,{min:0,max:100,step:1});
    const final=entrada(grade,'Bateria no fim (%)','bateriaFim','number',dados.bateriaFim,{min:0,max:100,step:1});
    function atualizarModo(){modo.disabled=eletrica.value!=='sim';}
    eletrica.onchange=atualizarModo;atualizarModo();
    return ()=>({eletrica:eletrica.value || '',elevacao:numerico(subida),terreno:texto(terreno.value),assistencia:modo.disabled?'':modo.value,
      bateriaInicio:numerico(inicial,0,100,true),bateriaFim:numerico(final,0,100,true)});
  }
  function editorForca(host,dados,historico,registroId,data) {
    const grade=grupo(host,'Objetivo, esforço e séries');
    const objetivo=selecao(grade,'Objetivo','objetivo',objetivos,dados.objetivo);
    const esforco=selecao(grade,'Esforço da sessão','esforco',esforcos,dados.esforco);
    const lista=no('div');lista.className='eativ-series';grade.append(lista);
    const linhas=[], catalogo=EsportesExercicios.listar('musculacao').map(a=>[a.id,a.nome]);
    function adicionar(s={}) {
      const row=no('div');row.className='eativ-linha-serie';
      const ex=selecao(row,'Exercício','exercicio',catalogo,s.exercicioId);
      const carga=entrada(row,'Carga (kg)','carga','number',s.cargaKg,{min:0,step:'any'});
      const repeticoes=entrada(row,'Repetições','repeticoes','number',s.repeticoes,{min:1,step:1});
      const nivel=selecao(row,'Esforço da série','esforcoSerie',esforcos,s.esforco);
      const rir=entrada(row,'Repetições em reserva','rir','number',s.rir,{min:0,step:1});
      const ultima=no('small');ultima.setAttribute('role','status');row.append(ultima);
      function mostrarUltima() {
        ultima.textContent='';
        if (!ex.value) return;
        const sessoes=historico().filter(a=>a.manualId!==registroId && a.modalidade==='musculacao' && a.data<=data.value);
        for (const a of sessoes) {
          const anterior=[...(a.detalhes?.series || [])].reverse().find(v=>v.exercicioId===ex.value && v.cargaKg!=null);
          if (!anterior) continue;
          ultima.textContent='Última carga em '+fmtDataAno(a.data)+' · '+anterior.cargaKg.toLocaleString('pt-BR')+' kg'+(anterior.repeticoes?' × '+anterior.repeticoes:'');
          break;
        }
      }
      ex.onchange=mostrarUltima; data.addEventListener('change',mostrarUltima);
      const item={ex,carga,repeticoes,nivel,rir};
      row.append(botao('Remover série',()=>{data.removeEventListener('change',mostrarUltima);linhas.splice(linhas.indexOf(item),1);row.remove();}));
      lista.append(row);linhas.push(item);mostrarUltima();
      return ex;
    }
    for(const s of dados.series || []) adicionar(s);
    grade.append(botao('Adicionar série',()=>adicionar().focus()));
    return ()=>({objetivo:objetivo.value || '',esforco:esforco.value || '',series:linhas.filter(l=>l.ex.value || l.carga.value || l.repeticoes.value || l.nivel.value || l.rir.value).map(l=>{
      const ex=catalogo.find(([id])=>id===l.ex.value);
      if (!ex) throw Error('Escolha um exercício para a série.');
      return {exercicioId:ex[0],nome:ex[1],cargaKg:numerico(l.carga),repeticoes:numerico(l.repeticoes,1,Infinity,true),esforco:l.nivel.value || '',rir:numerico(l.rir,0,Infinity,true)};
    })});
  }
  function montar(host,modalidade,dados={},historico,registroId,data) {
    host.replaceChildren();
    if (modalidade==='hyrox') return editorHyrox(host,dados);
    if (modalidade==='mtb') return editorBike(host,dados);
    if (modalidade==='musculacao') return editorForca(host,dados,historico,registroId,data);
    return ()=>({});
  }
  return {tipos,objetivos,esforcos,montar,opParciais,crono,ritmo};
})();
