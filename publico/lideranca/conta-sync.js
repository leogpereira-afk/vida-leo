// A réplica contém dados privados da conta e referências a blocos imutáveis dos anexos.
const schema = {
  program:['people','meetings','tasks','stages','entries','activity','imports','commands','settings'],
  library:['items','files','settings'],
};
const chunkSize = 384 * 1024;
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const byId = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
function blank() {
  const groups=Object.entries(schema).map(([key,names])=>[key,Object.fromEntries(names.map(name=>[name,[]]))]);
  return {format:1,...Object.fromEntries(groups)};
}
function equal(a,b){
  if(a===b) return true;
  if(!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a)!==Array.isArray(b)) return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]));
}
function indexed(rows){
  if(!Array.isArray(rows)) throw new Error('A conta retornou uma coleção inválida.');
  const map=new Map();
  for(const row of rows){
    if(!row || typeof row.id!=='string' || !row.id || map.has(row.id)) throw new Error('Há um registro com identificador inválido ou duplicado.');
    map.set(row.id,row);
  }
  return map;
}
class SyncConflict extends Error {
  constructor(path){ super('Duas alterações precisam de revisão. As versões da conta e deste aparelho foram preservadas.'); this.path=path; }
}
function mergeValue(base,local,remote,path) {
  if(equal(local,remote) || equal(base,remote)) return local;
  if(equal(base,local)) return remote;
  if(plain(local) && plain(remote) && (plain(base) || base===undefined)){
    const result=[];
    const keys=new Set([...Object.keys(local),...Object.keys(remote),...Object.keys(base||{})]);
    for(const key of keys){
      let value;
      if(['updatedAt','createdAt','revision'].includes(key) && Object.hasOwn(local,key) && Object.hasOwn(remote,key)) {
        if(key==='revision') value=Math.max(local[key],remote[key]);
        else if(key==='createdAt') value=local[key]<remote[key]?local[key]:remote[key];
        else value=local[key]>remote[key]?local[key]:remote[key];
      } else value=mergeValue(base?.[key],local[key],remote[key],path+'.'+key);
      if(value!==undefined) result.push([key,value]);
    }
    const merged=Object.fromEntries(result);
    if(Number.isSafeInteger(merged.revision) && !equal(merged,local) && !equal(merged,remote)) merged.revision++;
    return merged;
  }
  // Competências, ações e materiais anexos têm identificadores próprios.
  if(Array.isArray(local) && Array.isArray(remote) && (Array.isArray(base) || base===undefined) &&
      [...local,...remote,...(base||[])].every(x=>typeof x?.id==='string')) return mergeRows(base||[],local,remote,path);
  throw new SyncConflict(path);
}
function mergeRows(base,local,remote,path,topLevel=false){
  const [a,b,c]=[base,local,remote].map(indexed), rows=[];
  for(const id of new Set([...a.keys(),...b.keys(),...c.keys()])) {
    let ours=b.get(id), theirs=c.get(id);
    const original=a.get(id);
    // These stores expose append/update operations only. Evicting a device cache must
    // never erase account records. The library focus is explicitly cleared by its UI.
    if(topLevel && original && !(path==='library.settings' && id==='focus')) {
      ours??=original;theirs??=original;
    }
    if(path==='program.people' && ours && theirs){
      const reading=r=>r && [r.officialPoints,r.officialAsOf,r.source];
      const before=reading(original), left=reading(ours), right=reading(theirs);
      if(!equal(left,right) && !equal(before,left) && !equal(before,right)) throw new SyncConflict(path+'/'+id+'.officialPoints');
    }
    if(path==='program.settings' && id.startsWith('manifesto:avaliacao:') && ours && theirs){
      // The note explains one assessment against one revision of the rule.
      // Combining a status from one review with another person's note would change its meaning.
      const review = row => row && [row.ruleRevision,row.status,row.note];
      const before=review(original), left=review(ours), right=review(theirs);
      if(!equal(left,right) && !equal(before,left) && !equal(before,right)) throw new SyncConflict(path+'/'+id);
    }
    const value=mergeValue(original,ours,theirs,path+'/'+id);
    if(value!==undefined) rows.push(value);
  }
  return rows.sort(byId);
}
function alignIndependentImports(local,remote,base) {
  // A mesma prévia importada em dois aparelhos gera IDs locais para itens de biblioteca e auditoria.
  const l={...local,library:{...local.library},program:{...local.program}};
  const sourceIds=new Map(remote.library.items.filter(x=>x.sourceKey).map(x=>[x.sourceKey,x.id]));
  const existing=new Set(base.library.items.map(x=>x.id)),aliases=new Map();
  l.library.items=local.library.items.map(row=>{
    const id=sourceIds.get(row.sourceKey);
    if(!id || id===row.id || existing.has(row.id)) return row;
    aliases.set(row.id,id); return {...row,id};
  });
  l.library.settings=local.library.settings.map(row=>row.id==='focus' && aliases.has(row.value)?{...row,value:aliases.get(row.value)}:row);
  const importKey=row=>JSON.stringify([row.type,row.entityId,row.personId,row.revision,row.title]);
  const remoteImports=new Set(remote.program.activity.filter(r=>r.action==='import').map(importKey));
  const known=new Set([...remote.program.activity,...base.program.activity].map(r=>r.id));
  l.program.activity=local.program.activity.filter(r=>r.action!=='import'||known.has(r.id)||!remoteImports.has(importKey(r)));
  l.program.imports=local.program.imports.map(row=>{
    const same=remote.program.imports.find(r=>r.id===row.id && equal(r.counts,row.counts));
    return same?{...row,at:same.at}:row;
  });
  return l;
}
function validate(snapshot) {
  if(snapshot?.format!==1) throw new Error('Versão dos dados da conta incompatível.');
  for(const [group,names] of Object.entries(schema)) for(const name of names) indexed(snapshot[group]?.[name]);
  const p=snapshot.program,people=indexed(p.people),tasks=indexed(p.tasks),meetings=indexed(p.meetings),entries=indexed(p.entries);
  const requestIds=new Set(), reversals=new Set(), active=new Map();
  const link=(pass,path)=>{if(!pass) throw new SyncConflict(path);};
  for(const entry of p.entries){
    link(people.has(entry.personId)&&Number.isSafeInteger(entry.points),'program.entries/'+entry.id);
    if(entry.taskId) link(tasks.get(entry.taskId)?.personId===entry.personId,'program.tasks/'+entry.taskId);
    if(entry.meetingId) link(meetings.has(entry.meetingId),'program.meetings/'+entry.meetingId);
    if(entry.requestId){ link(!requestIds.has(entry.requestId),'program.entries/'+entry.id);requestIds.add(entry.requestId); }
    if(entry.kind==='reversal'){
      const original=entries.get(entry.reversesId);
      link(original?.kind==='entry' && original.personId===entry.personId && original.points===-entry.points && !reversals.has(original.id),'program.entries/'+entry.id);
      reversals.add(original.id);
    }
  }
  for(const row of p.entries) if(row.kind==='entry' && row.category==='mission' && !reversals.has(row.id)){
    link(!active.has(row.taskId),'program.tasks/'+row.taskId); active.set(row.taskId,row.id);
  }
  for(const task of p.tasks){
    link(people.has(task.personId) && (!task.meetingId||meetings.has(task.meetingId)),'program.tasks/'+task.id);
    link(task.status==='Validada' ? !!active.get(task.id) && task.validation?.entryId===active.get(task.id) : !active.has(task.id),'program.tasks/'+task.id);
  }
  const files=indexed(snapshot.library.files);
  for(const item of snapshot.library.items) for(const file of item.files||[]) if(file.kind==='local') link(files.has(file.id),'library.files/'+file.id);
}
export function mergeLeadershipReplicas(base, local, remote) {
  validate(base); validate(local); validate(remote);
  const ours=alignIndependentImports(local,remote,base), merged=blank();
  for(const [group,names] of Object.entries(schema)) for(const name of names) {
    merged[group][name]=mergeRows(base[group][name],ours[group][name],remote[group][name],group+'.'+name,true);
  }
  validate(merged);
  return merged;
}
function base64(bytes){
  let text='';
  for(let i=0;i<bytes.length;i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
function unbase64(text){ return Uint8Array.from(atob(text),c=>c.charCodeAt(0)); }
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
function snapshotFiles(snapshot){return snapshot.library.files.flatMap(r=>r.blob.parts);}
async function encode(program, library) {
  const snapshot={format:1,program:{...program},library:{...library}}, chunks=new Map();
  snapshot.program.activity=program.activity.map(({sequence,...row})=>row);
  snapshot.library.files=[];
  for(const row of library.files){
    if(!(row.blob instanceof Blob)) throw new Error('Há um anexo indisponível neste aparelho.');
    const b=row.blob, spec={size:b.size,type:b.type,parts:[]};
    if(typeof b.name==='string'){spec.name=b.name;spec.lastModified=b.lastModified;}
    for(let i=0;i<b.size;i+=chunkSize){
      const part=b.slice(i,i+chunkSize), hash=await digest(await part.arrayBuffer());
      spec.parts.push({hash,size:part.size});chunks.set(hash,part);
    }
    snapshot.library.files.push({...row,blob:spec});
  }
  for(const [group,names] of Object.entries(schema)) for(const name of names) snapshot[group][name]=[...snapshot[group][name]].sort(byId);
  return {snapshot,chunks};
}
async function decodeFiles(rows, chunks, request) {
  const files=[];
  for(const row of rows){
    const s=row.blob, parts=[];
    if(!s || !Array.isArray(s.parts)||!Number.isSafeInteger(s.size)||s.size<0) throw new Error('O índice de arquivos está incompleto.');
    let total=0;
    for(const p of s.parts){
      if(!/^[a-f0-9]{64}$/.test(p.hash)||!Number.isInteger(p.size)||p.size<=0||p.size>512*1024) throw new Error('Um bloco do anexo está inválido.');
      let bytes=chunks.get(p.hash);
      if(!bytes){
        const reply=await request({acao:'liderancaBlobLer',hash:p.hash});
        const data=unbase64(reply.conteudo);
        if(await digest(data)!==p.hash) throw new Error('O conteúdo do anexo recebido diverge do original.');
        bytes=new Blob([data]); chunks.set(p.hash,bytes);
      }
      if(bytes.size!==p.size) throw new Error('O tamanho de um bloco do anexo diverge do original.');
      parts.push(bytes); total+=p.size;
    }
    if(total!==s.size) throw new Error('O anexo recebido está incompleto.');
    const blob=typeof s.name==='string' && typeof File==='function'?new File(parts,s.name,{type:s.type,lastModified:s.lastModified}):new Blob(parts,{type:s.type});
    files.push({...row,blob});
  }
  return files;
}
function decodeProgram(program) {
  // sequence é a chave incremental do aparelho; o UUID identifica o evento entre aparelhos.
  const list=[...program.activity].sort((a,b)=>String(a.at).localeCompare(String(b.at))||byId(a,b));
  return {...program,activity:list.map((row,i)=>({...row,sequence:i+1}))};
}
export function accountMetadata(namespace){
  let connection;
  function open(){
    if(!connection) connection=new Promise((resolve,reject)=>{
      const req=indexedDB.open('central-leo.lideranca-sync.'+namespace,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('state');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>{connection=null;reject(req.error);};
    });return connection;
  }
  async function use(mode, action){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('state',mode), req=action(tx.objectStore('state'));
      tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||new Error('Não foi possível guardar a sincronização.'));
    });
  }
  return {get:key=>use('readonly',s=>s.get(key)),set:(key,v)=>use('readwrite',s=>s.put(v,key))};
}

