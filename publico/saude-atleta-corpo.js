import * as T from './atlas/vendor/three.module.min.js';
import {GLTFLoader} from './atlas/vendor/GLTFLoader.js';

// Modelo do Runway adaptado ao painel. Cada vértice guarda o grupo muscular e a sombra local.
// A geometria não inclui cores dos treinos nem dados do usuário.
const arquivo=new URL('./assets/esportes/modelos/atleta-anatomico.glb?v=d6d881b03a06',import.meta.url);
let memoria;
async function malha(){
  const {scene}=await new GLTFLoader().loadAsync(arquivo.href);
  const atleta=scene.children[0];
  return {geometria:atleta.geometry,escala:atleta.scale,grupos:atleta.userData.grupos};
}

// Coordenadas locais em mm. A altura é fixa para comparar as datas no mesmo enquadramento.
const suave=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const faixa=(y,a,b)=>suave((y-a)/(b-a));
const entre=(a,b,t)=>a+(b-a)*t;
export function ajustarForma(posicao,p,destino){
  const peito=p.peitoral-1,cintura=p.cintura-1,quadril=p.quadril-1;
  const deslocar=Math.max(peito*135,Math.max(0,cintura-.22)*95);
  for(let i=0;i<posicao.count;i++){
    const j=3*i,x=posicao.getX(i)/10,y=posicao.getY(i)/10,z=posicao.getZ(i)/10;
    const lado=x<0?-1:1,a=Math.abs(x);
    let dx=0,dz=0;
    if(y>=700&&y<1490){
      // Interpolação pelo eixo do tronco, deixando mais espaço à frente do abdômen.
      const baixo=faixa(y,680,875),alto=1-faixa(y,1300,1490);
      const centro=entre(-12,12,faixa(y,870,1080))*(1-faixa(y,1080,1290));
      const b=faixa(y,860,1060),c=faixa(y,1085,1290);
      const barriga=b*(1-c)*cintura;
      const tronco=entre(entre(quadril,cintura,b),peito,c)*alto;
      dx=a*(tronco-.17*barriga)*baixo;
      dz=((z-centro)*(tronco+.16*barriga)+30*barriga)*baixo;
      // A superfície abdominal fica mais contínua à medida que a cintura aumenta.
      if(y>985&&y<1210&&a<174&&z>20){
        const t=faixa(cintura,.05,.41)*faixa(y,985,1050)*(1-faixa(y,1120,1210))*faixa(z,20,88);
        const arco=113+160*cintura-((y-1080)**2)*.0017-(a**2)*.0035;
        dz=entre(dz,arco-z,t*.68);
      }

      // Transição contínua na axila. O eixo acompanha a inclinação de cada braço.
      const separacao=183+Math.max(0,1200-y)*.16;
      const margem=13+faixa(y,1260,1340)*65;
      const braco=faixa(a,separacao-margem,separacao+margem);
      if(braco){
        const r=(lado<0?p.bracoDireito:p.bracoEsquerdo)-1;
        const forca=faixa(y,860,1155)*(1-faixa(y,1220,1415));
        const eixo=250+Math.min(106,Math.max(-18,(1210-y)*.28));
        const profundidade=entre(8,-52,faixa(y,880,1140))*(1-faixa(y,1170,1360));
        const folga=Math.max(0,r)*44;
        const ombro=entre(deslocar+folga,peito*123,faixa(y,1180,1330))*alto;
        dx=entre(dx,ombro+(a-eixo)*r*forca,braco);
        dz=entre(dz,(z-profundidade)*r*forca+z*peito*.5*(1-forca)*alto*faixa(y,1180,1330),braco);
      }
    }
    // As mãos e o short estão na mesma altura, separados por um vão lateral.
    if(y<870&&a<220){
      const coxa=(lado<0?p.coxaDireita:p.coxaEsquerda)-1;
      const panturrilha=(lado<0?p.panturrilhaDireita:p.panturrilhaEsquerda)-1;
      const perna=faixa(y,135,330)*(1-faixa(y,375,515))*panturrilha;
      const superior=faixa(y,470,650)*(1-faixa(y,660,870))*coxa;
      // Protege a linha média na união das coxas e mantém joelhos e pés estáveis.
      const local=(a-105)*superior+Math.max(0,superior)*44+(a-112)*perna;
      dx+=local*faixa(a,0,48);
      dz+=(z+13)*perna+z*superior;
    }
    destino[j]=(x+lado*dx)*10;
    destino[j+1]=posicao.getY(i);
    destino[j+2]=(z+dz)*10;
  }
}

// Modera o relevo muscular original apenas na superfície frontal do abdômen.
function ajustarNormais(pos,origem,cintura,normais){
  const volume=faixa(cintura,1.03,1.39);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)/10,y=pos.getY(i)/10,z=pos.getZ(i)/10;
    const fator=volume*faixa(y,990,1040)*(1-faixa(y,1145,1240))*faixa(z,5,77)*(1-faixa(Math.abs(x),130,175));
    normais[3*i]=entre(origem.getX(i),x/155,fator*.89);
    normais[3*i+1]=entre(origem.getY(i),(y-1085)/385,fator*.89);
    normais[3*i+2]=entre(origem.getZ(i),z/113,fator*.89);
  }
}

