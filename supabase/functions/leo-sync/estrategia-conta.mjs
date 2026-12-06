// Registro de planejamento do dono. Acesso à tabela fica restrito ao servidor.
const fields = ['logs','tasks','decisions','meetings','strategyAgendas'];
const collections = ['logs','tasks','decisions'];
const slots = new Set(['grupo','impresilk','fortemais','domo','minaslab']);
const encoder = new TextEncoder();
const obj = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 150;
const revision = value => Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
function records(rows) {
  return Array.isArray(rows) && rows.every(row=>obj(row) && validId(row.id)) &&
    new Set(rows.map(row=>row.id)).size === rows.length;
}
function knownKeys(value) { return obj(value) && Object.keys(value).every(key=>slots.has(key)); }
function validPlan(doc) {
  if (!obj(doc) || Object.keys(doc).length !== fields.length || !fields.every(key=>Object.hasOwn(doc,key))) return false;
  if (!collections.every(key=>records(doc[key]) && doc[key].every(row=>slots.has(row.company)))) return false;
  if (!knownKeys(doc.meetings) || !knownKeys(doc.strategyAgendas)) return false;
  if (!Object.values(doc.meetings).every(slot=>obj(slot) && records(slot.history) &&
    (!slot.current || (obj(slot.current) && validId(slot.current.id))))) return false;
  return Object.values(doc.strategyAgendas).every(entries=>Array.isArray(entries) &&
    entries.every(e=>obj(e) && validId(e.id) && ['log','task','decision'].includes(e.type)));
}
const blank = () => ({logs:[],tasks:[],decisions:[],meetings:{},strategyAgendas:{}});
async function accountHash(account) {
  const digest = await crypto.subtle.digest('SHA-256',encoder.encode(account));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export function bancoContaEstrategia(sb,contaId) {
  const chave='estrategia:planejamento:v1:'+contaId;
  return {
    async ler(){
      const {data,error}=await sb.from('leo_config').select('valor').eq('chave',chave).maybeSingle();
      if(error)throw error;
      return data?.valor || null;
    },
    async gravar(base,dados){
      const row={valor:{versao:base+1,dados},atualizado_em:new Date().toISOString()};
      if(base===0) {
        const {error}=await sb.from('leo_config').insert({chave,...row});
        if(error?.code==='23505')return false;
        if(error)throw error;
        return true;
      }
      const {data,error}=await sb.from('leo_config').update(row).eq('chave',chave)
        .eq('valor->>versao',String(base)).select('chave');
      if(error)throw error;
      return data.length===1;
    },
  };
}
export async function atenderContaEstrategia(corpo,conta,abrirBanco,cors) {
  const reply=(status,result)=>new Response(JSON.stringify(result),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(!conta)return reply(401,{erro:'Entre com a conta do proprietário da Central.'});
  try {
    const contaId=await accountHash(conta);
    const banco=await abrirBanco(contaId);
    if(corpo.acao==='estrategiaContaLer' && Object.keys(corpo).length===1){
      const row=await banco.ler();
      if(row && (!revision(row.versao) || row.versao<1 || !validPlan(row.dados))) throw Error('dados');
      return reply(200,{contaId,versao:row?.versao || 0,dados:row?.dados || blank()});
    }
    if(corpo.acao!=='estrategiaContaSalvar' || Object.keys(corpo).some(key=>!['acao','base','dados'].includes(key)) || !revision(corpo.base) || !validPlan(corpo.dados)) {
      return reply(400,{erro:'Planejamento ou versão inválidos.'});
    }
    if(encoder.encode(JSON.stringify(corpo.dados)).length>4*1024*1024)return reply(413,{erro:'O registro de planejamento excedeu o limite de armazenamento.'});
    if(!await banco.gravar(corpo.base,corpo.dados))return reply(409,{erro:'Outro aparelho atualizou o planejamento.'});
    return reply(200,{contaId,versao:corpo.base+1});
  } catch { return reply(503,{erro:'O planejamento da conta está temporariamente indisponível.'}); }
}
