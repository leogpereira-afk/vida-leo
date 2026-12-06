import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

function abrir() {
  const {document, ctx, run} = setup();
  const dados = new Map();
  ctx.localStorage.setItem = (k,v) => dados.set(k,v);
  ctx.localStorage.getItem = k => dados.get(k) ?? null;
  ctx.EsportesExercicios = {todos: modalidade => [{
    id: 'mov-' + modalidade, nome: 'Movimento de ' + modalidade, objetivo: 'Praticar o movimento.',
    passos: ['Preparar o equipamento.', 'Executar com controle.'], dica: 'Verificar a posição.',
    imagem: 'assets/esportes/corrida.webp'
  }]};
  const arquivos = [];
  ctx.EsportesExportar = {
    pdf(dados) { arquivos.push(dados); },
    planilha(dados) { arquivos.push(dados); }
  };
  run(readFileSync(new URL('../publico/esportes-planilha.js', import.meta.url), 'utf8'));
  // LinkeDOM expõe as opções mas não implementa o setter de HTMLSelectElement.
  Object.defineProperty(Object.getPrototypeOf(document.createElement('select')), 'value', {
    configurable:true,
    get() {return [...this.options].find(o => o.hasAttribute('selected'))?.value ?? this.options[0]?.value ?? '';},
    set(valor) {for (const o of this.options) o.toggleAttribute('selected',o.value === valor);}
  });
  const painel = modalidade => {
    ctx.modalidadeDoTeste = modalidade;
    const host = document.getElementById('main');
    host.replaceChildren(run('EsportesPlanilha.render(modalidadeDoTeste)'));
    return host.firstElementChild;
  };
  const salvar = () => {
    const form = document.querySelector('.eplan-form');
    form.reportValidity = () => true;
    form.onsubmit({preventDefault(){}});
  };
  const botao = (host,nome) => [...host.querySelectorAll('button')].find(b => b.textContent === nome);
  return {run,ctx,document,arquivos,painel,salvar,botao};
}

test('atalho do catálogo reutiliza a linha ainda vazia, salva por modalidade e recarrega o treino planejado sem marcar realizado', () => {
  const {run,painel} = abrir();
  run('E.esportes = {atividadesManuais:[{id:"realizado"}], origem:"preservada"}');
  for (const modalidade of ['corrida','mtb','hyrox','musculacao']) {
    const novo = run('EsportesPlanilha.adicionar("' + modalidade + '","mov-' + modalidade + '")');
    const repetido = run('EsportesPlanilha.adicionar("' + modalidade + '","mov-' + modalidade + '")');
    assert.equal(novo.adicionado,true);
    assert.equal(repetido.adicionado,false);
    assert.equal(novo.id,repetido.id);
    assert.equal(painel(modalidade).querySelectorAll('tbody tr').length,1);
  }
  run('E=carregar()');
  assert.equal(run('Object.values(E.esportes.planilhas).flat().length'),4);
  assert.equal(run('E.esportes.atividadesManuais.length'),1);
  assert.equal(run('E.esportes.origem'),'preservada');
  assert.equal(run('E.esportes.planilhas.hyrox[0].passos.length'),2);
});

test('editor aceita repetições em sessões distintas e exporta as linhas com a explicação correspondente', async () => {
  const {document,run,painel,botao,salvar,arquivos} = abrir();
  const secao = painel('mtb');
  assert.equal(botao(secao,'Baixar planilha').disabled,true);
  for (const dia of ['terça-feira','sábado']) {
    botao(secao,'Adicionar exercício').click();
    const form = document.querySelector('.eplan-form');
    form.querySelector('[name=exercicioId]').value='mov-mtb';
    for (const [k,v] of Object.entries({dia, volume:'10 min', intensidade:'Moderada', pausa:'2 min', notas:'Terreno plano'})) form.querySelector('[name='+k+']').value=v;
    salvar();
    assert.equal(document.querySelector('.eplan-form'),null);
  }
  const registro = run('E.esportes.planilhas.mtb[0]');
  assert.equal(registro.volume,'10 min');
  assert.equal(secao.querySelectorAll('tbody tr').length,2);
  assert.notEqual(registro.id,run('E.esportes.planilhas.mtb[1].id'));
  const editar = secao.querySelector('tbody button');
  editar.click();
  document.querySelector('.eplan-form [name=pausa]').value='3 min';
  salvar();
  for (const nome of ['Baixar PDF com explicações','Baixar planilha']) await botao(secao,nome).onclick();
  assert.equal(arquivos.length,2);
  for (const dados of arquivos) {
    assert.equal(dados.modalidade,'Mountain Bike');
    assert.equal(dados.linhas.length,2);
    assert.equal(dados.linhas[0].pausa,'3 min');
    assert.equal(dados.linhas[0].nome,'Movimento de mtb');
    assert.equal(dados.linhas[0].passos.length,2);
    assert.equal(dados.linhas[1].dia,'sábado');
  }
});

