import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {parseHTML} from 'linkedom';
import {catalogo_skus} from '../publico/placas/crm-catalogo.mjs';
import {inicial} from '../publico/placas/crm-dominio.mjs';
import {placasFixture} from './helpers/placas-fixture.mjs';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const status=()=>({motor:'Classificação local',canais:[
  {id:'wa',habilitado:true,pausado:false,reservadas:1,limite:1000,recebidas:2,enviadas:1,pendentes:1,ultima:'2026-12-26T13:15:00.000Z',pendencias:[]},
  {id:'ig',habilitado:false,pausado:true,recebidas:0,enviadas:0,pendentes:0,ultima:null,pendencias:['Autorizar o Instagram']}
]});
const simulado={turnos:[{entrada:'KIT09',resposta:'Revisar <script>teste</script>'}],
  ficha:{canal:'WhatsApp',segmento:'Pisos',fase:'Em definição',proximo:'Conferir',responsavel:'Comercial',linhas:[{sku:'KIT09-40',qtd:2}]},humano:false};

function tela(t,retorno,area='',estado=inicial()){
  let sair;
  t.after(()=>sair?.());
  const {document,HTMLElement}=parseHTML('<html><body></body></html>');
  for(const [nome,fn] of Object.entries({showModal(){this.open=true},close(){this.open=false},scrollIntoView(){},focus(){}})){
    const anterior=Object.getOwnPropertyDescriptor(HTMLElement.prototype,nome);
    t.after(()=>anterior?Object.defineProperty(HTMLElement.prototype,nome,anterior):delete HTMLElement.prototype[nome]);
    Object.defineProperty(HTMLElement.prototype,nome,{value:fn,configurable:true});
  }
  const chamadas=[],outros=[],emp={id:'1',nome:'Impresilk'};
  const ctx=createContext({document,URL,URLSearchParams,structuredClone,clearTimeout,clearInterval,setInterval:()=>0,
    E:{},empresaCnpjChave:()=>'',normaliza:v=>String(v||'').toLowerCase(),temSessao:()=>!!ctx.sessao,pegaToken:()=>ctx.sessao,
    sessao:'sessao-exemplo',empresaPorId:()=>emp,filtro:{empresaId:'1'},location:{search:area},
    API_SYNC:'https://central.invalid/functions/v1/leo-sync',AbortSignal,
    fetch:async(url,op)=>{
      const corpo=JSON.parse(op.body);
      if(url.href!=='https://central.invalid/functions/v1/leo-placas-pla/admin'){
        outros.push(corpo);
        return Response.json(estado);
      }
      chamadas.push({corpo,op});
      return Response.json(await retorno(corpo));
    }
  });
  for(const nome of ['modelo','operacao','app','desempenho','central']){
    const fonte=readFileSync(new URL('../publico/placas/'+nome+'.js',import.meta.url),'utf8');
    runInContext(fonte,ctx);
  }
  ctx.PDArquivos.obter=()=>({then:fn=>fn(ctx.PDOperacao.catalogo(placasFixture(ctx.PDModelo),catalogo_skus))});
  const abrir=ctx.PDApp.abrir;
  let operacao;
  ctx.PDApp.abrir=op=>{operacao=op;return abrir(op)};
  sair=ctx.PDCentral.abrir(emp);
  const root=document.querySelector('#pd-painel').shadowRoot;
  const q=s=>root.querySelector(s);
  const clicar=async s=>{assert.ok(q(s),s);q(s).click();await tick()};
  return {q,clicar,chamadas,outros,operacao,ctx};
}

