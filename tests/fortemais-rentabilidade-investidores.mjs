import test from 'node:test';import assert from 'node:assert/strict';import {setup} from './helpers/dom.mjs';
import '../publico/fortemais-executivo-modelo.js';const M=globalThis.FortemaisExecutivoModelo;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const base=()=>({nome:'Exemplo de cálculo',vgv:1240000,terreno:100000,obra:850000,documentacao:0,documentacaoTipo:'valor',comissao:72540,comissaoTipo:'valor',imposto:0,impostoTipo:'valor',outros:0,meses:12,fluxos:[],distribuicaoModo:'percentual',investidores:[{id:'a',nome:'Participante A',aporte:600000,participacao:60},{id:'b',nome:'Participante B',aporte:400000,participacao:40}]});
test('exemplo de referência concilia custos, lucro, margem e divisão 60/40',()=>{const f=base(),r=M.calcular(f),d=M.distribuir(f);assert.equal(r.custo,1022540);assert.equal(r.lucro,217460);near(r.margem,217460/1240000*100);near(r.roiCusto,217460/1022540*100);near(r.roi,21.746);assert.equal(d.linhas[0].lucro,130476);assert.equal(d.linhas[1].lucro,86984);assert.equal(d.linhas[0].totalReceber,730476);assert.equal(d.naoDistribuido,0);assert.equal(d.total,100)});
test('custos variáveis acompanham venda, fixos não, documentação antiga não duplica',()=>{const f={...base(),documentacaoPct:9,documentacao:1,documentacaoTipo:'pct',comissao:5.85,comissaoTipo:'pct',custosAdicionais:[{id:'x',nome:'Projeto',valor:1000,tipo:'valor'},{id:'y',nome:'Reserva',valor:1,tipo:'pct'}]};const r=M.calcular(f);assert.equal(r.custo,1048340);assert.equal(r.linhasCustos.find(x=>x.id==='documentacao').dinheiro,12400);const c=M.calcular({...f,vgv:2480000});assert.equal(c.linhasCustos.find(x=>x.id==='extra:x').dinheiro,1000);assert.equal(c.linhasCustos.find(x=>x.id==='extra:y').dinheiro,24800);assert.equal(M.calcular({...f,documentacao:null}).lucro,null)});
test('rateio é explícito, parcial, valida excesso e trata prejuízo',()=>{const f=base();f.investidores[0].participacao=50;assert.equal(M.distribuir(f).pendente,10);assert.equal(M.distribuir(f).naoDistribuido,21746);f.investidores[0].participacao=80;assert.equal(M.distribuir(f).linhas[0].lucro,null);assert.throws(()=>M.validar(f),/100%/);f.distribuicaoModo='aportes';assert.equal(M.distribuir(f).linhas[0].pct,60);M.validar(f);f.vgv=900000;assert.ok(M.distribuir(f).linhas[0].lucro<0);f.investidores[1].aporte=null;assert.equal(M.distribuir(f).linhas[0].pct,null);assert.equal(M.calcular(f).capital,null)});
test('centavos conciliam no rateio proporcional de três participantes',()=>{const f={...base(),vgv:950000.01,comissao:0,distribuicaoModo:'aportes',investidores:[1,2,3].map(i=>({id:String(i),nome:'Participante '+i,aporte:1}))};const d=M.distribuir(f);assert.equal(d.distribuido,.01);assert.equal(d.naoDistribuido,0);assert.deepEqual(d.linhas.map(x=>x.lucro),[.01,0,0])});
test('legado mantém identidades, fluxo associado e participação vazia não reaparece',()=>{const e={obras:[{id:'o',nome:'Legado',fmPrevisao:{investidores:[{id:'s',nome:'Sócio',pct:60,aporte:500}],fluxos:[{id:'f',investidorId:'s',tipo:'Aporte previsto',valor:300,data:'2026-01-01'}]}}]};const antes=JSON.stringify(e),f=M.ficha(e,M.projetos(e)[0]);assert.equal(f.fluxos[0].investidorId,'s');assert.equal(f.investidores[0].participacao,60);assert.equal(M.investidores(f)[0].aporte,300);assert.equal(M.calcular(f).capital,300);f.investidores[0].participacao=null;assert.equal(M.distribuir(f).linhas[0].pct,null);assert.equal(JSON.stringify(e),antes)});
function app(f=base()){const a=setup();a.ctx.fixture=f;a.run('E=structuredClone(SEED);E.empreend=[{id:"a",nome:"Exemplo"}];E.fortemaisExecutivo={schema:1,fichas:{"emp:a":fixture},vinculos:{},demandas:[]};filtro.fmExecProjeto="emp:a";tela=()=>{};var mount=document.getElementById("main");fmExecFicha(mount)');return a;}
test('retirar/restaurar investidor preserva fluxos e histórico ao salvar',()=>{const f=base();f.fluxos=[{id:'x',investidorId:'a',socio:'Participante A',tipo:'aporte',valor:600000,data:'2026-01-01',obs:'não perder'}];const a=app(f);a.document.querySelector('.fme-invest-row .btn').click();const form=a.document.querySelector('.fme-ficha');form.onsubmit({preventDefault(){}});assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].investidores.length'),1);assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].investidoresArquivados[0].id'),'a');assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].fluxos[0].obs'),'não perder');assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].historico[0].investidores.length'),2);a.run('mount.replaceChildren();fmExecFicha(mount)');a.document.querySelector('.fme-arquivados .btn').click();a.document.querySelector('.fme-ficha').onsubmit({preventDefault(){}});assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].investidores.length'),2)});
test('unidades convertem economicamente e campos adicionais são salvos',()=>{const a=app(),form=a.document.querySelector('.fme-ficha');const pct=form.querySelector('[name=comissaoPct]');assert.equal(pct.value,'5,85');editar(form,'comissaoPct','5,85');assert.equal(form.querySelector('[name=comissao]').value,'72.540,00');a.document.querySelector('.fme-orcamento>.btn').click();a.document.querySelector('[name=extraNome]').value='Projeto adicional';a.document.querySelector('[name=extraValor]').value='1000';form.oninput();form.onsubmit({preventDefault(){}});assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].custosAdicionais[0].nome'),'Projeto adicional');assert.equal(a.run('FortemaisExecutivoModelo.calcular(E.fortemaisExecutivo.fichas["emp:a"]).lucro'),216460)});
test('excesso de participações não grava nem altera percentuais no rascunho',()=>{const a=app(),p=a.document.querySelector('[name=invPct]');p.value='90';const form=a.document.querySelector('.fme-ficha');form.oninput();form.onsubmit({preventDefault(){}});assert.match(a.document.querySelector('[role=alert]').textContent,/100%/);assert.equal(p.value,'90');assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].investidores[0].participacao'),60)});

test("nome e status editados aparecem na carteira sem alterar o cadastro de origem",()=>{const e={empreend:[{id:"x",nome:"Original"}],fortemaisExecutivo:{fichas:{"emp:x":{nome:"Atualizado",status:"Em obra"}}}};assert.equal(M.projetos(e)[0].nome,"Atualizado");assert.equal(M.projetos(e)[0].status,"Em obra");assert.equal(e.empreend[0].nome,"Original")});

test('aporte datado de um sócio não exclui o capital do outro nem gera TIR parcial', () => {
  const f = base();
  f.fluxos = [
    {id:'a1', tipo:'aporte', investidorId:'a', valor:350000, data:'2026-01-01'},
    {id:'a2', tipo:'aporte', investidorId:'a', valor:250000, data:'2026-01-01'},
    {id:'r', tipo:'recebimento', valor:1217460, data:'2027-01-01'}
  ];
  const r = M.calcular(f);
  assert.equal(r.capital, 1000000);
  near(r.roi, 21.746);
  assert.equal(r.tir, null);
  assert.equal(M.cenario(f, 1.1).tir, null);
  f.fluxos.push({id:'b1', tipo:'aporte', investidorId:'b', valor:400000, data:'2026-01-01'});
  near(M.calcular(f).tir, 21.746);
  f.fluxos[0].valor = 300000;
  assert.equal(M.calcular(f).capital, 950000);
  assert.equal(M.distribuir(f).linhas[0].aporte, 550000);
});

test('um aporte antigo sem movimento lançado continua editável pelo investidor', () => {
  const e = {obras:[{id:'o', nome:'Teste', fmPrevisao:{investidores:[{id:'a', nome:'A', aporte:600, pct:100}]}}]};
  const f = M.ficha(e, M.projetos(e)[0]);
  f.investidores[0].aporte = 800;
  assert.equal(M.calcular(f).capital, 800);
  assert.equal(M.distribuir(f).capital, 800);
});

test('fluxo datado permite identificar o participante mesmo após alteração do nome', () => {
  const a = app();
  const form = a.document.querySelector('.fme-ficha');
  a.document.querySelector('.fme-bloco > .btn').click();
  const selector = form.querySelector('[name=investidorFluxo]');
  assert.ok(selector);
  for (const option of selector.options) option.removeAttribute('selected');
  [...selector.options].find(option => option.value==='b').setAttribute('selected','');
  form.querySelector('[name=valorFluxo]').value = '320000';
  form.querySelector('[name=dataFluxo]').value = '2026-11-01';
  form.querySelectorAll('[name=invNome]')[1].value = 'Novo nome';
  form.oninput();
  form.onsubmit({preventDefault(){}});
  const saved = a.run('E.fortemaisExecutivo.fichas["emp:a"]');
  assert.equal(saved.fluxos[0].investidorId,'b');
  assert.equal(M.calcular(saved).capital,920000);
  assert.equal(M.distribuir(saved).linhas[1].aporte,320000);
});

test('valores copiados em reais entram na previsão e preservam os centavos', () => {
  const a = app();
  const form = a.document.querySelector('.fme-ficha');
  form.querySelector('[name=vgv]').value = 'R$ 1.240.000,35';
  form.querySelector('[name=obra]').value = '850.000,10';
  form.oninput();
  form.onsubmit({preventDefault(){}});
  const saved = a.run('E.fortemaisExecutivo.fichas["emp:a"]');
  near(M.calcular(saved).lucro,217460.25);
});

test('aporte sem vínculo não gera retorno sobre uma base parcial de capital', () => {
  const f = {...base(), inicioInvestimento:'2026-01-01', fluxos:[
    {tipo:'aporte', valor:600000, data:'2026-01-01'},
    {tipo:'recebimento', valor:1217460, data:'2027-01-01'}
  ]};
  const r = M.calcular(f);
  assert.equal(r.capital,600000);
  assert.match(r.avisoCapital,/Vincule/);
  assert.equal(r.roi,null);
  assert.equal(r.tir,null);
  assert.equal(M.investimento(f).tirSimulada,null);
  f.fluxos[0].investidorId='a';
  near(M.calcular(f).roi,21.746);
});

test('simulação de prazo mostra a taxa anual e salva somente o prazo da base', () => {
  const a = app(), form = a.document.querySelector('.fme-ficha');
  const resumo = form.querySelector('.fme-resumo-financeiro');
  const antes = resumo.textContent;
  form.querySelector('[data-cenario=prazo]').click();
  const depois = form.querySelector('.fme-resumo-financeiro').textContent;
  assert.match(depois,/15 meses/);
  assert.match(depois,/ROI anualizado/);
  assert.notEqual(antes,depois);
  assert.match(form.querySelector('[type=submit]').textContent,/base/i);
  assert.match(form.querySelector('.fme-investidores').textContent,/Simulação/);
  form.onsubmit({preventDefault(){}});
  const saved = a.run('E.fortemaisExecutivo.fichas["emp:a"]');
  assert.equal(saved.meses,12);
  assert.ok(saved.atualizadaEm);
});

test('valor inválido colado fica destacado e preserva a ficha anterior', () => {
  const a = app(), form = a.document.querySelector('.fme-ficha');
  const input = form.querySelector('[name=obra]');
  input.value = 'R$ 850.0x0,10';
  form.oninput();
  form.onsubmit({preventDefault(){}});
  assert.equal(input.getAttribute('aria-invalid'),'true');
  assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].obra'),850000);
  assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].atualizadaEm'),undefined);
});

