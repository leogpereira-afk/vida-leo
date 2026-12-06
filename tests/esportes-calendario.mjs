import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function abrir() {
  const app=setup();
  app.ctx.queueMicrotask=queueMicrotask;
  app.ctx.cancelAnimationFrame=clearTimeout;
  app.run('stravaCache={atividades:[],em:Date.now()}; irTela("esportes")');
  return app;
}

test('semana abre por padrão; mês e ano permitem abrir uma data e lançar com a data escolhida', () => {
  const {document,run}=abrir();
  const periodo = id => document.querySelector('.eativ-painel [data-unidade="'+id+'"]');
  assert.equal(periodo('semana').getAttribute('aria-pressed'),'true');
  assert.equal(document.querySelectorAll('.ecl-grade [data-data]').length,7);
  periodo('ano').click();
  assert.equal(document.querySelectorAll('.ecl-meses button').length,12);
  document.querySelector('.ecl-meses button').click();
  assert.equal(periodo('mes').getAttribute('aria-pressed'),'true');
  assert.equal(document.querySelectorAll('.ecl-grade [data-data]').length,31);
  const data=run('hoje().slice(0,4)')+'-01-01';
  document.querySelector('[data-data="'+data+'"]').click();
  assert.equal(periodo('dia').getAttribute('aria-pressed'),'true');
  document.querySelector('.eativ-painel .eativ-primario').click();
  assert.equal(document.querySelector('.eativ-form [name=data]').value,data);
});

test('agendamento avulso aparece no calendário e pode virar sessão realizada uma única vez', () => {
  const {document,run}=abrir();
  document.querySelector('.ecl-planejar').click();
  const form=document.querySelector('.ecl-form');
  form.querySelector('[name=nome]').value='Treino teste';
  form.querySelector('[name=local]').value='Pista de teste';
  form.querySelector('[name=modalidade] [value=corrida]').selected=true;
  const data=form.querySelector('[name=data]').value;
  form.onsubmit({preventDefault(){}});
  assert.equal(run('E.esportes.planejados.length'),1);
  assert.ok(document.querySelector('.ecl-ficha').textContent.includes('Pista de teste'));
  const planejado = run('E.esportes.planejados[0].id');
  const concluir=document.querySelector('.ecl-ficha button');
  assert.match(concluir.textContent,/Registrar como realizado/);
  concluir.click();
  const editor=document.querySelector('.eativ-form');
  assert.equal(editor.querySelector('[name=data]').value,data);
  assert.equal(editor.querySelector('[name=local]').value,'Pista de teste');
  editor.onsubmit({preventDefault(){}});
  assert.equal(run('E.esportes.atividadesManuais[0].planejadoId'),planejado);
  assert.equal(document.querySelector('.ecl-ficha'),null);
  assert.match(document.querySelector('.eativ-kpis').textContent,/1 treino/);
  assert.doesNotThrow(()=>run('validarBackup(structuredClone(E))'));
});

test('rotina atual exibe horários planejados, respeita modalidade e não fabrica histórico', () => {
  const {run}=abrir();
  run(`E.esportesLocais=[{id:'l',nome:'Pista de teste'}];
    E.esportesHorarios=[{id:'h',localId:'l',modalidade:'corrida',hora:'08:00',dia:new Date(hoje()+'T12:00:00').getDay()}];
    function calendarioDia(data,esporte) {return EsportesCalendario.render({dia:data,unidade:'dia',recorte:{inicio:data,fim:data},esporte,itens:[],selecionarDia(){},abrirRegistro(){}});}`);
  assert.match(run('calendarioDia(hoje(),"corrida").textContent'),/08:00.*Pista de teste/);
  assert.doesNotMatch(run('calendarioDia(hoje(),"mtb").textContent'),/Pista de teste/);
  assert.doesNotMatch(run('calendarioDia("2020-01-01","corrida").textContent'),/Pista de teste/);
});

