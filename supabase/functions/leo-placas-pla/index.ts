import {criar} from './servico.mjs';

const env=(k:string)=>Deno.env.get(k)||'';
async function consultar(recurso:'leo_placas_pla'|'leo_placas_pla_make'|'leo_placas_fila',corpo:unknown){
  const chave=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!chave)throw Error('Serviço indisponível');
  const r=await fetch(env('SUPABASE_URL')+'/rest/v1/rpc/'+recurso,{
    method:'POST',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8500),
    headers:{apikey:chave,Authorization:'Bearer '+chave,'Content-Type':'application/json'},
    body:JSON.stringify(corpo)
  });
  if(!r.ok)throw Error('Operação indisponível');
  return r.json();
}
const rpc=(acao:string,dados:unknown)=>consultar(['assumir','versoes','painel'].includes(acao)?'leo_placas_fila':'leo_placas_pla',{p_acao:acao,p_dados:dados});
const lerPonte=()=>consultar('leo_placas_pla_make',{});
Deno.serve(criar({env,rpc,lerPonte}));
