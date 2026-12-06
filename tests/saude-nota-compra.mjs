import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as proximoCiclo} from 'node:timers/promises';
import {setup} from './helpers/dom.mjs';

const refAlvo = 'saude:compra:compra-a';
const dataAlvo = '17/10/2020';
const dataOutra = '18/10/2020';

function preparar() {
  const app = setup();
  for (const nome of ['saude-modelo','saude-medicamentos','saude-painel']) {
    app.run(readFileSync(new URL('../publico/'+nome+'.js',import.meta.url),'utf8'));
  }
  app.run(`
    atual='saude';
    E.gastos=[]; E.consultas=[]; E.peso=[];
    E.tratamentos=[{id:'ficha',tipo:'Medicamento',oque:'Medicamento fictício',status:'Em andamento',
      unidade:'ampola',compras:[
        {id:'compra-a',data:'2020-10-17',marca:'Laboratório de teste',quantidade:null},
        {id:'compra-b',data:'2020-10-18',marca:'Laboratório de teste',quantidade:3,local:'Farmácia anterior',valor:90}
      ]}];
    const notasDeTeste=new Map();
    arqIndice=async()=>notasDeTeste;
    arqPor=async ref=>notasDeTeste.get(ref)||[];
    arqAdd=async(ref,f)=>{
      notasDeTeste.set(ref,[...(notasDeTeste.get(ref)||[]),
        {id:'anexo-'+ref,nome:f.name,tipo:f.type,tam:f.size,nuvem:true,ref}]);
    };
    const mainTeste=document.getElementById('main');
    tela=()=>saudePainel(mainTeste);
    SaudeUI.area='medicamentos';tela();
  `);
  app.document.querySelector('button[data-medicamento-id="ficha"]').click();
  return app;
}

function botao(raiz, texto) {
  const encontrado=[...raiz.querySelectorAll('button')].find(b=>b.textContent.includes(texto));
  assert.ok(encontrado,'Botão esperado: '+texto);
  return encontrado;
}

function linha(document, data) {
  const candidatas=document.querySelectorAll('[data-movimento="Compra"], .trat-historico');
  const encontrada=[...candidatas].find(n=>n.textContent.includes(data));
  assert.ok(encontrada,'Compra de '+data);
  return encontrada;
}

test('anexar nota e completar a compra atualiza o mesmo registro nos dois históricos',async()=>{
  const {document,run}=preparar();
  const outraAntes=run('JSON.stringify(E.tratamentos[0].compras[1])');
  await proximoCiclo();
  assert.match(linha(document,dataAlvo).textContent,/Sem comprovante/);
  botao(linha(document,dataAlvo),'Anexar nota').click();
  const form=document.querySelector('.modal .trat-form');
  assert.ok(form);
  assert.equal(form.querySelector('[name=data]').value,'2020-10-17');

  const anexo=form.querySelector('[data-comprovante-ref="'+refAlvo+'"] input[type=file]');
  assert.ok(anexo,'Anexar no ID da compra em edição');
  Object.defineProperty(anexo,'files',{value:[{name:'nota-ficticia.pdf',type:'application/pdf',size:30}]});
  anexo.onchange();
  await proximoCiclo();
  assert.equal(run('notasDeTeste.size'),1);
  assert.equal(run('notasDeTeste.get("'+refAlvo+'").length'),1);
  assert.match(form.textContent,/nota-ficticia\.pdf/);

  for(const [nome,valor] of Object.entries({local:'Farmácia do teste',valor:'64,80',quantidade:'2'})) {
    form.querySelector('[name='+nome+']').value=valor;
  }
  await form.onsubmit({preventDefault(){}});
  assert.equal(form.querySelector('[role=alert]').textContent,'');
  assert.equal(run('E.tratamentos[0].compras.length'),2);
  assert.equal(run('JSON.stringify(E.tratamentos[0].compras[1])'),outraAntes);
  const [compra]=JSON.parse(run('JSON.stringify(E.tratamentos[0].compras)'));
  assert.equal(compra.id,'compra-a');
  assert.equal(compra.local,'Farmácia do teste');
  assert.equal(compra.valor,64.8);
  assert.equal(compra.quantidade,2);
  assert.equal(run('E.gastos.length'),0);

  botao(document.querySelector('.sui-meds-detalhe'),'Abrir em Tratamentos').click();
  await proximoCiclo();
  assert.match(linha(document,dataAlvo).textContent,/Farmácia do teste/);
  assert.equal(linha(document,dataAlvo).querySelector('[data-estado-comprovante]')?.dataset.estadoComprovante,'anexado');
  assert.match(linha(document,dataOutra).textContent,/Sem comprovante/);
  const verNota=linha(document,dataAlvo).querySelector('[data-estado-comprovante] button');
  verNota.click();
  await proximoCiclo();
  const reaberto=document.querySelector('.modal .trat-form');
  assert.equal(reaberto.querySelector('[name=local]').value,'Farmácia do teste');
  assert.equal(reaberto.querySelector('[name=quantidade]').value,'2');
  assert.match(reaberto.textContent,/nota-ficticia\.pdf/);
  assert.equal(run('notasDeTeste.get("'+refAlvo+'").length'),1);
});

