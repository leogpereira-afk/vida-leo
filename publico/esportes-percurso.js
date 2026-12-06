/* Miniatura feita no navegador a partir da polyline do Strava, com projeção Web Mercator. */
const EsportesPercurso = (() => {
  const largura = 416, altura = 200, margem = 16;
  const namespaceSvg = 'http://www.w3.org/2000/svg';

  function projetar(polyline) {
    if (typeof polyline !== 'string' || !polyline.length || polyline.length > 512 * 1024) return null;
    const pontos = [];
    let cursor = 0, lat = 0, lon = 0;
    let oeste = Infinity, leste = -Infinity, norte = Infinity, sul = -Infinity;

    function lerDelta() {
      let valor = 0;
      for (let bits = 0; bits <= 25 && cursor < polyline.length; bits += 5) {
        const grupo = polyline.charCodeAt(cursor++) - 63;
        if (grupo < 0 || grupo > 63) return null;
        valor += (grupo & 31) * 2 ** bits;
        if (grupo < 32) return valor % 2 ? -(valor + 1) / 2 : valor / 2;
      }
      return null;
    }

    while (cursor < polyline.length) {
      const dLat = lerDelta(), dLon = lerDelta();
      if (dLat === null || dLon === null) return null;
      lat += dLat;
      lon += dLon;
      if (Math.abs(lat) > 9000000 || Math.abs(lon) > 18000000) return null;
      if (pontos.length && !dLat && !dLon) continue;

      let x = (lon / 1e5 + 180) / 360;
      // Coordenadas vizinhas continuam próximas em percursos que cruzam o antimeridiano.
      if (pontos.length) x += Math.round(pontos[pontos.length - 1][0] - x);
      const graus = Math.max(-89.999999, Math.min(89.999999, lat / 1e5));
      const y = (1 - Math.asinh(Math.tan(graus * Math.PI / 180)) / Math.PI) / 2;
      oeste = Math.min(oeste, x);
      leste = Math.max(leste, x);
      norte = Math.min(norte, y);
      sul = Math.max(sul, y);
      pontos.push([x,y]);
    }
    return oeste < leste || norte < sul ? {pontos,oeste,leste,norte,sul} : null;
  }

  function svg(tag, atributos) {
    const el = document.createElementNS(namespaceSvg, tag);
    for (const [nome,valor] of Object.entries(atributos)) el.setAttribute(nome,valor);
    return el;
  }

  function desenharBase(mapa, escala, esquerda, topo, w = largura, h = altura) {
    const zoom = Math.max(0, Math.min(18, Math.round(Math.log2(escala / 256))));
    const colunas = 2 ** zoom, lado = escala / colunas;
    const xMin = Math.floor(esquerda / lado), xFim = Math.ceil((esquerda + w) / lado);
    const yMin = Math.max(0, Math.floor(topo / lado));
    const yFim = Math.min(colunas, Math.ceil((topo + h) / lado));
    if (yFim <= yMin || (xFim - xMin) * (yFim - yMin) > 32) return;
    for (let x = xMin; x < xFim; x++) {
      for (let y = yMin; y < yFim; y++) {
        const coluna = ((x % colunas) + colunas) % colunas;
        const imagem = svg('image', {
          x:x * lado - esquerda, y:y * lado - topo, width:lado, height:lado,
          href:'https://tile.openstreetmap.org/'+zoom+'/'+coluna+'/'+y+'.png'
        });
        imagem.addEventListener('error', () => imagem.remove(), {once:true});
        mapa.append(imagem);
      }
    }
  }

  function montar(polyline, treino) {
    const rota = projetar(polyline);
    if (!rota) return null;
    const {pontos,oeste,leste,norte,sul} = rota;
    const escala = Math.min((largura - 2 * margem) / (leste - oeste),
      (altura - 2 * margem) / (sul - norte), 256 * 2 ** 18);
    const esquerda = (leste + oeste) * escala / 2 - largura / 2;
    const topo = (sul + norte) * escala / 2 - altura / 2;

    const figura = document.createElement('figure');
    figura.className = 'ecl-percurso';
    const legenda = document.createElement('figcaption');
    legenda.textContent = 'Percurso GPS';
    const painel = document.createElement('div');
    painel.className = 'ecl-percurso-mapa';
    const mapa = svg('svg', {viewBox:'0 0 '+largura+' '+altura,role:'img','aria-label':'Mapa do percurso registrado no Strava'});
    desenharBase(mapa,escala,esquerda,topo);

    const coordenadas = [];
    for (const [x,y] of pontos) {
      const par = (x * escala - esquerda).toFixed(1)+','+(y * escala - topo).toFixed(1);
      if (par !== coordenadas[coordenadas.length - 1]) coordenadas.push(par);
    }
    const linha = svg('polyline', {points:coordenadas.join(' '),fill:'none','stroke-linejoin':'round','stroke-linecap':'round'});
    const contorno = linha.cloneNode(false);
    contorno.setAttribute('stroke','#fff');
    contorno.setAttribute('stroke-width','6');
    linha.setAttribute('stroke','#006b60');
    linha.setAttribute('stroke-width','3.4');
    mapa.append(contorno,linha);

    const credito = document.createElement('a');
    credito.href = 'https://www.openstreetmap.org/copyright';
    credito.target = '_blank';
    credito.rel = 'noopener noreferrer';
    credito.textContent = '© OpenStreetMap';
    painel.append(mapa,credito);
    figura.append(legenda,painel);
    const ampliar = botao('Ampliar mapa', () => abrirMapa(mapa,escala,esquerda,topo,credito));
    ampliar.className = 'ecl-ampliar';
    painel.insertBefore(ampliar,credito);
    const exportar = botao('Baixar percurso GPX', () => {
      const xml = gpx(pontos);
      const url = URL.createObjectURL(new Blob([xml],{type:'application/gpx+xml'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'percurso-'+(treino?.data || 'strava')+'-'+(treino?.stravaId || 'gps')+'.gpx';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    });
    figura.append(exportar);
    if (treino?.hora && typeof googleFetch === 'function') {
      const fotos = document.createElement('div');
      figura.append(fotos);
      Promise.resolve().then(()=>carregarFotos(fotos,treino,pontos));
    }
    return figura;
  }

  function botao(texto,acao) {
    const b=document.createElement('button');
    b.type='button'; b.className='btn ghost mini'; b.textContent=texto; b.onclick=acao;
    return b;
  }

  function latitude(y) { return Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI; }
  function longitude(x) { return ((x*360)%360+360)%360-180; }
  function gpx(pontos) {
    const track=pontos.map(([x,y])=>'<trkpt lat="'+latitude(y).toFixed(5)+'" lon="'+longitude(x).toFixed(5)+'"/>');
    return '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Central de Esportes" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Percurso</name><trkseg>'+track.join('')+'</trkseg></trk></gpx>';
  }

  function abrirMapa(original,escala,esquerda,topo,credito) {
    abrirModal('Percurso GPS','',corpo=>{
      corpo.closest('.modal').classList.add('ecl-modal-mapa');
      const painel=document.createElement('div');
      painel.className='ecl-percurso-mapa ecl-grande';
      const w=640,h=420;
      const mapa=svg('svg',{viewBox:'0 0 640 420',role:'img','aria-label':'Percurso ampliado'});
      const base=svg('g',{}), linha=svg('g',{});
      for(const el of original.querySelectorAll('polyline')) {
        const copia=el.cloneNode(false);
        copia.setAttribute('vector-effect','non-scaling-stroke');
        linha.append(copia);
      }
      mapa.append(base,linha); painel.append(mapa,credito.cloneNode(true));
      const inicial=Math.min(w/largura,h/altura);
      let zoom=inicial,x=w/2,y=h/2;
      const toques=new Map();
      function pintar() {
        const dx=x-zoom*largura/2,dy=y-zoom*altura/2;
        linha.setAttribute('transform','translate('+dx+' '+dy+') scale('+zoom+')');
        const nova=svg('g',{});
        desenharBase(nova,escala*zoom,esquerda*zoom-dx,topo*zoom-dy,w,h);
        base.replaceChildren(...Array.from(nova.children));
      }
      function aproximar(fator) {
        const anterior=zoom;
        zoom=Math.max(inicial,Math.min(inicial*32,zoom*fator));
        x=w/2+(x-w/2)*zoom/anterior; y=h/2+(y-h/2)*zoom/anterior;
        pintar();
      }
      mapa.onpointerdown=e=>{
        mapa.setPointerCapture(e.pointerId);
        toques.set(e.pointerId,[e.clientX,e.clientY]);
      };
      mapa.onpointermove=e=>{
        const anterior=toques.get(e.pointerId);
        if(!anterior)return;
        const rect=mapa.getBoundingClientRect();
        toques.delete(e.pointerId);
        const outro=toques.values().next().value;
        if(outro){
          const antes=Math.hypot(anterior[0]-outro[0],anterior[1]-outro[1]);
          const depois=Math.hypot(e.clientX-outro[0],e.clientY-outro[1]);
          if(antes>0 && depois>0)aproximar(depois/antes);
        } else {
          x+=(e.clientX-anterior[0])*w/rect.width; y+=(e.clientY-anterior[1])*h/rect.height;
          pintar();
        }
        toques.set(e.pointerId,[e.clientX,e.clientY]);
      };
      mapa.onlostpointercapture=e=>toques.delete(e.pointerId);
      corpo.append(painel,botao('− Zoom',()=>aproximar(.5)),botao('+ Zoom',()=>aproximar(2)),
        botao('Ver percurso inteiro',()=>{zoom=inicial;x=w/2;y=h/2;pintar();}));
      pintar();
    },null,{recarregar:false});
  }

  // A hora EXIF é local à câmera, assim como inicioLocal no histórico do Strava.
  function pertoDaRota(local,pontos) {
    if(!Number.isFinite(local?.latitude)||!Number.isFinite(local.longitude))return false;
    const x=(local.longitude+180)/360;
    const y=(1-Math.asinh(Math.tan(local.latitude*Math.PI/180))/Math.PI)/2;
    const tolerancia=150/(40075017*Math.cos(local.latitude*Math.PI/180));
    for(let i=1;i<pontos.length;i++) {
      const [a,b]=pontos[i-1],[c,d]=pontos[i],dx=c-a,dy=d-b;
      const px=x+Math.round(a-x)-a,py=y-b;
      const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy)||0));
      if(Math.hypot(px-t*dx,py-t*dy)<=tolerancia)return true;
    }
    return false;
  }

  async function carregarFotos(host,treino,pontos,referencia) {
    const inicio=Date.parse(treino.data+'T'+treino.hora+':00Z');
    const fim=inicio+1000*(treino.elapsedTime||treino.duracaoSeg||0)+59999;
    if(!host.isConnected||!Number.isFinite(inicio))return;
    host.textContent='Buscando fotos do treino no Drive…';
    const lista=document.createElement('div'); lista.className='ecl-fotos';
    // O upload pode acontecer muito depois da captura. Não cortar pela data final de upload.
    const desde=new Date(inicio-86400000).toISOString();
    const params=new URLSearchParams({q:"trashed = false and mimeType contains 'image/' and modifiedTime >= '"+desde+"'",
      pageSize:'1000',fields:'nextPageToken,files(id,name,thumbnailLink,imageMediaMetadata(time,location))'});
    try {
      do {
        const r=await googleFetch('drive','files?'+params);
        const pagina=await r.json();
        if(!host.isConnected)return;
        for(const f of pagina.files||[]) {
          const meta=f.imageMediaMetadata;
          const local=String(meta?.time||'').match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}:\d{2}:\d{2})/);
          if(!local)continue;
          const hora=Date.parse(local[1]+'-'+local[2]+'-'+local[3]+'T'+local[4]+'Z');
          if(!(hora>=inicio && hora<=fim) || (pontos && !pertoDaRota(meta.location,pontos)))continue;
          const gps=meta.location;
          const temGps=Number.isFinite(gps?.latitude) && Number.isFinite(gps.longitude) && Math.abs(gps.latitude)<=90 && Math.abs(gps.longitude)<=180;
          if(referencia && temGps) {
            const [lat,lon]=referencia;
            const rad=Math.PI/180;
            const senos=Math.sin((lat-gps.latitude)*rad/2)**2+Math.cos(lat*rad)*Math.cos(gps.latitude*rad)*Math.sin((lon-gps.longitude)*rad/2)**2;
            if(senos>Math.sin(150/12742000)**2)continue;
          }
          const link=document.createElement('a');
          link.href='https://drive.google.com/open?id='+encodeURIComponent(f.id);
          link.target='_blank'; link.rel='noopener noreferrer';link.textContent=f.name||'Foto do treino';
          if(f.thumbnailLink && f.thumbnailLink.startsWith('https://')) {
            const img=document.createElement('img');img.alt='';img.loading='lazy';img.src=f.thumbnailLink;
            img.onerror=()=>img.remove();link.prepend(img);
          }
          const item=document.createElement('div');
          item.append(link);
          if(!pontos && temGps)item.append(linkLocal([gps.latitude,gps.longitude],'Local da foto'));
          lista.append(item);
        }
        if(!pagina.nextPageToken)break;
        params.set('pageToken',pagina.nextPageToken);
      } while(host.isConnected);
      host.textContent=lista.childElementCount?(pontos?'Fotos do treino':'Fotos do Drive no horário do treino'):(pontos?'Nenhuma foto do Drive com horário e GPS correspondentes.':'Nenhuma foto correspondente no Drive.');
      if(lista.childElementCount)host.append(lista);
    } catch {
      if(host.isConnected){host.textContent='Fotos do Drive indisponíveis. ';host.append(botao('Tentar novamente',()=>carregarFotos(host,treino,pontos,referencia)));}
    }
  }

  function linkLocal(gps,rotulo) {
    const link=document.createElement('a');
    link.href='https://www.google.com/maps/search/?api=1&query='+gps.join(',');
    link.textContent=rotulo;link.target='_blank';link.rel='noopener noreferrer';
    return link;
  }

  async function mostrarHyrox(host,treino) {
    let gps;
    try {
      const info=await apiSync('POST',{acao:'stravaPercurso',id:treino.stravaId,contexto:true});
      if(!host.isConnected)return;
      gps=info.coordenadas;
      if(gps)host.append(linkLocal(gps,'Ver local registrado pelo Strava no mapa'));
      if(info.foto) {
        const img=document.createElement('img');img.src=info.foto;img.alt='Foto do treino no Strava';
        img.style.cssText='display:block;max-width:100%;max-height:220px;border-radius:8px';
        host.append(img);
      }
      if(!gps && !treino.local)host.append(document.createTextNode('Local do treino indisponível no Strava.'));
    } catch {
      if(!host.isConnected)return;
      host.append(document.createTextNode('Não foi possível consultar o local e a foto no Strava. '),
        botao('Tentar novamente',()=>{host.replaceChildren();mostrarHyrox(host,treino);}));
    }
    if(treino.hora) {
      const fotos=document.createElement('div');host.append(fotos);
      await carregarFotos(fotos,treino,null,gps);
    }
  }

  return {montar,mostrarHyrox};
})();
