import test from 'node:test';import assert from 'node:assert/strict';import {setup} from './helpers/dom.mjs';
function app(){const a=setup();a.run("E.gastos=[{id:'a',mes:'2025-01',oque:'Material Alfa',classe:'Serviços',valor:100,empresaId:'pj-a'},{id:'b',mes:'2026-01',oque:'Material Beta',classe:'Serviços',valor:200,empresaId:'pj-b'},{id:'s',mes:'2026-01',oque:'Estorno Beta',classe:'Serviços',valor:-20,empresaId:'pj-b'}];E.empresasPJ=[{id:'pj-a',nome:'Alfa'},{id:'pj-b',nome:'Beta'}];E.casa=[{id:'casa',valor:1200,ciclo:'Mensal',status:'Ativo',item:'Condomínio'}];E.assinaturas=[];E.seguros=[];E.planos=[];filtro.gastosMes='todos';atual='gastos';tela()");return a}
const btn=(root,txt)=>[...root.querySelectorAll('button')].find(b=>b.textContent===txt);
test('gastos: Resumo compacto e quatro abas mantêm os cadastros únicos',()=>{const a=app(),root=a.document.querySelector('.pagina');assert.ok(root.classList.contains('ga-app'));assert.deepEqual([...root.querySelectorAll('.finance-tabs button')].map(b=>b.textContent),['Resumo','Gráficos','Lançamentos','Recorrentes']);assert.equal(root.querySelector('.db-area').dataset.compacto,'true');assert.match(root.querySelector('.db-kpis').textContent,/280,00/);assert.equal(a.run('E.gastos.length'),3);assert.ok(root.querySelector('[data-bid=gt-casa]'));assert.ok(root.querySelector('[data-bid=gt-lista]'));btn(root,'Recorrentes').onclick();assert.equal(root.querySelector('#finance-recorrentes').hidden,false)});
test('gastos: evolução mensal e comparação de anos mantêm dois gráficos abertos e preservam os registros',()=>{
 const a=app(), antes=a.run('JSON.stringify(E)');
 a.run("Object.assign(GastosUI.estado(),{aba:'graficos',anos:[2025,2026]});tela()");
 const area=()=>a.document.querySelector('#finance-graficos');
 const opcoes=[...area().querySelectorAll('.db-nav button')].map(b=>b.textContent);
 assert.ok(opcoes.some(n=>n.includes('Evolução mensal')));
 assert.ok(opcoes.some(n=>n.includes('Comparar anos')));
 assert.ok(opcoes.every(n=>!/empresa|obra/i.test(n)));
 assert.doesNotMatch(a.document.querySelector('.ra-filtros').textContent,/Empresas e pessoais|Empresas selecionadas/);
 for(const painel of ['mensal','anos']){
  a.run(`GastosUI.estado().painel='${painel}';tela()`);
  assert.equal(area().dataset.compacto,'true');
  assert.equal([...area().querySelectorAll('.db-card-body')].filter(b=>!b.hidden).length,2);
  assert.doesNotMatch(a.document.querySelector('main').textContent,/Não foi possível concluir|NaN|Infinity|undefined/);
 }
 assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('gastos: filtro empresarial antigo não esconde despesas no gráfico, nas fichas, no extrato nem na exportação',()=>{
 const a=app();
 a.run("E.gastos.push({id:'p',mes:'2026-01',oque:'Compra pessoal',classe:'Serviços',valor:42.15},{id:'f',mes:'2026-02',oque:'Fora do mês',classe:'Serviços',valor:500})");
 const antes=a.run('JSON.stringify(E)');
 a.run("Object.assign(GastosUI.estado(),{aba:'graficos',painel:'empresas',anos:[2026],meses:[1],empresas:['pj-b'],empresa:'pj-b'});tela()");
 const seletor=a.document.querySelector('#finance-graficos .db-nav [aria-pressed="true"]');
 assert.match(seletor.textContent,/Evolução mensal/);
 assert.match(a.document.querySelector('#finance-graficos .db-kpis').textContent,/222,15/);
 a.document.querySelector('#finance-graficos [data-db-ponto]').onclick();
 const detalhe=a.document.querySelector('[role=dialog]').textContent;
 for(const descricao of ['Material Beta','Estorno Beta','Compra pessoal'])assert.ok(detalhe.includes(descricao));
 assert.doesNotMatch(detalhe,/Material Alfa|Fora do mês/);
 a.document.querySelector('[role=dialog] .fechar').onclick();
 const out=JSON.parse(a.run('JSON.stringify(GastosUI.exportData())'));
 const linhas=out.filter(r=>r[0]==='2026-01');
 const mostra=(descricao,valor)=>linhas.some(r=>r.includes(descricao)&&r.includes(valor));
 assert.equal(linhas.length,3);
 assert.ok(mostra('Material Beta',200));
 assert.ok(mostra('Estorno Beta',-20));
 assert.ok(mostra('Compra pessoal',42.15));
 assert.ok(!out.some(r=>r.includes('Fora do mês')||r.includes('Material Alfa')));
 btn(a.document.querySelector('.finance-tabs'),'Lançamentos').onclick();
 const extrato=a.document.querySelector('#finance-lancamentos');
 assert.equal(extrato.hidden,false);
 for(const descricao of ['Material Beta','Estorno Beta','Compra pessoal'])assert.ok(extrato.textContent.includes(descricao));
 assert.doesNotMatch(extrato.textContent,/Material Alfa|Fora do mês/);
 assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('gastos: expansão e tabela continuam selecionadas quando troca o painel',()=>{const a=app();a.run("Object.assign(GastosUI.estado(),{aba:'graficos',painel:'mensal'});tela()");const c=a.document.querySelector('[data-ga-modelo=mensal-acumulado]');btn(c,'Expandir').onclick();btn(c,'Tabela').onclick();a.run("GastosUI.estado().painel='anos';tela();GastosUI.estado().painel='mensal';tela()");const v=a.document.querySelector('[data-ga-modelo=mensal-acumulado]');assert.equal(v.querySelector('.db-card-body').hidden,false);assert.equal(v.querySelector('.db-dados').hidden,false)});
test('gastos: destino dos atalhos abre a aba e mantém o filtro operacional',()=>{const a=app();a.run("abreBloco('gt-seg');tela()");assert.equal(a.document.querySelector('#finance-recorrentes').hidden,false);a.run("abreBloco('gt-lista');tela()");assert.equal(a.document.querySelector('#finance-lancamentos').hidden,false)});
test('gastos: campo opcional vincula ao ID existente e não cria ficha de empresa',()=>{const a=app();a.run("modalLancamentoGasto(E.gastos[0])");const form=a.document.querySelector('.ff-form'),sel=form.querySelector('[name=empresaId]');assert.ok(sel);[...sel.options].find(o=>o.value==='pj-b').selected=true;form.onsubmit({preventDefault(){}});assert.equal(a.run('E.gastos[0].empresaId'),'pj-b');assert.equal(a.run('E.gastos[0].empresa'),'Beta');assert.equal(a.run('E.empresasPJ.length'),2)});
test('gastos: editar observação de registro legado não altera seu vínculo',()=>{const a=app();a.run("E.gastos[0]={id:'legado',mes:'2026-01',oque:'Legado',valor:10,classe:'Casa',empresa:'Nome legado'};modalLancamentoGasto(E.gastos[0])");const f=a.document.querySelector('.ff-form');f.querySelector('[name=obs]').value='Conferido';f.onsubmit({preventDefault(){}});assert.equal(a.run('E.gastos[0].empresa'),'Nome legado');assert.equal(a.run('E.gastos[0].empresaId'),undefined)});
test('gastos: busca de lançamentos é retomada após abrir e fechar um registro',()=>{const a=app();a.run("GastosUI.estado().aba='lancamentos';tela()");const i=a.document.querySelector('#finance-lancamentos .ff-list-filter input');i.value='Beta';i.oninput();a.run('tela()');assert.equal(a.document.querySelector('#finance-lancamentos .ff-list-filter input').value,'Beta');assert.match(a.document.querySelector('#finance-lancamentos [role=status]').textContent,/2 de 3/)});
test('gastos: vínculo legado só é removido por escolha explícita',()=>{const a=app();a.run("E.gastos[0]={id:'legado',mes:'2026-01',oque:'Legado',valor:10,classe:'Casa',empresa:'Nome legado'};modalLancamentoGasto(E.gastos[0])");const f=a.document.querySelector('.ff-form'),s=f.querySelector('[name=empresaId]');[...s.options].find(o=>o.value==='__sem_empresa__').selected=true;f.onsubmit({preventDefault(){}});assert.equal(a.run('E.gastos[0].empresa'),'');assert.equal(a.run('E.gastos[0].empresaId'),'')});
test('gastos: PDF inclui os gráficos e os lançamentos, sem escrita na base',()=>{const a=app(),antes=a.run('JSON.stringify(E)');a.run('GastosUI.imprimir()');const report=a.document.querySelector('.db-relatorio');assert.ok(report.querySelector('svg'));assert.ok(report.querySelector('table'));assert.equal(a.run('JSON.stringify(E)'),antes)});

test('Gastos pessoais oculta somente os IDs escolhidos na lista, totais e exportação',()=>{
 const a=app();
 a.run(`E.gastos.push(
   {id:'oculto-1',mes:'2026-01',oque:'Parcela do imóvel de teste',valor:18,holdingImovelId:'imovel',holdingParcelaId:'parcela',classe:'Outros'},
   {id:'oculto-2',mes:'2026-01',oque:'Permuta de teste',valor:21,holdingImovelId:'imovel',holdingPagamentoId:'permuta',classe:'Outros'},
   {id:'visivel',mes:'2026-01',oque:'Parcela do imóvel de teste',valor:18,classe:'Outros'});
   E.gastosPainel={idsForaGastosPessoais:['oculto-1','oculto-2']}`);
 const antes=a.run('JSON.stringify(E)');
 a.run("Object.assign(GastosUI.estado(),{aba:'graficos',anos:[2026],meses:[1]});tela()");
 assert.match(a.document.querySelector('#finance-graficos .db-kpis').textContent,/198,00/);
 const linhas=JSON.parse(a.run('JSON.stringify(GastosUI.exportData())')).filter(r=>r[0]==='2026-01');
 assert.equal(linhas.length,3);
 assert.equal(linhas.filter(r=>r.includes('Parcela do imóvel de teste')).length,1);
 assert.ok(linhas.every(r=>!r.includes('Permuta de teste')));
 btn(a.document.querySelector('.finance-tabs'),'Lançamentos').onclick();
 const area=a.document.querySelector('#finance-lancamentos');
 const descricoes=[...area.querySelectorAll('input[data-k=oque]')].map(i=>i.value);
 assert.equal(descricoes.filter(d=>d==='Parcela do imóvel de teste').length,1);
 assert.ok(!descricoes.includes('Permuta de teste'));
 assert.equal(a.run('JSON.stringify(E)'),antes);
});
