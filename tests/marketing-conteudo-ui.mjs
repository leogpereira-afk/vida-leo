import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';

const script=readFileSync(new URL('../publico/marketing-conteudo.js',import.meta.url),'utf8');
const semana={empresa:'Domo',inicio:'2026-12-07',fim:'2026-12-13',numeros:['Visitantes · indisponível'],aviso:'Dados em processamento'};
const post=(attrs={})=>({id:crypto.randomUUID(),empresa:'domo',canal:'Site',titulo:'Revisão editorial',responsavel:'Equipe',status:'Ideia',data:'2026-12-13',...attrs});
const base=()=>({posts:[],campanhas:[],metas:{domo:{visitantes:null}}});
function montar({dados=base(),salvar,copiar}={}){
 const {document}=parseHTML('<main></main>');
 const gravacoes=[],copias=[];
 const c=vm.createContext({crypto,navigator:{clipboard:{writeText:copiar||((texto)=>copias.push(texto))}}});
 vm.runInContext(script,c);
 const $=s=>document.querySelector(s);
 const controle=c.LeoMarketingConteudo.montar($('main'),{dados,semana,empresa:'domo',hoje:'2026-12-13',
  salvar:async d=>{gravacoes.push(structuredClone(d));return salvar?salvar(d):d}});
 function escolher(s,v){
  const select=$(s);
  const opt=[...select.options].find(o=>o.value===v);
  assert.ok(opt,v+' disponível em '+s);opt.selected=true;
  return select.onchange?.();
 }
 const preencher=valores=>{
  for(const [k,v] of Object.entries(valores)){
   const campo='[name="'+k+'"]';
   if($(campo).tagName==='SELECT')escolher(campo,v);
   else $(campo).value=v;
  }
 };
 const enviar=()=> $('form').onsubmit({preventDefault(){}});
 return {$,escolher,gravar:enviar,preencher,gravacoes,copias,controle};
}

test('Conteúdo abre sem gravar, expõe as cinco marcas e permite cancelar um rascunho',()=>{
 const { $,gravacoes,copias,controle }=montar();
 assert.deepEqual([...$('.mc-marca').options].map(o=>o.textContent),['Todas as marcas','Léo Gonçalves (Marca Pessoal)','Impresilk','Fortemais','Domo','MinasLab']);
 assert.equal($('.mc-marca').value,'domo');
 assert.ok(controle.podeAtualizar());
 assert.match($('.mc-posts').textContent,/Nenhum post/);
 assert.match($('.mc-campanhas').textContent,/Nenhuma campanha/);
 $('[data-novo=posts]').click();
 assert.equal(controle.podeAtualizar(),false);
 assert.deepEqual([...$('[name=canal]').options].slice(1).map(o=>o.value),['Instagram','LinkedIn','YouTube','Site']);
 assert.equal($('[name=data]').value,'2026-12-13');
 $('.mc-acoes button').click();
 assert.ok(controle.podeAtualizar());
 assert.deepEqual([gravacoes.length,copias.length],[0,0]);
});

test('Conteúdo cria, edita e muda o status até Publicado sem duplicar o post ou modificar a base recebida',async()=>{
 const dados=base(),{ $,preencher,gravar,escolher,gravacoes }=montar({dados});
 $('[data-novo=posts]').click();
 preencher({empresa:'leo',canal:'Instagram',titulo:'  Tema <b>sem HTML</b>  ',responsavel:'Equipe',data:'2026-12-14'});
 await gravar();
 const salvo=gravacoes[0].posts[0];
 assert.match(salvo.id,/^[a-f0-9-]{36}$/);
 assert.equal(salvo.titulo,'Tema <b>sem HTML</b>');
 assert.equal($('.mc-marca').value,'leo');
 assert.equal($('.mc-posts strong b'),null);
 assert.equal($('.mc-status').value,'Ideia');
 $('.mc-editar').click();
 preencher({titulo:'Novo tema',canal:'LinkedIn',status:'Produção'});await gravar();
 assert.equal($('.mc-status').value,'Produção');
 await escolher('.mc-status','Publicado');
 assert.equal($('.mc-historico .mc-status').value,'Publicado');
 assert.deepEqual(gravacoes[2].posts,[{...salvo,titulo:'Novo tema',canal:'LinkedIn',status:'Publicado'}]);
 assert.deepEqual(gravacoes[2].metas,dados.metas);
 assert.deepEqual(dados,base());
});

