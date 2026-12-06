import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';

const {document} = parseHTML('<html><body></body></html>');
const fonte = readFileSync(new URL('../publico/esportes-percurso.js',import.meta.url),'utf8');
const mapa = vm.runInNewContext(fonte+'\nEsportesPercurso', {document});
const percursoEmL = '???o}@o}@?'; // Coordenadas sintéticas: leste e depois norte, a partir de (0,0).

function pontosDoTracado(figura) {
  return figura.querySelector('polyline:last-child').getAttribute('points').split(' ')
    .map(par => par.split(',').map(Number));
}

test('projeta GPS para a direção correta e solicita somente os tiles visíveis', () => {
  const figura = mapa.montar(percursoEmL);
  assert.equal(figura.localName,'figure');
  assert.equal(figura.querySelector('figcaption').textContent,'Percurso GPS');
  const pontos = pontosDoTracado(figura);
  assert.deepEqual(pontos,[[124,184],[292,184],[292,16]]);
  const imagens = [...figura.querySelectorAll('image')];
  assert.ok(imagens.length > 0 && imagens.length <= 12);
  for (const imagem of imagens) {
    const url = imagem.getAttribute('href');
    assert.match(url,/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);
    const [z,x,y] = url.split('/').slice(-3).map(parseFloat);
    assert.ok(x >= 0 && x < 2**z && y >= 0 && y < 2**z);
  }
  // Greenwich no equador é o canto superior esquerdo do tile no centro do mundo.
  const origem = imagens.find(imagem => {
    const [z,x,y] = imagem.getAttribute('href').split('/').slice(-3).map(parseFloat);
    return x === 2**(z-1) && y === x;
  });
  assert.ok(origem);
  assert.ok(Math.abs(+origem.getAttribute('x') - pontos[0][0]) < .1);
  assert.ok(Math.abs(+origem.getAttribute('y') - pontos[0][1]) < .1);
  assert.equal(figura.querySelector('a').getAttribute('href'),'https://www.openstreetmap.org/copyright');
  for (const imagem of imagens) imagem.dispatchEvent(new document.defaultView.Event('error'));
  assert.equal(figura.querySelectorAll('image').length,0);
  assert.deepEqual(pontosDoTracado(figura),pontos);
});

test('cruza a linha de data usando tiles vizinhos e mantém o traçado horizontal enquadrado', () => {
  const figura = mapa.montar('?w`sia@?nbgtcA');
  const [[x1,y1],[x2,y2]] = pontosDoTracado(figura);
  assert.ok(x2 > x1 && x1 >= 15 && x2 <= 401);
  assert.equal(y1,y2);
  const imagens = [...figura.querySelectorAll('image')];
  const colunas = imagens.map(i=>i.getAttribute('href').split('/').slice(-3).map(parseFloat));
  const z=colunas[0][0];
  assert.ok(z>=15);
  assert.ok(colunas.some(tile=>tile[1]===0) && colunas.some(tile=>tile[1]===2**z-1));
});

test('rejeita GPS incompleto, inválido, estacionário ou acima do limite', () => {
  for (const entrada of [null,{},'', '?','??','????','~~~','??___','~~~~~~~?', '???<',
    '_ibE_qvoa@~hbE~pvoa@','_mljP?~lcbA?','?'.repeat(512*1024+1)]) {
    assert.equal(mapa.montar(entrada),null);
  }
});

test('mapa ampliado, GPX e fotos com horário e localização do treino',async()=>{
  const {document}=parseHTML('<html><body><div class="modal"><div id="corpo"></div></div></body></html>');
  let exportado, paginas=0;
  const foto={id:'teste',name:'Foto correspondente',imageMediaMetadata:{time:'2024:05:02 10:10:00',location:{latitude:0,longitude:.005}}};
  const ctx={document,URLSearchParams,Blob,setTimeout:()=>{},URL:{createObjectURL:b=>{exportado=b;return 'blob:teste';}},
    abrirModal:(_t,_s,fn)=>fn(document.querySelector('#corpo')),
    googleFetch:async()=>({json:async()=>++paginas===1?{files:[],nextPageToken:'dois'}:{files:[foto,
      {...foto,name:'Longe',imageMediaMetadata:{...foto.imageMediaMetadata,location:{latitude:30,longitude:20}}},
      {...foto,name:'Antes',imageMediaMetadata:{...foto.imageMediaMetadata,time:'2024:05:02 08:00:00'}}]}})};
  const api=vm.runInNewContext(fonte+'\nEsportesPercurso',ctx);
  const figura=api.montar(percursoEmL,{hora:'10:00',data:'2024-05-02',duracaoSeg:1800});
  document.body.append(figura);
  await new Promise(ok=>setImmediate(ok));
  assert.equal(paginas,2);
  assert.equal(figura.querySelector('.ecl-fotos').textContent,'Foto correspondente');
  figura.querySelector('.ecl-ampliar').click();
  const ampliado=document.querySelector('.ecl-grande svg');
  const transform=()=>ampliado.lastElementChild.getAttribute('transform');
  const inicio=transform();
  const botoes=[...document.querySelectorAll('#corpo button')];
  botoes.find(b=>b.textContent==='+ Zoom').click();assert.notEqual(transform(),inicio);
  botoes.find(b=>b.textContent==='Ver percurso inteiro').click();assert.equal(transform(),inicio);
  [...figura.querySelectorAll('button')].find(b=>b.textContent.includes('GPX')).click();
  const xml=await exportado.text();
  assert.match(xml,/<trkpt lat="0.00000" lon="0.01000"/);
  assert.equal((xml.match(/<trkpt /g)||[]).length,3);
});

test('HYROX sem GPS recupera fotos do horário e identifica a localização da própria foto',async()=>{
  const {document}=parseHTML('<html><body><section></section></body></html>');
  const host=document.querySelector('section');
  const foto={id:'1',name:'Treino',imageMediaMetadata:{time:'2024:05:02 10:15:00',location:{latitude:1,longitude:2}}};
  const ctx={document,URLSearchParams,apiSync:async()=>({coordenadas:null,foto:null}),googleFetch:async()=>({json:async()=>({files:[foto]})})};
  const api=vm.runInNewContext(fonte+'\nEsportesPercurso',ctx);
  await api.mostrarHyrox(host,{data:'2024-05-02',hora:'10:00',duracaoSeg:1800});
  assert.match(host.textContent,/Fotos do Drive no horário do treino/);
  assert.match(host.textContent,/Local da foto/);
  assert.match(host.querySelector('a:last-child').href,/1,2/);
});