test('edição concorrente e falha de gravação preservam dados e rascunho; exclusão identifica uma única ocorrência', () => {
  const {document,run,painel,botao,salvar} = abrir();
  run('EsportesPlanilha.adicionar("hyrox","mov-hyrox")');
  const secao=painel('hyrox');
  secao.querySelector('tbody button').click();
  const form = document.querySelector('.eplan-form');
  const pausa = form.querySelector('[name=pausa]');
  pausa.value = 'Recuperação longa';
  run('var gravarTeste=guardarEstadoLocal; var marcaTeste=E._mt; var esportesTeste=E.esportes; guardarEstadoLocal=()=>{throw Error("armazenamento cheio")}');
  salvar();
  assert.match(form.querySelector('[role=alert]').textContent,/armazenamento cheio/);
  assert.equal(pausa.value,'Recuperação longa');
  assert.equal(run('E.esportes===esportesTeste && E._mt===marcaTeste && E.esportes.planilhas.hyrox[0].pausa===""'),true);
  run('guardarEstadoLocal=gravarTeste; E.esportes.planilhas.hyrox[0].pausa="salvo em outra aba"');
  salvar();
  assert.match(form.querySelector('[role=alert]').textContent,/mudou em outro acesso/);
  assert.equal(run('E.esportes.planilhas.hyrox[0].pausa'),'salvo em outra aba');
  botao(form,'Cancelar').click();
  run('confirm=()=>true');
  const atualizado=painel('hyrox');
  botao(atualizado,'Remover').click();
  assert.equal(run('E.esportes.planilhas.hyrox.length'),0);
  assert.equal(botao(atualizado,'Baixar PDF com explicações').disabled,true);
});

test('exportação pendente bloqueia cliques repetidos e libera nova tentativa após erro', async () => {
  const {ctx,run,painel,botao} = abrir();
  let rejeitar;
  let chamadas=0;
  ctx.EsportesExportar.pdf=()=>{chamadas++;return new Promise((_,falha)=>{rejeitar=falha});};
  run('EsportesPlanilha.adicionar("corrida","mov-corrida")');
  const secao=painel('corrida'), baixar=botao(secao,'Baixar PDF com explicações');
  const pendente=baixar.onclick();
  assert.equal(baixar.disabled,true);
  await baixar.onclick();
  assert.equal(chamadas,1);
  rejeitar(Error('PDF indisponível'));
  await pendente;
  assert.equal(baixar.disabled,false);
  assert.match(secao.querySelector('[role=alert]').textContent,/PDF indisponível/);
});

test('validação aceita exercícios retirados do catálogo e rejeita IDs repetidos ou instruções inválidas', () => {
  const {run}=abrir();
  run('EsportesPlanilha.adicionar("mtb","mov-mtb"); E.esportes.planilhas.mtb[0].exercicioId="retirado-do-catalogo"');
  assert.equal(run('EsportesPlanilha.validarBackup(E.esportes.planilhas)'),true);
  assert.throws(()=>run('EsportesPlanilha.validarBackup({mtb:[...E.esportes.planilhas.mtb,...E.esportes.planilhas.mtb]})'),/repetida/);
  assert.throws(()=>run('EsportesPlanilha.validarBackup({mtb:[{...E.esportes.planilhas.mtb[0],passos:"texto"}]})'),/Campos inválidos/);
  assert.throws(()=>run('EsportesPlanilha.validarBackup([])'),/Formato inválido/);
});

test('PDF usa a imagem vigente do acervo em planos antigos e recupera a imagem armazenada de exercícios retirados', async () => {
  const {run,painel,botao,ctx,arquivos}=abrir();
  run('EsportesPlanilha.adicionar("corrida","mov-corrida")');
  assert.equal(run('E.esportes.planilhas.corrida[0].imagem'),'assets/esportes/corrida.webp');
  run('delete E.esportes.planilhas.corrida[0].imagem');
  assert.equal(run('EsportesPlanilha.validarBackup(E.esportes.planilhas)'),true);
  const secao=painel('corrida');
  await botao(secao,'Baixar PDF com explicações').onclick();
  assert.equal(arquivos.at(-1).linhas[0].imagem,'assets/esportes/corrida.webp');
  run('E.esportes.planilhas.corrida[0].imagem="./assets/esportes/unicos/corrida-training-1.webp"');
  ctx.EsportesExercicios.todos=()=>[];
  await botao(secao,'Baixar PDF com explicações').onclick();
  assert.equal(arquivos.at(-1).linhas[0].imagem,'./assets/esportes/unicos/corrida-training-1.webp');
  for (const caminho of ['https://site.invalid/foto.jpg','./assets/esportes/../../outra.jpg','assets/esportes/%2e%2e/outra.jpg','//externo/assets/esportes/rota.svg']) {
    ctx.caminhoTeste=caminho;
    run('E.esportes.planilhas.corrida[0].imagem=caminhoTeste');
    assert.throws(()=>run('EsportesPlanilha.validarBackup(E.esportes.planilhas)'),/Campos inválidos/);
    await botao(secao,'Baixar PDF com explicações').onclick();
    assert.equal(arquivos.at(-1).linhas[0].imagem,'');
  }
});
