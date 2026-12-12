import test from 'node:test';import assert from 'node:assert/strict';import {setup} from './helpers/dom.mjs';
const button=(a,t)=>[...a.document.querySelectorAll('button')].find(b=>b.textContent===t);
function app(){const a=setup();a.run(`E.rendimentos=[{id:'teste1',data:'2026-12-02',empresa:'Empresa fictícia',valor:100},{id:'teste2',data:'2026-11-02',empresa:'Empresa fictícia',valor:50}];E.rendHist={};filtro.rendAno=null;atual='rendimentos';tela()`);return a}
test('ano vigente visível e lançamentos em segundo; trocar filtro não grava dados',()=>{
 const a=app(),antes=a.run('JSON.stringify(E)');assert.equal(a.run('RendimentosUI.estado().meses.length'),0);assert.equal(a.run('RendimentosUI.estado().anos[0]'),+a.run('hoje().slice(0,4)'));
 const filtros=[...a.document.querySelectorAll('.ra-periodo>.ra-field')];assert.deepEqual(filtros.map(l=>l.firstElementChild.textContent),['Mês','Ano']);
 assert.match(a.document.querySelectorAll('.finance-tabs button')[1].textContent,/Lançamentos/);
 const s=filtros[0].querySelector('select');Object.defineProperty(s,'value',{value:'11',configurable:true});s.onchange();
 assert.equal(a.run('RendimentosUI.estado().meses[0]'),11);button(a,'Mês atual').onclick();assert.equal(a.run('RendimentosUI.estado().meses[0]'),+a.run('hoje().slice(5,7)'));
 assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('todos os gráficos juntos, exportação integral e recolhimento persistente',()=>{
 const a=app(),antes=a.run('JSON.stringify(E)');a.run("Object.assign(RendimentosUI.estado(),{aba:'graficos',meses:[]});tela()");
 assert.equal(a.document.querySelectorAll('.db-todos-grupo').length,7);
 assert.ok(a.document.querySelectorAll('.db-card').length>20);
 assert.ok([...a.document.querySelectorAll('.db-card-body')].every(b=>!b.hidden));
 const ids=[...a.document.querySelectorAll('[id]')].map(n=>n.id);assert.equal(new Set(ids).size,ids.length);
 const rows=a.run('RendimentosUI.exportData()');assert.ok(rows.some(r=>r[0]==='Fonte e cobertura por empresa e ano'));
 const card=a.document.querySelector('[data-db-modelo=panorama-evolucao]');card.querySelector('button').onclick();a.run('tela()');assert.equal(a.document.querySelector('[data-db-modelo=panorama-evolucao]').lastElementChild.hidden,true);
 button(a,'Expandir todos').onclick();assert.ok([...a.document.querySelectorAll('.db-card-body')].every(b=>!b.hidden));
 button(a,'Recolher todos').onclick();assert.ok([...a.document.querySelectorAll('.db-card-body')].every(b=>b.hidden));
 assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('todos os gráficos sem registros não quebram nem inventam totais',()=>{const a=app();a.run("E.rendimentos=[];Object.assign(RendimentosUI.estado(),{aba:'graficos'});tela()");assert.equal(a.document.querySelectorAll('.db-todos-grupo').length,7);assert.doesNotMatch(a.document.querySelector('.pagina').textContent,/Não foi possível concluir|undefined|NaN/)});
test('navegação entre meses atravessa o ano e conserva o filtro de empresa',()=>{
 const a=app(),antes=a.run('JSON.stringify(E)');
 a.run("E.rendimentos.push({id:'ano-anterior',data:'2025-12-05',valor:1,empresa:'Empresa fictícia'});Object.assign(RendimentosUI.estado(),{anos:[2026],meses:[1],empresas:['Empresa fictícia']});tela()");
 a.document.querySelector('[aria-label="Mês anterior"]').onclick();assert.equal(a.run('RendimentosUI.estado().anos[0]'),2025);assert.equal(a.run('RendimentosUI.estado().meses[0]'),12);
 a.document.querySelector('[aria-label="Próximo mês"]').onclick();assert.equal(a.run('RendimentosUI.estado().anos[0]'),2026);assert.equal(a.run('RendimentosUI.estado().meses[0]'),1);assert.equal(a.run('RendimentosUI.estado().empresas[0]'),'Empresa fictícia');assert.equal(a.run('E.rendimentos.length'),JSON.parse(antes).rendimentos.length+1);
});
