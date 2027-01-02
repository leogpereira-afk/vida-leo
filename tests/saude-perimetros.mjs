import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

const medidas={peitoral:102.5,quadril:101,bracoDireito:32.7,bracoEsquerdo:32,coxaDireita:55.1,coxaEsquerda:55,panturrilhaDireita:39,panturrilhaEsquerda:38.6};
function app(){
  const a=setup();
  for(const f of ['saude-modelo','saude-evolucao','saude-painel'])a.run(readFileSync(new URL('../publico/'+f+'.js',import.meta.url),'utf8'));
  a.run("atual='saude';tela=()=>{};E.peso=[];E.tratamentos=[];E.queixas=[];var fechou=0");
  return a;
}
function abrir(a,registro='null'){
  a.run("saudeEditarRegistro('peso',"+registro+",()=>fechou++,{abrirMedidas:true})");
  const form=a.document.querySelector('[data-saude-form]');
  return {form,campo:k=>form.querySelector('[name='+k+']'),salvar:()=>form.onsubmit({preventDefault(){}})};
}

test('atalho de medidas abre os campos e permite registrar apenas circunferências sem criar um peso',()=>{
  const a=app();
  a.run("E.peso=[{id:'p',peso:73,data:'2020-01-01'}]");
  const {form,campo,salvar}=abrir(a);
  assert.ok(form.querySelector('[data-saude-medidas][open]'));
  campo('data').value='2020-01-02';
  for(const [k,v] of Object.entries(medidas)){
    assert.match(campo(k).closest('label').textContent,/\(cm\)/);
    assert.equal(campo(k).required,false);
    campo(k).value=String(v);
  }
  salvar();
  assert.equal(a.run('fechou'),1);
  assert.equal(a.run('E.peso.length'),2);
  const r=a.run('E.peso[1]');
  for(const [k,v] of Object.entries(medidas))assert.equal(r[k],v);
  assert.ok(r.peso==null||r.peso==='');
  assert.equal(a.run('SaudePainelModelo.indicadores(E).peso.valor'),73);
  assert.equal(a.run("SaudePainelModelo.qualidade(E).some(x=>x.registroId===E.peso[1].id&&x.motivo==='Peso a confirmar')"),false);
});
test('medida vazia, nula ou negativa não grava e mantém o formulário disponível para corrigir',()=>{
  const a=app(),{form,campo,salvar}=abrir(a);
  for(const v of ['','0','-3']){
    campo('coxaDireita').value=v;
    salvar();
    assert.equal(a.run('E.peso.length'),0);
    assert.match(form.querySelector('[role=alert]').textContent,/medida|coxa/i);
  }
  campo('coxaDireita').value='52.5';
  salvar();
  assert.equal(a.run('E.peso[0].coxaDireita'),52.5);
  assert.ok(a.run("E.peso[0].coxaEsquerda==null||E.peso[0].coxaEsquerda===''"));
});
test('editar mantém laudo, valores segmentares, vínculo e revisões sem duplicar o registro',()=>{
  const a=app();
  a.run("E.peso=[{id:'p',data:'2020-02-02',peso:88,altura:1.78,fonte:'Laudo fictício',tratamentoId:'importado',massaMagraSegmentarKg:{bracoDireito:4.1},quadril:98.3,bracoEsquerdo:34,revisoes:[{em:'anterior'}]}]");
  const {campo,salvar}=abrir(a,'E.peso[0]');
  assert.equal(campo('quadril').value,'98.3');
  assert.equal(campo('bracoDireito').value,'');
  campo('bracoDireito').value='35.4';
  campo('bracoEsquerdo').value='';
  salvar();
  assert.equal(a.run('E.peso.length'),1);
  const r=a.run('E.peso[0]');
  assert.equal(r.id,'p');
  assert.equal(r.peso,88);
  assert.equal(r.altura,1.78);
  assert.equal(r.fonte,'Laudo fictício');
  assert.equal(r.tratamentoId,'importado');
  assert.equal(r.massaMagraSegmentarKg.bracoDireito,4.1);
  assert.equal(r.bracoDireito,35.4);
  assert.equal(r.bracoEsquerdo,'');
  assert.equal(r.revisoes[0].em,'anterior');
  assert.equal(r.revisoes[1].campos.bracoEsquerdo,34);
});
test('histórico, gráfico e resumo médico separam campos e unidades sem projetar massa em centímetros',()=>{
  const a=app();
  a.run("E.peso=[{id:'a',data:'2020-03-01',fonte:'Fictícia',metodo:'Fita',bracoDireito:34.8,massaMagraSegmentarKg:{bracoEsquerdo:4}},{id:'b',data:'2020-05-01',fonte:'Fictícia',metodo:'Fita',bracoDireito:35.3}]");
  const d=a.run("SaudeEvolucaoModelo.preparar('peso',E.peso,{metrica:'bracoDireito'})");
  assert.equal(d.metricas.length,1);
  assert.equal(d.metrica.rotulo,'Braço direito');
  assert.equal(d.grupo.unidade,'cm');
  assert.deepEqual(Array.from(d.pontos,p=>p.valor),[34.8,35.3]);
  const tabela=a.run("saudeTabela('peso',E.peso,'Medidas')");
  assert.match(tabela.textContent,/Braço direito34,8 cm/);
  const html=a.run("saudeRelatorioHTML(SaudePainelModelo.resumoConsulta(E,{tipos:['peso']}))");
  assert.match(html,/Braço direito \(cm\)/);
  assert.doesNotMatch(html,/Braço esquerdo|massaMagraSegmentarKg/);
});
test('atalho devolve o registro salvo, inclusive retroativo, sem perder o painel e distingue cancelamento',()=>{
  const a=app();
  a.run("var recebido='aguardando',recargas=0;tela=()=>{recargas++};E.peso=[{id:'mais-recente',data:'2020-01-02',peso:70}];saudeEditarRegistro('peso',null,r=>recebido=r,{abrirMedidas:true})");
  const form=a.document.querySelector('[data-saude-form]');
  form.querySelector('[name=data]').value='2020-01-01';
  form.querySelector('[name=cintura]').value='81';
  form.onsubmit({preventDefault(){}});
  assert.equal(a.run('recebido===E.peso[1]'),true);
  assert.equal(a.run('recargas'),0);
  a.run("saudeEditarRegistro('peso',E.peso[0],r=>recebido=r,{abrirMedidas:true})");
  a.document.querySelector('[data-cancelar]').onclick();
  assert.equal(a.run('recebido'),undefined);
  assert.equal(a.run('recargas'),0);
  assert.equal(a.run('E.peso.length'),2);
});