function editar(form,nome,valor) {
  const target=form.querySelector('[name='+nome+']');
  assert.ok(target && !target.disabled && !target.readOnly, nome+' deve permitir edição direta');
  target.value=valor;
  form.oninput({target});
  return target;
}

test('somente documentação, comissão e impostos aceitam % no orçamento, inclusive após adicionar um custo',()=>{
  const a=app(),form=a.document.querySelector('.fme-ficha');
  form.querySelector('.fme-orcamento>.btn').click();
  editar(form,'extraNome','Paisagismo');
  editar(form,'extraValor','1.000');
  const grade=form.querySelector('.fme-orcamento');
  assert.deepEqual([...grade.querySelectorAll('[data-financeiro=pct]')].map(x=>x.name),['documentacaoPct','comissaoPct','impostoPct']);
  assert.equal(grade.querySelectorAll('output').length,1);
  assert.equal(grade.querySelectorAll('input[data-financeiro=valor]').length,8);
  assert.equal(grade.querySelectorAll('select').length,0);
  editar(form,'terreno','99.200,00');
  editar(form,'documentacaoPct','8');
  editar(form,'comissaoPct','5,85%');
  editar(form,'impostoPct','7');
  assert.equal(form.querySelector('[name=imposto]').value,'86.800,00');
  assert.equal(form.querySelector('[name=comissao]').value,'72.540,00');
  assert.match(grade.querySelector('output').textContent,/1\.208\.740,00/);
  editar(form,'vgv','1.000.000,00');
  assert.equal(form.querySelector('[name=obra]').value,'850.000,00');
  assert.equal(form.querySelector('[name=documentacao]').value,'80.000,00');
  assert.equal(form.querySelector('[name=terreno]').value,'99.200,00');
  editar(form,'imposto','42.500,00');
  assert.equal(form.querySelector('[name=impostoPct]').value,'4,25');
  form.onsubmit({preventDefault(){}});
  const ficha=a.run('E.fortemaisExecutivo.fichas["emp:a"]');
  assert.equal(ficha.impostoTipo,'valor');
  assert.equal(ficha.terreno,99200);
  assert.equal(ficha.documentacaoTipo,'pct');
  assert.equal(ficha.custosAdicionais[0].tipo,'valor');
  assert.equal(M.calcular(ficha).custo,1131200);
  a.run('mount.replaceChildren();fmExecFicha(mount)');
  assert.equal(a.document.querySelector('[name=extraValor]').value,'1.000,00');
  assert.equal(a.document.querySelector('[name=comissaoPct]').value,'5,85');
});

