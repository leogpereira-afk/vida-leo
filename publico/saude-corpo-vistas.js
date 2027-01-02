// Projeções ortográficas da mesma malha do 3D. As duas câmeras compartilham a varredura.
export function vistas(host,geometria,grupos,selecionar,ajustarForma,ajustarNormais){
  const largura=500,altura=900,n=largura*altura;
  const pos=geometria.getAttribute('position'),normal=geometria.getAttribute('normal');
  const mapa=geometria.getAttribute('_mapa'),indices=geometria.index.array;
  const xyz=new Float32Array(pos.count*3),grupo=new Uint8Array(pos.count);
  const normais=new Float32Array(xyz.length);
  let ativos=[];
  function criar(lado,nome){
    const canvas=document.createElement('canvas');
    canvas.width=largura;canvas.height=altura;canvas.className='atl-vista-plana';
    canvas.setAttribute('aria-label','Meu corpo de '+nome+'. Toque em uma região para ver os detalhes.');
    const ctx=canvas.getContext('2d'),imagem=ctx.createImageData(largura,altura);
    const regioes=new Uint8Array(n),tons=new Uint8ClampedArray(n),z=new Float32Array(n);
    const luz=new Float32Array(pos.count);
    function iluminar(){
      for(let i=0;i<pos.count;i++){
        const x=lado*normais[3*i],y=normais[3*i+1],frente=lado*normais[3*i+2];
        const principal=Math.max(0,-.48*x+.61*y+.63*frente);
        const lateral=Math.max(0,.91*x+.22*y+.35*frente);
        const brilho=Math.min(1,Math.max(0,-.25*x+.34*y+.90*frente))**24;
        const intensidade=.21+.09*y+.82*principal+.30*lateral+.20*brilho;
        luz[i]=Math.max(1,217*Math.sqrt(intensidade*mapa.getY(i)/255));
      }
    }
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect(),escala=Math.min(r.width/largura,r.height/altura);
      const x=Math.floor((e.clientX-r.left-r.width/2)/escala+largura/2);
      const y=Math.floor((e.clientY-r.top-r.height/2)/escala+altura/2);
      const k=x>=0&&x<largura&&y>=0&&y<altura&&regioes[y*largura+x];
      selecionar(k?grupos[k]:undefined);
    };
    function pintar(){
      const rgba=imagem.data,realce=grupos.map(k=>ativos.includes(k));
      for(let i=0;i<n;i++){
        const j=i*4;
        if(!tons[i]){rgba[j+3]=0;continue}
        const marcado=realce[regioes[i]],l=marcado?Math.max(128,tons[i]):tons[i];
        rgba[j]=l*(marcado ? .52 : .82);
        rgba[j+1]=l*(marcado ? 1 : .89);
        rgba[j+2]=l*(marcado ? .85 : .96);
        rgba[j+3]=ativos.length&&!marcado?145:255;
      }
      ctx.putImageData(imagem,0,0);
    }
    return {canvas,regioes,tons,z,luz,pintar,iluminar};
  }
  const frente=criar(1,'frente'),costas=criar(-1,'costas');
  host.replaceChildren(frente.canvas,costas.canvas);
  for(let i=0;i<pos.count;i++)grupo[i]=mapa.getX(i);
  function ajustar(perfil){
    ajustarForma(pos,perfil,xyz);
    ajustarNormais(pos,normal,perfil.cintura,normais);
    frente.iluminar();costas.iluminar();
    // 20 unidades da malha por pixel. O eixo vertical e o enquadramento independem do perfil.
    for(let i=0;i<xyz.length;i+=3){
      xyz[i]=largura/2+xyz[i]/20-.5;
      xyz[i+1]=879.5-xyz[i+1]/20;
    }
    frente.z.fill(-Infinity);costas.z.fill(Infinity);
    for(const vista of [frente,costas]){vista.regioes.fill(0);vista.tons.fill(0)}
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      const ax=xyz[3*a],ay=xyz[3*a+1],bx=xyz[3*b],by=xyz[3*b+1],cx=xyz[3*c],cy=xyz[3*c+1];
      const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(!det)continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(largura-1,Math.max(ax,bx,cx));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(altura-1,Math.max(ay,by,cy));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det;
        const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det,w=1-u-v;
        if(u<0||v<0||w<0)continue;
        const z=u*xyz[3*a+2]+v*xyz[3*b+2]+w*xyz[3*c+2];
        const k=grupo[u>=v&&u>=w?a:v>=w?b:c],f=y*largura+x,t=y*largura+largura-1-x;
        if(z>frente.z[f]){
          frente.z[f]=z;frente.regioes[f]=k;
          frente.tons[f]=u*frente.luz[a]+v*frente.luz[b]+w*frente.luz[c];
        }
        if(z<costas.z[t]){
          costas.z[t]=z;costas.regioes[t]=k;
          costas.tons[t]=u*costas.luz[a]+v*costas.luz[b]+w*costas.luz[c];
        }
      }
    }
    frente.pintar();costas.pintar();
  }
  return {ajustar,
    destacar(lista){ativos=lista;frente.pintar();costas.pintar()},
    sair(){frente.canvas.onclick=costas.canvas.onclick=null}
  };
}