test('duas coletas sem ID na mesma data preservam a coleta certa, mesmo ao tentar novamente após falha',()=>{
  const a=app();
  a.run("E.peso=[{data:'2020-02-03',hora:'08:00',peso:81},{data:'2020-02-03',hora:'17:00',peso:80,obs:'Importada',massaMagraSegmentarKg:{pernaDireita:10}}]");
  const {campo,salvar}=abrir(a,'E.peso[1]');
  assert.ok(!campo('hora').closest('details'));
  campo('hora').value='17:15';
  campo('panturrilhaDireita').value='39.6';
  const gravar=a.ctx.localStorage.setItem;
  a.ctx.localStorage.setItem=()=>{throw Error('Falha fictícia')};
  salvar();
  assert.equal(a.run('fechou'),0);
  assert.equal(a.run('E.peso[1].hora'),'17:00');
  a.ctx.localStorage.setItem=gravar;
  salvar();
  const rs=a.run('E.peso');
  assert.equal(a.run('fechou'),1);
  assert.equal(rs.length,2);
  assert.equal(rs[0].id,undefined);
  assert.equal(rs[0].hora,'08:00');
  assert.ok(rs[1].id);
  assert.equal(rs[1].hora,'17:15');
  assert.equal(rs[1].panturrilhaDireita,39.6);
  assert.equal(rs[1].obs,'Importada');
  assert.equal(rs[1].massaMagraSegmentarKg.pernaDireita,10);
});
test('alterar a unidade da altura preserva as outras unidades, os aliases e a versão anterior',()=>{
  const a=app();
  a.run("E.peso=[{id:'a',data:'2020-01-05',altura:1.8,unidades:{altura:'m',peso:'kg'},alturaUnidade:'m',unidadeAltura:'m'}]");
  let f=abrir(a,'E.peso[0]');
  f.campo('altura').value='180';
  f.salvar();
  const r=a.run('E.peso[0]');
  assert.equal(r.altura,180);
  assert.equal(r.unidades.altura,'cm');
  assert.equal(r.unidades.peso,'kg');
  assert.equal(r.alturaUnidade,'cm');
  assert.equal(r.unidadeAltura,'cm');
  assert.equal(r.revisoes[0].campos.unidades.altura,'m');
  f=abrir(a,'E.peso[0]');
  f.campo('altura').value='1.8';
  f.salvar();
  assert.equal(a.run('E.peso[0].unidades.altura'),'m');
});

test('evolução clínica continua exibindo a data e o registro do peso quando a coleta seguinte é só de cintura',()=>{
  const a=app();
  a.run(readFileSync(new URL('../publico/saude-clinica.js',import.meta.url),'utf8'));
  a.run(`E.peso=[{id:'p1',peso:81,data:'2020-01-02',fonte:'Registro manual'},
    {id:'p2',peso:'',cintura:91,data:'2020-02-02',fonte:'Registro manual'}];
    saudeEditarRegistro=(tipo,r)=>window.aberto=r.id`);
  const painel=a.run("saudeDashboardEvolucao('peso',E.peso,{})");
  assert.match(painel.querySelector('.sc-valor').textContent,/81 kg\s*02\/01\/2020/);
  painel.querySelector('.sc-valor .sc-link').onclick();
  assert.equal(a.run('window.aberto'),'p1');
  painel.querySelectorAll('.sc-chip')[1].onclick();
  assert.match(painel.querySelector('.sc-valor').textContent,/91 cm\s*02\/02\/2020/);
});
test('cartões do tratamento mostram a última data de cada medida, sem misturar planos ou apagar o peso',()=>{
  const a=app();
  a.run(`E.consultas=[];E.gastos=[];
    E.tratamentos=[{id:'emag',oque:'Emagrecimento de exemplo',tipo:'Plano de tratamento',status:'Em andamento'}];
    E.peso=[{id:'p1',peso:81,data:'2020-01-02',tratamentoId:'emag'},
      {id:'p2',peso:'',gordura:22,data:'2020-01-12',tratamentoId:'emag'},
      {id:'p3',peso:'',cintura:91,data:'2020-02-02',tratamentoId:'emag'},
      {id:'p4',peso:73,data:'2020-02-05',tratamentoId:'outro'}];
    tratamentoSelecionado='';tratamentoGrupoSelecionado='';tratamentoVisao='resumo';tratamentoFiltro='ativos'`);
  const cards=a.run('quadroTratamentos()').querySelectorAll('.trat-kpi');
  assert.equal(cards[0].querySelector('b').textContent,'81 kg');
  assert.equal(cards[0].querySelector('span').textContent,'02/01/2020');
  assert.equal(cards[1].querySelector('b').textContent,'22 %');
  assert.equal(cards[1].querySelector('span').textContent,'12/01/2020');
  assert.equal(cards[2].querySelector('b').textContent,'—');
});
