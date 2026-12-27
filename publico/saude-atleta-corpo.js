import * as T from './vendor/three/three.module.min.js';

// Mesma malha CC0 da biblioteca de exercícios, com postura e materiais próprios para o painel.
const grupos={chest:'peito',core:'abdomen',back:'costas',traps:'costas',lowerBack:'costas',shoulders:'ombros',
  biceps:'biceps',triceps:'triceps',quads:'quadriceps',hamstrings:'posteriores',glutes:'gluteos',calves:'panturrilhas',forearms:'antebracos'};
let memoria;
function ler(s,tipo){return new tipo(Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer)}
async function malha(){
  async function carregar(nome){
    const r=await fetch(new URL('./assets/esportes/modelos/'+nome+'.json',import.meta.url));
    if(!r.ok)throw Error('Modelo indisponível');
    return r.json();
  }
  const [{arrays:a},panturrilha]=await Promise.all([carregar('humano-atletico'),carregar('panturrilhas-posteriores')]);
  const p=ler(a.positionF32,Float32Array),n=Float32Array.from(ler(a.normalI8,Int8Array),x=>x/127);
  const j=ler(a.jointsU8,Uint8Array),w=ler(a.weightsU8,Uint8Array);
  const indices=Object.fromEntries(Object.entries({...a.indicesU16,calves:panturrilha.indicesU16}).map(([k,v])=>[k,ler(v,Uint16Array)]));
  const antebracos=[];
  for(let i=0;i<indices.body.length;i+=3){
    const tri=indices.body.subarray(i,i+3),x=tri.reduce((s,k)=>s+p[3*k],0)/3,y=tri.reduce((s,k)=>s+p[3*k+1],0)/3;
    if(Math.abs(x)>.385&&y>1.09&&y<1.28)antebracos.push(...tri);
  }
  indices.forearms=new Uint16Array(antebracos);
  // Aproxima os braços do tronco, mantendo o eixo dos ombros e os pesos de pele.
  for(let i=0;i<p.length;i+=3){
    let braco=0,perna=0;
    for(let k=4*i/3;k<4*i/3+4;k++){
      if(j[k]>=4&&j[k]<=7||j[k]>=15&&j[k]!==17)braco+=w[k]/255;
      if(j[k]>=8&&j[k]<=13)perna+=w[k]/255;
    }
    const lado=Math.sign(p[i]),r=-.46*lado*braco,c=Math.cos(r),s=Math.sin(r);
    const x=p[i]-.19*lado,y=p[i+1]-1.44,nx=n[i],ny=n[i+1];
    p[i]=x*c-y*s+.19*lado-lado*perna*Math.max(0,.96-p[i+1])*.104;
    p[i+1]=x*s+y*c+1.44;n[i]=nx*c-ny*s;n[i+1]=nx*s+ny*c;
  }
  return {p,n,indices};
}

export async function montarCorpo(canvas,cor,selecionar){
  const {p,n,indices}=await (memoria??=malha().catch(e=>{memoria=null;throw e}));
  if(!canvas.isConnected)return;
  const render=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  render.setSize(830,1160,false);
  const cena=new T.Scene(),camera=new T.OrthographicCamera(-.67,.67,1.84,-.04,.01,10);
  camera.position.z=4;
  const figura=new T.Group();cena.add(figura);
  const pos=new T.BufferAttribute(p,3),normal=new T.BufferAttribute(n,3);
  const base={body:'#c7bfc1',trainerUpper:'#c5bdc3',trainerSole:'#a19ca8',trainerTrim:'#dce0e3',eyes:'#9c939c',shorts:'#736d7b',shortsTrim:'#696273'};
  for(const k of [...Object.keys(base),...Object.keys(grupos)]){
    const grupo=grupos[k],g=new T.BufferGeometry();
    g.setAttribute('position',pos);g.setAttribute('normal',normal);g.setIndex(new T.BufferAttribute(indices[k],1));
    const m=new T.MeshStandardMaterial({color:grupo?cor(grupo):base[k],roughness:.65,
      polygonOffset:!!grupo,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
    const parte=new T.Mesh(g,m);parte.userData.grupo=grupo;figura.add(parte);
  }
  cena.add(new T.HemisphereLight(0xfff6f1,0xc1adbc,1.42));
  for(const [x,y,z,color,intensidad] of [[-2,3,2,0xffeee6,2.1],[2,1,-2,0xffbc99,3],[3,.5,1,0xdeeaff,.8]]){
    const luz=new T.DirectionalLight(color,intensidad);luz.position.set(x,y,z);cena.add(luz);
  }
  const raio=new T.Raycaster();
  return {
    girar(graus){figura.rotation.y=graus*Math.PI/180;render.render(cena,camera)},
    tocar(x,y){
      const r=canvas.getBoundingClientRect();
      raio.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},camera);
      const hits=raio.intersectObjects(figura.children);
      const alvo=hits.find(h=>h.distance-hits[0].distance<.035&&h.object.userData.grupo);
      selecionar(alvo?.object.userData.grupo);
    },
    sair(){for(const parte of figura.children){parte.geometry.dispose();parte.material.dispose()}render.dispose()}
  };
}
