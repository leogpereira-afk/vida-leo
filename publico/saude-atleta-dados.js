/* Cálculos puros do Painel do atleta. As datas dos treinos são datas locais. */
var AtletaDados = (() => {
  'use strict';
  const esportes = {
    corrida:['Corrida','var(--marca)'], mtb:['Ciclismo','var(--azul)'], natacao:['Natação','var(--sucesso)'],
    musculacao:['Musculação','var(--roxo)'], hyrox:['HYROX','var(--atl-ocre)'], escada:['Escada','var(--vermelho)'],
    caminhada:['Caminhada','var(--atl-oliva)'], outros:['Outros','var(--suave)']
  };
  const grupos = {
    peito:'Peitoral',costas:'Costas',ombros:'Ombros',triceps:'Tríceps',biceps:'Bíceps',
    quadriceps:'Quadríceps',posteriores:'Posteriores de coxa',gluteos:'Glúteos',
    panturrilhas:'Panturrilhas',abdomen:'Abdômen',antebracos:'Antebraços'
  };
  // Um grupo principal por série. Não distribuir a mesma série pelos músculos auxiliares.
  const porGrupo = {
    peito:['supino-halteres','supino-barra','supino-maquina'],
    costas:['remada-unilateral','puxada-alta','remada-baixa'],ombros:['desenvolvimento-halteres'],
    biceps:['rosca-halteres'],triceps:['extensao-triceps'],antebracos:['caminhada-com-pesos'],
    quadriceps:['agachamento-goblet','agachamento-barra','leg-press','cadeira-extensora','avanco-alternado','subida-no-caixote'],
    posteriores:['terra-romeno'],gluteos:['elevacao-pelvica','abducao-deitada'],
    panturrilhas:['elevacao-calcanhares'],abdomen:['prancha-frontal','prancha-lateral']
  };
  const exercicios = new Map(Object.entries(porGrupo).flatMap(([g,ids])=>ids.map(id=>[id,g])));
  const data = iso => new Date(iso+'T12:00:00');
  const local = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  function mover(iso,dias){const d=data(iso);d.setDate(d.getDate()+dias);return local(d)}
  const segunda = iso => mover(iso,-((data(iso).getDay()+6)%7));
  const valida = iso => /^\d{4}-\d\d-\d\d$/.test(iso)&&local(data(iso))===iso;
  const soma = (lista,fn=x=>x) => lista.reduce((s,x)=>s+(fn(x)||0),0);
  const unico = lista => [...new Set(lista)];
  const numero = n => Number.isFinite(n)&&n>=0;
  const chave = a => a.manualId?'m/'+a.manualId:'s/'+a.stravaId;
  function preparar(atividades,importadas,extras={}){
    const meta=new Map(importadas.filter(Boolean).map(a=>[String(a.id),a]));
    return atividades.map(a=>{
      const s=meta.get(a.stravaId)||{};
      const sport=a.modalidade==='outros'?({Swim:'natacao',StairStepper:'escada',Walk:'caminhada',Hike:'caminhada'}[s.tipo]||'outros'):a.modalidade;
      const extra=extras[chave(a)]||extras['s/'+a.stravaId]||{};
      const series=(Array.isArray(a.detalhes?.series)?a.detalhes.series:[]).filter(Boolean).map(v=>({...v,grupo:exercicios.get(String(v.exercicioId).replace(/^(musculacao|corrida)-/,''))}));
      const peso=soma(series,v=>numero(v.cargaKg)&&numero(v.repeticoes)?v.cargaKg*v.repeticoes:0);
      const z=extra.zonas;
      const zonas=Array.isArray(z)&&z.length===5&&z.every(numero)&&soma(z)>0&&(!a.duracaoSeg||soma(z)<=a.duracaoSeg)?z:null;
      const pontos=numero(s.esforco)?s.esforco:null;
      const pico=numero(s.fcMax)&&s.fcMax>0?s.fcMax:null;
      return {...a,ref:chave(a),sport,series,peso,zonas,pontos,pico,fc:Number(s.fcMedia)>0?Number(s.fcMedia):numero(extra.fc)&&extra.fc>0?extra.fc:null};
    }).sort((a,b)=>(b.data+(b.hora||'')).localeCompare(a.data+(a.hora||'')));
  }
  // Em aparelhos sem diário de recuperação, usar as medições dos próprios treinos.
  // Esforço relativo é pontuação do Strava, sem conversão para porcentagem.
  function semanaAtual(lista,fim){
    const dias=Array.from({length:7},(_,i)=>mover(fim,i-6));
    const itens=lista.filter(a=>a.data>=dias[0]&&a.data<=fim);
    const ativos=dias.filter(d=>itens.some(a=>a.data===d));
    return {dias,ativos,itens,segundos:soma(itens,a=>a.duracaoSeg),km:soma(itens,a=>a.distanciaKm)};
  }
  const regioes={
    tronco:['Tronco','#99e3c9',['peito','costas','abdomen']],
    bracos:['Braços','#ffb776',['ombros','biceps','triceps','antebracos']],
    pernas:['Pernas','#b6b1fb',['quadriceps','posteriores','panturrilhas']]
  };
  function composicao(registros,fim){
    function kg(v){
      const n=Number(String(v??'').trim().replace(',','.'));
      return Number.isFinite(n)&&n>0?n:null;
    }
    const medidas=(Array.isArray(registros)?registros:[]).filter(p=>valida(p?.data)&&p.data<=fim)
      .map(p=>({data:p.data,hora:String(p.hora||''),peso:kg(p.peso),gordura:kg(p.gordura),
        musculo:kg(p.massaMuscularEsqueletica),partes:p.massaMagraSegmentarKg||{}}))
      .sort((a,b)=>(a.data+a.hora).localeCompare(b.data+b.hora));
    let mapa=null;
    for(const p of medidas){
      const r=p.partes;
      const valores={tronco:[kg(r.tronco)],bracos:[kg(r.bracoDireito),kg(r.bracoEsquerdo)],pernas:[kg(r.pernaDireita),kg(r.pernaEsquerda)]};
      if(Object.values(valores).some(l=>l.some(Boolean)))mapa={data:p.data,valores};
    }
    return {medidas,mapa};
  }
  function periodo(lista,fim,semanas){
    const inicio=mover(fim,1-7*semanas),itens=lista.filter(a=>a.data>=inicio&&a.data<=fim);
    const blocos=[];
    for(let i=segunda(inicio);i<=fim;i=mover(i,7)){
      const de=i<inicio?inicio:i, ate=mover(i,6)>fim?fim:mover(i,6);
      blocos.push({de,ate,itens:itens.filter(a=>a.data>=de&&a.data<=ate)});
    }
    return {inicio,fim,itens,blocos,dias:unico(itens.map(a=>a.data)).length};
  }
  function calendario(dia,semana){
    const primeiro=dia.slice(0,8)+'01',proximo=mover(primeiro,32).slice(0,8)+'01';
    const inicio=segunda(semana?dia:primeiro);
    return {inicio,fim:mover(semana?inicio:segunda(mover(proximo,-1)),6)};
  }
  // Indicação visual do intervalo desde a última sessão com carga. Não é medição fisiológica.
  function mapa(lista,agora){
    const ultimas={};
    for(const a of lista){
      const hora=a.hora||'00:00',t=new Date(a.data+'T'+hora).getTime();
      if(!Number.isFinite(t)||t>agora)continue;
      for(const s of a.series){
        if(!s.grupo||!numero(s.cargaKg)||s.cargaKg<=0||!(s.repeticoes>0)||ultimas[s.grupo]?.t>=t)continue;
        const horas=(agora-t)/36e5;
        ultimas[s.grupo]={t,a,nivel:horas<24?2:horas<48?1:0};
      }
    }
    return ultimas;
  }
  function conexoes(itens,diario){
    const pontos=[],arestas=[],ultimo=new Map(),semana=new Map();
    for(const a of itens){
      const i=pontos.length,sem=segunda(a.data),anterior=ultimo.get(a.sport);
      if(anterior!=null)arestas.push([anterior,i,a.sport]);
      ultimo.set(a.sport,i);
      const pares=semana.get(sem)||new Map();
      for(const [k,j] of pares)if(k!==a.sport)arestas.push([j,i,null]);
      pares.set(a.sport,i);semana.set(sem,pares);
      pontos.push(a);
    }
    for(const d of diario){
      const pares=semana.get(segunda(d.data));
      if(!pares||d.sono==null&&d.prontidao==null)continue;
      for(const j of pares.values())arestas.push([j,pontos.length,null]);
      pontos.push({...d,sport:'recuperacao'});
    }
    return {pontos,arestas,semanas:semana.size};
  }
  const limites={energia:100,sono:1440,prontidao:100,esforco:100,vfc:5000,fc:400};
  const fontes=['Manual','Garmin','Health Connect','Apple Saúde','Oura','WHOOP','COROS'];
  const cabecalho='data;hora;fonte;energia;sono_min;prontidao;esforco;vfc_ms;fc_bpm';
  function validar(d,hoje){
    if(!valida(d.data)||d.data>hoje)throw Error('Confira a data. Ela deve ser hoje ou anterior.');
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora))throw Error('Informe a hora no formato HH:MM.');
    if(!fontes.includes(d.fonte))throw Error('Escolha uma fonte da lista.');
    const r={data:d.data,hora:d.hora,fonte:d.fonte};
    for(const [k,lim] of Object.entries(limites)){
      if(d[k]==null||String(d[k]).trim()==='')continue;
      if(!/^\d+$/.test(String(d[k]))||+d[k]>lim||(['vfc','fc'].includes(k)&&+d[k]===0))
        throw Error('Confira o valor de '+({vfc:'VFC',fc:'FC',prontidao:'prontidão',esforco:'esforço'}[k]||k)+'.');
      r[k]=+d[k];
    }
    if(!Object.keys(limites).some(k=>r[k]!=null))throw Error('Informe pelo menos uma medição.');
    return r;
  }
  function lerCSV(csv,hoje){
    const [titulo,...linhas]=csv.trim().split(/\r?\n/);
    if(titulo!==cabecalho||!linhas.length)throw Error('Use o cabeçalho do modelo e inclua ao menos um dia.');
    const datas=new Set();
    return linhas.map((linha,i)=>{
      try{
        const c=linha.split(';').map(x=>x.trim());
        if(c.length!==9)throw Error('São necessárias 9 colunas.');
        const d=validar(Object.fromEntries(['data','hora','fonte',...Object.keys(limites)].map((k,j)=>[k,c[j]])),hoje);
        if(datas.has(d.data))throw Error('Há mais de um registro para este dia.');
        datas.add(d.data);return d;
      }catch(e){throw Error('Linha '+(i+2)+' · '+e.message)}
    });
  }
  // Um backup pode ter sido gravado em outro aparelho. Validar antes de interpolar
  // números, datas e campos livres em gráficos ou associá-los a uma sessão.
  function preferencias(valor){
    const origem=valor||{},diario={},atividades={},etapas={};
    for(const [k,d] of Object.entries(origem.diario||{})){
      if(!d||d.data!==k)continue;
      try{diario[k]=validar(d,'9999-12-31')}catch{continue}
    }
    for(const [k,e] of Object.entries(origem.atividades||{})){
      if(!/^[ms]\//.test(k)||!e)continue;
      const z=e.zonas;
      atividades[k]={fc:numero(e.fc)?e.fc:null,zonas:Array.isArray(z)&&z.length===5&&z.every(numero)?z:null};
    }
    for(const [k,l] of Object.entries(origem.etapas||{})){
      if(!Array.isArray(l)||!l.every(t=>t&&numero(t.km)&&t.km>0&&numero(t.seg)&&t.seg>0&&typeof t.ritmo==='string'))continue;
      if(!Object.hasOwn(Object.prototype,k))etapas[k]=l;
    }
    return {diario,atividades,etapas,objetivo:typeof origem.objetivo==='string'?origem.objetivo:'',
      profissionais:Array.isArray(origem.profissionais)?origem.profissionais.map(n=>typeof n==='string'?n:''):[]};
  }
  return {semanaAtual,composicao,regioes,preferencias,esportes,grupos,data,local,mover,segunda,valida,soma,unico,preparar,periodo,calendario,mapa,conexoes,limites,fontes,cabecalho,validar,lerCSV};
})();
