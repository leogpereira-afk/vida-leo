import {criar} from './servico.mjs';

const env=(k:string)=>Deno.env.get(k)||'';
async function rpc(acao:string,dados:unknown){
  const chave=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!chave)throw Error('Serviço indisponível');
  const r=await fetch(env('SUPABASE_URL')+'/rest/v1/rpc/leo_placas_pla',{
    method:'POST',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8500),
    headers:{apikey:chave,Authorization:'Bearer '+chave,'Content-Type':'application/json'},
    body:JSON.stringify({p_acao:acao,p_dados:dados})
  });
  if(!r.ok)throw Error('Operação indisponível');
  return r.json();
}
Deno.serve(criar({env,rpc}));
