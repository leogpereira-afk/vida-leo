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

export async function montarCorpo(canvas,cor,selecionar){
  const {geometria,escala,grupos}=await (memoria??=malha().catch(e=>{memoria=null;throw e}));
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
  return {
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
    sair(){superficie.dispose();figura.material.dispose();render.dispose()}
  };
}
