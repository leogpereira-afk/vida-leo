import {inicial,aplicar,fases} from '../../../publico/placas/crm-dominio.mjs';
import {regressao} from './regressao.mjs';
import {atender} from './dialogo.mjs';
import {classificar} from './classificar.mjs';
import {autorizar} from './dono.mjs';
import {ponte,receberMake} from './make.mjs';
import {config,contaGraph,entradas,verificar,assinado,pseudonimo,responder,linhaConferida} from './meta.mjs';

const nomes={wa:'WhatsApp',ig:'Instagram Direct'};
const exemplos={
  kit:['KIT09','40 cm','2 kits','Sim'],
  pisos:['Piso para o balcão','Sim','30 cm','2 placas','Sim'],
  financeiro:['Já paguei no Pix'],espessura:['Quero placas de acrílico de 2 mm']
};
const cabecalhos={'Cache-Control':'no-store','Access-Control-Allow-Origin':'https://leogpereira-afk.github.io',
 'Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'OPTIONS, POST'};
const json=(valor,status=200)=>Response.json(valor,{status,headers:cabecalhos});
const erro=status=>json({erro:'Solicitação indisponível.'},status);
const id=()=>crypto.randomUUID().toUpperCase();
const hoje=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date(ms));
const janela=(instante,ms)=>Number.isSafeInteger(instante)&&instante<=ms+30000&&ms-instante<86400000;
function simular(canal,exemplo,dia){
  const ref=id(),referenciaCanal=id(),turnos=[];
  let estado=inicial(),pendencia,humano;
  for(const texto of exemplos[exemplo]){
    const r=atender(estado,{ref,referenciaCanal,canal:nomes[canal],evento:id(),hoje:dia,
      texto,intencao:classificar(texto),pendencia});
    estado=r.novo;pendencia=r.pendencia;humano=r.humano;
    turnos.push({entrada:texto,resposta:r.resposta});
  }
  const o=estado.crm_oportunidades[0];
  return {turnos,humano,ficha:{canal:o.canal,segmento:o.segmento,fase:o.fase,proximo:o.proximo,
    responsavel:o.responsavel,linhas:o.linhas}};
}
async function conferir(cfg){
  const wa=cfg.id==='wa',unificado=cfg.login==='unificado',base=contaGraph(cfg);
  if(!base)return false;
  const url=wa?base+'?fields=id,display_phone_number,is_on_biz_app,platform_type':
    unificado?base+'?fields=id,username':'https://graph.instagram.com/v27.0/me?fields=user_id,username';
  const r=await fetch(url,{headers:{Authorization:'Bearer '+cfg.token},redirect:'error',
    credentials:'omit',signal:AbortSignal.timeout(5000)});
  if(!r.ok)return false;
  const v=await r.json();
  if(wa)return v?.id===cfg.conta&&v.is_on_biz_app===true&&v.platform_type==='CLOUD_API'&&
    linhaConferida(cfg,v.display_phone_number);
  // O /me do Instagram Login devolve user_id. No unificado, /me apontaria
  // para o usuário do sistema e a identificação do perfil vem de /{conta}.
  const perfil=!unificado&&Array.isArray(v?.data)?(v.data.length===1?v.data[0]:null):v;
  return perfil?.username==='placasdemonstrativas.shop'&&
    (unificado?perfil.id===cfg.conta:String(perfil.user_id)===cfg.conta);
}
async function administrar(req,env,rpc,agora,lerPonte){
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cabecalhos});
  if(req.method!=='POST')return erro(405);
  if(!await autorizar(req.headers.get('authorization'),env('EQUIPE_JWT_SECRET'),env('LEO_USUARIO')||'leonardo'))return erro(401);
  const b=await req.json().catch(()=>null);
  const campos={regressao:1,painel:1,assumir:6,versoes:2,status:1,pausar:2,retomar:2,simular:3};
  if(!b||typeof b.acao!=='string'||!Object.hasOwn(campos,b.acao)||Object.keys(b).length!==campos[b.acao])return erro(400);
  const {acao,canal,exemplo}=b;
  if(acao==='regressao')return json(regressao());
  if(acao==='painel')return json(await rpc(acao,{}));
  if(acao==='assumir'||acao==='versoes'){
    const {ref,versao,evento,fase,revisao}=b;
    const valido=v=>typeof v==='string'&&/^[A-Z0-9_-]{1,64}$/i.test(v);
    if(!valido(ref))return erro(400);
    if(acao==='versoes')return json(await rpc(acao,{ref}));
    if(!Number.isSafeInteger(revisao)||revisao<0||!valido(evento)||!Number.isSafeInteger(versao)||versao<1||!fases.includes(fase))return erro(400);
    return json(await rpc(acao,{ref,versao,evento,fase,revisao}));
  }
  if(acao!=='status'&&(typeof canal!=='string'||!Object.hasOwn(nomes,canal)))return erro(400);
  if(acao==='simular'){
    if(typeof exemplo!=='string'||!Object.hasOwn(exemplos,exemplo))return erro(400);
    return json(simular(canal,exemplo,hoje(agora())));
  }
  const integrada=await ponte(env,lerPonte).catch(()=>null);
  if(acao==='retomar'){
    const cfg=canal==='wa'&&integrada||config(env,canal);
    if(!cfg.habilitado||(!cfg.make&&!await conferir(cfg)))return erro(409);
  }
  const s=await rpc(acao,canal?{canal}:{});
  const canais=s.canais.map(c=>{
    const {habilitado,pendencias}=c.id==='wa'&&integrada||config(env,c.id);
    return {...c,habilitado,pendencias};
  });
  const wa=canais.find(c=>c.id==='wa');
  const limite=Number.isInteger(wa?.limite)&&Number.isInteger(wa.reservadas)
    ?' · WhatsApp · '+wa.reservadas.toLocaleString('pt-BR')+' de '+wa.limite.toLocaleString('pt-BR')+
      ' tentativas do Plá nos últimos 32 dias'+(wa.reservadas>=wa.limite?' · Limite atingido. Mantenha o atendimento no celular.':''):'';
  return json({motor:'IA local para reconhecer a intenção e respostas guiadas pelo catálogo'+
    (integrada?' · WhatsApp via Make · final 7971':'')+limite,canais});
}

