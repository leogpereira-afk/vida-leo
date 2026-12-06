import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {criarContaEstrategia} from '../publico/estrategia/conta.js';
import {atenderContaEstrategia,bancoContaEstrategia} from '../supabase/functions/leo-sync/estrategia-conta.mjs';
const empty=()=>({logs:[],tasks:[],decisions:[],meetings:{},strategyAgendas:{}});
const row=(id,title=id)=>({id,title,company:'impresilk'});
const clone=v=>JSON.parse(JSON.stringify(v));
function server(){
  const rows=new Map();
  return async (account,action,payload={})=>{
    const result=await atenderContaEstrategia({acao:action,...payload},account,key=>({
      ler:async()=>rows.get(key),
      gravar:async(base,dados)=>{
        if((rows.get(key)?.versao??0)!==base)return false;
        rows.set(key,{versao:base+1,dados:clone(dados)});
        return true;
      }
    }),{});
    assert.equal(result.headers.get('cache-control'),'no-store');
    const body=await result.json();
    if(!result.ok)throw Object.assign(new Error(body.erro),{status:result.status});
    return body;
  };
}
function storage(){
  const map=new Map();
  return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),size:()=>map.size};
}
function device(request,session=storage()){
  const events=[];let scene;
  const sync=criarContaEstrategia({request,storage:session,delay:60000,
    onChange:data=>{scene=data;},onStatus:s=>events.push(s.state)});
  return {sync,events,session,get data(){return scene;},save(){sync.save(scene);}};
}
test('contrato exige dono validado e versão; ignora acesso público e isola outro dono',async()=>{
  const api=server();
  await assert.rejects(()=>api(null,'estrategiaContaLer'),{status:401});
  await assert.rejects(()=>api('dono','estrategiaContaLer',{conta:'outra'}),{status:400});
  const get=await api('dono','estrategiaContaLer');
  assert.deepEqual(get.dados,empty());assert.equal(get.contaId,createHash('sha256').update('dono').digest('hex'));
  const dados=empty();dados.tasks.push(row('t1'));
  await api('dono','estrategiaContaSalvar',{base:0,dados});
  await assert.rejects(()=>api('dono','estrategiaContaSalvar',{base:0,dados}),{status:409});
  await assert.rejects(()=>api('dono','estrategiaContaSalvar',{base:1,dados:{...dados,people:[]}}),{status:400});
  await assert.rejects(()=>api('dono','estrategiaContaSalvar',{base:1,dados:{...dados,tasks:[row('x'),row('x')]}}),{status:400});
  assert.deepEqual((await api('outro','estrategiaContaLer')).dados,empty());
});
test('diário, ação, decisão, reunião e pauta salvos na conta chegam ao outro aparelho sem folha ou banco',async t=>{
  const api=server(), get=(a,p)=>api('dono',a,p), a=device(get),b=device(get);
  t.after(()=>{a.sync.stop();b.sync.stop();});
  assert.throws(()=>a.sync.save(empty()));
  await a.sync.sync();await b.sync.sync();
  a.data.logs.push(row('L'));a.data.tasks.push(row('T'));a.data.decisions.push(row('D'));
  a.data.meetings.impresilk={current:{id:'M',tasks:['T']},history:[]};
  a.data.strategyAgendas.impresilk=[{type:'log',id:'L'}];
  a.data.people=[{private:true}];a.data.banks=[{private:true}];
  a.save();assert.equal(a.session.size(),1);
  assert.equal(await a.sync.sync(),true);assert.equal(a.session.size(),0);
  await b.sync.sync();assert.equal(b.data.meetings.impresilk.current.id,'M');
  assert.deepEqual(b.data.strategyAgendas.impresilk,[{type:'log',id:'L'}]);
  assert.deepEqual(b.data.tasks,[row('T')]);assert.ok(!b.data.people && !b.data.banks);
  b.data.tasks[0].title='Novo título';b.save();await b.sync.sync();
  await a.sync.sync();assert.equal(a.data.tasks[0].title,'Novo título');
});
test('edições concorrentes em campos diferentes são combinadas; colisão de campo preserva as duas versões',async t=>{
  const api=server(), request=(a,p)=>api('dono',a,p), a=device(request), b=device(request);
  t.after(()=>{a.sync.stop();b.sync.stop();});
  await a.sync.sync();a.data.logs.push(row('L'));a.save();await a.sync.sync();await b.sync.sync();
  a.data.logs[0].impact='A';a.save();b.data.logs[0].owner='B';b.save();
  assert.deepEqual(await Promise.all([a.sync.sync(),b.sync.sync()]),[true,true]);await a.sync.sync();await b.sync.sync();
  assert.equal(a.data.logs[0].impact,'A');assert.equal(a.data.logs[0].owner,'B');
  a.data.logs[0].owner='C';a.save();b.data.logs[0].owner='D';b.save();await a.sync.sync();
  assert.equal(await b.sync.sync(),false);assert.equal(b.events.at(-1),'conflict');
  assert.equal(b.sync.draft().logs[0].owner,'D');
  assert.equal((await request('estrategiaContaLer')).dados.logs[0].owner,'C');
  assert.equal(await b.sync.useRemote(),true);assert.equal(b.data.logs[0].owner,'C');
});
test('rascunho sobrevive a recarga da aba e só é restaurado após confirmar a mesma conta; resposta perdida não duplica',async t=>{
  const api=server();let online=true,drop=false;
  const request=async(a,p)=>{
    if(!online)throw Error('offline');
    const reply=await api('a',a,p);
    if(drop && a==='estrategiaContaSalvar'){drop=false;throw Error('resposta perdida');}
    return reply;
  };
  const store=storage(),one=device(request,store); await one.sync.sync();
  one.data.logs.unshift(row('x'));one.save();online=false;assert.equal(await one.sync.sync(),false);one.sync.stop();
  const other=device((a,p)=>api('b',a,p),store); t.after(()=>other.sync.stop());
  await other.sync.sync();assert.equal(other.data.logs.length,0);assert.equal(store.size(),1);
  const two=device(request,store);t.after(()=>two.sync.stop());assert.equal(await two.sync.sync(),false);assert.equal(two.data,undefined);
  online=true;drop=true;assert.equal(await two.sync.sync(),false);assert.equal(two.sync.draft().logs[0].id,'x');
  assert.equal(await two.sync.sync(),true);assert.equal(store.size(),0);
  const saved=await request('estrategiaContaLer'); assert.equal(saved.versao,1);assert.equal(saved.dados.logs.length,1);
});
test('trabalho feito durante uma gravação em trânsito é reenviado',async t=>{
  const api=server();let release,signal;
  const started=new Promise(ok=>signal=ok),gate=new Promise(ok=>release=ok);
  const request=async(a,p)=>{if(a==='estrategiaContaSalvar' && p.base===0){signal();await gate;}return api('dono',a,p);};
  const one=device(request);t.after(()=>one.sync.stop());
  await one.sync.sync();one.data.tasks.push(row('1'));one.save();const pending=one.sync.sync();await started;
  one.data.tasks.push(row('2'));one.save();release();assert.equal(await pending,true);
  const snapshot=await request('estrategiaContaLer');assert.deepEqual(snapshot.dados.tasks.map(v=>v.id),['1','2']);
});

test('armazenamento PostgREST restringe cada atualização ao registro privado E à revisão esperada',async()=>{
  const changes=[],key='a'.repeat(64);
  const sb={from(table){
    assert.equal(table,'leo_config');
    return { update(row){
      const filters=[];
      const query={eq(col,value){filters.push([col,value]);return query;},async select(field){changes.push({filters,field,row});return {data:[]};}};
      return query;
    },async insert(){return {error:{code:'23505'}};}};
  }};
  const db=bancoContaEstrategia(sb,key);
  assert.equal(await db.gravar(0,empty()),false);
  assert.equal(await db.gravar(7,empty()),false);
  assert.deepEqual(changes[0].filters,[['chave','estrategia:planejamento:v1:'+key],['valor->>versao','7']]);
  assert.equal(changes[0].row.valor.versao,8);
});