test('valores antigos em porcentagem abrem em reais sem perder a base original no histórico',()=>{
  const a=app({...base(),terreno:8,terrenoTipo:'pct',obra:60,obraTipo:'pct',
    custosAdicionais:[{id:'j',nome:'Jardim',tipo:'pct',valor:1.25}]});
  const form=a.document.querySelector('.fme-ficha');
  assert.equal(form.querySelector('[name=terreno]').value,'99.200,00');
  editar(form,'vgv','900.000,00');
  assert.equal(form.querySelector('[name=obra]').value,'744.000,00');
  assert.equal(form.querySelector('[name=extraValor]').value,'15.500,00');
  form.onsubmit({preventDefault(){}});
  const f=a.run('E.fortemaisExecutivo.fichas["emp:a"]');
  assert.equal(f.terreno,99200);
  assert.equal(f.historico.at(-1).terreno,8);
  assert.equal(M.cenario(f,1.1).linhasCustos[0].dinheiro,99200);
});

test('atalho da prévia abre a ficha com salvamento em PDF e imagens 3D opcionais',()=>{
  const a=app();
  a.run('mount.replaceChildren(); location.search="?fortemais=previsao"; fmExecutivoPainel(mount)');
  assert.equal(a.document.querySelector('[data-exec-aba=ficha]').getAttribute('aria-current'),'page');
  assert.equal(a.document.querySelector('[data-fme-pdf]').type,'button');
  assert.ok(a.document.querySelector('input[type=file][multiple][accept*="image/jpeg"]'));
  assert.equal(a.document.querySelectorAll('.fme-ficha [name=invPct]').length,2);
});