test('Comando consulta apenas status e fila. Atendimento IA só permite pausar um canal habilitado',async t=>{
  const situacao=status();
  const {q,clicar,chamadas,outros}=tela(t,corpo=>{
    if(corpo.acao==='pausar')situacao.canais[0].pausado=true;
    if(corpo.acao==='retomar')situacao.canais[0].pausado=false;
    return situacao;
  });
  await tick();
  assert.deepEqual(chamadas.map(c=>c.corpo.acao),['status','painel']);
  assert.match(q('[data-canais]').textContent,/WhatsApp.*Ativo.*Instagram.*Configuração pendente.*999/s);
  assert.equal(q('nav .pd-grupo').querySelectorAll('button').length,3);
  assert.equal(q('nav .pd-mais').querySelectorAll('button').length,9);
  await clicar('main [data-acao=aba][data-valor="3"]');
  assert.deepEqual(chamadas[0].corpo,{acao:'status'});
  assert.equal(chamadas[0].op.cache,'no-store');
  assert.equal(chamadas[0].op.headers.Authorization,'Bearer sessao-exemplo');
  assert.match(q('[data-pla-canal=wa]').textContent,/10:15/);
  assert.match(q('[data-pla-canal=ig]').textContent,/Autorizar o Instagram/);
  assert.equal(q('[data-pla-canal=ig] [data-pla-alterar]'),null);
  await clicar('[data-pla-canal=wa] [data-pla-alterar]');
  assert.deepEqual(chamadas.at(-1).corpo,{acao:'pausar',canal:'wa'});
  assert.match(q('[data-pla-canal=wa]').textContent,/Pausado/);
  await clicar('[data-pla-canal=wa] [data-pla-alterar]');
  assert.deepEqual(chamadas.at(-1).corpo,{acao:'retomar',canal:'wa'});
  assert.deepEqual(outros,[{acao:'placasCrm'}]);
});

test('Simulação usa só canal e exemplo, mostra a ficha e não transmite a mensagem de treino',async t=>{
  const s=status();s.canais[0]={...s.canais[0],recebidas:0,enviadas:0,ultima:null};
  const {q,clicar,chamadas,outros,operacao}=tela(t,c=>c.acao==='status'?s:simulado,'?area=pla');
  await tick();
  assert.match(q('[data-pla-canal=wa]').textContent,/Aguardando/);
  q('[name=pergunta]').value='mensagem de treino privada';
  await clicar('[data-pla-exemplo=kit]');
  assert.deepEqual(chamadas.at(-1).corpo,{acao:'simular',canal:'wa',exemplo:'kit'});
  assert.match(q('#pla-resultado').textContent,/KIT09-40/);
  assert.equal(q('#pla-resultado script'),null);
  assert.equal(outros.length,0);
  await assert.rejects(operacao.pla('simular',{canal:'wa',exemplo:'kit',mensagem:'proibida'}));
  await assert.rejects(operacao.pla('desconhecida'));
  assert.equal(chamadas.length,2);
});

test('Erro, sessão expirada ou resposta inválida nunca anunciam atendimento ativo',async t=>{
  const {q,ctx,operacao,chamadas}=tela(t,()=>({motor:'teste',canais:[]}), '?area=pla');
  await tick();
  assert.ok(q('#pla-status [role=alert]'));
  assert.equal(q('[data-pla-alterar]'),null);
  ctx.sessao='';
  await assert.rejects(operacao.pla('status'));
  assert.equal(chamadas.length,1);
});

test('Status tardio não substitui a tela de canais nem grava na Central',async t=>{
  let liberar;
  const {q,clicar,chamadas}=tela(t,()=>new Promise(r=>liberar=r),'?area=pla');
  await clicar('nav [data-valor="4"]');
  liberar(status());await tick();
  assert.ok(q('#canais'));
  assert.equal(q('#pla-status'),null);
  assert.equal(chamadas.length,1);
});

