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
  const esportes=b=>[...b.querySelectorAll('.ecl-esportes .ec-icone[data-modalidade]')]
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
