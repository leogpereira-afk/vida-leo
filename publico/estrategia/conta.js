// Só o planejamento entra na réplica. Folha, bancos e preferências de tela têm outra origem.
const keys = ['logs','tasks','decisions','meetings','strategyAgendas'];
const tables = new Set(['logs','tasks','decisions']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const empty = () => ({logs:[],tasks:[],decisions:[],meetings:{},strategyAgendas:{}});
const keysOf = value => Object.keys(value || {});
function equal(a,b) {
  if (a===b) return true;
  if (!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=keysOf(a);
  return keys.length===keysOf(b).length && keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]));
}
function requiredPlan(value) {
  if (!object(value) || !keys.every(k=>tables.has(k)?Array.isArray(value[k]):object(value[k])))
    throw Error('A conta devolveu um planejamento incompleto.');
  return value;
}
const planFrom = state => Object.fromEntries(keys.map(k=>[k,copy(state[k] ?? (tables.has(k)?[]:{}))]));
class Conflict extends Error {
  constructor() { super('Dois aparelhos alteraram o mesmo registro. A versão da conta e o rascunho deste aparelho foram preservados.'); }
}
const conflict = () => {throw new Conflict();};
function itemKey(value) {
  if (typeof value==='string') return 's:'+value;
  if (typeof value?.id==='string') return JSON.stringify([['log','task','decision'].includes(value.type)?value.type:'',value.id]);
  return null;
}
// Mescla inserções independentes e campos distintos. Um conflito no mesmo campo nunca sobrescreve a conta.
function merge(base,local,remote) {
  if(equal(local,remote) || equal(base,remote))return local;
  if(equal(base,local))return remote;
  if(object(local) && object(remote) && (base===undefined || object(base))) {
    if(base===undefined && local.id && remote.id && local.id!==remote.id)return conflict();
    if(base?.id && (local.id!==base.id || remote.id!==base.id))return conflict();
    const result=[];
    for(const key of new Set([...keysOf(base),...keysOf(local),...keysOf(remote)])) {
      const child=merge(base && Object.hasOwn(base,key)?base[key]:undefined,
        Object.hasOwn(local,key)?local[key]:undefined,Object.hasOwn(remote,key)?remote[key]:undefined);
      if(child!==undefined)result.push([key,child]);
    }
    return Object.fromEntries(result);
  }
  if(Array.isArray(local) && Array.isArray(remote) && (base===undefined || Array.isArray(base))) {
    const original=base || [];
    if([original,local,remote].every(rows=>rows.every(v=>itemKey(v)!==null) && new Set(rows.map(itemKey)).size===rows.length)) {
      const [old,left,right]=[original,local,remote].map(rows=>new Map(rows.map(v=>[itemKey(v),v])));
      const result=[];
      // Coloca as inserções remotas ao lado de seu vizinho, preservando listas
      // que mostram o registro (ou a reunião encerrada) mais recente primeiro.
      const before=new Map();let next=null;
      for(const key of [...right.keys()].reverse()){
        if(left.has(key)){ next=key;continue; }
        if(!before.has(next))before.set(next,[]);
        before.get(next).push(key);
      }
      const order=[...left.keys()].flatMap(key=>[...(before.get(key)||[]).reverse(),key]);
      order.push(...(before.get(null)||[]).reverse());
      for(const key of order){
        const item=merge(old.get(key),left.get(key),right.get(key));
        if(item!==undefined)result.push(item);
      }
      return result;
    }
    // Andamentos antigos têm data e texto sem ID e recebem novos eventos ao final.
    if([local,remote].every(list=>list.length>=original.length && original.every((v,i)=>equal(v,list[i])))){
      const extra=local.slice(original.length);
      return [...original,...extra,...remote.slice(original.length).filter(v=>!extra.some(a=>equal(v,a)))];
    }
  }
  return conflict();
}
function browserStorage() {try{return globalThis.sessionStorage;}catch{return null;}}
export function criarContaEstrategia({request,onChange=()=>{},onStatus=()=>{},storage=browserStorage(),delay=450}) {
  let account,base,local=null,running=null,timer=null,stopped=false,status='loading',persisted=true;
  const report=(state,message)=>{status=state;onStatus({state,message});};
  const draftKey=()=> 'central.leo.estrategia.rascunho.v1.'+account;
  function persist(){
    if(!account || !base || !local)return;
    try{
      if(!storage){persisted=false;return;}
      if(equal(base.dados,local)) storage.removeItem(draftKey());
      else storage.setItem(draftKey(),JSON.stringify({base,local}));
      persisted=true;
    }catch{persisted=false;}
  }
  function restore(){
    try{
      const raw=storage?.getItem(draftKey());
      if(!raw)return null;
      const out=JSON.parse(raw);
      if(!Number.isSafeInteger(out.base?.versao) || out.base.versao<0)return null;
      requiredPlan(out.base.dados);requiredPlan(out.local);
      return out;
    }catch{ return null; }
  }
  function schedule(ms){
    clearTimeout(timer);
    if(!stopped)timer=setTimeout(()=>{void sync();},ms);
  }
  function checkActive(){if(stopped)throw Error('A sessão de estratégia foi encerrada.');}
  async function read(){
    const reply=await request('estrategiaContaLer',{});
    checkActive();
    if(!/^[0-9a-f]{64}$/.test(reply?.contaId) || !Number.isSafeInteger(reply?.versao) || reply.versao<0)throw Error('A conta não confirmou a versão do planejamento.');
    if(account && account!==reply.contaId)throw Object.assign(Error('A conta ativa mudou. Abra novamente a área de Estratégia.'),{status:401});
    return {conta:reply.contaId,versao:reply.versao,dados:requiredPlan(reply.dados)};
  }
  async function synchronize(){
    try {
      for(let attempt=0;attempt<5;attempt++){
        const remote=await read();
        if(!base){
          account=remote.conta;
          const draft=restore();
          base=draft?.base || {versao:remote.versao,dados:copy(remote.dados)};
          local=copy(draft?.local || remote.dados);
          onChange(copy(local));
        }
        const editing=copy(local);
        const target=merge(base.dados,editing,remote.dados);
        let revision=remote.versao;
        if(!equal(target,remote.dados)){
          report('saving','Salvando planejamento na conta…');
          let ack;
          try{ack=await request('estrategiaContaSalvar',{base:revision,dados:target});}
          catch(error){if(error?.status===409)continue;throw error;}
          checkActive();
          if(ack?.contaId!==account || ack?.versao!==revision+1)throw Error('A conta não confirmou a gravação.');
          revision++;
        }
        const next=merge(editing,local,target);
        const changed=!equal(local,next);
        base={versao:revision,dados:copy(target)};
        local=copy(next);
        persist();
        if(changed) onChange(copy(local));
        if(equal(local,target)){
          report('saved','Planejamento salvo na sua conta.');
          return true;
        }
      }
      throw Error('O planejamento está recebendo alterações de outro aparelho.');
    }catch(error){
      if(stopped)return false;
      if(error instanceof Conflict)report('conflict',error.message);
      else if(error?.status===401||error?.status===403){
        report('auth','Entre novamente na Central para acessar o planejamento.');
      }else if(error?.status===400 || error?.status===413){
        report('error',error.status===413
          ? 'O planejamento atingiu o limite da conta. Seu rascunho continua nesta aba.'
          : 'A conta recusou o formato deste planejamento. Seu rascunho continua nesta aba.');
      }else{
        const pending=local && base && !equal(local,base.dados);
        report('error',pending
          ? (persisted?'Gravação pendente. O rascunho está nesta aba e será reenviado.':'Gravação pendente. Mantenha esta página aberta até a conta confirmar.')
          : 'Não foi possível consultar a conta. Tente sincronizar novamente.');
        if(pending)schedule(30000);
      }
      return false;
    }
  }
  function sync(){
    if(stopped)return Promise.resolve(false);
    if(running)return running;
    clearTimeout(timer);
    running=synchronize().finally(()=>{running=null;});
    return running;
  }
  function save(state){
    checkActive();
    if(!base || status==='auth')throw Error('Aguarde a confirmação da sua conta antes de editar.');
    const next=planFrom(state);
    if(equal(next,local))return;
    local=next;
    persist();
    report('pending',persisted?'Alteração pendente de envio à conta.':'Alteração pendente de envio. Mantenha a página aberta.');
    schedule(delay);
  }
  async function useRemote(){
    if(running)await running;
    if(stopped || status!=='conflict')return false;
    // O chamador confirma o descarte ou exporta o rascunho antes desta escolha.
    const confirmed=copy(local);
    const remote=await read();
    if(!equal(confirmed,local) || status!=='conflict')return false;
    base={versao:remote.versao,dados:copy(remote.dados)};
    local=copy(remote.dados);
    persist(); onChange(copy(local));report('saved','Versão da conta carregada.');
    return true;
  }
  return {sync,save,useRemote,draft:()=>local && base && !equal(local,base.dados)?copy(local):null,
    stop(){stopped=true;clearTimeout(timer);}};
}
