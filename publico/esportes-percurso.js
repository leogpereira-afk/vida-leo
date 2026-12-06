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

  function desenharBase(mapa, escala, esquerda, topo) {
    const zoom = Math.max(0, Math.min(18, Math.round(Math.log2(escala / 256))));
    const colunas = 2 ** zoom, lado = escala / colunas;
    const xMin = Math.floor(esquerda / lado), xFim = Math.ceil((esquerda + largura) / lado);
    const yMin = Math.max(0, Math.floor(topo / lado));
    const yFim = Math.min(colunas, Math.ceil((topo + altura) / lado));
    if (yFim <= yMin || (xFim - xMin) * (yFim - yMin) > 12) return;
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

  function montar(polyline) {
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
    return figura;
  }

  return {montar};
})();
