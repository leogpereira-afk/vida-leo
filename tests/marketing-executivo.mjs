import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {lerMarketing,resumirMarketing} from '../supabase/functions/leo-sync/marketing.mjs';
import {preservarHistoricoGA4} from '../supabase/functions/leo-sync/marketing-ga4-contatos.mjs';

function ambiente(search='?mkt=domo&manter=1'){
 const {document}=parseHTML('<html><body><main></main></body></html>');
 const location={pathname:'/vida-leo/',search};
 const history={replaceState(s,_,u){location.search=u.slice(u.indexOf('?'),u.indexOf('#'))}};
 const ctx=vm.createContext({document,console,Date,URL,URLSearchParams,location,history});
 for(const f of ['marketing-conteudo','marketing-fortemais','marketing']){
  vm.runInContext(readFileSync(new URL('../publico/'+f+'.js',import.meta.url),'utf8'),ctx);
 }
 const el=document.querySelector('main');
 return {el,location,app:ctx.LeoMarketing,m:ctx.LeoFortemaisMarketing,q:s=>el.querySelector(s),todos:s=>[...el.querySelectorAll(s)]};
}
const esperar=()=>new Promise(resolve=>setImmediate(resolve));
const periodo={inicio:'2026-12-04',fim:'2026-12-10',completo:true,id:'semana'};
const anterior={inicio:'2026-11-27',fim:'2026-12-03',completo:true,id:'anterior'};
function fonte(id,metricas,moeda){
 return {id,estado:'ok',moeda,periodos:[{...periodo,metricas,tabelas:{},serie:[]}]};
}

test('Resumo calcula somente intervalos idênticos, preserva zeros e não usa conversões como contatos',()=>{
 const {m}=ambiente();
 const site=fonte('ga4',{usuarios:0}),perfil=fonte('perfil',{cliques_site:2,ligacoes:0});
 const google=fonte('google_ads',{gasto:0.1,conversoes:1},'BRL');
 const meta=fonte('meta_ads',{gasto:0.2,leads:2},'BRL');
 const calcular=()=>m.calcular([site,perfil,google,meta],periodo);
 assert.equal(calcular().visitantes.n,0);
 assert.equal(calcular().cliques.n,2);
 assert.equal(calcular().investimento.n,0.3);
 assert.equal(calcular().custo.n,0.1);
 meta.periodos[0].metricas.leads=0;
 assert.equal(calcular().custo,null);
 meta.moeda='USD';
 assert.equal(calcular().investimento,null);
 meta.periodos[0].inicio=anterior.inicio;
 assert.match(calcular().investimento.nota,/Parcial/);
 assert.equal(calcular().investimento.confiavel,false);
 perfil.periodos[0].metricas.ligacoes=null;
 assert.equal(calcular().cliques,null);
 assert.equal(m.calcular([site],anterior).visitantes,null);
});

test('Semáforo respeita limites, metas mínimas, recuperação e dados insuficientes',()=>{
 const {semaforo}=ambiente().m;
 const ok=n=>({n,confiavel:true});
 const cor=(k,a,b,meta,p=periodo)=>semaforo(k,a,b,meta,p)[0];
 assert.equal(semaforo('visitantes',ok(1),null,null,periodo)[1],'Meta a confirmar');
 assert.equal(cor('visitantes',ok(3),ok(3),3),'verde');
 assert.equal(cor('cliques',ok(2),ok(1),3),'amarelo');
 assert.equal(cor('cliques',ok(2),ok(3),3),'vermelho');
 assert.equal(cor('investimento',ok(0),null,0),'verde');
 assert.equal(cor('custo',ok(2),ok(4),1),'amarelo');
 assert.equal(cor('investimento',ok(2),ok(2),1),'vermelho');
 assert.equal(cor('investimento',{...ok(1),moeda:'USD'},null,2),'neutro');
 assert.equal(cor('cliques',{n:2,confiavel:false},null,2),'neutro');
 assert.equal(cor('visitantes',ok(2),null,2,{...periodo,inicio:anterior.inicio}),'neutro');
});

test('Empresa, URL, skeleton e releitura sem coletar ou descartar rascunho',async()=>{
 const {app,el,q,todos,location}=ambiente();
 const filtro={marketingEmpresa:'fortemais'},acoes=[];
 const api=async(_,b)=>{
  acoes.push(b.acao);
  if(b.acao==='marketingPainel')return resumirMarketing(b.empresa,[]);
  return {ok:true,versao:0,dados:b.acao==='marketingCadastros'?{}:{posts:[],campanhas:[],metas:{}}};
 };
 const painel=app.montar(el,{filtro,api});
 assert.ok(q('.mkt-esqueleto'));
 assert.equal(q('[data-indicador]'),null);
 await esperar();
 assert.equal(filtro.marketingEmpresa,'domo');
 assert.equal(todos('[data-empresa] option').length,4);
 assert.equal(todos('[data-sinal="neutro"]').length,4);
 assert.equal(q('.mkt-esqueleto'),null);
 assert.equal(q('[data-atualizar]').textContent,'Reler dados');
 assert.doesNotMatch(el.textContent,/Coletar agora|Atualizar leitura/);
 q('[data-metas]').onclick();
 assert.equal(painel.podeAtualizar(),false);
 const alvo={value:'impresilk'};
 q('[data-empresa]').onchange({target:alvo});
 assert.equal(alvo.value,'domo');
 q('[data-fechar-metas]').onclick();
 q('[data-empresa]').onchange({target:{value:'impresilk'}});
 await esperar();
 assert.equal(filtro.marketingEmpresa,'impresilk');
 assert.match(location.search,/mkt=impresilk&manter=1/);
 q('[data-aba="admin"]').onclick();
 assert.equal(todos('.mkt-acessos li').length,3);
 assert.ok(q('.mkt-cadastro'));
 await painel.atualizar();
 assert.ok(q('.mkt-acessos'));
 assert.ok(acoes.every(a=>['marketingPainel','marketingCadastros','marketingConteudo'].includes(a)));
});