// O código de passagem entre os perfis é um segredo de uso único. O banco
// recebe só seu derivado. Nome, telefone e conteúdo nunca são chaves de união.
const chaveTroca=(cfg,codigo)=>pseudonimo({...cfg,id:'ponte',conta:'pla'},'troca',codigo);
const vazio=()=>({codigo:'',lado:0,quantidade:0,espera:''});
function desejaMigrar(canal,texto){
  const para=canal==='ig'?'(?:whatsapp|whats|zap)':'(?:instagram|direct|insta)';
  return new RegExp('^(?:(?:quero|posso|vamos) )?(?:continuar|seguir|migrar|falar|ir|passar) (?:pelo|para o|pro|no) '+para+'[?.! ]*$','i').test(texto.trim());
}
export function criar({env,rpc,enviar,agora=Date.now,lerPonte}){
  async function processar(cfg,m){
    if(!janela(m.instante,agora()))return;
    const canal=cfg.id;
    const conversa=await pseudonimo(cfg,'conversa',m.origem),evento=await pseudonimo(cfg,'evento',m.id);
    const ids={canal,conversa,evento};
    const passagem=m.texto.trim().toUpperCase().match(/^PLA-([0-9A-F]{32})$/);
    if(passagem)ids.troca=await chaveTroca(cfg,passagem[1]);
    for(let i=0;i<3;i++){
      const info=await rpc('ler',ids);
      const {estado,pendencia}=info;
      if(info.pausado!==false||info.duplicado||info.ultimo>m.instante||estado.eventos.some(x=>x.id===evento))return;
      const anterior=estado.eventos.find(e=>e.referenciaCanal===conversa&&e.canal===nomes[canal])?.ref;
      if(passagem&&(!info.vinculo||anterior&&info.vinculo!==anterior))return;
      const ref=anterior||info.vinculo||id();
      const o=estado.crm_oportunidades.find(o=>o.ref===ref);
      const base={canal:nomes[canal],referenciaCanal:conversa,evento,ref};
      const destino=canal==='wa'?'ig':'wa';
      const migrar=desejaMigrar(canal,m.texto)&&(!o||(!o.pago&&!o.os&&!o.aceita&&!o.pedido&&!o.bloqueio&&
        !o.pendentes.length&&fases.slice(0,2).includes(o.fase)));
      let r,oferta;
      if(o&&(passagem||o.canal!==base.canal||o.referenciaCanal!==conversa)){
        const novo=aplicar(estado,{tipo:'canal',...base,versao:o.versao,confirmarVinculo:true});
        const original=info.pendenciaOrigem;
        const livre=!o.pago&&!o.os&&!o.aceita&&!o.pedido&&!o.bloqueio&&!o.pendentes.length&&
          fases.slice(0,2).includes(o.fase)&&(!o.linhas.length||original?.espera==='confirmacao');
        const repetir={quantidade:'Qual é a quantidade?',lado:'Você prefere 30 × 30 ou 40 × 40 cm?',
          confirmacao:'Confirma os itens que acabamos de conferir?',sugestao:'Quer cotar o modelo sugerido?'};
        const pergunta=livre?repetir[original?.espera]||'Qual modelo você quer cotar?':'A equipe vai acompanhar a mesma ficha.';
        r={novo,resposta:passagem?'Seu atendimento continua por aqui. '+pergunta:'',
          humano:!livre,pendencia:livre&&original?original:{...vazio(),espera:livre?'modelo':'equipe'}};
      }else{
        const texto=migrar?'Oi':m.texto;
        r=migrar&&o?{novo:aplicar(estado,{tipo:'canal',...base,versao:o.versao}),humano:false}:
          atender(estado,{...base,hoje:hoje(agora()),texto,intencao:classificar(texto),pendencia});
        if(migrar&&!r.humano){
          const outro=destino==='wa'&&await ponte(env,lerPonte).catch(()=>null)||config(env,destino);
          const ativo=outro.habilitado&&(await rpc('status',{})).canais.some(c=>c.id===destino&&!c.pausado);
          r.pendencia=pendencia??vazio();
          if(ativo){
            const codigo=id().replaceAll('-','');
            oferta=await chaveTroca(cfg,codigo);
            const chave='PLA-'+codigo;
            r.resposta=destino==='wa'?'Para continuar no WhatsApp, envie a mensagem deste link em até 15 minutos. https://wa.me/5538998647971?text='+chave:
              'Envie este código no Direct de @placasdemonstrativas.shop em até 15 minutos. Use só no perfil da marca.\n'+chave;
          }else r.resposta='O Plá está indisponível por lá. Podemos continuar por aqui?';
        }
      }
      const pode=Boolean(r.resposta)&&r.resposta.length<=950&&janela(m.instante,agora());
      const gravado=await rpc('registrar',{...ids,...(oferta?{oferta}:{}),ref,instante:m.instante,
        revisao:estado.revisao,novo:r.novo,pendencia:r.pendencia,humano:r.humano,responder:pode});
      if(!gravado.ok)continue;
      if(!gravado.enviar||!pode)return;
      // O Make envia pela mesma linha e devolve o aceite em outra chamada.
      // Uma falha após a reserva fica pendente para conferência, sem reenvio.
      if(cfg.make)return janela(m.instante,agora())?{evento,texto:r.resposta}:undefined;
      let sucesso=false;
      try{
        if(janela(m.instante,agora()))sucesso=await (enviar?enviar(canal,m.origem,r.resposta):responder(cfg,m.origem,r.resposta));
      }catch{/* Entrega incerta. Evitar o reenvio de uma resposta que pode ter chegado. */}
      await rpc('finalizar',{evento,sucesso:sucesso===true});
      return;
    }
    throw Error('Revisão concorrente');
  }
  return async req=>{
    try{
      const url=new URL(req.url),rota=url.pathname.replace(/\/$/,'').split('/').pop();
      if(rota==='admin')return await administrar(req,env,rpc,agora,lerPonte);
      if(rota==='make')return await receberMake(req,{env,lerPonte,rpc,processar,json,erro});
      if(!Object.hasOwn(nomes,rota))return erro(404);
      const cfg=config(env,rota);
      if(req.method==='GET'){
        const valor=verificar(cfg,url.searchParams);
        return valor?new Response(valor,{headers:{'Cache-Control':'no-store'}}):erro(403);
      }
      if(req.method!=='POST')return erro(405);
      const limite=2*1024*1024;
      if(Number(req.headers.get('content-length'))>limite)return erro(413);
      const bytes=new Uint8Array(await req.arrayBuffer());
      if(bytes.length>limite)return erro(413);
      if(!await assinado(cfg,bytes,req.headers.get('x-hub-signature-256')))return erro(403);
      let dados;
      try{dados=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return erro(400);}
      // A Meta também entrega eventos de demonstração e ecos. Só confirme o
      // recebimento desses envelopes assinados. Nunca geram ficha ou resposta.
      const mensagens=entradas(cfg,dados);
      if(!mensagens.length)return json({ok:true,ignorado:true});
      if(!cfg.habilitado)return erro(409);
      for(const msg of mensagens)await processar(cfg,msg);
      return json({ok:true});
    }catch{return erro(503);}
  };
}