test('Saldo conservador, alerta antecipado e bloqueio de retomada só no WhatsApp',async t=>{
  const s=status(),wa=s.canais[0];
  Object.assign(wa,{reservadas:900,limite:1000,pausado:true});
  const {q,clicar,chamadas}=tela(t,()=>s,'?area=pla');
  await tick();
  assert.equal(q('progress').getAttribute('value'),'900');
  assert.match(q('[data-pla-saldo]').textContent,/Restam 100 tentativas/);
  assert.ok(q('[data-pla-alterar]'));
  assert.ok(q('[data-pla-canal=ig] [data-acao=cotacoes]'));
  assert.equal(q('[data-pla-canal=ig] progress'),null);
  wa.reservadas=1000;
  await clicar('[data-pla-atualizar]');
  assert.match(q('[data-pla-saldo]').textContent,/Limite atingido/);
  assert.equal(q('[data-pla-alterar]'),null);
  delete wa.reservadas;  await clicar('[data-pla-atualizar]');  assert.equal(q('[data-pla-alterar]'),null);  wa.reservadas=-1;
  await clicar('[data-pla-atualizar]');
  assert.match(q('[data-pla-saldo]').textContent,/indisponível/);
  assert.equal(q('[data-pla-alterar]'),null);
  assert.ok(chamadas.every(x=>x.corpo.acao==='status'));
});

test('Simulação converte unidades comerciais nas placas da produção',async t=>{
  const {q,clicar}=tela(t,c=>c.acao==='status'?status():simulado,'?area=pla');
  await tick();await clicar('[data-pla-exemplo=kit]');
  assert.match(q('#pla-resultado').textContent,/4 placas/);
  assert.match(q('#pla-resultado').textContent,/2 × PDP12-40/);
  assert.match(q('#pla-resultado').textContent,/2 × PDP04-40/);
});

test('Roteiro mostra o resultado do servidor com falha explícita e sem salvar uma ficha',async t=>{
  const casos=Array.from({length:36},(_,i)=>({id:i+1,entrada:'<script>oi</script>',resposta:'Teste',erros:i===3?['Conferir exposição']:[]}));
  const {q,clicar,chamadas,outros}=tela(t,c=>c.acao==='status'?status():{casos,aprovados:36},'?area=pla');
  await tick();await clicar('[data-testar-pla]');
  assert.match(q('#pla-testes').textContent,/35 de 36 aprovados.*Conferir exposição/s);
  assert.equal(q('#pla-testes script'),null);
  assert.deepEqual(chamadas.map(c=>c.corpo.acao),['status','regressao']);
  assert.deepEqual(outros,[]);
});

test('Assumir desativa repetição, não envia e deixa o texto selecionável quando não há área de transferência',async t=>{
  const o={ref:'AT-1',canal:'WhatsApp',fase:'Atendimento humano',versao:1,evento:'EV-1',
    entrada:'2026-12-26',pendentes:[],linhas:[],responsavel:'Financeiro',proximo:'Revisar divergência'};
  const e={...inicial(),crm_oportunidades:[o],revisao:2};
  const rel={agora:'2026-12-28T11:30Z',revisao:2,fluxo:[{ref:'AT-1',espera:'2026-12-28T11:01Z'}]};
  const {q,clicar,chamadas,outros}=tela(t,c=>{
    if(c.acao==='status')return status();
    if(c.acao==='painel')return rel;
    if(c.acao==='assumir'){rel.fluxo[0].assumida=rel.agora;return {ok:true}}
    throw Error('operação inesperada');
  },'',e);
  await tick();await tick();
  assert.match(q('[data-equipe]').textContent,/29 min \/ 15 min/);
  await clicar('button[data-operar=assumir]');await tick();
  assert.match(q('.editor').textContent,/financeira/);
  assert.equal(q('[data-operar=assumir]'),null);
  assert.ok(q('[data-operar=assumidas]'));
  assert.deepEqual(chamadas.filter(c=>c.corpo.acao==='assumir').map(c=>c.corpo),
    [{acao:'assumir',ref:o.ref,versao:1,fase:o.fase,evento:o.evento,revisao:2}]);
  assert.ok(outros.every(c=>Object.keys(c).length===1&&c.acao==='placasCrm'));
});
