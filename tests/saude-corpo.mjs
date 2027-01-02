import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const fonte=nome=>readFileSync(new URL('../publico/'+nome,import.meta.url),'utf8');
const corpo=runInNewContext([fonte('saude-atleta-dados.js'),fonte('saude-corpo.js'),'SaudeCorpo'].join('\n'));
const hoje='2026-03-03';
const medidas={cintura:86,peitoral:100,quadril:98,bracoDireito:34,bracoEsquerdo:33,
  coxaDireita:55,coxaEsquerda:54,panturrilhaDireita:37,panturrilhaEsquerda:36};

function conferirPerfil(perfil){
  assert.deepEqual(Object.keys(perfil).sort(),Object.keys(medidas).sort());
  for(const [chave,n] of Object.entries(perfil))assert.ok(Number.isFinite(n)&&n>0,chave);
}

test('corpo · ignora dias inexistentes, futuros, registros vazios e valores inválidos',()=>{
  const invalidos=[
    {data:'2026-02-29',peso:80},{data:'2026-03-04',cintura:85},{peso:78},
    {data:hoje,obs:'sem medidas'},{data:hoje,peso:0,cintura:' ',peitoral:null},
    {data:hoje,peso:-1,altura:Infinity,quadril:'x',gordura:100},
    {data:hoje,peso:'0',gordura:'101',bracoDireito:-32}
  ];
  assert.equal(corpo.historico([],hoje).length,0);
  assert.equal(corpo.historico(invalidos,hoje).length,0);
  const [parcial]=corpo.historico([{data:hoje,cintura:'85,5',peso:0,gordura:100}],hoje);
  assert.deepEqual({...parcial.valores},{cintura:85.5});
  assert.deepEqual(Object.keys(parcial.fontes),['cintura']);
  conferirPerfil(parcial.perfil);
});

test('corpo · ordena por dia e hora, preserva empates e a origem de cada medida sem antecipar valores',()=>{
  const a={data:'2026-03-02',hora:'21:00',altura:'1,80',peso:'82,5'};
  const b={data:hoje,hora:'08:00',cintura:88};
  const c={data:hoje,hora:'08:00',peso:81,cintura:''};
  const d={data:hoje,hora:'18:00',gordura:'18,5',cintura:87};
  const entrada=[d,b,a,c],copia=structuredClone(entrada);
  const historico=corpo.historico(entrada,hoje);
  assert.deepEqual(entrada,copia);
  assert.equal(historico.length,4);
  for(const [i,r] of [a,b,c,d].entries())assert.equal(historico[i].registro,r);
  const [inicio,segunda,terceira,fim]=historico;
  assert.deepEqual({...inicio.valores},{altura:180,peso:82.5});
  assert.deepEqual({...segunda.valores},{altura:180,peso:82.5,cintura:88});
  assert.deepEqual({...terceira.valores},{altura:180,peso:81,cintura:88});
  assert.equal(terceira.fontes.cintura,b);
  assert.deepEqual({...fim.valores},{altura:180,peso:81,cintura:87,gordura:18.5});
  for(const [k,r] of Object.entries({altura:a,peso:c,cintura:d,gordura:d}))assert.equal(fim.fontes[k],r);
});

test('corpo · aceita altura em metros e centímetros e gera perfil com medidas parciais',()=>{
  const [metros,cm]=corpo.historico([{data:'2026-03-01',altura:'1,75',cintura:86},{data:hoje,altura:175}],hoje);
  assert.equal(metros.valores.altura,175);
  assert.equal(cm.valores.altura,175);
  assert.deepEqual(cm.perfil,metros.perfil);
  for(const parcial of [{peso:78},{coxaEsquerda:54},{gordura:19}]){
    const [p]=corpo.historico([{data:hoje,...parcial}],hoje);
    assert.deepEqual({...p.valores},parcial);
    conferirPerfil(p.perfil);
  }
});

test('corpo · cada circunferência altera só a região medida, com lados independentes',()=>{
  const base={data:'2026-03-01',altura:178,peso:80,...medidas};
  for(const [chave,cm] of Object.entries(medidas)){
    const nova={data:hoje,[chave]:cm+3};
    const [antes,depois]=corpo.historico([base,nova],hoje);
    conferirPerfil(depois.perfil);
    assert.ok(depois.perfil[chave]>antes.perfil[chave],chave);
    for(const k of Object.keys(medidas)){
      assert.equal(depois.fontes[k],k===chave?nova:base,k);
      if(k!==chave)assert.equal(depois.perfil[k],antes.perfil[k],chave+' alterou '+k);
    }
  }
});