test('falha na consulta de arquivos fica distinguível da ausência de nota e permite nova conferência',async()=>{
  const {document,run}=preparar();
  await proximoCiclo();
  const indicador=linha(document,dataAlvo).querySelector('[data-estado-comprovante]');
  assert.ok(indicador);
  run("arqPor=async()=>{throw Error('Indisponível no teste')}");
  await indicador.atualizarComprovante();
  assert.equal(indicador.dataset.estadoComprovante,'indisponivel');
  assert.doesNotMatch(indicador.textContent,/Sem comprovante/);
  run('arqPor=async ref=>notasDeTeste.get(ref)||[]');
  await indicador.atualizarComprovante();
  assert.match(indicador.textContent,/Sem comprovante/);
  assert.equal(run('E.tratamentos[0].compras.length'),2);
  assert.equal(run('E.gastos.length'),0);
});

test('um envio em andamento conserva o formulário e os dados até o usuário poder salvar',async()=>{
  const {document,run}=preparar();
  await proximoCiclo();
  botao(linha(document,dataAlvo),'Anexar nota').click();
  const form=document.querySelector('.modal .trat-form');
  const input=form.querySelector('input[type=file]');
  Object.defineProperty(input,'files',{value:[{name:'nota-ficticia.pdf',type:'application/pdf',size:30}]});
  run('let terminarEnvio;const anexarTeste=arqAdd;arqAdd=async(ref,f)=>{await new Promise(ok=>{terminarEnvio=ok});return anexarTeste(ref,f)}');
  input.onchange();
  form.querySelector('[name=local]').value='Farmácia do teste';
  form.onsubmit({preventDefault(){}});
  assert.match(form.querySelector('[role=alert]').textContent,/aguarde|envi/i);
  assert.ok(form.isConnected);
  assert.equal(run('E.tratamentos[0].compras[0].local'),undefined);
  assert.equal(run('E.tratamentos[0].compras.length'),2);
  run('terminarEnvio()');
  await proximoCiclo();
  form.onsubmit({preventDefault(){}});
  assert.equal(form.isConnected,false);
  assert.equal(run('E.tratamentos[0].compras[0].local'),'Farmácia do teste');
  assert.equal(run('notasDeTeste.get("'+refAlvo+'").length'),1);
});

test('compra legada sem identificador ganha um único ID ao usar o botão, preservando a outra compra',async()=>{
  const {document,run}=preparar();
  run('delete E.tratamentos[0].compras[0].id;tela()');
  await proximoCiclo();
  assert.equal(run('E.tratamentos[0].compras[0].id'),undefined);
  botao(linha(document,dataAlvo),'Anexar nota').click();
  const id=run('E.tratamentos[0].compras[0].id');
  assert.ok(id);
  const form=document.querySelector('.modal .trat-form');
  assert.equal(form.querySelector('[data-comprovante-ref]').dataset.comprovanteRef,'saude:compra:'+id);
  form.querySelector('[name=local]').value='Farmácia do teste';
  form.onsubmit({preventDefault(){}});
  assert.ok(!form.isConnected);
  assert.deepEqual(JSON.parse(run('JSON.stringify(E.tratamentos[0].compras.map(c=>c.id))')),[id,'compra-b']);
  assert.equal(run('E.gastos.length'),0);
});
