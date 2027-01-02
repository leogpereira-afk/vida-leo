import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {setup} from './helpers/dom.mjs';

const fonte=nome=>readFileSync(new URL('../publico/'+nome,import.meta.url),'utf8');
const D=runInNewContext(fonte('saude-atleta-dados.js')+'\nAtletaDados');
const dia='2026-03-01';
const registro={data:dia,hora:'08:00',fonte:'Garmin',energia:'0',sono:'420'};
const serie={exercicioId:'musculacao-agachamento-barra',cargaKg:20,repeticoes:8};
const atividade={manualId:'a',data:dia,modalidade:'musculacao',duracaoSeg:1800,detalhes:{series:[serie,serie]}};

test('atleta · diferencia registros vazios de zero e valida o dia real',()=>{
  const r=D.validar(registro,dia);
  assert.equal(r.energia,0);assert.equal(r.sono,420);assert.equal(r.fc,undefined);
  for(const obj of [{energia:101},{data:'2026-02-29'},{data:'2026-03-02'},{fc:'0'},{vfc:'-3'},{hora:'24:00'},{sono:'4h'},{fonte:' '}]){
    assert.throws(()=>D.validar({...registro,...obj},dia));
  }
  assert.throws(()=>D.validar({...registro,sono:'',energia:''},dia));
});
test('atleta · importação só aceita o modelo inteiro, valida cabeçalho e conflitos entre dias',()=>{
  const linha='2026-03-01;08:00;Garmin;0;420;50;80;70;60',csv=D.cabecalho+'\r\n'+linha;
  const r=D.lerCSV(csv,dia);
  assert.equal(r.length,1);assert.equal(r[0].energia,0);assert.equal(r[0].fc,60);
  assert.throws(()=>D.lerCSV(csv+'\n'+linha,dia),/Linha 3/);
  assert.throws(()=>D.lerCSV(csv+'\n2026-02-28;04:00;',dia),/Linha 3/);
  assert.throws(()=>D.lerCSV(linha,dia),/cabeçalho/);
});
test('atleta · um vínculo manual com o Strava é uma sessão, com carga calculada por série',()=>{
  const {run}=setup();
  const manuais=[{...atividade,id:'a',stravaId:'9',nome:'Pernas'}];
  const origem=[{id:9,tipo:'WeightTraining',inicioLocal:dia+'T07:10:00',movingTime:1500,fcMedia:131}];
  const lista=run('EsportesAtividades.juntar('+JSON.stringify(manuais)+','+JSON.stringify(origem)+')');
  const treinos=D.preparar(lista,origem,{'s/9':{zonas:[60,120,0,0,0]}});
  assert.equal(treinos.length,1);
  const [a]=treinos;
  assert.equal(a.peso,320);assert.equal(a.fc,131);assert.equal(a.duracaoSeg,1500);
  assert.equal(a.series[0].grupo,'quadriceps');assert.equal(a.zonas[1],120);
});
test('atleta · tempo por zona exige dados próprios e nunca extrapola a duração',()=>{
  const a={...atividade,stravaId:'5',modalidade:'outros'},meta=[{id:5,tipo:'Swim',fcMedia:142}];
  const [s]=D.preparar([a],meta);
  assert.equal(s.sport,'natacao');assert.equal(s.zonas,null);assert.equal(s.fc,142);
  for(const zonas of [[0,0,0,0,0],[0,1,2,3],[1801,0,0,0,0],[-1,2,3,4,5]]){
    assert.equal(D.preparar([a],meta,{'m/a':{zonas}})[0].zonas,null);
  }
});
test('atleta · mapa ignora sessão futura, série sem carga ou repetições e exercício desconhecido',()=>{
  const t=+new Date(dia+'T00:00:00');
  const lista=D.preparar([atividade],[]);
  for(const [horas,nivel] of [[0,2],[23,2],[24,1],[47,1],[48,0]]){
    assert.equal(D.mapa(lista,t+horas*3600000).quadriceps.nivel,nivel);
  }
  assert.equal(Object.keys(D.mapa(lista,t-1)).length,0);
  const series=[{...serie,cargaKg:null},{...serie,repeticoes:null},{...serie,exercicioId:'removido'}];
  const outros=D.preparar([{...atividade,detalhes:{series}}],[]);
  assert.equal(Object.keys(D.mapa(outros,t)).length,0);
});
test('atleta · o período cobre 84 dias incluindo o final, sem duplicar atividades ou dias ativos',()=>{
  const itens=[-84,-83,-1,0,0,1].map(i=>({data:D.mover(dia,i)}));
  const p=D.periodo(itens,dia,12);
  assert.equal(p.itens.length,4);assert.equal(p.dias,3);
  assert.equal(p.blocos.flatMap(b=>b.itens).length,4);
  assert.equal(D.calendario('2024-02-29',false).fim,'2024-03-03');
  assert.equal(D.calendario('2027-01-01',true).inicio,'2026-12-28');
});
test('atleta · liga modalidades na mesma semana e omite recuperação sem sono ou prontidão',()=>{
  const itens=['corrida','mtb','corrida'].map((sport,i)=>({sport,data:D.mover(dia,-i)}));
  const rede=D.conexoes(itens,[{data:dia,energia:98},{data:D.mover(dia,-1),sono:421},{data:D.mover(dia,-30),sono:420}]);
  assert.equal(rede.pontos.length,4);assert.equal(rede.semanas,1);
  assert.equal(rede.arestas.filter(e=>e[2]==='corrida').length,1);
  assert.equal(rede.arestas.filter(e=>e[1]===3).length,2);
  assert.equal(D.conexoes([],[]).arestas.length,0);
});
test('atleta · leitura de preferências não injeta marcação nos campos numéricos nem modifica os originais',()=>{
  const conf={diario:{[dia]:{...registro,energia:'<script>'}},etapas:{a:[{seg:'1"',ritmo:'1:15',km:3}]},profissionais:[null]};
  const copia=structuredClone(conf),l=D.preferencias(conf);
  assert.deepEqual(conf,copia);assert.equal(l.diario[dia],undefined);assert.equal(l.etapas.a,undefined);
  assert.equal(l.profissionais[0],'');
});
test('atleta · entrada da Saúde preserva a ficha clínica e descarta o painel na saída',()=>{
  const {run,document}=setup();
  run(fonte('saude-modelo.js'));run(fonte('saude-painel.js'));
  run("var SaudeAtleta={abrir(m){m.dataset.atleta='ativo';m._atletaDispose=()=>{delete m.dataset.atleta}}};atual='saude';saudePainel(document.getElementById('main'))");
  assert.equal(document.getElementById('main').dataset.atleta,'ativo');
  run("saudeIr('resumo',false)");
  assert.ok(document.querySelector('.sui-header'));assert.equal(document.getElementById('main').dataset.atleta,undefined);
  assert.equal(run("SAUDE_AREAS.filter(([k])=>k==='atleta').length"),1);
  assert.ok(run("SAUDE_AREAS.some(([k])=>k==='documentos')"));
});
test('atleta · cache do mapa acompanha o conteúdo real',()=>{
  const mapa='saude-atleta-corpo.js';
  const versao=createHash('sha256').update(fonte(mapa)).digest('hex').slice(0,12);
  assert.ok(fonte('saude-atleta.js').includes(mapa+'?v='+versao));
});

