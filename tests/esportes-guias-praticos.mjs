import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function abrir(id,assunto) {
  const app = setup();
  const {document,run} = app;
  run('document.body.append(EsportesGuia.guia(' + JSON.stringify(id) + ',' + JSON.stringify(assunto) + '))');
  const painel = document.querySelector('.ec-guia .ec-materia');
  return {...app,painel};
}
function botao(el, nome) {
  const b = [...el.querySelectorAll('button')].find(x=>x.textContent === nome);
  assert.ok(b,nome); b.click();
}
function salvar(form) {
  form.onsubmit({preventDefault(){}});
}
test('minha bicicleta apresenta configuração de fábrica, seis verificações e fontes do modelo SL', () => {
  const {painel} = abrir('mtb','bicicleta');
  assert.match(painel.textContent,/Turbo Levo SL Comp Carbon/);
  assert.match(painel.textContent,/SL1-320 integrada, 320 Wh/);
  assert.match(painel.textContent,/FOX FLOAT 34 Rhythm/);
  const link = painel.querySelector('a[href*="175134"]');
  assert.equal(new URL(link.href).hostname,'www.specialized.com');
  assert.ok(painel.querySelector('a[href*="0000141761.pdf"]'));
  const checks = painel.querySelectorAll('input[type=checkbox]');
  assert.equal(checks.length,6);
  const status = painel.querySelector('.egp-checklist [role=status]');
  checks[0].checked=true; checks[0].onchange();
  assert.match(status.textContent,/1 de 6/);
  botao(painel,'Recomeçar conferência');
  assert.match(status.textContent,/0 de 6/);
});
test('editar apenas um componente conserva seu padrão, outras modalidades e edições em campos diferentes', () => {
  const {painel,document,run} = abrir('mtb','bicicleta');
  run('E.esportes={outraChave:"conservar",bicicleta:{pneus:"Pneus de teste"}};');
  botao(painel,'Editar componentes');
  let form = document.querySelector('.egp-form');
  assert.equal(form.querySelector('[name=pneus]').value,'Pneus de teste');
  form.querySelector('[name=garfo]').value='Garfo de teste';
  run('E.esportes.bicicleta.freios="Freios alterados em outro acesso"');
  salvar(form);
  assert.equal(document.querySelector('.egp-form'),null);
  assert.equal(run('E.esportes.bicicleta.garfo'),'Garfo de teste');
  assert.equal(run('E.esportes.bicicleta.freios'),'Freios alterados em outro acesso');
  assert.equal(run('E.esportes.outraChave'),'conservar');
  assert.match(painel.querySelector('.egp-especificacoes').textContent,/Garfo de testeOriginal de fábrica · FOX FLOAT 34 Rhythm/);
  botao(painel,'Editar componentes'); form=document.querySelector('.egp-form');
  form.querySelector('[name=garfo]').value=''; salvar(form);
  assert.equal(run('E.esportes.bicicleta.garfo'),undefined);
  assert.match(painel.querySelector('.egp-especificacoes').textContent,/FOX FLOAT 34 Rhythm/);
});
test('conflito na mesma peça e falha na persistência conservam a ficha editável', () => {
  const {painel,document,run} = abrir('mtb','bicicleta');
  botao(painel,'Editar componentes');
  const form=document.querySelector('.egp-form');
  form.querySelector('[name=pneus]').value='Alteração local';
  run('E.esportes.bicicleta={pneus:"Alteração concorrente"}');
  salvar(form);
  assert.match(form.querySelector('[role=alert]').textContent,/outro acesso/);
  assert.equal(run('E.esportes.bicicleta.pneus'),'Alteração concorrente');
  botao(form,'Cancelar'); botao(painel,'Editar componentes');
  const outra=document.querySelector('.egp-form');
  outra.querySelector('[name=pneus]').value='Tentativa de salvar';
  const marcaAnterior=run('E._mt');
  run('guardarEstadoLocal=()=>{throw Error("Espaço esgotado")}'); salvar(outra);
  assert.match(outra.querySelector('[role=alert]').textContent,/Espaço esgotado/);
  assert.equal(run('E.esportes.bicicleta.pneus'),'Alteração concorrente');
  assert.equal(run('E._mt'),marcaAnterior);
  assert.doesNotThrow(()=>run('EsportesGuiasPraticos.validarBicicleta(undefined)'));
  assert.throws(()=>run('EsportesGuiasPraticos.validarBicicleta({motor:123})'),/inválida/);
  assert.throws(()=>run('EsportesGuiasPraticos.validarBicicleta({desconhecido:"algo"})'),/inválida/);
});
test('o guia permite escolher um esforço independentemente do objetivo e explica as doze combinações', () => {
  const {painel} = abrir('musculacao','objetivos');
  const [objetivo,esforco] = painel.querySelectorAll('select');
  assert.equal(objetivo.options.length,4); assert.equal(esforco.options.length,3);
  for (const opcao of objetivo.options) {
    opcao.selected=true; objetivo.onchange();
    const secao=painel.querySelector('.egp-forca-exemplo');
    assert.equal(secao.querySelector('h4').textContent,opcao.textContent);
    const fixo = secao.textContent;
    for (const nivel of esforco.options) {
      nivel.selected=true; esforco.onchange();
      assert.equal(secao.textContent,fixo);
      assert.match(painel.querySelector('.egp-forca-esforco').textContent,new RegExp(nivel.textContent,'i'));
    }
  }
  assert.match(painel.textContent,/RIR 2/);
});
test('as vinte fichas de força têm grupos musculares, imagens locais e instruções, incluindo os sete exercícios com barra e máquinas', () => {
  const {run}=setup();
  const exercicios=run('EsportesExercicios.listar("musculacao")');
  assert.equal(exercicios.length,20);
  for (const ex of exercicios) {
    assert.ok(ex.musculos && ex.passos.length && ex.equipamento && ex.imagemAlt,ex.id);
    const img=readFileSync(new URL('../publico/' + ex.imagem,import.meta.url));
    assert.ok(img.length>500,ex.id);
    if (ex.imagem.endsWith('.jpg')) assert.equal(img.readUInt16BE(0),0xffd8);
  }
  assert.equal(exercicios.filter(ex=>ex.imagem.includes('forca-aparelhos')).length,7);
  const {painel} = abrir('musculacao','equipamentos');
  for (const termo of ['calçado para força','circuito','esteira','legging','meias']) assert.match(painel.textContent.toLowerCase(),new RegExp(termo));
});
