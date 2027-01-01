(function(root){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NOMES={ga4:'Site · Analytics',search:'Busca Google',perfil:'Perfil da Empresa',instagram:'Instagram',meta_ads:'Meta Ads',google_ads:'Google Ads'};
const GRUPOS={
 google:{nome:'Google',fontes:['ga4','search','perfil']},
 google_ads:{nome:'Google Ads',fontes:['google_ads']},
 meta:{nome:'Meta',fontes:['instagram','meta_ads']}
};
const MARCAS={fortemais:'Fortemais',domo:'Domo',minaslab:'MinasLab'};
const chave=m=>({domo:'dm',fortemais:'fm',minaslab:'ml'}[m]+'-direto-prova');
const instante=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):0;
const hora=x=>instante(x)?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'';
const anuncios=f=>f==='meta_ads'||f==='google_ads';
const FALHAS={
 conta_ads_inativa:['Conta inativa','Confira a situação da conta no Google Ads.'],
 projeto_ads:['Acesso de produção pendente','Confira a liberação de relatórios no Google Cloud.'],
 api_desativada:['Serviço desativado','Ative a API deste serviço no projeto Google da Central.'],
 permissao:['Sem permissão','Confira o acesso do perfil a esta conta no provedor.'],
 escopo:['Permissão ausente','Autorize as permissões solicitadas pelo serviço.'],
 temporario:['Serviço indisponível','Tente a coleta novamente em alguns minutos.'],
 renovar:['Autorização vencida','Renove o acesso deste provedor.'],
 sem_autorizacao:['Sem autorização','Conecte o provedor para continuar.'],
 vinculo:['Vínculo divergente','Escolha uma conta desta empresa.'],
 coleta:['Leitura não concluída','Tente coletar novamente.']
};
function situacao(p,a,agora=Date.now()){
 const pendente=(titulo,passo)=>({tom:'pendente',titulo,passo});
 if(!p.configurado)return pendente('Configuração pendente','Configure o aplicativo no servidor.');
 if(!p.autorizado)return pendente(p.conectadoEm?'Renovar acesso':'Falta autorizar','Autorize o provedor para continuar.');
 if(!a.ativo?.id)return pendente('Escolher conta','A autorização já foi salva.');
 const t=instante(a.tentativaEm),limite=Math.max(instante(a.vinculadoEm),instante(p.conectadoEm));
 if(!t||t<limite||t>agora+300000||!a.resultado)return pendente('Leitura pendente','Use Coletar agora para testar esta conta.');
 const quando=hora(a.tentativaEm);
 if(a.resultado==='ok'&&agora-t>48*3600000)return {...pendente('Leitura antiga','Atualize os dados desta conta.'),quando};
 if(a.resultado==='ok')return {tom:'ok',titulo:'Leitura confirmada',quando};
 if(a.resultado==='parcial')return {...pendente('Leitura parcial','Parte dos indicadores está disponível.'),quando};
 const [titulo,passo]=Object.hasOwn(FALHAS,a.resultado)?FALHAS[a.resultado]:FALHAS.coleta;
 return {tom:'erro',titulo,passo,quando};
}
// Compartilha apenas uma confirmação em andamento. A URL limpa continua na aba
// de conexões e uma remontagem posterior volta a consultar o estado persistido.
const retornos=new Map();
function concluirRetorno(chamar,empresa){
 if(retornos.has(empresa))return retornos.get(empresa);
 if(!root.location)return Promise.resolve(null);
 const q=new URLSearchParams(root.location.search),nonce=q.get('fm');
 if(!nonce)return Promise.resolve(null);
 const limpar=p=>root.history.replaceState(root.history.state,'',root.location.pathname+'?mkt='+empresa+'&conexoes='+p+'#marketing');
 const retorno=(async()=>{
  limpar('1');
  if((q.get('mkt')||'fortemais')!==empresa)throw Error('Empresa diferente da escolhida. Inicie a conexão na empresa correta.');
  const remover=()=>root.sessionStorage?.removeItem?.(chave(empresa));
  if(q.get('resultado')!=='ok'){
   remover();
   const motivo=q.get('resultado');
   if(motivo==='state')throw Error('Pedido de autorização vencido. Reabra o acesso nesta aba.');
   if(motivo==='sem_refresh')throw Error('O Google não liberou a renovação automática. Autorize novamente.');
   throw Error('O provedor não concluiu a autorização. Confira o acesso anterior abaixo.');
  }
  const prova=root.sessionStorage?.getItem(chave(empresa));
  if(!/^[a-f0-9]{64}$/.test(nonce)||!/^\w{64}$/.test(prova||''))throw Error('Pedido vencido ou aberto em outra aba. Inicie a conexão nesta aba.');
  try{
   const r=await chamar('marketingDiretoConfirmar',{nonce,prova});
   if(Object.hasOwn(GRUPOS,r.provedor)&&new URLSearchParams(root.location.search).get('mkt')===empresa)limpar(r.provedor);
   return r;
  }finally{remover()}
 })().finally(()=>retornos.delete(empresa));
 retornos.set(empresa,retorno);
 return retorno;
}
function montar(el,{api,empresa='fortemais',bloqueado=()=>false,lerRetorno=true}){
 if(!Object.hasOwn(MARCAS,empresa))throw Error('Empresa inválida.');
 const nome=MARCAS[empresa],destino=lerRetorno&&root.location?new URLSearchParams(root.location.search).get('conexoes'):null;
 let status=null,acao=null,aviso=null,lista=null,troca=null,saindo=false;
 const fonte=f=>status?.fontes?.[f]||{};
 const prov=p=>status?.provedores?.[p]||{};
 const grupo=f=>Object.keys(GRUPOS).find(p=>GRUPOS[p].fontes.includes(f));
 const info=f=>situacao(prov(grupo(f)),fonte(f));
 let alvo=Object.hasOwn(GRUPOS,destino)?destino:grupo(destino);
 const desativado=impedido=>acao||impedido?'disabled':'';
 const msg=(id,texto,falha=false)=>{aviso={id,texto,falha}};
 const mensagem=id=>aviso?.id===id?`<p tabindex="-1" data-mensagem role="${aviso.falha?'alert':'status'}">${esc(aviso.texto)}</p>`:'';
 const chamar=async (acao,extra={})=>{
  const r=await api('POST',{acao,empresa,...extra});
  if(r?.ok!==true)throw Error(r?.erro||'Não foi possível concluir a conexão.');
  return r;
 };
 async function consultar(){
  const r=await chamar('marketingDiretoStatus');
  if(!r.provedores||!r.fontes)throw Error('O serviço não confirmou o estado dos acessos.');
  status=r;
 }
 function selecao(f){
  if(lista?.fonte!==f)return '';
  const exigir=anuncios(f)||!!fonte(f).ativo;
  const opcoes=lista.ativos.map(a=>`<option value="${esc(a.id)}" ${a.id===lista.escolha?'selected':''}>${esc(a.nome)} · ${esc(a.id)}</option>`).join('');
  return `<form data-vincular>
   ${opcoes?`<label>Conta de ${NOMES[f]} para ${nome}
   <select name="ativo" required ${desativado()}>${opcoes}<option disabled ${lista.escolha?'':'selected'} value="">Escolha uma conta…</option></select></label>
   ${exigir?`<label class="mkt-validar"><input type="checkbox" required ${desativado()}> <span data-resumo-conta>Confirme que a conta pertence à ${nome}.</span></label>`:''}
   <button type="submit" ${desativado()}>Vincular à ${nome}</button>`:'<p>Nenhuma conta disponível. Confira as permissões no provedor.</p>'}
   <button type="button" data-cancelar ${desativado()}>Cancelar</button>
   ${lista.limitado?'<small>O provedor retornou apenas parte das contas.</small>':''}</form>`;
 }
 function linha(f){
  const a=fonte(f),p=prov(grupo(f)),s=info(f),conta=a.ativo;
  const possivel=p.autorizado&&p.configurado;
  const listaAberta=lista?.fonte===f;
  const renovar=['renovar','sem_autorizacao','escopo'].includes(a.resultado)&&s.tom==='erro';
  return `<div class="mkt-canal" data-fonte-direta="${f}">
   <div><h4>${NOMES[f]}</h4><span>${esc(conta?.nome||conta?.id||'Sem conta vinculada')}</span>
    ${conta?.id&&conta.id!==conta.nome?`<small>${esc(conta.id)}</small>`:''}</div>
   <div><b class="mkt-situacao" data-tom="${s.tom}">${s.titulo}</b>
    ${s.quando?`<small>${s.tom==='erro'?'Tentativa':'Coleta'} · ${s.quando}</small>`:''}
    ${possivel&&s.passo?`<small>${s.passo}</small>`:''}</div>
   <div class="mkt-direto-acoes">
    ${conta&&possivel?`<button type="button" data-coletar="${f}" ${desativado(renovar||listaAberta)}>Coletar agora</button>`:''}
    ${possivel&&!listaAberta?`<button type="button" data-listar="${f}" ${desativado(renovar)}>${conta?'Trocar conta':'Selecionar conta'}</button>`:''}
   </div>${mensagem(f)}${selecao(f)}
  </div>`;
 }
 function cartao(p){
  const g=GRUPOS[p],s=prov(p);
  const renovar=g.fontes.some(f=>info(f).tom==='erro'&&['renovar','sem_autorizacao','escopo'].includes(fonte(f).resultado));
  const titulo=!s.configurado?'Configuração pendente':renovar?'Revisar autorização':s.autorizado?'Autorizado':s.conectadoEm?'Acesso vencido':'Falta autorizar';
  const confirmacao=troca===p;
  return `<article class="mkt-provedor" data-provedor="${p}" tabindex="-1">
   <div class="mkt-provedor-topo"><div><h3>${g.nome}</h3><span>${titulo}${hora(s.conectadoEm)?' · '+hora(s.conectadoEm):''}</span></div>
    ${!confirmacao?`<button type="button" data-conectar="${p}" ${desativado(!s.configurado)}>${s.autorizado&&!renovar?'Gerenciar acesso':s.conectadoEm||renovar?'Renovar acesso':'Conectar diretamente'}</button>`:''}</div>
   ${confirmacao?`<div class="mkt-confirmar"><strong>Substituir o acesso de ${g.nome} da ${nome}?</strong>
    <p>A nova autorização será usada em ${g.fontes.map(f=>NOMES[f]).join(', ')}. Confira o perfil no provedor e teste as contas ao voltar.</p>
    <button type="button" data-renovar="${p}" ${desativado()}>Continuar no provedor</button> <button type="button" data-cancelar ${desativado()}>Cancelar</button></div>`:''}
   ${mensagem('p-'+p)}
   ${s.autorizado?g.fontes.map(linha).join(''):`<p class="mkt-nota">${g.fontes.map(f=>NOMES[f]+(fonte(f).ativo?' · '+esc(fonte(f).ativo.nome):'')).join(' / ')}. ${s.configurado?'Autorize para verificar o acesso.':'Configure o aplicativo no servidor.'}</p>`}
  </article>`;
 }
 function desenhar(){
  if(!el.isConnected)return;
  const todas=Object.keys(NOMES),ok=status?todas.filter(f=>info(f).tom==='ok').length:0;
  const ordem=Object.keys(GRUPOS).sort((a,b)=>Number(b===alvo)-Number(a===alvo));
  el.innerHTML=`<section class="mkt-fonte fmkt-direto" aria-busy="${!!acao}">
   <div class="mkt-direto-topo"><h2>Conexões · ${nome}</h2>
    ${status?`<b class="mkt-situacao" data-tom="${ok===todas.length?'ok':'pendente'}">${ok} de ${todas.length} leituras confirmadas</b>`:''}
    <button type="button" data-rever ${desativado()}>Conferir status</button></div>
   <p class="mkt-nota">Coletar agora testa o acesso e busca os indicadores. Reler dados atualiza a visão geral. Horários de Brasília.</p>
   ${mensagem('geral')}${status?ordem.map(cartao).join(''):''}
   </section>`;
  const ligar=(seletor,fn)=>el.querySelectorAll(seletor).forEach(b=>b.onclick=()=>{if(!acao)fn(b)});
  ligar('[data-rever]',()=>executar('geral','Conferindo acessos…',async()=>{await consultar();msg('geral','Status consultado. Confira a última leitura de cada conta.')}));
  ligar('[data-conectar]',b=>{
   const p=b.dataset.conectar;
   if(!prov(p).configurado)return;
   if(prov(p).autorizado||prov(p).conectadoEm){
    troca=p;lista=null;aviso=null;desenhar();el.querySelector('[data-renovar]')?.focus();
   }else iniciar(p);
  });
  ligar('[data-renovar]',b=>{if(b.dataset.renovar===troca)iniciar(troca)});
  ligar('[data-cancelar]',()=>{const seletor=troca?'[data-conectar="'+troca+'"]':'[data-listar="'+lista?.fonte+'"]';lista=troca=aviso=null;desenhar();el.querySelector(seletor)?.focus()});
  ligar('[data-listar]',b=>{
   const f=b.dataset.listar;
   lista=troca=null;
   executar(f,'Buscando contas…',async()=>{
    const r=await chamar('marketingDiretoListar',{fonte:f});
    lista={fonte:f,ativos:r.ativos||[],limitado:r.limitado,escolha:''};
   });
  });
  ligar('[data-coletar]',b=>{
   const f=b.dataset.coletar;
   lista=troca=null;
   executar(f,'Testando o acesso e coletando indicadores…',async()=>{
    const r=await chamar('marketingDiretoColetar',{fonte:f});
    await consultar();
    const atual=info(f);
    if(r.estado==='parcial')msg(f,'Coleta parcial recebida. Confira os indicadores disponíveis.');
    else if(r.estado==='ok'&&atual.tom==='ok')msg(f,'Leitura confirmada para '+(fonte(f).ativo.nome||fonte(f).ativo.id)+'. Use Reler dados para atualizar o resumo.');
    else msg(f,'Leitura ainda sem confirmação. Confira o status desta conta.',true);
   });
  });
  const form=el.querySelector('[data-vincular]'),campo=form?.querySelector('select');
  if(!campo)return;
  const f=lista.fonte,check=form.querySelector('input[type=checkbox]');
  campo.onchange=()=>{
   lista.escolha=campo.value;
   const a=lista.ativos.find(a=>a.id===campo.value);
   if(check){
    check.checked=false;
    form.querySelector('[data-resumo-conta]').textContent=a?'Confirmo que '+a.nome+' ('+a.id+') é a conta da '+nome+'.':'Confirme a conta da '+nome+'.';
   }
  };
  form.onsubmit=e=>{
   e.preventDefault();
   const id=campo.value;
   if(acao||lista?.fonte!==f||!id||!lista.ativos.some(a=>a.id===id)||check&&(!check.checked||lista.escolha!==id))return;
   executar(f,'Confirmando o vínculo com a '+nome+'…',async()=>{
    const r=await chamar('marketingDiretoVincular',{fonte:f,ativo:id});
    lista=null;await consultar();
    if(fonte(f).ativo?.id!==id){msg(f,'A conta escolhida não foi confirmada. Confira o vínculo antes de coletar.',true);return}
    msg(f,'Conta vinculada à '+nome+'. Use Coletar agora para testar a leitura.'+(r.aviso==='status_pendente'?' O resumo ainda precisa ser atualizado.':''));
   });
  };
 }
 function iniciar(p){
  executar('p-'+p,'Abrindo '+GRUPOS[p].nome+'…',async()=>{
   const prova=Array.from(root.crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
   root.sessionStorage.setItem(chave(empresa),prova);
   try{
    const r=await chamar('marketingDiretoInicio',{provedor:p,prova});
    const u=new URL(r.url);
    const valido=p==='meta'?u.origin==='https://www.facebook.com'&&/^\/v\d+\.\d+\/dialog\/oauth$/.test(u.pathname):u.origin==='https://accounts.google.com'&&u.pathname==='/o/oauth2/v2/auth';
    if(!valido||u.username||u.password||u.searchParams.get('redirect_uri')!=='https://heveemylixartyijxewh.supabase.co/functions/v1/leo-sync/googleCallback')throw Error('Endereço de autorização inválido.');
    if(!el.isConnected)throw Error('Abra novamente a conexão na empresa escolhida.');
    // Se o usuário voltar sem autorizar, o cache de navegação pode
    // restaurar a página com os botões ainda bloqueados.
    root.addEventListener?.('pageshow',e=>{
     if(!e.persisted||!el.isConnected||!saindo)return;
     saindo=false;acao=troca=null;
     root.sessionStorage.removeItem(chave(empresa));
     executar('geral','Conferindo acessos…',async()=>{
      await consultar();msg('geral','Retorno sem confirmação. Confira o acesso atual antes de tentar novamente.',true);
     });
    },{once:true});
    root.location.assign(u.href);saindo=true;
   }catch(e){root.sessionStorage.removeItem(chave(empresa));throw e}
  });
 }
 function mensagemSegura(e){
  const erro=String(e?.message||'');
  return /^[^{}<>]{1,210}$/.test(erro)&&!/(https?:|bearer|token|secret|[a-z\d_-]{32,})/i.test(erro)?erro:'Não foi possível confirmar o acesso. Confira o status antes de tentar novamente.';
 }
 async function executar(id,progresso,fn){
  if(acao)return;
  if(bloqueado()&&status){msg(id,'Salve ou cancele o cadastro aberto antes de continuar.',true);desenhar();return}
  acao=id;msg(id,progresso);desenhar();
  try{aviso=null;await fn()}
  catch(e){
   const motivo=mensagemSegura(e);
   if(id!=='geral'){
    try{await consultar()}catch{status=null}
   }else status=null;
   msg(status?id:'geral',motivo,true);
  }finally{
   if(!saindo){
    acao=null;desenhar();
    if(id!=='geral'||aviso?.falha)(el.querySelector('[data-mensagem]')||el.querySelector('form select'))?.focus?.({preventScroll:true});
   }
  }
 }
 executar('geral','Conferindo conexões…',async()=>{
  let r,falha;
  try{if(lerRetorno)r=await concluirRetorno(chamar,empresa)}catch(e){falha=e}
  await consultar();
  if(falha){msg('geral',mensagemSegura(falha),true);return}
  if(!r)return;
  const g=Object.hasOwn(GRUPOS,r.provedor)?GRUPOS[r.provedor]:null;
  if(g)alvo=r.provedor;
  if(g&&!prov(r.provedor).autorizado){msg('geral','O servidor ainda não confirmou o acesso de '+g.nome+'. Confira o status.',true);return}
  const falta=g?.fontes.some(f=>!fonte(f).ativo);
  msg('geral','Autorização direta concluída'+(g?' · '+g.nome:'')+' · '+nome+'. '+(falta?'Escolha a conta de cada canal pendente.':'Use Coletar agora para testar as contas vinculadas.')+(r.aviso==='status_pendente'?' O resumo ainda precisa ser atualizado.':''));
 });
 return {ocupado:()=>!!acao};
}
root.LeoMarketingDireto={montar,situacao};
})(globalThis);
