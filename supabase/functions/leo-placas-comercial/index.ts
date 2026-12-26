// Compatibilidade apenas para clientes antigos. O conteúdo foi retirado.
import {autorizar} from './dono.mjs';
Deno.serve(async (req:Request)=>{
  const ok=await autorizar(req.headers.get('authorization'),Deno.env.get('EQUIPE_JWT_SECRET'),Deno.env.get('LEO_USUARIO')||'leonardo');
  return new Response(null,{status:ok?410:401,headers:{'Cache-Control':'no-store'}});
});