test('semana e mês identificam os esportes realizados de cada dia e respeitam o filtro', () => {
  const {document,run,ctx}=abrir();
  const dia=run('hoje()');
  const botaoDia=data=>document.querySelector('.ecl-grade button[data-data="'+data+'"]');
  const outrosDias=[...document.querySelectorAll('.ecl-grade button[data-data]')]
    .map(b=>b.dataset.data).filter(data=>data!==dia);
  const [diaDuplo,diaPlanejado,diaVazio]=outrosDias;
  ctx.diasDosTreinos={dia,diaDuplo,diaPlanejado};
  run(`
    const {dia,diaDuplo,diaPlanejado}=diasDosTreinos;
    E.esportes={
      atividadesManuais:[
        {id:'corrida-a',data:dia,modalidade:'corrida',stravaId:'71'},
        {id:'corrida-b',data:dia,modalidade:'corrida'},
        {id:'forca',data:dia,modalidade:'musculacao'}
      ],
      planejados:[
        {id:'planejado-1',data:diaPlanejado,modalidade:'mtb',nome:'Pedal agendado',local:''},
        {id:'planejado-2',data:dia,modalidade:'hyrox',nome:'Sessão agendada',local:''}
      ]
    };
    stravaCache={atividades:[
      {id:'71',tipo:'Run',nome:'Corrida',inicioLocal:dia+'T07:00:00'},
      {id:'72',tipo:'Ride',nome:'Pedal',inicioLocal:diaDuplo+'T08:00:00'},
      {id:'73',tipo:'Workout',nome:'Treino HYROX',inicioLocal:diaDuplo+'T17:00:00'}
    ],em:Date.now()};
    irTela('esportes');
  `);
  const esportes=b=>[...b.closest('.ecl-celula').querySelectorAll('.ecl-esportes .ec-icone[data-modalidade]')]
    .map(icone=>{
      assert.ok(icone.querySelector('svg'), 'cada modalidade precisa de um pictograma visível');
      return icone.dataset.modalidade;
    }).sort();
  function checarDia() {
    const b=botaoDia(dia);
    assert.deepEqual(esportes(b),['corrida','musculacao']);
    assert.equal(b.querySelector('.ecl-real').textContent,'3');
    assert.equal(b.querySelector('.ecl-plano').textContent,'1');
    const rotulo=b.getAttribute('aria-label');
    assert.match(rotulo,/Corrida/i);
    assert.match(rotulo,/Musculação/i);
  }
  checarDia();
  assert.deepEqual(esportes(botaoDia(diaDuplo)),['hyrox','mtb']);
  assert.deepEqual(esportes(botaoDia(diaPlanejado)),[]);
  assert.equal(botaoDia(diaPlanejado).querySelector('.ecl-plano').textContent,'1');
  assert.deepEqual(esportes(botaoDia(diaVazio)),[]);
  document.querySelector('[data-unidade=mes]').click();
  checarDia();

  const filtro=document.querySelector('[aria-label="Filtrar modalidade"]');
  filtro.querySelector('[value=corrida]').selected=true;
  filtro.onchange();
  assert.deepEqual(esportes(botaoDia(dia)),['corrida']);
  assert.equal(botaoDia(dia).querySelector('.ecl-real').textContent,'2');
  assert.doesNotMatch(botaoDia(dia).getAttribute('aria-label'),/Musculação/i);

  botaoDia(dia).click();
  const modalidadesDoDia=document.querySelector('.ecl-cal [aria-label="Modalidades realizadas"]');
  assert.equal(modalidadesDoDia.querySelectorAll('[data-modalidade]').length,1);
  assert.ok(modalidadesDoDia.querySelector('[data-modalidade="corrida"] svg'));
  assert.match(modalidadesDoDia.textContent,/Corrida/);
});

