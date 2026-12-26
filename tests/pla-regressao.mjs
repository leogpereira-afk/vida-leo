import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {regressao,revisarResposta} from '../supabase/functions/leo-placas-pla/regressao.mjs';
import {perfis,passagem} from '../publico/placas/crm-ui.mjs';
import '../publico/placas/operacao.js';
const {minutosUteis,painel}=globalThis.PDOperacao;

test('36 situações isoladas exercitam o motor e os itens sem gravar ou enviar',()=>{
  const resultado=regressao();
  assert.equal(resultado.casos.length,36);
  assert.equal(resultado.aprovados,36,JSON.stringify(resultado.casos.filter(x=>x.erros.length)));
  assert.equal(resultado.casos[18].resposta.includes('Versão 2'),true);
  assert.deepEqual(regressao(),resultado);
});
test('O verificador acusa cada proibição, preserva o prazo de preparo e só exige identidade na abertura',()=>{
  for(const texto of ['2mm','15 × 15 cm','🙂','imperdível','ótimíssimo','R$ 100','frete grátis','custa 20 reais','chega em dois dias','Aumente as vendas','Produção liberada','Pagamento confirmado','Vamos produzir']){
    assert.ok(revisarResposta(texto,false).length,texto);
  }
  assert.equal(revisarResposta('Olá!').length,1);
  assert.deepEqual(revisarResposta('A referência é de 3 dias úteis de preparo.',false),[]);
});
test('Não existe gerador legado nem chamada ao conteúdo antigo',()=>{
  const dir=new URL('../publico/placas/',import.meta.url);
  assert.equal(existsSync(new URL('gerar.js',dir)),false);
  const central=readFileSync(new URL('central.js',dir),'utf8');
  assert.doesNotMatch(central,/leo-placas-comercial/);
  assert.match(central,/leo-placas-plano-3mm/);
  const antigo=readFileSync(new URL('../supabase/functions/leo-placas-comercial/index.ts',import.meta.url),'utf8');
  assert.match(antigo,/410:401/);assert.doesNotMatch(antigo,/102 variações|2 mm|Mubi|base64/);
});
test('Tempo útil de Brasília, reentrada e saldos comerciais sem contar devolução total',()=>{
  const inicio='2026-12-25T20:50:00Z',agora='2026-12-28T11:10:00Z';
  assert.equal(minutosUteis(inicio,agora),20);
  assert.equal(minutosUteis(null,agora),null);
  assert.equal(minutosUteis('2026-12-26T14:00:00Z','2026-12-27T15:00:00Z'),0);
  const o={ref:'AT-1',fase:'Atendimento humano',canal:'WhatsApp',palavra:'PISO',segmento:'Pisos',linhas:[]};
  const prop={...o,fase:'Proposta em análise',proximo:'Aguardar retorno'};
  const venda={...o,fase:'Fechado',pedido:'P-1',pago:true};
  const e={revisao:8,crm_oportunidades:[o,{...o,ref:'AT-2',canal:'Instagram Direct'},
    {...o,ref:'AT-3'},{...o,ref:'AT-4'},...['5','6','7','8'].map(n=>({...prop,ref:'AT-'+n})),
    {...venda,ref:'AT-9'},{...venda,ref:'AT-10',pedido:'P-2'},{...prop,ref:'AT-11',aceita:true}],
    itens_por_pedido:[{ref:'AT-9',pagas:2,devolvidas:1},{ref:'AT-10',pagas:1,devolvidas:1}]};
  const rel={revisao:8,agora,fluxo:e.crm_oportunidades.map(({ref},i)=>({ref,espera:i===2?null:inicio,assumida:i===3?agora:null,
    atividade:i===6?null:new Date(Date.parse(agora)-([0,0,0,0,72,24,0,23,72,72,72][i]*3600000)).toISOString()}))};
  const p=painel(e,rel);
  assert.deepEqual(p.fila.map(l=>l.passou),[true,false,false]);assert.equal(p.assumidas.length,1);
  assert.equal(p.fila[2].minutos,null);
  assert.deepEqual(p.retornos.map(l=>l.horas),[72,24]);
  assert.deepEqual(p.ranking,[{chave:'PISO · Pisos',abertas:5,fechados:1}]);
  assert.throws(()=>painel(e,{...rel,revisao:7}));
});
test('Dez perfis e exceções separam os dois tamanhos, sem inventar um pacote maior',()=>{
  for(const lado of [30,40])for(let qtd=1;qtd<=5;qtd++){
    const [p]=perfis([{sku:'PDP12-'+lado,qtd}]);assert.ok(p.perfil);assert.equal(p.qtd,qtd);assert.equal(p.lado,lado);
  }
  const misto=perfis([{sku:'KIT09-30',qtd:2},{sku:'PDP12-30',qtd:1},{sku:'KIT12-40',qtd:2}]);
  assert.deepEqual(misto.map(p=>p.qtd),[5,6]);assert.equal(misto[1].perfil,null);
  for(const l of [{sku:'PDP12-15',qtd:1},{sku:'KIT09-40',qtd:1.5},{sku:'PDP12-30',qtd:1,espessura:2}])assert.throws(()=>perfis([l]));
});
test('PCP só monta o texto com as três conferências e a mesma versão integralmente paga',()=>{
  const i={sku:'KIT09-40',pagas:2,devolvidas:0,ref:'AT-7',pedido:'P-1',versao:1,fechamento:'WhatsApp',dataPagamento:'2026-12-26'};
  const o={...i,aceita:true,pago:true,fase:'Conferência financeira',linhas:[{sku:i.sku,qtd:2}],pendentes:[]};
  assert.match(passagem(o,[i],3,true).texto,/2 × KIT09-40.*\nSeparação.*PDP12-40.*PDP04-40.*\n.*\n.*não autoriza/s);
  for(const sinal of [{pago:false},{bloqueio:'Revisar'},{pendentes:[i]},{fase:'Cancelado'},{versao:2},{aceita:false}])
    assert.equal(passagem({...o,...sinal},[i],3,true).texto,'');
  for(const divergencia of [{pagas:1},{devolvidas:1},{versao:3},{pedido:'P-2'},{sku:'PDP04-30'}])
    assert.equal(passagem(o,[{...i,...divergencia}],3,true).texto,'');
  for(const medida of [null,2,0,3.5])assert.equal(passagem(o,[i],medida,true).texto,'');
  assert.equal(passagem(o,[i],3,false).texto,'');
});
