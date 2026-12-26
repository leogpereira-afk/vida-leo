// O crachá de acesso do dono segue os critérios da Central em leo-sync.
const enc = new TextEncoder();
const json = (str) => JSON.parse(new TextDecoder().decode(b64url(str)));
function b64url(str) {
  let s=str.replaceAll('-','+').replaceAll('_','/');
  while(s.length%4) s+='=';
  return Uint8Array.from(atob(s), c=>c.charCodeAt(0));
}
export async function autorizar(auth, segredo, dono) {
  if (!segredo || !dono || !auth || auth.length>8192 || !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/i.test(auth)) return false;
  try {
    const [header,body,sig]=auth.slice(7).split('.');
    const chave=await crypto.subtle.importKey('raw',enc.encode(segredo),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    if (!await crypto.subtle.verify('HMAC',chave,b64url(sig),enc.encode(header+'.'+body))) return false;
    const p=json(body);
    return json(header).alg==='HS256' && p.sis==='central' && p.papel==='dono' && typeof p.sub==='string'
      && p.sub.toLowerCase()===dono.toLowerCase() && (p.uso===undefined||p.uso==='')
      && Number.isFinite(p.exp) && p.exp>Math.floor(Date.now()/1000);
  } catch {return false;}
}