test('Campanhas distinguem valor ausente, orçamento zero, valor em reais e meta a confirmar editável',async()=>{
 const {$,preencher,gravar,gravacoes,escolher}=montar();
 $('[data-novo=campanhas]').click();
 preencher({nome:'Campanha',canal:'YouTube',real:'0',status:'Ativa'});
 await gravar();
 assert.equal(gravacoes[0].campanhas[0].previsto,null);
 assert.equal(gravacoes[0].campanhas[0].real,0);
 assert.equal(gravacoes[0].campanhas[0].meta,'');
 assert.equal($('.mc-orc').textContent.match(/A confirmar/g).length,2);
 assert.match($('.mc-orc').textContent,/R\$\s*0,00/);
 $('.mc-editar').click();
 preencher({previsto:'1.200,75',meta:'Participação',real:'-1'});
 await gravar();
 assert.equal(gravacoes.length,1);
 assert.match($('[role=alert]').textContent,/não negativo/);
 preencher({real:'0,20'});await gravar();
 assert.equal(gravacoes[1].campanhas.length,1);
 assert.equal(gravacoes[1].campanhas[0].previsto,1200.75);
 assert.equal(gravacoes[1].campanhas[0].real,.20);
 assert.equal($('.mc-orc div:last-child dd').textContent,'Participação');
 await escolher('.mc-status','Encerrada');
 assert.equal($('.mc-historico .mc-status').value,'Encerrada');
});

test('Aurora só copia por ação explícita, separa métricas da marca e omite publicados',async()=>{
 const dados={...base(),posts:[post({titulo:'Mais tarde',data:'2026-12-16'}),post({titulo:'Antes',data:'2026-12-12'}),post({titulo:'Concluído',status:'Publicado'}),post({empresa:'leo',titulo:'Pessoal'})]};
 const {$,escolher,gravacoes,copias}=montar({dados});
 assert.equal(copias.length,0);
 const previa=$('.mc-previa textarea').value;
 assert.match(previa,/Visitantes/);
 await $('.mc-copiar').onclick();
 assert.equal(copias[0],previa);
 assert.match(copias[0],/Domo · Indicadores da semana · 07\/12\/2026 a 13\/12\/2026/);
 assert.match(copias[0],/Visitantes · indisponível/);
 assert.match(copias[0],/Dados em processamento/);
 assert.match(copias[0],/em atraso.*Antes.*Equipe.*Ideia\n.*Mais tarde/);
 assert.doesNotMatch(copias[0],/Concluído|Pessoal/);
 escolher('.mc-marca','leo');await $('.mc-copiar').onclick();
 assert.match(copias[1],/Léo Gonçalves.*Pessoal/);
 assert.doesNotMatch(copias[1],/Domo|Visitantes|Mais tarde/);
 escolher('.mc-marca','');await $('.mc-copiar').onclick();
 assert.match(copias[2],/Domo · Indicadores da semana/);
 assert.match(copias[2],/Léo Gonçalves.*Pessoal/);
 assert.deepEqual(gravacoes,[]);
});

test('Aurora permite cópia manual quando o navegador bloqueia a área de transferência',async()=>{
 const {$}=montar({copiar:()=>Promise.reject(new Error())});
 await $('.mc-copiar').onclick();
 assert.equal($('.mc-previa').open,true);
 assert.match($('textarea').value,/Nenhum post pendente/);
 assert.match($('.mc-aviso').textContent,/manualmente/);
});

test('Conflitos preservam o rascunho e duas confirmações simultâneas fazem uma só gravação',async()=>{
 let falhar;
 const {$,gravar,preencher,gravacoes,controle}=montar({salvar:()=>new Promise((_,rejeitar)=>{falhar=rejeitar})});
 $('[data-novo=posts]').click();
 preencher({titulo:'Texto',responsavel:'Equipe',canal:'Site'});
 const primeiro=gravar();await gravar();
 assert.equal(gravacoes.length,1);
 assert.equal(controle.podeAtualizar(),false);
 falhar(Error('Conflito de versão'));await primeiro;
 assert.match($('[role=alert]').textContent,/releia/);
 assert.equal($('[name=titulo]').value,'Texto');
 assert.equal($('form button[type=submit]').disabled,false);
});

test('Mudança rápida de status sem confirmação volta ao valor anterior',async()=>{
 const {$,escolher,controle}=montar({dados:{...base(),posts:[post()]},salvar:async()=>{throw Error('Mensagem interna')}});
 await escolher('.mc-status','Produção');
 assert.equal($('.mc-status').value,'Ideia');
 assert.match($('.mc-aviso').textContent,/confirmar/);
 assert.doesNotMatch($('.mc-aviso').textContent,/Mensagem interna/);
 assert.equal(controle.podeAtualizar(),true);
});