test('taxa inválida não grava e o custo em reais pode ser retomado sem perder centavos',()=>{
  const a=app(),form=a.document.querySelector('.fme-ficha');
  const item=editar(form,'comissaoPct','5x');
  form.onsubmit({preventDefault(){}});
  assert.equal(item.getAttribute('aria-invalid'),'true');
  assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].atualizadaEm'),undefined);
  editar(form,'comissao','72.540,37');
  assert.equal(item.hasAttribute('aria-invalid'),false);
  editar(form,'vgv','1.200.000');
  form.onsubmit({preventDefault(){}});
  assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].comissao'),72540.37);
});

test('participação automática também permite editar uma cota sem trocar os aportes',()=>{
  const a=app({...base(),distribuicaoModo:'aportes'}), form=a.document.querySelector('.fme-ficha');
  editar(form,'invPct','55');
  assert.equal(form.querySelector('[name=distribuicaoModo]').value,'percentual');
  const segunda=form.querySelectorAll('[name=invPct]')[1];
  segunda.value='45';form.oninput({target:segunda});
  form.onsubmit({preventDefault(){}});
  const f=a.run('E.fortemaisExecutivo.fichas["emp:a"]');
  assert.equal(f.investidores[0].participacao,55);
  assert.equal(f.investidores[1].participacao,45);
  assert.equal(M.distribuir(f).linhas[0].lucro,119603);
  assert.equal(M.calcular(f).capital,1000000);
});

