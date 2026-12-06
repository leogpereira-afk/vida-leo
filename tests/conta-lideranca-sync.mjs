import test from 'node:test';
import assert from 'node:assert/strict';
import {createLeadershipSync} from '../publico/lideranca/conta-sync.js';
import {manifestoSnapshot} from '../publico/lideranca/combinados.js';

const programKeys=['people','meetings','tasks','stages','entries','activity','imports','commands','settings'];
const libraryKeys=['items','files','settings'];
function replica(keys){
  let generation=0, data=Object.fromEntries(keys.map(name=>[name,[]]));
  const snapshots=new WeakMap(), listeners=new Set();
  return {get data(){return data;}, edit(work){work(data); generation++;for(const fn of listeners) fn();},
    onChange(callback){listeners.add(callback);return ()=>listeners.delete(callback);},
    async exportReplica(){const copy=structuredClone(data);snapshots.set(copy,generation);return copy;},
    async applyReplica(newData,expected){if(snapshots.get(expected)!==generation)return false;
      generation++;data=structuredClone(newData);return true;}
  };
}
function backend(){
  let revision=0, snapshot=null;const blobs=new Map();
  return {get revision(){return revision;},disconnect:false,loseAck:false,blockWrites:false,
    async request(body){
      if(this.disconnect || (this.blockWrites && body.acao==='liderancaSalvar'))throw new TypeError('offline');
      if(body.acao==='liderancaLer')return body.desde===revision?{versao:revision,inalterado:true}:{versao:revision,dados:structuredClone(snapshot)};
      if(body.acao==='liderancaBlobGravar'){blobs.set(body.hash,body.conteudo);return {ok:true};}
      if(body.acao==='liderancaBlobLer'){assert.ok(blobs.has(body.hash));return {conteudo:blobs.get(body.hash)};}
      assert.equal(body.acao,'liderancaSalvar');if(body.base!==revision)throw Object.assign(new Error('conflict'),{status:409});
      snapshot=structuredClone(body.dados);revision++;
      if(this.loseAck){this.loseAck=false;throw new TypeError('lost acknowledgement');}return {versao:revision};
    }
  };
}
function device(cloud,existing){
  const program=existing?.program||replica(programKeys),library=existing?.library||replica(libraryKeys);
  const records=existing?.records||new Map(),statuses=[], hydrated=[];
  const sync=createLeadershipSync({namespace:'test',program,library,request:body=>cloud.request(body),
    metadata:{get:async key=>structuredClone(records.get(key)),set:async(key,val)=>records.set(key,structuredClone(val))},
    onStatus:s=>statuses.push(s), onRemoteChange:()=>hydrated.push(true),pollMs:0,retryMs:100000});
  return {program,library,sync,statuses,hydrated,records};
}
function add(person,name){person.edit(data=>data.people.push({id:name,name,revision:1,leadership:{skills:[],actions:[]}}));}
function people(d){return d.program.data.people;}
function close(t,...devices){t.after(()=>devices.forEach(d=>d.sync.stop()));}
test('manifesto concilia avaliações de pessoas distintas e preserva divergências entre situação e observação',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  const ruleId='prazo';
  const assessment=personId=>({id:'manifesto:avaliacao:'+JSON.stringify([personId,ruleId]),
    personId,ruleId,ruleRevision:0,status:'pending',note:'',revision:1});
  add(a.program,'p1');add(a.program,'p2');
  a.program.edit(d=>d.settings.push(assessment('p1'),assessment('p2')));
  await a.sync.start();await b.sync.start();
  a.program.edit(d=>Object.assign(d.settings.find(r=>r.personId==='p1'),{status:'meets',revision:2}));
  b.program.edit(d=>Object.assign(d.settings.find(r=>r.personId==='p2'),{status:'improve',revision:2}));
  await a.sync.syncNow();await b.sync.syncNow();await a.sync.syncNow();
  const assessments=dev=>manifestoSnapshot(dev.program.data.settings).manifestoAssessments;
  assert.deepEqual(assessments(a),assessments(b));
  assert.deepEqual(assessments(a).map(row=>row.status),['meets','improve']);
  a.program.edit(d=>Object.assign(d.settings[0],{status:'improve',revision:3}));
  b.program.edit(d=>Object.assign(d.settings[0],{note:'Confirmou a entrega da semana.',revision:3}));
  await a.sync.syncNow();await b.sync.syncNow();
  assert.equal(b.statuses.at(-1).state,'conflict');
  assert.equal(assessments(b)[0].status,'meets');
  const third=device(cloud);close(t,third);await third.sync.start();
  assert.equal(assessments(third)[0].status,'improve');
  assert.equal(assessments(third)[0].note,'');
});
test('migra cadastros, lançamentos, comprovantes e anexos em blocos; novo aparelho abre e recupera o original',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  await b.sync.start();assert.equal(cloud.revision,0);
  add(a.program,'teste');
  a.program.edit(data=>{data.people[0].officialPoints=32;
    data.entries.push({id:'e',kind:'entry',personId:'teste',points:7,requestId:'q'});
    data.activity.push({id:'a',sequence:1,at:'2026-10-01'});});
  const contents='arquivo de teste'.repeat(35000);
  a.library.edit(data=>{data.files.push({id:'file',blob:new Blob([contents],{type:'text/plain'})});
    data.items.push({id:'curso',files:[{kind:'local',id:'file'},{kind:'drive',id:'remote',url:'https://drive.google.com/open?id=remote'}]});});
  await a.sync.start();await b.sync.syncNow();
  assert.equal(a.statuses.at(-1).state,'saved');assert.equal(b.statuses.at(-1).state,'saved');
  assert.equal(people(b)[0].officialPoints,32);assert.equal(b.program.data.entries.length,1);
  assert.equal(b.library.data.files[0].blob.type,'text/plain');assert.equal(await b.library.data.files[0].blob.text(),contents);
  assert.equal(b.library.data.items[0].files[1].kind,'drive');assert.equal(b.hydrated.length,1);
  await b.sync.syncNow();assert.equal(cloud.revision,1);assert.equal(b.hydrated.length,1);
});
test('dois aparelhos conciliam fichas e eventos de IDs distintos, incluindo sequências locais que colidem',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  add(a.program,'A');await a.sync.start();await b.sync.start();
  a.program.edit(d=>{d.people[0].company='Exemplo';d.people[0].revision++;d.activity.push({id:'e2',sequence:1,at:'2026-01-01'});});
  b.program.edit(d=>{d.people[0].role='Coordenação';d.people[0].revision++;d.activity.push({id:'e1',sequence:1,at:'2026-01-01'});});
  await Promise.all([a.sync.syncNow(),b.sync.syncNow()]);await Promise.all([a.sync.syncNow(),b.sync.syncNow()]);
  assert.equal(people(a)[0].company,'Exemplo');assert.equal(people(a)[0].role,'Coordenação');
  assert.deepEqual(people(a),people(b));assert.equal(new Set(a.program.data.activity.map(r=>r.sequence)).size,2);
});
test('duas alterações incompatíveis mantêm o aparelho e a conta e permitem baixar cópia e recuperar a conta',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  add(a.program,'A');await a.sync.start();await b.sync.start();
  a.program.edit(d=>d.people[0].role='Compras');b.program.edit(d=>d.people[0].role='Produção');
  await a.sync.syncNow();await b.sync.syncNow();assert.equal(b.statuses.at(-1).state,'conflict');
  assert.equal(people(b)[0].role,'Produção');assert.equal(people(a)[0].role,'Compras');
  const backup=JSON.parse(await (await b.sync.downloadConflictBackup()).text());assert.equal(backup.versions[0].device.program.people[0].role,'Produção');
  await b.sync.useAccountVersion();assert.equal(people(b)[0].role,'Compras');assert.equal(b.statuses.at(-1).savedBackup,true);
  assert.equal(JSON.parse(await (await b.sync.downloadConflictBackup()).text()).versions[0].device.program.people[0].role,'Produção');
});
test('recibo perdido e edição local posterior sobrevivem ao recarregar e à volta da conexão',async t=>{
  const cloud=backend(),a=device(cloud); close(t,a);
  add(a.program,'A');cloud.loseAck=true;await a.sync.start();assert.equal(a.statuses.at(-1).state,'offline');
  a.program.edit(d=>d.people[0].role='Nova função');cloud.disconnect=true;await a.sync.syncNow();
  assert.equal(a.statuses.at(-1).state,'offline');a.sync.stop();
  const reopened=device(cloud,a),phone=device(cloud);close(t,reopened,phone);
  cloud.disconnect=false;await reopened.sync.start();await phone.sync.start();
  assert.equal(reopened.statuses.at(-1).state,'saved');assert.equal(people(phone)[0].role,'Nova função');
});
test('validações concorrentes não concedem duas vezes os pontos da mesma missão',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  add(a.program,'A');a.program.edit(d=>d.tasks.push({id:'x',personId:'A',status:'A fazer'}));
  await a.sync.start();await b.sync.start();
  for(const [dev,id] of [[a,'p1'],[b,'p2']]) dev.program.edit(d=>{
    d.tasks[0].status='Validada';d.tasks[0].validation={entryId:id};
    d.entries.push({id,kind:'entry',taskId:'x',personId:'A',category:'mission',points:10});
  });
  await a.sync.syncNow();await b.sync.syncNow(); assert.equal(b.statuses.at(-1).state,'conflict');
  const third=device(cloud);close(t,third);await third.sync.start();assert.equal(third.program.data.entries.length,1);
});
test('uma cópia de dados local vazia mantém o acervo confirmado e permite recuperar a biblioteca',async t=>{
  const cloud=backend(),a=device(cloud);close(t,a);add(a.program,'P');await a.sync.start();
  a.program.edit(d=>{d.people.length=0;});await a.sync.syncNow();
  assert.equal(people(a).length,1);assert.equal(cloud.revision,1);
});
test('duas importações privadas do mesmo material e do mesmo participante preservam uma cópia de cada',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  for(const [dev,suffix,at] of [[a,'x','2026-01-01'],[b,'y','2026-02-01']]){
    dev.program.edit(d=>{d.people.push({id:'P',name:'Exemplo',createdAt:at,updatedAt:at,revision:1,officialPoints:80,officialAsOf:'2025-12-01',source:'placar'});
      d.activity.push({id:suffix,type:'person',entityId:'P',personId:'P',revision:1,title:'Exemplo',at,action:'import',sequence:1});
      d.imports.push({id:'seed',at,counts:{people:1}});
      d.settings.push({id:'portraits',byPerson:{P:'retrato'}});});
    dev.library.edit(d=>{d.items.push({id:suffix,title:'Curso exemplo',sourceKey:'drive:example',updatedAt:at,revision:1,files:[{id:'example',kind:'drive'}]});
      d.settings.push({id:'focus',value:suffix});});
  }
  await a.sync.start();await b.sync.start();
  assert.equal(b.statuses.at(-1).state,'saved');assert.equal(b.program.data.activity.length,1);assert.equal(people(b)[0].officialPoints,80);
  assert.equal(b.library.data.items.length,1);assert.equal(b.library.data.settings[0].value,b.library.data.items[0].id);
  assert.deepEqual(b.program.data.settings[0].byPerson,{P:'retrato'});
});
test('leituras simultâneas do saldo não combinam a data de um aparelho com os pontos do outro',async t=>{
  const cloud=backend(),a=device(cloud),b=device(cloud);close(t,a,b);
  a.program.edit(d=>d.people.push({id:'P',officialPoints:10,officialAsOf:'2026-02-01',source:'PDG'}));
  await a.sync.start();await b.sync.start();a.program.edit(d=>d.people[0].officialPoints=20);
  b.program.edit(d=>d.people[0].officialAsOf='2026-03-01');
  await a.sync.syncNow();await b.sync.syncNow();assert.equal(b.statuses.at(-1).state,'conflict');
});
