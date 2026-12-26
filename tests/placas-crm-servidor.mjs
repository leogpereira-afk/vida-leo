import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {atenderPlacasCrm} from '../supabase/functions/leo-sync/placas-crm.mjs';
import {catalogo_skus} from '../publico/placas/crm-catalogo.mjs';

const dono = {sub:'DONO', papel:'dono', uso:''};
const leitura = {acao:'placasCrm'};
const comando = {...leitura, revisao:0, comando:{tipo:'exemplo'}};
const inicial = {revisao:0, crm_oportunidades:[], itens_por_pedido:[], eventos:[]};
const alterado = {...inicial, revisao:1, eventos:[{id:'EV-1', ref:'AT-1', canal:'WhatsApp', referenciaCanal:'WA-1'}]};
const executar = (corpo, banco, aplicar = () => alterado, sessao = dono) =>
  atenderPlacasCrm(corpo, sessao, 'dono', banco, aplicar, {'Access-Control-Allow-Origin':'*'});

function bancoSimulado() {
  let estado = inicial;
  return {
    chamadas:[],
    async rpc(nome, dados) {
      this.chamadas.push({nome, dados});
      if (nome === 'leo_placas_crm_ler') return {data:structuredClone(estado)};
      assert.equal(nome, 'leo_placas_crm_salvar');
      if (dados.p_revisao !== estado.revisao) return {data:false};
      estado = dados.p_estado;
      return {data:true};
    }
  };
}

test('CRM privado recusa crachás de terceiro e de OAuth antes de consultar', async () => {
  const banco = bancoSimulado();
  for (const sessao of [null, {...dono,sub:'outra'}, {...dono,papel:'equipe'}, {...dono,uso:'strava-state'}]) {
    for (const corpo of [leitura, comando]) {
      const r = await executar(corpo, banco, undefined, sessao);
      assert.equal(r.status, 401);
      assert.equal(r.headers.get('Cache-Control'), 'no-store');
    }
  }
  assert.deepEqual(banco.chamadas, []);
});

test('CRM não aceita substituição do estado ou envelopes incompletos', async () => {
  const banco = bancoSimulado();
  for (const corpo of [{...leitura,...alterado}, {...comando,dados:alterado}, {...leitura,comando:{}},
    {...comando,revisao:-1}, {...comando,revisao:'0'}, {...comando,comando:[]}, {...comando,acao:'outra'}]) {
    const r = await executar(corpo, banco);
    assert.equal(r.status, 400);
  }
  assert.deepEqual(banco.chamadas, []);
});

test('CRM lê e salva somente o resultado do domínio, sem cache ou gravação no estado geral', async () => {
  const banco = bancoSimulado();
  const r = await executar(comando, banco, (atual, instrucao) => {
    assert.deepEqual(atual, inicial);
    assert.deepEqual(instrucao, comando.comando);
    return alterado;
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await r.json(), alterado);
  assert.deepEqual(banco.chamadas, [
    {nome:'leo_placas_crm_ler',dados:undefined},
    {nome:'leo_placas_crm_salvar',dados:{p_revisao:0,p_estado:alterado}}
  ]);
  assert.deepEqual(await (await executar(leitura,banco)).json(), alterado);
  assert.equal((await executar(comando, banco)).status, 409);
  assert.equal(banco.chamadas.filter(c => c.nome.endsWith('_salvar')).length, 1);
});

test('CRM devolve conflito quando outra sessão gravou após a leitura', async () => {
  const banco = bancoSimulado();
  const respostas = await Promise.all([executar(comando,banco),executar(comando,banco)]);
  assert.deepEqual(respostas.map(r=>r.status).sort(), [200,409]);
  assert.equal(banco.chamadas.filter(c=>c.nome.endsWith('_salvar')).length, 2);
});

test('CRM não divulga erros internos nem grava um comando rejeitado', async () => {
  const banco = bancoSimulado();
  const falhar = () => {throw Error('conteúdo privado');};
  const invalido = await executar(comando, banco, falhar);
  assert.equal(invalido.status, 422);
  assert.doesNotMatch(await invalido.text(), /conteúdo privado/);
  assert.equal(banco.chamadas.length, 1);
  for (const rpc of [falhar, () => ({data:null,error:'conteúdo privado'}),
      () => ({data:{...inicial,extra:'conteúdo privado'}}),
      nome => nome.endsWith('_ler') ? {data:inicial} : {error:'conteúdo privado'}]) {
    const resposta = await executar(comando, {rpc});
    assert.equal(resposta.status, 503);
    assert.doesNotMatch(await resposta.text(), /conteúdo privado/);
  }
});

test('Os 68 SKUs na migração coincidem com a composição usada na cotação', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261226131514_placas_crm.sql',import.meta.url),'utf8');
  const itens = [...sql.matchAll(/\('([A-Z0-9-]+)', (30|40), '\{([^}]+)\}'\)/g)];
  assert.equal(itens.length,68);
  assert.deepEqual(itens.map(([,sku,lado,lista])=>[sku,Number(lado),lista.split(',')]),
    catalogo_skus.map(({sku,lado,componentes})=>[sku,lado,componentes]));
});