test('O seletor libera apenas empresas com canal confirmado, inclusive em links diretos',async()=>{
 for(const ativo of [false,true]){
  const {app,el,q,location}=ambiente('?mkt=diamond');
  const api=async(_,b)=>b.acao==='marketingPainel'?resumirMarketing(b.empresa,[]):{
   ok:true,versao:1,dados:{diamond:{site:{ativo,url:'https://example.invalid/'}},bosques:{site:{ativo:false}}}};
  app.montar(el,{api});
  await esperar();
  assert.equal(!!q('[data-empresa] option[value="diamond"]'),ativo);
  assert.equal(q('[data-empresa] option[value="bosques"]'),null);
  assert.equal(location.search,ativo?'?mkt=diamond':'?mkt=fortemais');
  assert.equal(!!q('[data-extras] a'),ativo);
 }
});

test('Um único período por data para os canais, aviso só das fontes antigas e metas versionadas',async()=>{
 const {app,el,q,todos}=ambiente();
 const r=resumirMarketing('domo',[]);
 const [site,busca,perfil]=r.detalhe.fontes;
 const dados={posts:[],campanhas:[],metas:{minaslab:{cliques:1}}};
 Object.assign(site,fonte('ga4',{usuarios:2}),{coletadoEm:'2026-12-10T12:00:00Z'});
 site.periodos.push({...anterior,metricas:{usuarios:1},tabelas:{},serie:[]});
 Object.assign(perfil,fonte('perfil',{ligacoes:1,cliques_site:2}));
 perfil.periodos[0].id='outra-chave';
 busca.atrasado=perfil.atrasado=true;
 let escrita;
 const api=async(_,b)=>{
  if(b.acao==='marketingPainel')return r;
  if(b.acao==='marketingConteudoSalvar'){escrita=b;return {ok:true,versao:3,dados:b.dados}}
  return {ok:true,versao:2,dados:b.acao==='marketingCadastros'?{}:dados};
 };
 app.montar(el,{api});
 await esperar();
 assert.match(q('.mkt-titulo').textContent,/09:00/);
 assert.equal(todos('[data-periodo]').length,1);
 assert.equal(todos('[data-periodo] option').length,2);
 assert.equal(todos('.mkt-antigas').length,1);
 assert.match(q('.mkt-antigas').textContent,/Busca/);
 assert.doesNotMatch(q('.mkt-antigas').textContent,/Instagram/);
 assert.equal(q('[data-indicador="cliques"] strong').textContent,'3');
 assert.ok(todos('.mkt-compacto').length>=6);
 for(const canal of todos('.mkt-compacto')){
  assert.equal(canal.querySelector('.fmkt-kpis').children.length,2);
  assert.ok(canal.querySelector('details.mkt-mais:not([open])'));
 }
 q('[data-metas]').onclick();
 q('[name="visitantes"]').value='2';
 await q('.mkt-metas').onsubmit({preventDefault(){}});
 assert.equal(escrita.versao,2);
 assert.equal(escrita.dados.metas.domo.custo,null);
 assert.equal(escrita.dados.metas.minaslab.cliques,1);
 assert.equal(q('[data-indicador="visitantes"]').dataset.sinal,'verde');
 const seletor=q('[data-periodo]');
 Object.defineProperty(seletor,'value',{value:anterior.id});
 seletor.onchange();
 assert.equal(q('[data-indicador="visitantes"] strong').textContent,'1');
 assert.equal(q('[data-indicador="cliques"] strong').textContent,'—');
 q('[data-aba="ga4"]').onclick();
 assert.equal(q('[data-periodo] option[selected]').value,anterior.id);
});

test('Status da última tentativa é projetado sem dados do provedor, nem data falsa de coleta',async()=>{
 const sb={from(tabela){
  assert.equal(tabela,'painel_cache');
  return {select(){return this},in(c,chaves){
   assert.ok(chaves.includes('leo_marketing_domo_cron'));
   return {data:[{chave:'leo_marketing_domo_cron',valor:{empresa:'domo',fontes:{
    ga4:{estado:'reconectar',tentativaEm:'2026-12-10T10:00:00Z',bruto:'NUNCA_EXIBIR'}
   }}}]};
  }};
 }};
 const d=await lerMarketing(sb,'domo',Date.parse('2026-12-10T11:00:00Z'),{comColeta:true});
 const f=d.detalhe.fontes.find(x=>x.id==='ga4');
 assert.equal(f.coleta.mensagem,'Reconectar na Administração');
 assert.equal(f.coletadoEm,null);
 assert.doesNotMatch(JSON.stringify(d),/NUNCA_EXIBIR/);
});

test('Ao reconectar GA4 sem medição opt-in, manter a data do último contato só do mesmo site',()=>{
 const dado={empresa:'domo',identidade:{site:'example.invalid'},periodos:[]};
 const anterior={...dado,contatos:{estado:'ok',coletadoEm:'2026-12-03T12:00:00Z',periodo}};
 const nova={...dado,coletadoEm:'2026-12-10T12:00:00Z'};
 const r=preservarHistoricoGA4(nova,anterior);
 assert.equal(r.contatos.estado,'aguardando_configuracao');
 assert.equal(r.contatos.ultimaLeituraConfirmada,true);
 assert.equal(r.contatos.coletadoEm,anterior.contatos.coletadoEm);
 assert.equal(preservarHistoricoGA4({...nova,identidade:{site:'other.invalid'}},anterior).contatos,undefined);
});
