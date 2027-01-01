(function(root){
'use strict';
const marcas={fortemais:'Fortemais',impresilk:'Impresilk',domo:'Domo',minaslab:'MinasLab',diamond:'Diamond',bosques:'Portal dos Bosques'};
const adicionais=['diamond','bosques'];
const canais={site:'Site',instagram:'Instagram',linkedin:'LinkedIn',facebook:'Facebook',youtube:'YouTube'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const variacao=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b>0?(a-b)/b*100:null;
function hora(fontes){
 const v=fontes.map(f=>f.coletadoEm).filter(x=>x&&Number.isFinite(Date.parse(x))).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
 return v?'Última coleta · '+new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})+' · São Paulo':'Sem coleta confirmada';
}
// Se o módulo de canais não carregar, mostrar só a evidência já projetada pelo servidor.
function leituraSimples(el,d){
 const linhas=[['ga4','usuarios','Visitantes ativos'],['instagram','alcance','Contas alcançadas'],['perfil','ligacoes','Cliques para ligar']];
 const conteudo=linhas.map(([id,k,n])=>{
  const f=d.detalhe.fontes.find(f=>f.id===id),p=f?.periodos.find(x=>x.completo),v=p?.metricas[k];
  const ant=p&&f.periodos.find(q=>q.completo&&Date.parse(q.fim)+86400000===Date.parse(p.inicio)&&Date.parse(q.fim)-Date.parse(q.inicio)===Date.parse(p.fim)-Date.parse(p.inicio));
  const dif=f?.estado==='ok'&&!f.atrasado?variacao(v,ant?.metricas[k]):null;
  return `<div class="mkt-numeros"><span>${n}</span><strong>${Number.isFinite(v)?v.toLocaleString('pt-BR'):'Sem dado confirmado'}</strong>${dif===null?'':(dif>0?'+':'')+dif.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%'}<small>${esc(f?.identidade||'')}</small></div>`;
 });
 const nomes=d.detalhe.fontes.find(f=>f.id==='ga4')?.periodos[0]?.tabelas?.canais||[];
 el.innerHTML=`<section class="mkt-grade">${conteudo.join('')}<span>${d.empresa.id==='fortemais'?'Instagram da marca · @fortemais':''}</span></section><div data-tabelas>${nomes.map(x=>esc(x.nome)).join(' · ')}</div><button data-resumo>Preparar resumo para Aurora</button><textarea hidden readonly></textarea>`;
 el.querySelector('[data-resumo]').onclick=()=>{const t=el.querySelector('textarea');t.value='Marketing · '+d.empresa.nome+'\n'+el.querySelector('.mkt-grade').textContent;t.hidden=false};
}
function montar(container,{api,empresa='fortemais',filtro={},integracao=null}={}){
 if(integracao&&(!Object.hasOwn(marcas,empresa)||adicionais.includes(empresa)))throw Error('Empresa inválida.');
 const consulta=root.location?.search?new URLSearchParams(root.location.search):null;
 // O retorno legado da Fortemais não incluía a marca. Nunca inferir pelo último filtro.
 let marca=integracao?empresa:[consulta?.get('mkt'),consulta?.has('fm')?'fortemais':null,filtro.marketingEmpresa,empresa].find(id=>Object.hasOwn(marcas,id))||'fortemais';
 let idLeitura=0,controle=null,contas=null,conteudo=null,ocupado=false,edicao=false;
 const completo=!!root.LeoMarketingConteudo;
 const painel=container.ownerDocument.createElement('section');painel.className='mkt-painel';
 container.replaceChildren(painel);
 const ativo=id=>!adicionais.includes(id)||Object.values(contas?.dados?.[id]||{}).some(c=>c.ativo===true);
 function guardar(){
  if(integracao)return;
  filtro.marketingEmpresa=marca;
  if(!root.history?.replaceState||!root.location?.pathname)return;
  const q=new URLSearchParams(root.location.search);q.set('mkt',marca);
  root.history.replaceState(root.history.state,'',root.location.pathname+'?'+q+'#marketing');
 }
 const opcoes=()=>Object.entries(marcas).filter(([id])=>ativo(id)).map(([id,n])=>`<option value="${id}" ${id===marca?'selected':''}>${n}</option>`).join('');
 function topo(fontes=[]){
  return `<header class="mkt-topo"><div class="mkt-titulo"><h1>Marketing</h1>
   <span>${fontes.length?hora(fontes):ocupado?'Consultando dados…':'Sem coleta confirmada'}</span></div>
   ${integracao?'':'<label class="mkt-empresa"><span>Empresa</span><select data-empresa>'+opcoes()+'</select></label>'}
   <button type="button" data-atualizar title="Consultar o que já foi coletado" ${ocupado?'disabled':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2-5.3L20 9m0-6v6h-6"/></svg>Reler dados</button>
   </header><div data-aviso role="status" aria-live="polite"></div>`;
 }
 const emEdicao=()=>edicao||controle?.podeAtualizar?.()===false;
 function permitido(){
  if(!emEdicao())return true;
  painel.querySelector('[data-aviso]').textContent=controle?.emConexao?.()?'Aguarde a conferência do acesso antes de trocar de tela.':'Salve ou cancele a edição antes de continuar.';return false;
 }
 function conectar(){
  painel.querySelector('[data-atualizar]').onclick=()=>{if(permitido())carregar()};
  if(integracao)return;
  painel.querySelector('[data-empresa]').onchange=e=>{
   if(!permitido()||!Object.hasOwn(marcas,e.target.value)||!ativo(e.target.value)){e.target.value=marca;return}
   marca=e.target.value;guardar();controle=null;carregar();
  };
 }
 const obter=async acao=>{
  try{
   const r=await api('POST',{acao});
   return r?.ok===true&&Number.isSafeInteger(r.versao)&&r.dados?r:null;
  }catch{return null}
 };
 async function salvar(dados){
  if(!conteudo||edicao)throw Error('Releia os dados antes de salvar.');
  edicao=true;
  try{
   const r=await api('POST',{acao:'marketingConteudoSalvar',versao:conteudo.versao,dados});
   if(r?.ok!==true||r.versao!==conteudo.versao+1||!r.dados)throw Error();
   conteudo=r;return r.dados;
  }catch(e){throw Error(e?.status===409?'Outra sessão alterou os dados. Copie suas mudanças e releia o painel.':'Não foi possível confirmar a gravação. Os campos foram mantidos.')}
  finally{edicao=false}
 }
 function cadastro(alvo){
  alvo.innerHTML=`<details class="mkt-cadastro"><summary>Adicionar empresa / Cadastrar contas</summary>
   ${!contas?'<p role="alert">Contas indisponíveis. Use Reler dados para tentar novamente.</p>':`<p>Confirme um canal ativo para mostrar a empresa no seletor. O cadastro não inicia coleta automática.</p>
   <form><label>Empresa<select name="marca">${adicionais.map(id=>`<option value="${id}" ${id===marca?'selected':''}>${marcas[id]}</option>`).join('')}</select></label>
   <label>Canal<select name="canal">${Object.entries(canais).map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select></label>
   <label>Endereço público<input required type="url" maxlength="240" name="url" placeholder="https://" autocomplete="off"></label>
   <label><input type="checkbox" name="ativo"> Canal ativo confirmado</label>
   <button>Salvar conta</button><button type="button" data-cancelar-conta>Cancelar</button></form><p role="status"></p>`}</details>`;
  if(!contas)return;
  const form=alvo.querySelector('form'),campo=k=>form.querySelector('[name="'+k+'"]'),aviso=alvo.querySelector('[role=status]');
  function preencher(){
   const c=contas.dados[campo('marca').value]?.[campo('canal').value];
   campo('url').value=c?.url||'';campo('ativo').checked=c?.ativo===true;aviso.textContent='';edicao=false;
   campo('marca').disabled=campo('canal').disabled=false;
  }
  preencher();campo('marca').onchange=campo('canal').onchange=preencher;
  campo('url').oninput=campo('ativo').onchange=()=>{edicao=true;campo('marca').disabled=campo('canal').disabled=true};
  form.querySelector('[data-cancelar-conta]').onclick=()=>{preencher();alvo.querySelector('details').open=false};
  form.onsubmit=async e=>{
   e.preventDefault();
   const empresa=campo('marca').value,canal=campo('canal').value,url=campo('url').value.trim();
   const controles=form.querySelectorAll('input,button,select');
   controles.forEach(x=>x.disabled=true);edicao=true;
   try{
    const r=await api('POST',{acao:'marketingCadastroSalvar',empresa,canal,url,ativo:campo('ativo').checked,versao:contas.versao});
    if(!r?.ok||!r.dados||r.versao!==contas.versao+1)throw Error();
    contas=r;edicao=false;
    if(adicionais.includes(marca)){carregar();return}
    painel.querySelector('[data-empresa]').innerHTML=opcoes();
    aviso.textContent='Conta salva. '+(ativo(empresa)?marcas[empresa]+' já está no seletor.':'Empresa oculta até ter um canal ativo.');
   }catch(e){aviso.textContent=e?.status===409?'Cadastro alterado em outra sessão. Releia os dados.':'Não foi possível salvar. Confira o endereço HTTPS do canal, sem parâmetros.'}
   finally{controles.forEach(x=>x.disabled=edicao&&x.tagName==='SELECT')}
  };
 }
 function dadosExtras(){
  const links=Object.entries(contas.dados[marca]).filter(([k,v])=>Object.hasOwn(canais,k)&&v.ativo&&/^https:\/\//i.test(v.url));
  painel.innerHTML=topo()+`<section data-extras class="mkt-fonte"><h2>${marcas[marca]}</h2><p>Canais ativos confirmados pelo dono. Sem indicadores automáticos para esta empresa.</p>
   <div class="fmkt-acoes">${links.map(([id,c])=>`<a class="fmkt-link" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${canais[id]} ↗</a>`).join('')}</div><h3>Administração</h3><div data-cadastro></div></section>`;
  conectar();cadastro(painel.querySelector('[data-cadastro]'));
 }
 async function carregar(){
  const id=++idLeitura,atual=()=>id===idLeitura&&painel.isConnected;
  const anterior=controle?.estado?.();controle=null;ocupado=true;
  painel.setAttribute('aria-busy','true');
  painel.innerHTML=topo()+`<div role="status" aria-label="Carregando Marketing" class="mkt-esqueleto"><div></div><div></div><div></div><div></div><div></div><div></div></div>`;
  conectar();
  try{
   const cad=completo&&!integracao?obter('marketingCadastros'):null;
   if(adicionais.includes(marca)){
    const contasAtuais=await cad;if(!atual())return;contas=contasAtuais;
    if(ativo(marca)){ocupado=false;guardar();dadosExtras();return}
    marca='fortemais';
   }
   guardar();
   const [d,c,b]=await Promise.all([api('POST',{acao:'marketingPainel',empresa:marca}),cad,completo?obter('marketingConteudo'):null]);
   if(!atual())return;
   if(d?.ok!==true||d.empresa?.id!==marca||!Array.isArray(d.detalhe?.fontes))throw Error();
   contas=c;conteudo=b;ocupado=false;
   painel.innerHTML=topo(d.detalhe.fontes)+'<div data-forte></div>';conectar();
   const alvo=painel.querySelector('[data-forte]');
   if(!root.LeoFortemaisMarketing){leituraSimples(alvo,d);return}
   controle=root.LeoFortemaisMarketing.montar(alvo,{detalhe:d.detalhe,api,empresa:marca,atualizar:carregar,anterior,
    integracao,cadastro:completo&&!integracao?cadastro:null,bloqueado:()=>edicao,dados:()=>conteudo?.dados,salvar});
  }catch{
   if(!atual())return;
   ocupado=false;painel.innerHTML=topo()+'<p class="mkt-alerta" role="alert">Não foi possível consultar os indicadores desta empresa. Use Reler dados para tentar novamente.</p>';conectar();
  }finally{if(atual())painel.setAttribute('aria-busy','false')}
 }
 carregar();return {atualizar:()=>permitido()&&carregar(),podeAtualizar:permitido,emEdicao};
}
root.LeoMarketing={montar,variacao};
})(globalThis);
