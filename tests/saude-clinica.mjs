import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setup} from './helpers/dom.mjs';

const ler=nome=>readFileSync(new URL('../publico/'+nome,import.meta.url),'utf8');
function app(){
  const a=setup();
  const proto=Object.getPrototypeOf(a.document.createElement('select'));
  Object.defineProperty(proto,'value',{configurable:true,
    get(){return [...this.options].find(o=>o.selected)?.value||this.options[0]?.value||''},
    set(v){for(const o of this.options)o.selected=o.value===v}
  });
  for(const nome of ['modelo','evolucao','painel','clinica','medicamentos'])a.run(ler('saude-'+nome+'.js'));
  a.run(`atual='saude';tela=()=>{};
    history.replaceState=(s,t,url)=>{history.state=s;if(url)location.hash=url};
    history.pushState=history.replaceState;
    for(const k of ['peso','vitais','consultas','queixas','exames','fisio','vacinas','rastreios','histFamiliar','tratamentos','gastos'])E[k]=[];
    var paginaTeste=document.getElementById('main');
    var SaudeAtleta={abrir(m){m.dataset.abriuAtleta='1'}};
    tratamentoSelecionado='';tratamentoGrupoSelecionado='';tratamentoVisao='resumo';
  `);
  return a;
}
const exame=(id,data,valor,extra={})=>({id,data,exame:'Marcador A',valor,unidade:'u',laboratorio:'Laboratório fictício',metodo:'Exemplo',...extra});
function abrir(a,area){
  a.ctx.location.hash='#saude/'+area;
  a.run('saudePainel(paginaTeste)');
  return a.document.getElementById('main');
}
test('clínica · aceita apenas rotas de Saúde conhecidas e mantém entrada do atleta',()=>{
  const a=app();
  for(const url of ['#saude','OUTRO','#saude/constructor','#saude/toString','#saude/exames/1','#saude/<script>']){
    a.ctx.enderecoTeste=url;
    assert.equal(a.run('SaudeClinica.rota(enderecoTeste)'),'');
  }
  const m=abrir(a,'exames');
  assert.equal(m.dataset.saudeArea,'exames');
  assert.match(m.querySelector('h1').textContent,/Exames/);
  assert.equal(m.querySelectorAll('.sui-nav [aria-current=page]').length,1);
  m.querySelector('[data-clinica=tratamentos]').onclick();
  assert.equal(a.ctx.location.hash,'#saude/tratamentos');
  assert.equal(m.dataset.saudeArea,'tratamentos');
  m.querySelector('.sc-atleta').onclick();
  assert.equal(a.ctx.location.hash,'#saude');
  assert.equal(m.dataset.abriuAtleta,'1');
  assert.equal(m.classList.contains('sc-pagina'),false);
});
test('clínica · o marcador troca em ambos os cartões e preserva o valor e o cadastro',()=>{
  const a=app();
  a.ctx.examesFicticios=[exame('a','2024-03-01',10),exame('b','2024-03-02',0,{referenciaLaudo:'<b>Conferir</b>'}),exame('c','2024-03-03','< 3',{exame:'Marcador B'})];
  a.run("E.exames=examesFicticios;saudeEditarRegistro=(k,r)=>window.aberto=r.id");
  const antes=a.run('JSON.stringify(E)'),m=abrir(a,'exames');
  assert.equal(m.querySelector('.sui-visoes-linhas').hidden,false);
  assert.equal(m.querySelector('.sui-visoes-evolucao').hidden,false);
  assert.match(m.querySelector('.sc-valor strong').textContent,/^0 u/);
  assert.equal(m.querySelector('.sc-ref b'),null);
  assert.equal(m.querySelectorAll('.sui-evolucao-ponto').length,2);
  m.querySelector('.sc-valor .sc-link').onclick();
  assert.equal(a.run('window.aberto'),'b');
  m.querySelectorAll('.sc-chip')[1].onclick();
  assert.equal(m.querySelector('.sc-valor h3').textContent,'Marcador B');
  assert.match(m.querySelector('.sc-valor strong').textContent,/< 3/);
  assert.equal(m.querySelectorAll('.sui-evolucao-ponto').length,0);
  m.querySelector('[data-saude-visao=linhas]').onclick();
  assert.equal(m.querySelector('.sui-visoes-evolucao').hidden,true);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('clínica · recorte, duplicidade e ausência de dados não viram resultados inferidos',()=>{
  const a=app();
  a.ctx.examesFicticios=[exame('a','2024-02-02',3),exame('b','2024-02-02',7),exame('c','2025-03-03',12),exame('d','2099-01-01',99)];
  a.run("E.exames=examesFicticios;SaudeUI.ate='2024-12-31'");
  const m=abrir(a,'exames');
  assert.match(m.querySelector('.sc-valor strong').textContent,/2 registros/);
  m.querySelector('.sc-link').onclick();
  assert.equal(m.querySelector('.sui-evolucao-dados').open,true);
  const r=a.run("SaudeClinica.leitura(SaudeEvolucaoModelo.preparar('exames',E.exames))");
  assert.equal(r.valor,'12');
  a.run("SaudeUI.ate='2023-01-01';saudePainel(paginaTeste)");
  assert.equal(m.querySelector('.sc-valor'),null);
  assert.match(m.textContent,/Nenhum registro neste período/);
});
test('clínica · a semana mostra apenas os usos do grupo, com virada de ano e sem os desfeitos',()=>{
  const a=app();
  const s=a.run(`SaudeClinica.semana([{oque:'Item',usos:[{data:'2024-12-26'},{data:'2024-12-27'},{data:'2025-01-02',desfeitoEm:'x'},{data:'2025-01-02'},{data:'2025-01-03'}]}],'2025-01-02')`);
  assert.equal(s.length,7);
  assert.equal(s[0].data,'2024-12-27');
  assert.equal(s[6].usos.length,1);
  assert.equal(s.flatMap(d=>d.usos).length,2);
});
test('clínica · inspecionar um dia e mudar de indicador não registra um uso',()=>{
  const a=app();
  a.run(`E.tratamentos=[
    {id:'plano',tipo:'Plano de tratamento',oque:'Acompanhamento fictício'},
    {id:'item',origemTratamentoId:'plano',tipo:'Medicamento',oque:'Somente teste',unidade:'unidade',usos:[{data:hoje(),hora:'09:01',quantidade:1}]},
    {id:'fora',tipo:'Medicamento',oque:'Avulso',usos:[{data:hoje(),hora:'09:05'}]}];
    E.peso=[{id:'m',tratamentoId:'plano',data:'2025-03-01',peso:72,gordura:21}];`);
  const antes=a.run('JSON.stringify(E)'),m=abrir(a,'tratamentos');
  assert.equal(m.querySelectorAll('.sc-dia').length,7);
  assert.match(m.querySelector('.sc-semana-titulo').textContent,/1 uso/);
  m.querySelectorAll('.sc-dia')[6].onclick();
  assert.match(m.querySelector('.sc-dia-detalhe').textContent,/09:01 · Somente teste/);
  assert.doesNotMatch(m.querySelector('.sc-dia-detalhe').textContent,/Avulso/);
  m.querySelectorAll('.sc-ver-metrica')[1].onclick();
  assert.equal(a.run('tratamentoMetrica'),'gordura');
  assert.match(m.querySelector('.trat-grafico').textContent,/21 %/);
  assert.equal(m.querySelectorAll('.sc-ver-metrica')[1].getAttribute('aria-pressed'),'true');
  const seletor=m.querySelector('.trat-metrica select');
  assert.equal(seletor.value,'gordura');
  seletor.onchange({target:{value:'peso'}});
  assert.equal(a.run('tratamentoMetrica'),'peso');
  assert.match(m.querySelector('.trat-grafico').textContent,/72 kg/);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('clínica · as outras áreas preservam atalhos, seletor móvel, filtros e uma única sincronização',()=>{
  const a=app();
  const m=abrir(a,'resumo'),antes=a.run('JSON.stringify(E)');
  for(const area of ['medidas','queixas','cuidados','medicamentos','resumo']){
    m.querySelector('[data-clinica='+area+']').onclick();
    assert.equal(m.dataset.saudeArea,area);
    assert.equal(m.querySelectorAll('.sui-nav [aria-current=page]').length,1);
    assert.ok(m.querySelector('.sui-area-mobile option[value="documentos"]'));
    assert.equal(m.querySelectorAll('.sui-sync').length,1);
    assert.ok(m.querySelector('input[name=saude-de]'));
  }
  assert.equal(a.run('JSON.stringify(E)'),antes);
});
test('clínica · totais de documentos seguem a lista visível, inclusive quando a busca não retorna nada',()=>{
  const a=app();
  const box=a.run(`el('<section><div class="sdoc-lista"></div></section>')`);
  a.ctx.caixaClinica=box;
  a.run("SaudeClinica.documentos(caixaClinica,[{origem:{tipo:'exames'}},{origem:{tipo:'Geral'}}])");
  assert.deepEqual([...box.querySelectorAll('.sc-numero strong')].map(n=>n.textContent),['2','1','0']);
  a.run("SaudeClinica.documentos(caixaClinica,[])");
  assert.deepEqual([...box.querySelectorAll('.sc-numero strong')].map(n=>n.textContent),['0','0','0']);
});
test('clínica · o fundo usa a mesma versão das dunas e os dois atalhos estão no painel',()=>{
  const v=createHash('sha256').update(ler('saude-atleta-dunas.svg')).digest('hex').slice(0,12);
  assert.ok(ler('saude-clinica.css').includes('saude-atleta-dunas.svg?v='+v));
  assert.ok(ler('saude-atleta.js').includes("botao('exames','Exames'"));
  assert.ok(ler('saude-atleta.js').includes("botao('tratamentos','Tratamentos'"));
});