test('saúde · os painéis acompanham o tema e o destaque da área na Central',()=>{
  for(const nome of ['saude-atleta.css','saude-clinica.css']){
    const css=fonte(nome);
    assert.doesNotMatch(css,/saude-atleta-dunas|color-scheme:\s*dark\s*[;}]/);
    for(const token of ['--bg','--card','--tinta','--leo-ui','--leo-tint','--leo-accent']){
      assert.ok(css.includes('var('+token),nome+' deve usar '+token);
    }
  }
});

test('atleta · recorte semanal usa a data local, dias distintos e somente o período em curso',()=>{
  const a=[-7,-6,-1,-1,0,1].map(n=>({data:D.mover(dia,n),duracaoSeg:3600,distanciaKm:1.5}));
  const w=D.semanaAtual(a,dia);
  assert.equal(w.dias.length,7);
  assert.equal(w.itens.length,4);assert.equal(w.ativos.length,3);
  assert.equal(w.segundos,14400);assert.equal(w.km,6);
});
test('atleta · esforço relativo e FC em exercício mantêm a unidade e a origem',()=>{
  const strava=[{id:'1',esforco:124,fcMedia:140,fcMax:167},{id:'2',esforco:0}];
  const [a,b,c]=D.preparar(['1','2','3'].map(stravaId=>({...atividade,stravaId})),strava);
  assert.equal(a.pontos,124);assert.equal(a.pico,167);assert.equal(a.fc,140);
  assert.equal(b.pontos,0);assert.equal(c.pontos,null);assert.equal(c.fc,null);
  assert.equal(a.zonas,null);
});
test('atleta · avaliação segmentar usa um só laudo e mantém a data quando há pesagem mais recente',()=>{
  const origem=[
    {data:'2026-02-20',peso:'75,1',gordura:'21',massaMuscularEsqueletica:30,massaMagraSegmentarKg:{bracoDireito:'3,2',bracoEsquerdo:3,tronco:21}},
    {data:'2026-02-21',peso:74,massaMagraSegmentarKg:{pernaEsquerda:6,bracoDireito:3.7,bracoEsquerdo:3,tronco:'<html>'}},
    {data:'2026-02-22',peso:76},
    {data:'2026-03-02',peso:77,massaMagraSegmentarKg:{pernaDireita:6}},
    {data:'2026-02-30',peso:1}
  ];
  const antes=structuredClone(origem),r=D.composicao(origem,dia);
  assert.equal(r.medidas.length,3);assert.equal(r.medidas.at(-1).peso,76);
  assert.equal(r.medidas[0].peso,75.1);assert.equal(r.medidas[0].musculo,30);
  assert.equal(r.mapa.data,'2026-02-21');assert.equal(r.mapa.valores.tronco[0],null);
  assert.equal(r.mapa.valores.pernas[0],null);assert.equal(r.mapa.valores.pernas[1],6);
  assert.equal(r.mapa.valores.bracos[0],3.7);
  assert.deepEqual(origem,antes);assert.equal(D.composicao([],dia).mapa,null);
});
test('atleta · dados do treino têm precedência sobre o cache no mesmo vínculo sem duplicar o histórico',()=>{
  const {run}=setup();
  const l=run("EsportesAtividades.juntar([{id:'x',data:'2026-02-28',stravaId:'42',modalidade:'musculacao',duracaoSeg:2400,metricasEditadas:['duracaoSeg']}],[{id:'42',tipo:'WeightTraining',inicioLocal:'2026-02-28T10:40:00',movingTime:2100}])");
  const semana=D.semanaAtual(l,dia);
  assert.equal(semana.ativos.length,1);assert.equal(semana.segundos,2400);
  assert.equal(semana.itens.length,1);
});

