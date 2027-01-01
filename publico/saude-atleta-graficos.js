/* Visualizações locais. Nada é transmitido para bibliotecas de terceiros. */
var AtletaGraficos = (() => {
  'use strict';
  const D=AtletaDados;
  const dia=iso=>+iso.slice(8)+' '+MESES[+iso.slice(5,7)-1];
  const numero=(x,casas=1)=>x.toLocaleString('pt-BR',{maximumFractionDigits:casas});
  const pad=n=>String(n).padStart(2,'0');
  function tempo(s){
    if(s==null)return '—';
    if(s>0&&s<60)return Math.round(s)+'s';
    const m=Math.round(s/60);
    return (m>=60?Math.floor(m/60)+'h ':'')+(m%60||m<60?m%60+'min':'').trim();
  }
  function linha(registros,k,cor,id){
    const itens=registros.filter(r=>r[k]!=null).slice(-8);
    const n=itens.length;
    if(!n)return '<div class="atl-sem-linha"></div>';
    const v=itens.map(r=>r[k]),min=Math.min(...v),max=Math.max(...v);
    const pts=v.map((x,i)=>[n===1?286:10+i*276/(n-1),max===min?30:50-40*(x-min)/(max-min)]);
    let d='M'+pts[0].join(',');
    for(let i=1;i<n;i++){
      const [x,y]=pts[i-1],[u,w]=pts[i],meio=(x+u)/2;
      d+=` C${meio},${y} ${meio},${w} ${u},${w}`;
    }
    const leitura=v=>k==='sono'?tempo(v*60):k==='duracaoSeg'?tempo(v):numero(v,2);
    const desc=itens.map(r=>dia(r.data)+' · '+leitura(r[k])).join(' / ');
    return `<svg class="atl-linha" viewBox="0 0 300 66" preserveAspectRatio="none" role="img" aria-label="${esc(desc)}">
      <defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${cor}" stop-opacity=".26"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></linearGradient></defs>
      ${n>1?`<path d="${d} L286,65 L10,65 Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${cor}" stroke-width="2.3" vector-effect="non-scaling-stroke"/>`:''}
      ${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${n===1||max===min?2:1}" fill="${cor}"><title>${esc(dia(itens[i].data)+' · '+leitura(v[i]))}</title></circle>`).join('')}
      <circle cx="286" cy="${pts.at(-1)[1]}" r="7" fill="${cor}" opacity=".22"/><circle cx="286" cy="${pts.at(-1)[1]}" r="3.2" fill="var(--card)" stroke="${cor}"/>
    </svg>`;
  }
  function rosca(linhas,total,centro){
    let offset=0;
    return `<div class="atl-rosca"><svg viewBox="0 0 120 120" aria-label="Distribuição" role="img">
      <circle cx="60" cy="60" r="50" stroke="var(--linha)" stroke-width="10" fill="none"/>
      ${linhas.map(([id,nome,cor,v,valor])=>{
        if(!v||!total)return '';
        const tam=v*100/total,arco=`<circle data-fatia="${id}" tabindex="0" aria-label="${esc(nome+' · '+valor)}" cx="60" cy="60" r="50" stroke="${cor}" stroke-width="10" pathLength="100" stroke-dasharray="${Math.max(tam*.55,tam-(v===total?0:.7))} 100" stroke-dashoffset="${-offset}" fill="none" transform="rotate(-90 60 60)"><title>${esc(nome+' · '+valor)}</title></circle>`;
        offset+=tam;return arco;
      }).join('')}</svg><div>${esc(centro)}</div></div>`;
  }
  function ligarRosca(box,linhas){
    const centro=box.querySelector('.atl-rosca div'),original=centro.textContent;
    function foco(id){
      const l=linhas.find(v=>v[0]===id);
      centro.textContent=l?l[1]+' · '+l[4]:original;
      box.querySelectorAll('[data-fatia]').forEach(e=>e.style.opacity=!l||e.dataset.fatia===id?'1':'.4');
    }
    box.querySelectorAll('[data-fatia]').forEach(el=>{
      el.onmouseenter=el.onfocus=()=>foco(el.dataset.fatia);
      el.onmouseleave=el.onblur=()=>foco(null);
    });
  }
  function dispersao(treinos,sport,fc){
    const bike=sport==='mtb',nat=sport==='natacao';
    const itens=treinos.filter(a=>a.distanciaKm>0&&a.duracaoSeg>0&&(!fc||a.fc>0)).reverse();
    if(!itens.length)return `<div class="atl-vazio">${fc?'Registre distância, duração e FC média para comparar.':'Os treinos com distância e duração aparecerão aqui.'}</div>`;
    const vx=itens.map(a=>fc?a.fc:+new Date(a.data)),vy=itens.map(a=>bike?a.distanciaKm*3600/a.duracaoSeg:a.duracaoSeg/a.distanciaKm/(nat?10:1));
    const medias=vy.map((_,i)=>D.soma(vy.slice(Math.max(0,i-2),i+1))/Math.min(i+1,3));
    const cor=D.esportes[sport][1],un=bike?'km/h':nat?'/100 m':'/km';
    const fmt=v=>bike?numero(v):Math.floor(Math.round(v)/60)+':'+pad(Math.round(v)%60);
    let a=Math.min(...vx),b=Math.max(...vx),c=Math.min(...vy),d=Math.max(...vy);
    if(a===b){a-=fc?10:86400000;b+=fc?10:86400000}
    const margem=(d-c||c*.3)*.2;c-=margem;d+=margem;
    const x=v=>58+400*(v-a)/(b-a),y=v=>bike?190-167*(v-c)/(d-c):23+167*(v-c)/(d-c);
    const datas=v=>dia(new Date(v).toISOString().slice(0,10));
    const guias=Array.from({length:5},(_,i)=>{
      const h=c+(d-c)*i/4,t=a+(b-a)*i/4;
      return `<path d="M58 ${y(h)}h400M${x(t)} 23v167" stroke="var(--linha)" stroke-width=".8"/>
        <text x="49" y="${y(h)+4}" text-anchor="end">${fmt(h)}</text>
        <text x="${x(t)}" y="211" text-anchor="middle">${fc?Math.round(t):(b-a>=4*86400000||i===2?datas(t):'')}</text>`;
    }).join('');
    return `<svg class="atl-scatter" viewBox="0 0 490 237" role="group" aria-label="${fc?'Frequência cardíaca média':'Evolução por dia'}">
      ${guias}<text x="8" y="12">${un}</text>${fc?'<text x="258" y="233" text-anchor="middle">FC média (bpm)</text>':
      `<polyline points="${medias.map((v,i)=>x(vx[i])+','+y(v)).join(' ')}" fill="none" stroke="var(--tinta)" stroke-width="2"/>`}
      ${itens.map((t,i)=>{
        const label=dia(t.data)+' · '+fmt(vy[i])+' '+un+(fc?' · '+t.fc+' bpm':' · Média '+fmt(medias[i]));
        return `<circle role="button" tabindex="0" data-treino="${esc(t.ref)}" data-dica="${label}" aria-label="${label}" cx="${x(vx[i])}" cy="${y(vy[i])}" r="5.2" fill="${cor}" stroke="var(--card)" stroke-width="1.5"/>`;
      }).join('')}</svg>`;
  }

  function galaxia(box,itens,diario,detalhe){
    const canvas=box.querySelector('canvas'),ctx=canvas.getContext('2d'),hint=box.querySelector('output');
    const {pontos,arestas,semanas}=D.conexoes(itens,diario);
    const contagem=box.querySelector('[data-contagem]');
    contagem.textContent=itens.length+' treinos · '+arestas.length+' conexões · '+semanas+' semanas';
    const recuperacao=box.querySelector('[data-rec-dias]');
    if(recuperacao)recuperacao.textContent='Recuperação · '+(pontos.length-itens.length)+' dias';
    if(!pontos.length){canvas.hidden=true;box.querySelector('.atl-zoom').hidden=true;box.querySelector('.atl-vazio').hidden=false;return ()=>{}}
    let ang=.35,inclinacao=.25,zoom=1,arraste,ultimo,frame,visivel=false,foco=-1;
    const reduzir=matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Espiral de Fibonacci. Uma posição estável por registro, mesmo ao girar.
    const ordem=pontos.map((_,i)=>i).sort((a,b)=>pontos[a].data.localeCompare(pontos[b].data));
    const ordemPorIndice=new Map(ordem.map((indice,i)=>[indice,i]));
    const coords=pontos.map((p,indice)=>{
      const i=ordemPorIndice.get(indice);
      const y=1-(2*i+1)/pontos.length,raio=Math.sqrt(1-y*y),t=i*2.399963;
      return {x:Math.cos(t)*raio,y,z:Math.sin(t)*raio,sport:p.sport};
    });
    // O canvas precisa das cores resolvidas. Reaproveita a legenda a cada troca de tema.
    const tema=matchMedia('(prefers-color-scheme: dark)');
    const cores={};
    function atualizarCores(){
      const estilo=getComputedStyle(canvas);
      cores.recuperacao=estilo.getPropertyValue('--tinta');
      cores.fundo=estilo.getPropertyValue('--card');
      box.querySelectorAll('[data-filtro]').forEach(botao=>{
        const ponto=botao.querySelector('.atl-dot');
        cores[botao.dataset.filtro]=getComputedStyle(ponto).getPropertyValue('--cor');
      });
      desenhar();
    }
    function desenhar(){
      const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(w,h)*.445*zoom;
      const dpi=Math.min(devicePixelRatio||1,2);
      if(canvas.width!==Math.round(w*dpi)||canvas.height!==Math.round(h*dpi)){canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi)}
      ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,w,h);
      const cos=Math.cos(ang),sin=Math.sin(ang),ci=Math.cos(inclinacao),si=Math.sin(inclinacao);
      for(const p of coords){
        const z=p.z*cos+p.x*sin;
        p.px=w/2+r*(p.x*cos-p.z*sin);p.py=h/2+r*(p.y*ci-z*si);p.pz=z*ci+p.y*si;
      }
      for(const [i,j,k] of arestas){
        const a=coords[i],b=coords[j];
        ctx.strokeStyle=k?cores[k]:cores.recuperacao;ctx.globalAlpha=(i===foco||j===foco) ? .95 : k ? .55 : .28;
        ctx.lineWidth=k?1:.7;ctx.beginPath();ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py);ctx.stroke();
      }
      coords.forEach((p,i)=>{
        const tamanho=(pontos[i].sport==='recuperacao'?1.9:3.3)+p.pz*.8+(i===foco?2:0);
        ctx.globalAlpha=.75+p.pz*.25;ctx.fillStyle=cores[p.sport];ctx.shadowColor=cores[p.sport];ctx.shadowBlur=5;
        ctx.beginPath();ctx.arc(p.px,p.py,tamanho,0,2*Math.PI);ctx.fill();ctx.fill();ctx.shadowBlur=0;
        ctx.fillStyle=cores.fundo;ctx.beginPath();ctx.arc(p.px,p.py,tamanho*.36,0,2*Math.PI);ctx.fill();
      });
      ctx.globalAlpha=1;
    }
    function rodar(t){
      frame=0;
      if(!visivel||reduzir||arraste||foco>=0)return;
      if(!ultimo||t-ultimo>45){ang+=Math.min((t-ultimo||0)*.00012,.015);ultimo=t;desenhar()}
      frame=requestAnimationFrame(rodar);
    }
    function iniciar(){if(!frame&&visivel&&!reduzir)frame=requestAnimationFrame(rodar)}
    function destacar(i){
      foco=i;hint.hidden=i<0;
      if(i>=0){
        const a=pontos[i],p=coords[i];
        hint.textContent=dia(a.data)+' · '+(a.sport==='recuperacao'?[a.sono!=null?'Sono '+tempo(a.sono*60):'',a.prontidao!=null?'Prontidão '+a.prontidao+'%':''].filter(Boolean).join(' · '):a.nome+' · '+tempo(a.duracaoSeg));
        hint.style.left=Math.min(canvas.clientWidth-110,Math.max(110,p.px))+'px';hint.style.top=Math.max(55,p.py-15)+'px';
      }else iniciar();
      desenhar();
    }
    function proximo(e){
      const r=canvas.getBoundingClientRect();let indice=-1,distancia=15;
      coords.forEach((p,i)=>{const d=Math.hypot(e.clientX-r.left-p.px,e.clientY-r.top-p.py);if(d<distancia){distancia=d;indice=i}});
      return indice;
    }
    canvas.onpointerdown=e=>{arraste={x:e.clientX,y:e.clientY,ang,inclinacao};canvas.setPointerCapture(e.pointerId)};
    canvas.onpointermove=e=>{
      if(!arraste){destacar(proximo(e));return}
      ang=arraste.ang+(e.clientX-arraste.x)/120;inclinacao=arraste.inclinacao+(e.clientY-arraste.y)/120;destacar(-1);
    };
    canvas.onpointerup=e=>{
      const click=arraste&&Math.hypot(e.clientX-arraste.x,e.clientY-arraste.y)<6;
      arraste=null;destacar(click?proximo(e):-1);if(foco>=0)detalhe(pontos[foco]);
    };
    canvas.onpointerleave=canvas.onblur=()=>{if(!arraste)destacar(-1)};
    canvas.onpointercancel=()=>{arraste=null;destacar(-1)};
    canvas.onkeydown=e=>{
      if(e.key==='Enter'&&foco>=0)detalhe(pontos[foco]);
      if(['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();destacar((foco+(e.key==='ArrowLeft'?-1:1)+pontos.length)%pontos.length);
      }
    };
    box.querySelectorAll('[data-zoom]').forEach(el=>el.onclick=()=>{
      const v=+el.dataset.zoom;
      zoom=v?Math.max(.6,Math.min(2,zoom+v*.2)):1;
      if(!v){ang=.35;inclinacao=.25}
      destacar(-1);
    });
    const io=new IntersectionObserver(([e])=>{visivel=e.isIntersecting;if(visivel){desenhar();iniciar()}});
    const ro=new ResizeObserver(desenhar);io.observe(canvas);ro.observe(canvas);
    tema.addEventListener('change',atualizarCores);
    atualizarCores();
    return ()=>{
      visivel=false;cancelAnimationFrame(frame);io.disconnect();ro.disconnect();
      tema.removeEventListener('change',atualizarCores);
    };
  }
  return {dia,numero,tempo,pad,linha,rosca,ligarRosca,dispersao,galaxia};
})();
