/* Proporções visuais do modelo. Nunca grava, completa ou altera uma avaliação. */
var SaudeCorpo=(()=>{
  'use strict';
  // Referências geométricas em cm do arquivo atleta-anatomico.glb, sem dados pessoais.
  const base={peitoral:111,cintura:74,quadril:95,bracoDireito:34.5,bracoEsquerdo:34.5,
    coxaDireita:51,coxaEsquerda:51,panturrilhaDireita:42,panturrilhaEsquerda:42};
  const perimetros=Object.keys(base);
  const globais=['peso','altura','gordura','massaGorda','massaMagra','massaMuscularEsqueletica'];
  const segmentos=['tronco','bracoDireito','bracoEsquerdo','pernaDireita','pernaEsquerda'];
  const limite=(n,min,max)=>Math.min(max,Math.max(min,n));
  function positivo(v){
    if(typeof v!=='number'&&typeof v!=='string')return null;
    const n=Number(String(v).trim().replace(',','.'));
    return n>0&&Number.isFinite(n)?n:null;
  }
  function ler(r){
    const dados={};
    for(const k of [...globais,...perimetros]){
      let valor=positivo(r[k]);
      if(!valor||(k==='gordura'&&valor>=100))continue;
      if(k==='altura'){
        const u=String(r.unidades?.altura||r.alturaUnidade||r.unidadeAltura||'').trim().toLowerCase();
        if(u==='m'||(u!=='cm'&&valor<=3))valor=Math.round(valor*10000)/100;
        if(valor<50||valor>270)continue;
      }
      dados[k]=valor;
    }
    for(const k of segmentos){
      const kg=positivo(r.massaMagraSegmentarKg?.[k]);
      if(kg)dados['kg_'+k]=kg;
    }
    return dados;
  }

  // Interpolação artística, sem inferir centímetros, diagnósticos ou resultados de exame.
  // Escalas limitadas para preservar a malha. A altura normaliza o enquadramento.
  function proporcoes(v,fracao){
    const h=limite((v.altura||172.5)/172.5,.7,1.4);
    const peso=limite(v.peso||74*h**3,15,400);
    const volume=(peso/(74*h**3))**.44;
    const gordura=limite((fracao??.17)-.17,-.14,.38);
    const musculo=v.massaMuscularEsqueletica?limite(v.massaMuscularEsqueletica/(32*h**3),.35,2):1;
    const magra=v.massaMagra?limite(v.massaMagra/(61*h**3),.35,2):1;
    const membros=volume**.60*musculo**.17*magra**.09*(1-.18*gordura);
    const regional=(k,ref)=>v['kg_'+k]?limite(v['kg_'+k]/(ref*h**3),.4,2)**.23:1;
    const p={cintura:volume**1.18*(1+1.13*gordura),quadril:volume**.86*(1+.36*gordura),
      peitoral:volume**.75*regional('tronco',26)**.55*musculo**.1*(1+.16*gordura)};
    for(const [a,b] of [['Direito','Direita'],['Esquerdo','Esquerda']]){
      p['braco'+a]=membros*regional('braco'+a,3.4);
      p['coxa'+b]=membros*regional('perna'+b,9.5)*(1+.27*gordura);
      p['panturrilha'+b]=membros**.7*regional('perna'+b,9.5)**.7;
    }
    return p;
  }
  function avaliar(anterior,registro){
    const dados=ler(registro);
    if(!Object.keys(dados).length)return null;
    const valores={...anterior?.valores,...dados},fontes={...anterior?.fontes};
    for(const k of Object.keys(dados))fontes[k]=registro;
    let fracao=anterior?.fracao;
    if(dados.gordura)fracao=dados.gordura/100;
    else if(dados.peso&&dados.massaGorda<dados.peso)fracao=dados.massaGorda/dados.peso;
    else if(dados.peso&&dados.massaMagra<dados.peso)fracao=1-dados.massaMagra/dados.peso;
    else if(dados.massaGorda&&dados.massaMagra)fracao=dados.massaGorda/(dados.massaGorda+dados.massaMagra);
    else if(dados.massaGorda&&valores.peso>dados.massaGorda)fracao=dados.massaGorda/valores.peso;
    const estimativa=proporcoes(valores,fracao);
    const referencia={...anterior?.referencia},perfil={};
    for(const k of perimetros){
      // Uma fita medida hoje prevalece. Depois, só a variação da estimativa altera o desenho.
      if(dados[k])referencia[k]=estimativa[k];
      const razao=valores[k]?valores[k]/base[k]*172.5/(valores.altura||172.5):1;
      const variacao=referencia[k]?limite(estimativa[k]/referencia[k],.78,1.28):estimativa[k];
      perfil[k]=limite(razao*variacao,.68,k==='cintura'?1.72:1.45);
    }
    return {registro,valores,fontes,perfil,referencia,fracao};
  }
  function historico(registros,hoje){
    const linhas=(Array.isArray(registros)?registros:[])
      .filter(r=>typeof r?.data==='string'&&AtletaDados.valida(r.data)&&r.data<=hoje)
      .sort((a,b)=>a.data.localeCompare(b.data)||String(a.hora||'').localeCompare(String(b.hora||'')));
    const serie=[];
    for(const r of linhas){
      const item=avaliar(serie.at(-1),r);
      if(item)serie.push(item);
    }
    return serie;
  }
  return {historico,simular:avaliar,perimetros,positivo};
})();