export function createLeadershipSync({namespace,program,library,request,onStatus=()=>{},onRemoteChange=()=>{},
  metadata=accountMetadata(namespace),pollMs=45000,retryMs=10000}) {
  if(!namespace || typeof request!=='function') throw new Error('A sincronização precisa de uma conta autenticada.');
  const environment=globalThis.window;
  let started=false, stopped=false, running, timer, poll, dirty=true, observed=-1, conflict=null, savedBackup=false;
  let pendingLocal=0, unsubscribe=[], attempts=0;
  const acknowledgedHashes=new Set();
  function report(state,message,extra={}){
    if(!stopped) onStatus({state,message,savedBackup,...extra});
  }
  function allowed(){if(stopped) throw new Error('A sessão de sincronização terminou.');}
  const send=async body=>{allowed();const response=await request(body);allowed();return response;};
  const lock=(action)=>globalThis.navigator?.locks?.request?
    navigator.locks.request('central-leo.lideranca-conta.'+namespace,action):action();
  function schedule(delay){
    if(stopped) return;
    clearTimeout(timer);timer=setTimeout(()=>{void syncNow();},delay);
  }
  function changed(){
    dirty=true;pendingLocal++;
    report('pending','Alterações neste aparelho aguardam sincronização.');schedule(350);
  }
  async function readLocal(){
    const [pr,lib]=await Promise.all([program.exportReplica(),library.exportReplica()]);
    return {pr,lib,...await encode(pr,lib)};
  }
  async function remoteState(base,complete=false){
    const response=await send({acao:'liderancaLer',...(!complete && base && {desde:base.revision})});
    const revision=response?.versao;
    if(!Number.isSafeInteger(revision)||revision<0) throw new Error('A conta não confirmou a versão dos dados.');
    if(response.inalterado && revision===base?.revision) return base;
    if(revision && !response.dados) throw new Error('A resposta da conta está incompleta.');
    return {revision,snapshot:response.dados||blank()};
  }
  async function upload(target,remote,chunks){
    const already=new Set(snapshotFiles(remote).map(p=>p.hash));
    for(const {hash} of snapshotFiles(target)){
      if(already.has(hash)||acknowledgedHashes.has(hash)) continue;
      const part=chunks.get(hash);
      if(!part) throw new Error('Um arquivo local ainda não está disponível para sincronizar.');
      await send({acao:'liderancaBlobGravar',hash,conteudo:base64(new Uint8Array(await part.arrayBuffer()))});
      acknowledgedHashes.add(hash);
    }
  }
  async function apply(target,local){
    const differsProgram=!equal(target.program,local.snapshot.program);
    const differsLibrary=!equal(target.library,local.snapshot.library);
    const files=differsLibrary?await decodeFiles(target.library.files,local.chunks,send):[];
    allowed();
    // Server CAS is atomic. Both local stores use compare-and-swap. If interrupted between
    // them, the previous common baseline remains and the next run finishes reconciliation.
    if(differsProgram && !await program.applyReplica(decodeProgram(target.program),local.pr)) return false;
    if(differsLibrary && !await library.applyReplica({...target.library,files},local.lib)) return false;
    if(differsProgram||differsLibrary) onRemoteChange();
    return true;
  }
  async function synchronize(){
    savedBackup=!!(await metadata.get('backup-count'));
    for(let attempt=0;attempt<5;attempt++){
      allowed();
      const generation=pendingLocal, prior=await metadata.get('baseline'), base=prior||{revision:0,snapshot:blank()};
      const remote=await remoteState(prior);
      if(!dirty&&!conflict&&prior?.revision===remote.revision&&observed===remote.revision) return;
      report('syncing','Sincronizando com sua conta…');
      const local=await readLocal();
      const queued=await metadata.get('outbox');
      // An acknowledgement can be lost after the CAS commits. Changes made since that send
      // are descendants of the local data captured with the operation, even after a reload.
      const acknowledged=queued && queued.base+1===remote.revision && equal(queued.snapshot,remote.snapshot);
      const ancestor=acknowledged ? queued.from : base.snapshot;
      let target;
      try {target=mergeLeadershipReplicas(ancestor,local.snapshot,remote.snapshot);}
      catch(error){
        if(error instanceof SyncConflict) conflict={local,remote,path:error.path};
        throw error;
      }
      conflict=null;
      let revision=remote.revision;
      if(!equal(target,remote.snapshot)){
        await upload(target,remote.snapshot,local.chunks);
        const operation=queued?.base===revision && equal(queued.snapshot,target)?queued.operation:crypto.randomUUID();
        await metadata.set('outbox',{operation,base:revision,snapshot:target,from:local.snapshot});
        try{
          const reply=await send({acao:'liderancaSalvar',base:revision,operacao:operation,dados:target});
          if(!Number.isSafeInteger(reply?.versao)||reply.versao!==revision+1) throw new Error('A conta não confirmou o salvamento.');
          revision=reply.versao;
        }catch(error){
          if(error.status===409) continue;
          if(error.status===422) acknowledgedHashes.clear();
          throw error;
        }
      }
      if(!await apply(target,local)) continue;
      // Another tab may have committed a durable edit while the network was in flight.
      // Its onChange wakes this runner and a fresh export is merged from the just-confirmed baseline.
      allowed();
      await metadata.set('baseline',{revision,snapshot:target});
      await metadata.set('outbox',null);
      if(observed>=0 && observed!==remote.revision && prior?.revision===remote.revision && equal(target,local.snapshot)) onRemoteChange();
      observed=revision;dirty=pendingLocal!==generation;
      if(dirty) continue;
      report('saved',revision?'Sincronizado com sua conta.':'Conta conectada. Pronta para receber seus registros.',{revision});
      return;
    }
    throw new Error('Os dados mudaram durante a sincronização. Vamos tentar novamente.');
  }
  function syncNow(){
    if(stopped) return Promise.resolve();
    if(running) return running;
    clearTimeout(timer);
    running=lock(synchronize).then(()=>{attempts=0;},error=>{
      dirty=true;
      if(stopped) return;
      if(error instanceof SyncConflict){
        report('conflict',error.message,{conflicts:[error.path]});return;
      }
      const offline=globalThis.navigator?.onLine===false || error instanceof TypeError || error?.status===0;
      const message=offline?'Sem conexão. Suas alterações ficam neste aparelho até a próxima sincronização.':
        'Sincronização pendente. '+(error?.message||'A conta não respondeu.');
      report(offline?'offline':'error',message);
      schedule(Math.min(retryMs*2**Math.min(attempts++,4),120000));
    }).finally(()=>{running=null;});
    return running;
  }
  function onFocus(){if(!globalThis.document?.hidden) void syncNow();}
  function start(){
    if(!started&&!stopped){
      started=true;
      unsubscribe=[program.onChange(changed),library.onChange(changed)];
      environment?.addEventListener('online',onFocus);
      environment?.addEventListener('focus',onFocus);
      globalThis.document?.addEventListener('visibilitychange',onFocus);
      if(pollMs>0) poll=setInterval(onFocus,pollMs);
    }
    return syncNow();
  }
  function stop(){
    stopped=true;clearInterval(poll);clearTimeout(timer);
    for(const off of unsubscribe) off();
    environment?.removeEventListener('online',onFocus);
    environment?.removeEventListener('focus',onFocus);
    globalThis.document?.removeEventListener('visibilitychange',onFocus);
  }
  async function recoveryCopy(local,remote){
    // A backup is self-contained, including local and remote attachments and their original types.
    await decodeFiles(remote.snapshot.library.files,local.chunks,send);
    return {date:new Date().toISOString(),accountRevision:remote.revision,device:local.snapshot,account:remote.snapshot,chunks:local.chunks};
  }
  async function downloadConflictBackup(){
    const count=await metadata.get('backup-count')||0;
    const copies=[];
    for(let i=1;i<=count;i++) copies.push(await metadata.get('backup-'+i));
    if(conflict) copies.push(await recoveryCopy(await readLocal(),await remoteState(null,true)));
    if(!copies.length) throw new Error('Nenhuma cópia de recuperação disponível.');
    const chunks=new Map(),versions=[];
    for(const {chunks:parts,...pair} of copies){
      versions.push(pair);for(const [id,bytes] of parts) if(!chunks.has(id)) chunks.set(id,base64(new Uint8Array(await bytes.arrayBuffer())));
    }
    return new Blob([JSON.stringify({format:'lideranca-recuperacao-v1',versions,chunks:Object.fromEntries(chunks)})],{type:'application/json'});
  }
  async function useAccountVersion(){
    if(running) await running;
    if(!conflict) throw new Error('Não há conflito aguardando sua escolha.');
    await lock(async()=>{
      const local=await readLocal(),remote=await remoteState(null,true);
      if(!conflict || remote.revision!==conflict.remote.revision || !equal(local.snapshot,conflict.local.snapshot)) {
        dirty=true;throw new Error('Os registros mudaram. Sincronize de novo antes de escolher.');
      }
      const copy=await recoveryCopy(local,remote), n=(await metadata.get('backup-count')||0)+1;
      await metadata.set('backup-'+n,copy);
      await metadata.set('backup-count',n);savedBackup=true;
      if(!await apply(remote.snapshot,local)) throw new Error('Houve outra alteração durante a escolha. A cópia local foi guardada.');
      await metadata.set('baseline',remote);await metadata.set('outbox',null);
      conflict=null;observed=remote.revision;dirty=true;
    });
    return syncNow();
  }
  return {start,stop,syncNow,downloadConflictBackup,useAccountVersion};
}
