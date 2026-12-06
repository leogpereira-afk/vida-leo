import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function catalogo(tratamentos) {
  const a=setup();
  for (const nome of ['saude-modelo','saude-medicamentos','saude-painel']) {
    a.run(readFileSync(new URL('../publico/'+nome+'.js',import.meta.url),'utf8'));
  }
  a.run('E.tratamentos='+JSON.stringify(tratamentos)+';E.gastos=[]');
  const antes=a.run('JSON.stringify(E)');
  const sec=a.run('saudeMedicamentos()');
  return {a,antes,sec};
}

test('histórico preserva evolução, situações, compras, usos e cuidados registrados mesmo com dados antigos',()=>{
  const item={id:'ficha',oque:'Exemplo',tipo:'Medicamento',status:'Em andamento',unidade:'comprimidos',estoqueInicial:4,
    compras:[{data:'2020-01-01',local:'Loja A',valor:20}],
    usos:[{id:'u1',data:'2020-01-02',hora:'08:00',quantidade:1},{id:'u2',ocorrenciaId:'slot2',data:'2020-01-03',hora:'08:00',quantidade:1,desfeitoEm:'2020-01-03T13:00:00Z'}],
    ocorrencias:[
      {data:'2020-01-02',usoId:'u1',estado:'Registrado'},
      {data:'2020-01-03',ocorrenciaId:'slot2',estado:'Registrado'},
      {data:'2020-01-03',estado:'Adiado',adiadoPara:'10:00'},
      {data:'2020-01-04',estado:'Não utilizado'},
      {data:'2020-01-05',estado:'Registrado',usoId:'ausente',ocorrenciaId:'slot3'}
    ],
    evolucao:[{data:'2020-01-05',descricao:'Relato fictício',efeitos:'Sintoma informado',proximo:'Consulta combinada'}],
    historicoSituacao:[{em:'2020-01-01T16:00:00Z',de:'A confirmar',para:'Em andamento'}]};
  const {a,antes,sec}=catalogo([item]);
  sec.querySelector('[data-medicamento-id="ficha"]').click();
  const hist=sec.querySelector('.sui-meds-historico');
  assert.equal(hist.querySelectorAll('[data-movimento]').length,8);
  const evolucao=hist.querySelector('[data-movimento="Evolução"]');
  assert.match(evolucao.textContent,/05\/01\/2020/);
  for(const texto of ['Relato fictício','Sintoma informado','Consulta combinada'])assert.ok(evolucao.textContent.includes(texto));
  assert.equal(hist.querySelectorAll('[data-movimento="Uso"]').length,2);
  assert.match(hist.textContent,/Uso desfeito/);
  assert.equal(hist.querySelectorAll('[data-movimento="Cuidado"]').length,3);
  assert.match(hist.textContent,/Registrado/);
  assert.match(hist.textContent,/Em andamento/);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('um medicamento antigo usado como grupo continua com ficha e histórico próprios sem repetir os filhos',()=>{
  const {a,antes,sec}=catalogo([
    {id:'raiz',oque:'Exemplo A',tipo:'Medicamento',status:'Em andamento',evolucao:[{descricao:'Anotação da raiz',data:'2020-02-01'}]},
    {id:'filho',oque:'Exemplo B',tipo:'Suplemento',origemTratamentoId:'raiz',status:'Contínuo'},
    {id:'plano',oque:'Plano',tipo:'Plano de tratamento',status:'Em andamento'},
    {id:'outro',oque:'Exemplo C',tipo:'Procedimento',origemTratamentoId:'plano',status:'Em andamento'}
  ]);
  assert.deepEqual([...sec.querySelectorAll('button[data-medicamento-id]')].map(b=>b.dataset.medicamentoId).sort(),['filho','raiz']);
  sec.querySelector('[data-medicamento-id="raiz"]').click();
  assert.match(sec.textContent,/Anotação da raiz/);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});