test('o ícone abre os dados do próprio treino e mantém o mês e o filtro ao fechar a ficha', () => {
  const {document,run,ctx}=abrir();
  const abasAbertas=[];
  ctx.window.open=(...args)=>abasAbertas.push(args);
  const dia=run(`
    const ref=new Date();
    const diaFicha=dataLocal(new Date(ref.getFullYear(),ref.getMonth()-1,12));
    E.esportes={atividadesManuais:[
      {id:'vinculada',stravaId:'200',data:diaFicha,modalidade:'corrida',nome:'Corrida leve'},
      {id:'tiros',data:diaFicha,modalidade:'corrida',nome:'Tiros na pista',duracaoSeg:1800,calorias:0}
    ]};
    stravaCache={atividades:[
      {id:'200',tipo:'Run',nome:'Corrida importada',inicioLocal:diaFicha+'T06:00:00',
        movingTime:2700,distanciaM:7250,calorias:380},
      {id:'201',tipo:'Ride',nome:'Pedal da tarde',inicioLocal:diaFicha+'T16:15:00',
        movingTime:3600,distanciaM:21750,calorias:510}
    ],em:Date.now()};
    irTela('esportes');diaFicha;`);
  const mes=document.querySelector('[data-unidade=mes]');
  mes.click();
  document.querySelector('[aria-label="Período anterior"]').click();
  const periodo=document.querySelector('.eativ-range').textContent;
  const data=()=>document.querySelector('.ecl-grade button[data-data="'+dia+'"]');
  const icone=modalidade=>data().closest('.ecl-celula').querySelector('.ecl-esportes [data-modalidade="'+modalidade+'"] svg');
  const janela=()=>document.querySelector('#modais [role=dialog]');
  const botaoStrava=()=>[...janela().querySelectorAll('button')].find(b=>b.textContent.includes('Abrir no Strava'));
  const metricas=()=>Object.fromEntries([...janela().querySelectorAll('.ecl-detalhes-metricas dt')]
    .map(dt=>[dt.textContent,dt.nextElementSibling.textContent]));
  function conferirMes() {
    assert.equal(mes.getAttribute('aria-pressed'),'true');
    assert.equal(document.querySelector('.eativ-range').textContent,periodo);
    assert.ok(data());
  }
  function conferirAberturaNoStrava(id) {
    const ficha=janela(), botao=botaoStrava();
    assert.ok(botao,'a ficha vinculada oferece Abrir no Strava');
    botao.click();
    assert.deepEqual(abasAbertas.splice(0),[['https://www.strava.com/activities/'+id,'_blank','noopener']]);
    assert.equal(janela(),ficha);
    conferirMes();
  }
  const pedal=icone('mtb').closest('button');
  assert.ok(pedal && !data().contains(pedal),'o ícone tem um botão independente do botão do dia');
  icone('mtb').dispatchEvent(new document.defaultView.Event('click',{bubbles:true}));
  assert.ok(janela());
  assert.match(janela().textContent,/Pedal da tarde/);
  assert.doesNotMatch(janela().textContent,/Tiros na pista|Corrida leve/);
  assert.equal(janela().querySelector('.ecl-escolha-treinos'),null);
  assert.match(metricas()['Duração'],/1 h/);
  assert.equal(metricas().Calorias,'510 kcal');
  assert.equal(metricas()['Distância'],'21,75 km');
  conferirAberturaNoStrava('201');
  janela().querySelector('.fechar').click();
  assert.equal(janela(),null);

  const filtro=document.querySelector('[aria-label="Filtrar modalidade"]');
  filtro.querySelector('[value=corrida]').selected=true;
  filtro.onchange();
  const corrida=icone('corrida').closest('button');
  corrida.click();
  assert.equal(botaoStrava(),undefined);
  const escolhas=[...janela().querySelectorAll('.ecl-escolha-treinos button')];
  assert.equal(escolhas.length,2,'a corrida vinculada ao Strava conta uma vez');
  assert.ok(escolhas.some(b=>b.textContent.includes('Corrida leve')));
  escolhas.find(b=>b.textContent.includes('Tiros na pista')).click();
  assert.match(janela().textContent,/Tiros na pista/);
  assert.match(metricas()['Duração'],/30 min/);
  assert.equal(metricas().Calorias,'0 kcal');
  assert.equal(metricas()['Distância'],undefined);
  assert.equal(botaoStrava(),undefined);
  [...janela().querySelectorAll('button')].find(b=>b.textContent==='Voltar aos treinos').click();
  const vinculada=[...janela().querySelectorAll('.ecl-escolha-treinos button')].find(b=>b.textContent.includes('Corrida leve'));
  assert.match(vinculada.textContent,/06:00/);
  vinculada.click();
  assert.match(janela().textContent,/Corrida leve/);
  assert.equal(metricas()['Distância'],'7,25 km');
  assert.equal(metricas().Calorias,'380 kcal');
  conferirAberturaNoStrava('200');
  janela().querySelector('.fechar').click();
  assert.equal(janela(),null);
  conferirMes();
  assert.equal(filtro.value,'corrida');
  assert.equal(icone('mtb'),null);
  assert.equal(data().querySelector('.ecl-real').textContent,'2');
});

const trajetoFicticio='_ibE_ibEgEoKgE?';
const aguardarFicha=()=>new Promise(resolve=>setImmediate(resolve));