test('o PDF aceita 3Ds do rascunho sem gravar e a ficha guarda apenas referências da própria obra',async()=>{
  const a=app(),form=a.document.querySelector('.fme-ficha');
  const gravados=[];
  a.ctx.URL=class extends URL {static createObjectURL(){return 'blob:teste'}static revokeObjectURL(){}};
  a.ctx.gravados=gravados;
  a.ctx.arquivosTeste=['fachada','sala'].map((nome,i)=>({name:nome+'.jpg',size:1,type:'image/jpeg',arrayBuffer:async()=>Uint8Array.of(i+1).buffer}));
  a.run(`
    fmExecPrepararImagem=async arquivo=>arquivo;
    arqAdd=async (ref,blob)=>{const item={ref,blob,id:'foto-'+gravados.length};gravados.push(item);return item};
    arqPor=async ref=>gravados.filter(item=>item.ref===ref);
    var relatorioTeste;
    fmExecBaixarPDF=async(ficha,cenario,galeria)=>{relatorioTeste={ficha,cenario,imagens:await galeria.imagens()}};
  `);
  const campo=form.querySelector('input[type=file]');
  Object.defineProperty(campo,'files',{value:a.ctx.arquivosTeste});
  await campo.onchange({stopPropagation(){}});
  assert.equal(form.querySelectorAll('figure').length,2);
  assert.equal(form._fmDirty,true);
  form.querySelector('figure:nth-child(2) button').click();
  editar(form,'terreno','99200');
  editar(form,'documentacaoPct','8');
  editar(form,'impostoPct','7');
  await a.document.querySelector('[data-fme-pdf]').onclick();
  assert.equal(gravados.length,0);
  assert.equal(a.run('E.fortemaisExecutivo.fichas["emp:a"].terreno'),100000);
  assert.equal(M.calcular(a.run('relatorioTeste.ficha')).lucro,32260);
  assert.equal(a.run('relatorioTeste.imagens[0].dados[0]'),2);
  await form.onsubmit({preventDefault(){}});
  assert.equal(form.querySelector('[role=alert]').textContent,'');
  assert.deepEqual(gravados.map(x=>x.ref),['fm3d:emp:a','fm3d:emp:a']);
  const refs=a.run('E.fortemaisExecutivo.fichas["emp:a"].imagens3d');
  assert.deepEqual(JSON.parse(JSON.stringify(refs)),[{id:'foto-0',nome:'sala.jpg'},{id:'foto-1',nome:'fachada.jpg'}]);
  a.run('mount.replaceChildren();fmExecFicha(mount)');
  a.document.querySelector('figure button[aria-label]').click();
  await a.document.querySelector('[data-fme-pdf]').onclick();
  assert.equal(a.run('relatorioTeste.imagens.length'),1);
  assert.equal(a.run('relatorioTeste.imagens[0].dados[0]'),1);
  assert.equal(gravados.length,2);
  assert.equal(refs.length,2);
});

test('referências de perspectivas incompletas ou duplicadas não são aceitas',()=>{
  for(const imagens3d of ['foto',[null],[{nome:'capa.jpg'}],Array(2).fill({id:'x',nome:'a.jpg'})])
    assert.throws(()=>M.validar({...base(),imagens3d}),/3D/);
  M.validar({...base(),imagens3d:[{id:'foto',nome:'capa.jpg'}]});
});