test('corpo · peso e composição ajustam a silhueta entre medições sem criar novas circunferências',()=>{
  const base={data:'2026-03-01',altura:178,peso:80,gordura:20,cintura:88};
  for(const mudanca of [{peso:74},{gordura:16}]){
    const parcial={data:'2026-03-02',...mudanca},direta={data:hoje,cintura:88};
    const [antes,depois,medido]=corpo.historico([base,parcial,direta],hoje);
    assert.ok(depois.perfil.cintura<antes.perfil.cintura);
    assert.equal(depois.valores.cintura,88);
    assert.equal(depois.fontes.cintura,base);
    assert.equal(medido.fontes.cintura,direta);
    assert.equal(medido.perfil.cintura,antes.perfil.cintura);
  }
});

test('corpo · massas segmentares em kg ajustam o lado certo sem preencher medidas de fita',()=>{
  const r={data:'2026-03-01',peso:80,massaMagra:61,massaMuscularEsqueletica:32};
  const laudo={data:hoje,massaMagraSegmentarKg:{bracoDireito:'4,1',pernaEsquerda:11}};
  const [antes,depois]=corpo.historico([r,laudo],hoje);
  assert.equal(depois.valores.massaMagra,61);
  assert.equal(depois.valores.massaMuscularEsqueletica,32);
  for(const k of Object.keys(medidas)){
    assert.equal(depois.valores[k],undefined,k);
    assert.equal(depois.fontes[k],undefined,k);
    if(['bracoDireito','coxaEsquerda','panturrilhaEsquerda'].includes(k)){
      assert.ok(depois.perfil[k]>antes.perfil[k],k);
    }else assert.equal(depois.perfil[k],antes.perfil[k],k);
  }
});

test('corpo · o percentual calculado orienta o desenho sem aparecer como dado medido',()=>{
  const [laudo]=corpo.historico([{data:hoje,peso:80,massaGorda:16}],hoje);
  const [percentual]=corpo.historico([{data:hoje,peso:80,gordura:20}],hoje);
  assert.deepEqual(laudo.perfil,percentual.perfil);
  assert.equal(laudo.valores.gordura,undefined);
  assert.equal(laudo.fontes.gordura,undefined);
  assert.equal(percentual.valores.massaGorda,undefined);
});

test('corpo · prévia de cintura usa a mesma escala do histórico sem mudar o registro nem a avaliação',()=>{
  const r={data:'2026-03-01',altura:178,peso:80,...medidas};
  const [atual,esperado]=corpo.historico([r,{data:hoje,cintura:90}],hoje);
  const copia=structuredClone(atual),alteracao={cintura:90};
  const previa=corpo.simular(atual,alteracao);
  assert.notEqual(previa,atual);
  assert.deepEqual(structuredClone(atual),copia);
  assert.deepEqual(r,copia.registro);
  assert.deepEqual(alteracao,{cintura:90});
  assert.equal(previa.valores.cintura,90);
  assert.equal(previa.fontes.peso,r);
  assert.deepEqual(previa.perfil,esperado.perfil);
  assert.ok(previa.perfil.cintura>atual.perfil.cintura);
});

test('corpo · mudar a coxa direita preserva mãos, tronco e lado esquerdo da malha original',async()=>{
  const {ajustarForma}=await import('../publico/saude-atleta-corpo.js');
  const glb=readFileSync(new URL('../publico/assets/esportes/modelos/atleta-anatomico.glb',import.meta.url));
  const fim=20+glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,fim));
  const attr=doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION],buffer=doc.bufferViews[attr.bufferView];
  const inicio=fim+8+(buffer.byteOffset||0)+(attr.byteOffset||0);
  const eixo=j=>i=>glb.readInt16LE(inicio+i*buffer.byteStride+2*j);
  const pos={count:attr.count,getX:eixo(0),getY:eixo(1),getZ:eixo(2)};
  const perfil=Object.fromEntries(corpo.perimetros.map(k=>[k,1]));
  const antes=new Float32Array(attr.count*3),depois=antes.slice();
  ajustarForma(pos,perfil,antes);
  ajustarForma(pos,{...perfil,coxaDireita:1.25},depois);
  let coxa=0,fora=0;
  for(let i=0;i<attr.count;i++){
    const j=3*i,x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(antes[j]!==x||antes[j+1]!==y||antes[j+2]!==z||depois[j+1]!==y)assert.fail('A escala neutra ou a altura foi alterada');
    if(depois[j]!==x||depois[j+2]!==z){
      if(x<0&&x>-2200&&y>4700&&y<8700)coxa++;
      else fora++;
    }
  }
  assert.ok(coxa>100);
  assert.equal(fora,0,'Vértices afetados fora da coxa direita');
});