async function abrirMesComPercursos(hostname='central-teste.github.io') {
  const {document,run,ctx}=setup({hostname});
  ctx.sessionStorage.getItem=chave=>chave==='cl_token' ? 'sessao-de-teste' : null;
  const pedidos=[];
  ctx.googleFetch=async()=>({json:async()=>({files:[]})});
  ctx.apiSync=(metodo,corpo)=>new Promise(resolve=>{
    if(corpo.contexto){assert.equal(corpo.id,'304');resolve({coordenadas:[1,2],foto:null});return;}
    pedidos.push({metodo,acao:corpo.acao,id:corpo.id,responder:polyline=>resolve({polyline})});
  });
  run(`
    const diaPercursos=hoje().slice(0,8)+'01';
    E.esportes={atividadesManuais:[{id:'sem-vinculo',data:diaPercursos,modalidade:'corrida',nome:'Corrida manual'}]};
    stravaCache={em:Date.now(),atividades:[
      {id:'301',tipo:'Run',nome:'Corrida importada',inicioLocal:diaPercursos+'T07:00:00'},
      {id:'302',tipo:'EBikeRide',nome:'Pedal importado',inicioLocal:diaPercursos+'T09:00:00'},
      {id:'303',tipo:'WeightTraining',nome:'Treino de força',inicioLocal:diaPercursos+'T17:00:00'},
      {id:'304',tipo:'Workout',nome:'Sessão HYROX',inicioLocal:diaPercursos+'T19:00:00'}
    ]};
    document.body.append(EsportesAtividades.painel({somenteCache:true,
      calendario:EsportesCalendario.render,preferenciaPeriodo:{unidade:'mes'}}));`);
  await aguardarFicha();
  const janela=()=>document.querySelector('#modais [role=dialog]');
  const figura=()=>janela().querySelector('.ecl-treinos-modal figure');
  const abrirEsporte=id=>document.querySelector('.ecl-esportes [data-modalidade="'+id+'"]').closest('button').click();
  const botaoFicha=nome=>[...janela().querySelectorAll('button')].find(b=>b.textContent.includes(nome));
  const fechar=()=>janela().querySelector('.fechar').click();
  const periodo=document.querySelector('.eativ-range').textContent;
  function conferirMes() {
    assert.equal(document.querySelector('[data-unidade=mes]').getAttribute('aria-pressed'),'true');
    assert.equal(document.querySelector('.eativ-range').textContent,periodo);
  }
  return {pedidos,abrirEsporte,botaoFicha,janela,figura,fechar,conferirMes};
}

test('a ficha consulta o percurso apenas de corrida ou pedal vinculados e só desenha o GPS disponível', async()=>{
  const {pedidos,abrirEsporte,botaoFicha,figura,fechar,conferirMes,janela}=await abrirMesComPercursos();
  for(const esporte of ['musculacao','hyrox']) {
    abrirEsporte(esporte);
    await aguardarFicha();
    if(esporte==='hyrox')assert.match(janela().textContent,/local registrado pelo Strava/);
    assert.equal(figura(),null);
    fechar();
  }
  abrirEsporte('corrida');
  botaoFicha('Corrida manual').click();
  await aguardarFicha();
  assert.equal(figura(),null);
  assert.equal(pedidos.length,0,'abrir o mês, o seletor ou um treino inelegível não consulta GPS');

  botaoFicha('Voltar aos treinos').click();
  botaoFicha('Corrida importada').click();
  await aguardarFicha();
  assert.deepEqual(pedidos.map(p=>[p.metodo,p.acao,p.id]),[['POST','stravaPercurso','301']]);
  pedidos[0].responder(trajetoFicticio);
  await aguardarFicha();
  assert.ok(figura(),'o mapa aparece na ficha da corrida');
  fechar();
  abrirEsporte('mtb');
  await aguardarFicha();
  assert.deepEqual(pedidos.map(p=>p.id),['301','302']);
  pedidos[1].responder(null);
  await aguardarFicha();
  assert.equal(figura(),null,'um pedal sem GPS mantém a ficha sem mapa');
  fechar();
  conferirMes();
});

test('um percurso recebido após trocar o treino ou fechar a janela não aparece na ficha seguinte', async()=>{
  const {pedidos,abrirEsporte,botaoFicha,janela,figura,fechar,conferirMes}=await abrirMesComPercursos();
  abrirEsporte('corrida');
  botaoFicha('Corrida importada').click();
  await aguardarFicha();
  assert.equal(pedidos[0]?.id,'301');
  botaoFicha('Voltar aos treinos').click();
  botaoFicha('Corrida manual').click();
  pedidos[0].responder(trajetoFicticio);
  await aguardarFicha();
  assert.match(janela().textContent,/Corrida manual/);
  assert.equal(figura(),null);
  fechar();

  abrirEsporte('mtb');
  await aguardarFicha();
  assert.equal(pedidos[1]?.id,'302');
  fechar();
  abrirEsporte('musculacao');
  pedidos[1].responder(trajetoFicticio);
  await aguardarFicha();
  assert.match(janela().textContent,/Treino de força/);
  assert.equal(figura(),null);
  fechar();
  conferirMes();
});


test('a prévia local mantém a ficha sem consultar o GPS do Strava',async()=>{
  const {abrirEsporte,pedidos,figura,fechar,conferirMes}=await abrirMesComPercursos('localhost');
  abrirEsporte('mtb');
  await aguardarFicha();
  assert.equal(pedidos.length,0);
  assert.equal(figura(),null);
  fechar();
  conferirMes();
});