const obterModelo=()=>memoria??=malha().catch(e=>{memoria=null;throw e});
export async function montarVistas(host,selecionar){
  const [{geometria,grupos},{vistas}]=await Promise.all([obterModelo(),import('./saude-corpo-vistas.js?v=4570a76f8465')]);
  if(host.isConnected)return vistas(host,geometria,grupos,selecionar,ajustarForma,ajustarNormais);
}
export async function montarCorpo(canvas,cor,selecionar){
  const {geometria,escala,grupos}=await obterModelo();
  if(!canvas.isConnected)return;
  const mapa=geometria.getAttribute('_mapa');
  const paleta=grupos.map(k=>new T.Color(cor(k)));
  const gluteos=grupos.indexOf('gluteos');
  const destacarGluteos=!paleta[gluteos].equals(paleta[0]);
  const cores=new T.BufferAttribute(new Float32Array(mapa.count*3),3);
  const c=new T.Color();
  for(let i=0;i<mapa.count;i++){
    const grupo=mapa.getX(i),vizinho=mapa.getZ(i),peso=mapa.getW(i)/255;
    // Compensa o tecido escuro quando os glúteos têm registro de treino.
    let luz=mapa.getY(i)/255;
    if(destacarGluteos&&grupo===gluteos)luz=Math.max(luz,.86);
    c.copy(paleta[grupo]).lerp(paleta[vizinho],peso);
    cores.setXYZ(i,c.r*luz,c.g*luz,c.b*luz);
  }
  const superficie=geometria.clone();
  superficie.setAttribute('color',cores);
  const figura=new T.Mesh(superficie,new T.MeshStandardMaterial({vertexColors:true,roughness:.72}));
  figura.scale.copy(escala);
  const cena=new T.Scene(),camera=new T.OrthographicCamera(-.64,.64,1.76,-.03,.01,10);
  camera.position.z=4;
  const render=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  render.setSize(830,1160,false);
  cena.add(figura,new T.HemisphereLight(0xeef6ff,0x98a8bd,1.45));
  for(const [x,y,z,color,intensidad] of [[-3,4,3,0xfff9f0,2.55],[2,2,-2,0xcaf2ff,3.2],[3,0,2,0xf0fbff,.85]]){
    const luz=new T.DirectionalLight(color,intensidad);
    luz.position.set(x,y,z);cena.add(luz);
  }
  const raio=new T.Raycaster();
  const originais=cores.array.slice();
  // A geometria em memória é compartilhada. Cada visualização recebe vértices próprios.
  const original=geometria.getAttribute('position');
  const posicao=new T.BufferAttribute(new Float32Array(original.count*3),3);
  const inicio=posicao.array.slice(),fim=posicao.array.slice();
  const normalBase=geometria.getAttribute('normal');
  const normal=new T.BufferAttribute(new Float32Array(original.count*3),3);
  const normalInicio=normal.array.slice(),normalFim=normal.array.slice();
  let quadro;
  function ajustar(perfil,animar=false){
    cancelAnimationFrame(quadro);
    if(!perfil)return;
    ajustarForma(original,perfil,fim);
    ajustarNormais(original,normalBase,perfil.cintura,normalFim);
    const transicao=animar&&superficie.getAttribute('position')===posicao&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(transicao){inicio.set(posicao.array);normalInicio.set(normal.array)}
    superficie.setAttribute('normal',normal);
    superficie.setAttribute('position',posicao);
    const t0=performance.now();
    const desenhar=t=>{
      const f=transicao?suave((t-t0)/380):1;
      if(f<1){
        for(let i=0;i<fim.length;i++){
          posicao.array[i]=entre(inicio[i],fim[i],f);
          normal.array[i]=entre(normalInicio[i],normalFim[i],f);
        }
        quadro=requestAnimationFrame(desenhar);
      }else{posicao.array.set(fim);normal.array.set(normalFim)}
      normal.needsUpdate=posicao.needsUpdate=true;
      superficie.boundingSphere=superficie.boundingBox=null;
      render.render(cena,camera);
    };
    desenhar(t0);
  }
  return {
    ajustar,
    girar(graus){figura.rotation.y=graus*Math.PI/180;render.render(cena,camera)},
    destacar(ativos){
      // Aumenta o contraste sem substituir as cores da avaliação ou da fadiga.
      if(!ativos.length)cores.array.set(originais);
      else{
        const ganho=grupos.map(k=>ativos.includes(k)?1.16:.58);
        for(let i=0;i<mapa.count;i++){
          const j=3*i,g=ganho[mapa.getX(i)];
          cores.setXYZ(i,originais[j]*g,originais[j+1]*g,originais[j+2]*g);
        }
      }
      cores.needsUpdate=true;
      render.render(cena,camera);
    },
    tocar(x,y){
      const r=canvas.getBoundingClientRect();
      raio.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},camera);
      const [toque]=raio.intersectObject(figura);
      if(!toque)return selecionar();
      // Seleciona a região da superfície visível, inclusive na borda de dois grupos.
      const {face:{a,b,c},barycoord:p}=toque;
      const i=p.x>=p.y&&p.x>=p.z?a:p.y>=p.z?b:c;
      const grupo=mapa.getX(i);
      selecionar(grupo?grupos[grupo]:undefined);
    },
    sair(){cancelAnimationFrame(quadro);superficie.dispose();figura.material.dispose();render.dispose()}
  };
}