test('atleta · a malha 3D está versionada e representa os onze grupos selecionáveis',()=>{
  const caminho='assets/esportes/modelos/atleta-anatomico.glb';
  const arquivo=readFileSync(new URL('../publico/'+caminho,import.meta.url));
  const versao=createHash('sha256').update(arquivo).digest('hex').slice(0,12);
  assert.ok(fonte('saude-atleta-corpo.js').includes(caminho+'?v='+versao));
  assert.equal(arquivo.toString('ascii',0,4),'glTF');
  assert.equal(arquivo.readUInt32LE(8),arquivo.length);
  const fim=20+arquivo.readUInt32LE(12);
  const gltf=JSON.parse(arquivo.toString('utf8',20,fim));
  const {grupos}=gltf.nodes[0].extras;
  assert.equal(grupos[0],'neutro');
  assert.deepEqual(grupos.slice(1).sort(),Object.keys(D.grupos).sort());
  const {attributes}=gltf.meshes[0].primitives[0];
  const mapa=gltf.accessors[attributes._MAPA];
  assert.equal(mapa.count,gltf.accessors[attributes.POSITION].count);
  assert.equal(mapa.type,'VEC4');
  const view=gltf.bufferViews[mapa.bufferView];
  const inicio=fim+8+view.byteOffset;
  const xy=gltf.bufferViews[gltf.accessors[attributes.POSITION].bufferView];
  const lados=grupos.map(()=>new Set());
  const ativos=new Set();
  for(let i=0;i<mapa.count;i++){
    const pos=inicio+view.byteStride*i;
    const x=arquivo.readInt16LE(fim+8+xy.byteOffset+i*xy.byteStride);
    if(x)lados[arquivo[pos]].add(Math.sign(x));
    ativos.add(arquivo[pos]);
    assert.ok(arquivo[pos+2]<grupos.length);
  }
  assert.deepEqual(ativos,new Set(grupos.keys()));
  grupos.forEach((nome,i)=>assert.equal(lados[i].size,2,nome));
});

test('atleta · vistas 2D do mapa usam as projeções locais versionadas de frente e costas',()=>{
  const painel=fonte('saude-atleta.js');
  for(const lado of ['frente','costas']){
    const nome='atleta-'+lado+'.webp';
    const arquivo=readFileSync(new URL('../publico/assets/esportes/modelos/'+nome,import.meta.url));
    assert.equal(arquivo.toString('ascii',8,12),'WEBP');
    const versao=createHash('sha256').update(arquivo).digest('hex').slice(0,12);
    assert.ok(painel.includes(nome+'?v='+versao));
  }
  const desenho=painel.slice(painel.indexOf('function silhueta('),painel.indexOf('async function montarMapa('));
  const desenhar=runInNewContext('('+desenho+')',{grupos:D.grupos,corCorpo:()=>'#abcdef',semDados:'#cccccc'});
  const frente=desenhar(false),costas=desenhar(true);
  assert.match(frente,/atleta-frente[.]webp/);
  assert.match(costas,/atleta-costas[.]webp/);
  for(const k of Object.keys(D.grupos))assert.ok((frente+costas).includes('data-musculo="'+k+'"'),k);
});
