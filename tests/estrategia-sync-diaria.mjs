import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {executarSyncEstrategia} from '../supabase/functions/leo-sync/estrategia-sync.mjs';

const agora = () => new Date('2026-12-09T11:00:00.000Z');
const origem = () => ({
  people:{status:'ok',source:'Fonte de teste',count:1,rows:[{id:'p1'}]},
  banks:{status:'ok',source:'Fonte de teste',rows:[{id:'b1'}]}
});
function fontePrivada() {
  const dados={habilitado:true,tentativa:null,sucesso:null,atualizado:null,problema:null,ate:null,trava:null,fontes:null};
  let nr=0;
  const sb={
    async rpc(nome,{modo}) {
      assert.equal(nome,'leo_estrategia_sync_iniciar');
      if(dados.trava || (modo==='diario' && !dados.habilitado) || (modo==='inicial' && dados.fontes))return {data:null};
      Object.assign(dados,{trava:'trava-'+(++nr),tentativa:agora().toISOString(),ate:'2026-12-09T11:04:00.000Z'});
      return {data:dados.trava};
    },
    from(nome) {
      assert.equal(nome,'leo_estrategia_sync');
      const criterios=[], q={
        select(campos){this.campos=campos;return this;}, update(mudanca){this.mudanca=mudanca;return this;},
        eq(k,v){criterios.push([k,v]);return this;},
        async single(){return {data:Object.fromEntries(this.campos.split(',').map(key=>[key,structuredClone(dados[key])]))};},
        then(resolve) {
          if(criterios.every(([k,v])=>k==='id'||dados[k]===v))Object.assign(dados,this.mudanca);
          resolve({data:null});
        }
      };return q;
    }
  };
  return {dados,sb};
}
test('as fontes carregam no primeiro acesso e só voltam a ser lidas em nova sincronização', async()=>{
  const {sb}=fontePrivada(); let total=0;
  const executar=(acao,extras={})=>executarSyncEstrategia(sb,{acao,...extras},async()=>{total++;return origem();},agora);
  const inicial=await executar('estrategiaSyncFontes');
  assert.equal(inicial.fontes.people.rows[0].id,'p1');
  assert.equal(inicial.status.enabled,true);assert.equal(inicial.status.lastSuccess,agora().toISOString());
  await executar('estrategiaSyncFontes');assert.equal(total,1);
  assert.ok(!Object.hasOwn(await executar('estrategiaSyncStatus'),'fontes'));
  const desligado=await executar('estrategiaSyncConfigurar',{enabled:false});
  assert.equal(desligado.status.enabled,false);
  const cron=await executar('estrategiaSyncCron');assert.equal(total,1);assert.ok(!Object.hasOwn(cron,'fontes'));
  await executar('estrategiaSyncAgora');assert.equal(total,2);
  await assert.rejects(executar('estrategiaSyncConfigurar',{enabled:'false'}),e=>e.status===400);
});
test('falha de origem preserva a última leitura boa, sinaliza antiguidade e permite nova tentativa manual',async()=>{
  const {sb}=fontePrivada();const executar=(fn,t)=>executarSyncEstrategia(sb,{acao:'estrategiaSyncAgora'},fn,t);
  await executar(origem,agora);
  const depois=()=>new Date('2026-12-10T13:00:00.000Z');
  const parcial=await executar(()=>({...origem(),banks:{status:'unavailable',rows:[]}}),depois);
  assert.equal(parcial.fontes.banks.status,'stale');
  assert.equal(parcial.fontes.banks.rows[0].id,'b1');
  assert.equal(parcial.fontes.banks.asOf,agora().toISOString());assert.equal(parcial.status.lastSuccess,agora().toISOString());
  assert.equal(parcial.fontes.people.asOf,depois().toISOString());
  const retomada=await executar(()=>({...origem(),people:{...origem().people,status:'partial',missingSalaryCount:1}}),depois);
  assert.equal(retomada.status.lastProblem,null);assert.equal(retomada.status.lastSuccess,depois().toISOString());
});
test('sem retrato anterior, uma falha do sistema não vira zero e a falha técnica não sai na resposta',async()=>{
  const {sb}=fontePrivada();
  const resultado=await executarSyncEstrategia(sb,{acao:'estrategiaSyncAgora'},()=>{throw Error('dado restrito de teste');},agora);
  assert.equal(resultado.fontes.people.count,null);assert.equal(resultado.fontes.people.salaryTotal,null);
  assert.equal(resultado.fontes.banks.status,'unavailable');assert.equal(resultado.status.lastSuccess,null);
  assert.ok(!JSON.stringify(resultado).includes('dado restrito de teste'));
});
test('duas abas compartilham uma única atualização, e um processo expirado não sobrepõe o novo',async()=>{
  const {sb,dados}=fontePrivada();let liberar,iniciou;
  const pronto=new Promise(resolve=>{iniciou=resolve;});
  const pedido=executarSyncEstrategia(sb,{acao:'estrategiaSyncAgora'},()=>new Promise(resolve=>{liberar=resolve;iniciou();}),agora);
  await pronto;
  const segunda=await executarSyncEstrategia(sb,{acao:'estrategiaSyncAgora'},()=>{throw new Error('leitura duplicada');},agora);
  assert.equal(segunda.status.busy,true);assert.equal(segunda.fontes,null);
  dados.trava='trava-mais-nova';
  liberar(origem());const final=await pedido;
  assert.equal(dados.trava,'trava-mais-nova');assert.equal(final.fontes,null);
});
test('migração agenda em São Paulo, preserva preferência e impede que a API pública acesse dados, trava ou token',()=>{
  const sql=readFileSync(new URL('../supabase/migrations/20261206180500_estrategia_sync_diario.sql',import.meta.url),'utf8');
  assert.match(sql,/enable row level security/);
  assert.match(sql,/revoke all on public.leo_estrategia_sync from public, anon, authenticated/);
  assert.match(sql,/on conflict\(id\) do nothing/);
  assert.match(sql,/America\/Sao_Paulo'\)::time >= time '06:00'/);
  assert.match(sql,/tentativa <= agora - interval '55 minutes'/);
  assert.match(sql,/sucesso at time zone 'America\/Sao_Paulo'\)::date < \(agora at time zone/);
  assert.match(sql,/leo-estrategia-impresilk-diario', '0 \* \* \* \*'/);
  assert.match(sql,/x-leo-cron.+chave='estrategia_cron_token'/);
  assert.match(sql,/\{"acao":"estrategiaSyncCron"\}/);
});

test('painel encerra o carregamento após falha inicial, retoma na próxima consulta e conserva o último sucesso',async()=>{
  const {parseHTML}=await import('linkedom');
  const {montarSincronizacao}=await import('../publico/estrategia/sincronizacao.js');
  const {document}=parseHTML('<html><body><main></main></body></html>');
  const host=document.querySelector('main'), avisos=[], chamadas=[];
  const status={enabled:true,busy:false,lastAttempt:null,lastSuccess:null,lastSnapshot:null,lastProblem:null};
  let falhar=true;
  const api=async(acao)=>{
    chamadas.push(acao);
    if(falhar)throw new Error('rede de teste indisponível');
    if(acao==='estrategiaSyncFontes') {
      status.lastSuccess=status.lastAttempt=status.lastSnapshot='2026-12-09T11:00:00Z';
      return {status:{...status},fontes:{people:{status:'ok',rows:[]}}};
    }
    return {status:{...status}};
  };
  const controle=montarSincronizacao({elemento:host,api,aoAtualizar:(dados,aviso)=>{avisos.push({dados,aviso});}});
  try {
    await controle.iniciar();
    assert.equal(avisos[0].dados,null);
    assert.match(avisos[0].aviso,/Sincronizar agora/);
    assert.doesNotMatch(host.querySelector('[data-es=sucesso]').textContent,/Consultando/);
    assert.equal(host.querySelector('[data-es=agora]').disabled,false);
    falhar=false;await controle.atualizar();
    assert.deepEqual(chamadas,['estrategiaSyncFontes','estrategiaSyncStatus','estrategiaSyncFontes']);
    assert.equal(avisos.at(-1).dados.people.status,'ok');
    const ultima=host.querySelector('[data-es=sucesso]').textContent;
    falhar=true;await controle.atualizar();
    assert.equal(host.querySelector('[data-es=sucesso]').textContent,ultima);
    assert.equal(avisos.at(-1).dados,null);assert.match(avisos.at(-1).aviso,/última leitura/);
  } finally {controle.destruir();}
});
test('dois eventos de retomada deduplicam o status e um clique durante polling dispara uma única atualização manual',async()=>{
  const {parseHTML}=await import('linkedom');
  const {montarSincronizacao}=await import('../publico/estrategia/sincronizacao.js');
  const {document}=parseHTML('<html><body><main></main></body></html>');
  const host=document.querySelector('main'), chamadas=[];
  const status={enabled:true,lastSnapshot:'2026-12-09T11:00:00Z'};
  let soltar;
  const api=async acao=>{
    chamadas.push(acao);
    if(acao==='estrategiaSyncStatus')await new Promise(resolve=>{soltar=resolve;});
    return acao==='estrategiaSyncStatus'?{status}:{status,fontes:{people:{status:'ok'}}};
  };
  const controle=montarSincronizacao({elemento:host,api,aoAtualizar:()=>{}});
  try{
    await controle.iniciar();
    const aguardando=controle.atualizar();
    await controle.atualizar();host.querySelector('[data-es=agora]').click();host.querySelector('[data-es=agora]').click();
    soltar();await aguardando;
    assert.deepEqual(chamadas,['estrategiaSyncFontes','estrategiaSyncStatus','estrategiaSyncAgora']);
  }finally{controle.destruir();}
});
