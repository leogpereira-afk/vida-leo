import {aplicar,mudaVersao,exportarLinhas,canais,segmentos,palavras,fases,aplicacoes,equipes,passos,perdas,reais,observacoes} from './crm-dominio.mjs';
import {catalogo_skus,resumoPla,separar,obterSKU} from './crm-catalogo.mjs';
import {lerArquivo,gerarArquivo} from './crm-arquivos.mjs';
import {estilo} from './crm-estilo.mjs';

const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hoje=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const data=v=>v?v.split('-').reverse().join('/'):'—';
const preco=v=>v==null?'—':(v/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const codigo=prefixo=>prefixo+'-'+[...crypto.getRandomValues(new Uint8Array(6))].map(n=>String.fromCharCode(65+n%26)).join('')+String(crypto.getRandomValues(new Uint16Array(1))[0]);
const desenhos={
  mais:'M12 5v14M5 12h14',fechar:'M6 6l12 12M6 18L18 6',funil:'M4 5h4v14H4zM10 5h4v10h-4zM16 5h4v6h-4z',
  tabela:'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16',arquivo:'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h5',
  conversa:'M20 15a3 3 0 0 1-3 3H9l-5 3v-5a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3zM7 9h9M7 13h6',
  tempo:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',caixa:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',
  validar:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',voltar:'M15 6l-6 6 6 6',avancar:'M9 6l6 6-6 6',
  atualizar:'M20 5v5h-5M4 19v-5h5M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2'
};
const icon=k=>`<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${desenhos[k]}"/></svg>`;
const btn=(acao,titulo,classe='',chave='',ico='')=>`<button type="button" data-cmd="${acao}" data-key="${h(chave)}" class="${classe}" title="${h(titulo)}" aria-label="${h(titulo)}">${ico?icon(ico):''}${classe==='icon'?'':h(titulo)}</button>`;
const campo=(nome,label,valor='',tipo='text',extra='')=>`<label>${label}<input name="${nome}" autocomplete="off" type="${tipo}" value="${h(valor)}" ${extra}></label>`;
const opt=(v,atual,label=v)=>`<option value="${h(v)}" ${v===atual?'selected':''}>${h(label)}</option>`;
const sel=(nome,label,lista,v='',vazio='Escolha',extra='')=>`<label>${label}<select name="${nome}" ${extra}>${vazio?opt('',v,vazio):''}${lista.map(i=>opt(i,v)).join('')}</select></label>`;
const check=(nome,label,v=false,lock=false)=>`<label class="check"><input type="checkbox" name="${nome}" ${v?'checked':''} ${lock?'disabled':''}>${label}</label>`;
const tabela=(titulos,linhas)=>`<div class="table"><table><thead><tr>${titulos.map(t=>'<th scope="col">'+h(t)+'</th>').join('')}</tr></thead><tbody>${linhas.map(l=>'<tr>'+l.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const encerrada=o=>[fases[7],fases[9],fases[10]].includes(o.fase);
const prazo=o=>`<span class="${!encerrada(o)&&o.retorno&&o.retorno<hoje()?'overdue':''}">${data(o.retorno)}</span>`;
const badge=o=>o.bloqueio||o.pendentes.length?'<span class="pill bad">Revisar</span>':o.pago?'<span class="pill good">Pago</span>':o.aceita?'<span class="pill warm">Aceita</span>':'';
const metric=(icone,valor,titulo)=>`<div class="metric"><span>${icon(icone)}</span><div><b>${valor}</b><small>${titulo}</small></div></div>`;
export function filtrar(e,f){
  const busca=f.busca?.trim().toUpperCase();
  const refs=new Set(busca?e.eventos.filter(x=>x.id.includes(busca)||x.referenciaCanal.includes(busca)).map(x=>x.ref):[]);
  return e.crm_oportunidades.filter(o=>['origem','canal','segmento','fase','retorno'].every(k=>!f[k]||o[k]===f[k])&&
    (!busca||refs.has(o.ref)||[o.ref,o.pedido,o.os,o.palavra,...o.linhas.map(l=>l.sku)].some(x=>x.includes(busca))));
}
export function contagem(itens){
  const comercial=new Map();
  for(const i of itens){
    const n=i.pagas-i.devolvidas;
    if(n>0)comercial.set(i.sku,(comercial.get(i.sku)||0)+n);
  }
  const vendas=Array.from(comercial,([sku,qtd])=>({sku,qtd}));
  return {vendas,pecas:vendas.length?separar(vendas):[]};
}
export async function montar(elemento,op){
  const root=elemento.attachShadow({mode:'open'});
  const $=s=>root.querySelector(s),todos=s=>[...root.querySelectorAll(s)];
  const f=k=>$('[name="'+k+'"]'),valor=k=>f(k).value.trim(),sim=k=>f(k).checked;
  const ativo=()=>elemento.isConnected&&op.autorizado();
  root.innerHTML=`<style>${estilo}</style><div id="base"><p role="status">Consultando o CRM…</p></div><dialog aria-labelledby="tit"></dialog>`;
  const base=$('#base'),d=$('dialog');
  let estado,visao='Funil',filtro={},atual=null,ocupado=false,importacao=null;
  function aviso(msg,erro=false){
    const el=d.open?$('#msg'):$('#aviso');
    if(el){el.className=(erro?'error':'ok')+' notice';el.textContent=msg}
  }
  async function ler(){
    try{
      if(!ativo())return;
      estado=await op.transacao();
      if(ativo())render();
    }catch{
      base.innerHTML=`<p role="alert" class="error">CRM indisponível. Verifique a sessão e a conexão. Nenhuma alteração foi enviada.</p>${btn('atualizar','Tentar novamente')}`;
    }
  }
  function janela(titulo,corpo,rodape,sub='Placas Demonstrativas'){
    d.innerHTML=`<header class="title"><div><div class="eyebrow">${h(sub)}</div><h2 id="tit">${h(titulo)}</h2></div>${btn('fechar','Fechar','icon','','fechar')}</header>
    <main>${corpo}</main><footer><div role="alert" id="msg"></div><div class="title">${btn('fechar','Voltar')}<div class="actions">${rodape}</div></div></footer>`;
    if(!d.open)d.showModal();
  }
  function fechar(){d.close();d.replaceChildren();atual=null;importacao=null}
  async function gravar(c,msg,abrir=''){
    aplicar(estado,c);
    if(!ativo())return;
    const novo=await op.transacao(c,estado.revisao);
    if(!ativo())return;
    estado=novo;
    fechar();render();
    if(abrir)editar(abrir);
    aviso(msg);
  }
  function render(){
    const visoes=['Funil','Tabela','Itens pagos'];
    base.innerHTML=`<div class="title"><div><div class="eyebrow">Placas Demonstrativas &nbsp; / &nbsp; Comercial</div><h2>CRM e pedidos</h2></div>
      <div class="actions">${btn('atualizar','Atualizar','icon','','atualizar')}${btn('arquivos','Arquivos','','','arquivo')}${btn('novo','Atendimento','primary','','mais')}</div></div>
      <div id="aviso" role="status" aria-live="polite"></div>
      <div class="summary"></div>
      <div class="title"><nav aria-label="Visão do CRM">${visoes.map((v,i)=>`<button type="button" data-cmd="visao" data-key="${v}" aria-pressed="${v===visao}">${icon(['funil','tabela','caixa'][i])}${v}</button>`).join('')}</nav>
      ${campo('busca','Buscar no CRM',filtro.busca||'','search','class="search" placeholder="Referência, pedido ou SKU"')}</div>
      <div class="filters">${sel('forigem','Origem',canais,filtro.origem,'Todas')}${sel('fcanal','Canal atual',canais,filtro.canal,'Todos')}
      ${sel('fsegmento','Segmento',segmentos,filtro.segmento,'Todos')}${sel('ffase','Fase',fases,filtro.fase,'Todas')}
      ${campo('fretorno','Data de retorno',filtro.retorno||'','date')}${btn('limpar','Limpar filtros')}</div>
      <div id="lista"></div><small class="footnote">Acrílico transparente de 3 mm · 30 × 30 e 40 × 40 cm. Preço sob consulta. Confirme o pagamento na origem antes da liberação humana da produção.</small>`;
    listar();
  }
  function listar(){
    const oportunidades=filtrar(estado,filtro),abertas=oportunidades.filter(o=>!encerrada(o)),dia=hoje();
    $('.summary').innerHTML=metric('conversa',abertas.length,'Em aberto')+
      metric('tempo',abertas.filter(o=>o.retorno&&o.retorno<=dia).length,'Retornos até hoje')+
      metric('arquivo',abertas.filter(o=>o.fase===fases[2]).length,'Cotações solicitadas')+
      metric('validar',oportunidades.filter(o=>o.pago).length,'Pagamentos validados');
    const lista=$('#lista');
    const abrir=o=>btn('abrir',o.ref,'tiny',o.ref);
    const semDados=texto=>`<p class="empty">${texto}</p>`;
    if(visao==='Itens pagos'){
      const refs=new Set(oportunidades.map(o=>o.ref));
      const itens=estado.itens_por_pedido.filter(i=>refs.has(i.ref));
      if(!itens.length){lista.innerHTML=semDados('Nenhum item com pagamento validado para esta seleção.');return}
      const {vendas,pecas}=contagem(itens);
      const contar=linhas=>linhas.reduce((n,l)=>n+l.qtd,0);
      const ranking=linhas=>[...linhas].sort((a,b)=>b.qtd-a.qtd||a.sku.localeCompare(b.sku))
        .map(l=>`<span class="pill">${l.qtd} × ${h(l.sku)}</span>`).join('');
      lista.innerHTML=`<div class="grid"><section><h4>Unidades comerciais · ${contar(vendas)}</h4><div class="parts">${ranking(vendas)}</div></section>
        <section><h4>Placas físicas · ${contar(pecas)}</h4><div class="parts">${ranking(pecas)}</div></section></div>
        <p class="lead">As duas contagens descontam devoluções e cancelamentos. Abra um SKU para conferir valores e quantidades.</p>`+
        tabela(['SKU','Pedido','Atendimento','Versão','Pagamento','Fechamento','Pagas','Devolvidas','Receita líquida','Custos variáveis','Taxas e tributos','Frete absorvido','Contribuição','Observação'],
          itens.map(i=>[btn('item',i.sku,'tiny',i.ref+':'+i.sku),h(i.pedido),abrir(i),i.versao,data(i.dataPagamento),h(i.fechamento),i.pagas,i.devolvidas,preco(i.receita),preco(i.custos),preco(i.taxas),preco(i.frete),preco(i.contribuicao),h(i.observacao||'—')]));
      return;
    }
    if(visao==='Tabela'){
      lista.innerHTML=oportunidades.length?tabela(['Atendimento','Entrada','Origem','Canal atual','Referência do canal','Evento','Segmento','Palavra','Aplicação','Fase','Responsável','Próximo passo','Retorno','Versão','Aceite','Pagamento validado','Pedido','Fechamento','OS confirmada','Motivo de perda'],
        oportunidades.map(o=>[abrir(o),data(o.entrada),h(o.origem),h(o.canal),h(o.referenciaCanal||'—'),h(o.evento),h(o.segmento||'—'),h(o.palavra||'—'),h(o.aplicacao||'—'),h(o.fase)+' '+badge(o),h(o.responsavel),h(o.proximo),prazo(o),o.versao,o.aceita?'Sim':'Não',o.pago?'Sim':'Não',h(o.pedido||'—'),h(o.fechamento||'—'),h(o.os||'—'),h(o.perda||'—')])):semDados('Nenhum atendimento para esta seleção.');
      return;
    }
    const paleta=['#3986c8','#a068c8','#cb8a18','#d66b42','#a98026','#297968','#347977','#318246','#bc4730','#777','#777'];
    const colunas=fases.filter(fase=>!filtro.fase||fase===filtro.fase);
    const cartao=o=>`<button type="button" class="card" data-cmd="abrir" data-key="${h(o.ref)}">
      <span class="title"><strong>${h(o.ref)}</strong>${badge(o)}</span>
      <b>${h(o.segmento||'Segmento a definir')}</b><small>${h(o.canal)} · ${h(o.responsavel)}</small>
      <span class="block">${h(o.proximo)}</span><footer>Retorno · ${prazo(o)}</footer></button>`;
    lista.innerHTML=`<div class="title lead"><p>${oportunidades.length} ${oportunidades.length===1?'atendimento':'atendimentos'}</p>
      ${colunas.length>1?'<div class="actions">'+btn('anterior','Fase anterior','icon','','voltar')+btn('seguinte','Próxima fase','icon','','avancar')+'</div>':''}</div>
      <div class="board" role="region" aria-label="Funil de atendimento" tabindex="0">${colunas.map(fase=>{
        const linhas=oportunidades.filter(o=>o.fase===fase).sort((a,b)=>(a.retorno||'9999').localeCompare(b.retorno||'9999'));
        return `<div class="lane" style="--dot:${paleta[fases.indexOf(fase)]||'#777'}"><h4>${h(fase)}<b>${linhas.length}</b></h4>
          ${linhas.map(cartao).join('')||semDados(['Registre o canal e a dúvida.','Defina o modelo e a medida.','Confira as peças e a entrega.','Combine o próximo retorno.','Confira o pagamento na origem.','Aprove a arte e releia a OS.','Acompanhe a entrega.','Vendas concluídas.','Resolva as divergências.','Registre o motivo da perda.','Confira os cancelamentos.'][fases.indexOf(fase)])}</div>`;
      }).join('')}</div>`;
  }
  function linha(l={},fixo=false,produto=''){
    const opcoes=catalogo_skus.slice().sort((a,b)=>Number(b.codigo===produto)-Number(a.codigo===produto));
    const sku=opt('',l.sku,(produto?produto+' · ':'')+'Escolha o tamanho e modelo')+opcoes.map(p=>opt(p.sku,l.sku,p.sku+' · '+p.nome+' · '+p.lado+' × '+p.lado+' cm')).join('');
    return `<div class="item"><label>SKU comercial<select class="sku" ${fixo?'disabled':''}>${sku}</select></label><label>Unidades<input type="number" min="1" step="1" class="qtd" value="${h(l.qtd??1)}" ${fixo?'disabled':''}></label>${fixo?'':btn('remover','Retirar linha','icon','','fechar')}</div>`;
  }
  function pegarLinhas(){
    return todos('.item').map(el=>({sku:el.querySelector('.sku').value,qtd:Number(el.querySelector('.qtd').value)}));
  }
  function previa(){
    $('#resumo').hidden=true;$('#texto').value='';
    try{
      const linhas=pegarLinhas(),pecas=linhas.length?separar(linhas):[];
      const total=pecas.reduce((n,l)=>n+l.qtd,0);
      $('#pecas').innerHTML=total?`<h4>Separação física · ${total} ${total===1?'placa':'placas'}</h4><div class="parts">${pecas.map(i=>`<span class="pill">${i.qtd} × ${h(i.sku)}</span>`).join('')}</div>`:'<small>Você pode salvar a consulta sem itens enquanto define a medida.</small>';
    }catch(e){$('#pecas').textContent=e.message}
  }
  function editar(ref='',produto=''){
    atual=estado.crm_oportunidades.find(a=>a.ref===ref);
    const selecionado=catalogo_skus.find(p=>p.sku===produto);
    const o=atual||{ref:codigo('AT'),evento:codigo('EV'),entrada:hoje(),origem:canais[0],canal:canais[0],versao:1,
      responsavel:equipes[0],proximo:passos[0],fase:fases[0],linhas:[],pendentes:[],segmento:selecionado?.segmento||catalogo_skus.find(p=>p.codigo===produto)?.segmento};
    const fixo=o.pago||o.pendentes.length>0;
    const lock=fixo?'disabled':'',origem=atual?'disabled':'';
    const etapas=fases.filter((x,i)=>o.pago?[4,8,10].includes(i)||o.os&&[5,6,7].includes(i):![5,6,7].includes(i));
    const registro=atual?`<div class="actions block">${btn('evento','Novo evento ou troca de canal','','','atualizar')}</div>
      <details><summary>Histórico de canais</summary>${estado.eventos.filter(x=>x.ref===ref).map(x=>`<p>${h(x.canal)} · ${h(x.referenciaCanal||'Sem vínculo')} · ${h(x.id)}</p>`).join('')}</details>`:'';
    const duplicado=!atual&&estado.crm_oportunidades.length?`<section><h4>Já existe uma conversa?</h4><p>Se o contato mudou de canal, continue na mesma ficha. Confira o vínculo em privado.</p>
      <div class="inline"><select name="continuar" aria-label="Atendimento anterior">${opt('','','Escolha uma referência anterior')}${estado.crm_oportunidades.map(x=>opt(x.ref,'',x.ref+' · '+x.canal+' · '+x.referenciaCanal)).join('')}</select>${btn('continuar','Continuar')}</div></section>`:'';
    const canal=`<section><h3>Conversa</h3>
      <p>Use códigos internos com até sete dígitos ou UUID. Nunca informe dados pessoais, usuário da rede ou telefone.</p>
      <div class="grid three">
      ${campo('ref','Referência de atendimento',o.ref,'text',origem)}
      ${campo('entrada','Data de entrada',o.entrada,'date',origem)}
      ${sel('origem','Origem',canais,o.origem,'',origem)}
      ${sel('canal','Canal atual',canais,o.canal,'')}
      ${campo('referenciaCanal','Referência do canal',o.referenciaCanal,'text','placeholder="Ex. IG-0031"')}
      ${campo('evento','Identificador do evento',o.evento)}
      </div>${registro}<div id="vinculo" hidden>${check('vincular','Conferi em privado que esta conversa pertence ao mesmo atendimento.')}</div></section>`;
    const ficha=`<section><h3>Atendimento</h3><div class="grid">
      ${sel('segmento','Segmento',segmentos,o.segmento,'A definir')}${sel('palavra','Palavra de entrada',palavras,o.palavra,'Sem palavra')}
      ${sel('aplicacao','Aplicação',aplicacoes,o.aplicacao,'A definir')}${sel('fase','Fase',etapas,o.fase,'')}
      ${sel('responsavel','Responsável',equipes,o.responsavel,'')}${sel('proximo','Próximo passo',passos,o.proximo,'')}
      ${campo('retorno','Data de retorno',o.retorno,'date')}
      <div id="perda" ${o.fase===fases[9]?'':'hidden'}>${sel('perda','Motivo de perda',perdas,o.perda)}</div></div></section>`;
    const cotacao=`<section><div class="title"><h3>Cotação · v${o.versao}</h3>${fixo?'':btn('linha','Adicionar item','','','mais')}</div>
      <small>Acrílico transparente de 3 mm. Cada kit conta como uma unidade comercial.</small>
      <div id="linhas">${o.linhas.map(l=>linha(l,fixo)).join('')}${produto?linha({sku:selecionado?.sku},false,selecionado?.codigo||produto):''}</div><div class="block" id="pecas"></div>
      ${check('entrega','Cotação com entrega',o.entrega,fixo)}
      <div id="entrega" ${o.entrega?'':'hidden'}>${check('cepDisponivel','CEP disponível no canal privado',o.cepDisponivel)}
      <div class="block">${campo('destino','CEP para esta revisão','','text','inputmode="numeric" maxlength="9" placeholder="00000-000"')}</div></div>
      <p>Preço, frete e prazo sob consulta. O CEP digitado aqui fica somente no resumo privado.</p>
      ${btn('resumir','Gerar resumo do Plá','dark','','arquivo')}
      <div id="resumo" class="block" hidden><label>Rascunho para revisão privada<textarea id="texto" readonly></textarea></label>${btn('copiar','Copiar rascunho')}</div>
      ${!fixo&&atual?check('revisar','Gerar nova versão por alteração de condições comerciais')+'<small class="block">Mudar itens ou entrega gera uma nova versão, retira o aceite e exige revisão de preço, frete e prazo.</small>':''}</section>`;
    const pedido=`<section><h3>Proposta e pedido</h3><div class="grid">${campo('pedido','Código interno do pedido',o.pedido,'text',lock)}${sel('fechamento','Canal de fechamento',canais,o.fechamento,'A definir',lock)}</div>
      ${check('aceita','Proposta vigente aceita pelo cliente',o.aceita,!!o.pago)}</section>`;
    janela(atual?o.ref:'Novo atendimento',duplicado+(o.bloqueio?' <div class="error notice">'+h(o.bloqueio)+'</div>':'')+canal+ficha+cotacao+pedido+(atual?controle(o):''),
      (atual?btn('controle','Pagamento e OS'):'')+btn('salvar','Salvar ficha','primary'),atual?o.fase:'Comercial');
    previa();
  }
  function controle(o){
    const itens=o.pago?estado.itens_por_pedido.filter(i=>i.ref===o.ref):o.pendentes;
    let fluxo=`<section id="controle"><div class="title"><h3>Pagamento e produção</h3>${badge(o)}</div>
      <p>Salve alterações na ficha antes de confirmar uma etapa. A conferência vale para a versão já salva.</p>`;
    if(itens.length)fluxo+=tabela(['SKU','Unidades','Devolvidas','Receita','Data'],itens.map(i=>[o.pago?btn('item',i.sku,'tiny',i.ref+':'+i.sku):h(i.sku),i.pagas,i.devolvidas,preco(i.receita),data(i.dataPagamento)]));
    if(o.pendentes.length)fluxo+=`<p class="note">Itens em conferência. Ainda não entram nas vendas.</p>${check('retirar','Revisei a divergência e quero retirar os dados importados.')}${btn('descartar','Retirar dados em conferência','tiny')}`;
    if(!o.pago)fluxo+=`<p>Uma mensagem ou comprovante enviado pelo cliente não confirma a transação.</p>
      ${campo('dataPagamento','Data verificada na origem','','date','max="'+hoje()+'"')}
      ${check('confirmar','Sou responsável pelo financeiro e conferi o pagamento deste pedido diretamente na origem.')}
      <div class="block">${btn('financeiro','Validar pagamento na origem','dark')}</div>`;
    else{
      fluxo+=`<p class="ok">Pagamento conferido em ${data(itens[0]?.dataPagamento)}. Abra o SKU para lançar valores e devoluções.</p>`;
      if(o.os)fluxo+=`<h4>OS ${h(o.os)} confirmada</h4><p>Confira a primeira placa de cada referência e medida.</p>`;
      fluxo+=`<p>Confirme a espessura em cada linha. Uma divergência suspende a produção e sinaliza revisão humana.</p>
        ${campo('espessura','Espessura conferida em mm','','number','step="any" placeholder="Digite a medida observada"')}
        ${!o.os?`<div class="block">${campo('os','Número real da OS conferida',o.osAnterior||'','text','inputmode="numeric"')}</div>
        ${check('condicoes','Conferi preço, disponibilidade, frete, preparo e transporte.')}
        ${check('arte','A criação aprovou a arte e as transparências.')}
        ${check('itens','Conferi os SKUs, as quantidades, a unidade de medida e os 3 mm em cada linha.')}
        ${check('releitura','Reli e confirmei a OS real no sistema de origem.')}
        ${check('autorizado','Tenho autorização e confirmo a liberação humana.')}
        ${o.bloqueio?check('revisado','A equipe revisou e corrigiu a divergência.'):''}`:''}
        <div class="block">${btn('producao',o.os?'Comunicar divergência':'Conferir produção e OS','dark')}</div><small class="block">Registro interno. Nenhum cartão ou OS é criado no Mubi.</small>`;
    }
    return fluxo+'</section>';
  }
  function dados(){
    const v={versao:atual?.versao||1,linhas:pegarLinhas(),aceita:sim('aceita'),entrega:sim('entrega'),cepDisponivel:sim('cepDisponivel')};
    for(const k of ['ref','origem','entrada','canal','referenciaCanal','evento','segmento','palavra','aplicacao','fase','responsavel','proximo','retorno','perda','pedido','fechamento'])v[k]=valor(k);
    return {tipo:'salvar',dados:v,ref:atual?.ref||'',revisar:f('revisar')?.checked||false,confirmarVinculo:sim('vincular')};
  }
  function conferirSalvo(){
    const prox=aplicar(estado,dados()).crm_oportunidades.find(o=>o.ref===atual.ref);
    if(Object.keys(prox).some(k=>typeof prox[k]!=='object'&&prox[k]!==atual[k]))throw new Error('Salve primeiro as alterações da ficha. Depois confirme a etapa na versão salva.');
    return {ref:atual.ref,versao:atual.versao};
  }

  function editarItem(chave){
    const [ref,sku]=chave.split(':');
    const i=estado.itens_por_pedido.find(x=>x.ref===ref&&x.sku===sku);
    atual=estado.crm_oportunidades.find(o=>o.ref===ref);
    const campos=[['receita','Receita líquida dos produtos'],['custos','Custos variáveis'],['taxas','Taxas e tributos'],['frete','Frete líquido absorvido']];
    janela(i.sku+' · '+obterSKU(i.sku).nome,`<section><div class="title"><h3>${h(i.pedido)} · v${i.versao}</h3><span class="pill good">${i.pagas} un. pagas</span></div>
      <p>${h(i.fechamento)} · ${data(i.dataPagamento)} · ${h(ref)}</p>
      ${campo('devolvidas','Unidades devolvidas ou canceladas após pagamento',i.devolvidas,'number','min="'+i.devolvidas+'" max="'+i.pagas+'" step="1"')}
      <p class="note">Use os totais da linha em reais. Desconte devoluções uma única vez na receita líquida. Deixe em branco o que falta confirmar.</p>
      <div class="grid">${campos.map(([k,n])=>campo(k,n+' (R$)',reais(i[k]),'text','inputmode="decimal" placeholder="A confirmar"')).join('')}</div>
      <div class="block">${sel('observacao','Observação operacional',observacoes,i.observacao,'Sem observação')}</div>
      <p>Receita líquida menos custos, taxas e frete absorvido</p><h3 id="contrib">Contribuição · ${preco(i.contribuicao)}</h3></section>`,
      btn('salvarItem','Salvar item','primary',sku),'Itens por pedido');
  }
  function montarItem(sku){
    const dados=Object.fromEntries(['devolvidas','receita','custos','taxas','frete','observacao'].map(k=>[k,valor(k)]));
    return {tipo:'item',ref:atual.ref,versao:atual.versao,sku,dados};
  }
  function arquivos(){
    importacao=null;
    janela('Arquivos da operação',`<section><h3>Exportar</h3><p>O arquivo inclui todas as linhas do modelo escolhido. Os eventos, vínculos de conversa e dados em conferência ficam internos.</p>
      ${['crm','itens'].map((t,i)=>`<div class="title block"><b>${i?'06 · Itens por pedido':'05 · Oportunidades'}</b><div class="actions">${['csv','xlsx'].map(x=>btn('baixar',x.toUpperCase(),'',t+':'+x)).join('')}</div></div>`).join('')}</section>
      <section><h3>Importar</h3><p>Carregue o modelo 05 antes do 06. Registros repetidos ou inválidos interrompem o lote inteiro. Pagamento e OS exigem nova conferência.</p>
      <label>Modelo<select name="modelo"><option value="crm">05 · CRM</option><option value="itens">06 · Itens por pedido</option></select></label>
      <div class="block">${campo('arquivo','Arquivo CSV ou XLSX','','file','accept=".csv,.xlsx"')}</div>
      <p>Use os cabeçalhos originais e as opções da ficha. Não inclua nomes, telefones, documentos, CEP ou endereços. Remova fórmulas.</p>
      ${btn('validarArquivo','Conferir arquivo','dark')}<div id="conferencia" class="block"></div></section>`,'','Base de 25/12/2026');
  }
  async function acao(botao){
    const k=botao.dataset.key;
    switch(botao.dataset.cmd){
      case 'atualizar':return ler();
      case 'visao':visao=k;render();break;
      case 'limpar':filtro={};render();break;
      case 'anterior':case 'seguinte':$('.board').scrollBy({left:($('.lane').offsetWidth+12)*(botao.dataset.cmd==='anterior'?-1:1),behavior:'smooth'});break;
      case 'novo':return editar();
      case 'abrir':return editar(k);
      case 'fechar':return fechar();
      case 'continuar':if(!valor('continuar'))throw new Error('Escolha o atendimento anterior.');editar(valor('continuar'));break;
      case 'evento':f('evento').value=codigo('EV');f('canal').focus();aviso('Novo evento preparado. Se mudou de canal, informe também a nova referência e confirme o vínculo.');break;
      case 'controle':$('#controle').scrollIntoView({block:'start'});break;
      case 'linha':$('#linhas').insertAdjacentHTML('beforeend',linha());previa();todos('.sku').at(-1).focus();break;
      case 'remover':botao.closest('.item').remove();previa();break;
      case 'resumir':{
        const linhas=pegarLinhas();
        const mudou=mudaVersao(atual,linhas,sim('entrega'),f('revisar')?.checked,valor('pedido').toUpperCase(),valor('fechamento'));
        const versao=(atual?.versao||1)+(mudou?1:0);
        $('#texto').value=resumoPla(linhas,{versao,entrega:sim('entrega'),cep:valor('destino')});
        $('#resumo').hidden=false;$('#texto').focus();break;
      }
      case 'copiar':{
        try{await navigator.clipboard.writeText($('#texto').value);aviso('Rascunho copiado para revisão privada.')}
        catch{$('#texto').select();aviso('Texto selecionado. Use a opção Copiar do dispositivo.')}
        break;
      }
      case 'salvar':{
        if(f('espessura')?.value&&Number(valor('espessura'))!==3)
          throw new Error('Espessura divergente. Use a conferência de produção para registrar o bloqueio.');
        const c=dados();
        const ref=c.dados.ref.toUpperCase();
        const v=aplicar(estado,c).crm_oportunidades.find(o=>o.ref===ref).versao;
        return gravar(c,ref+' salvo · versão '+v+(atual&&v!==atual.versao?'. Revise a proposta e confirme o aceite.':'.'));
      }
      case 'financeiro':return gravar({tipo:'financeiro',...conferirSalvo(),confirmar:sim('confirmar'),dataPagamento:valor('dataPagamento')},'Pagamento registrado. A produção ainda depende de conferência humana.',atual.ref);
      case 'descartar':return gravar({tipo:'descartar',...conferirSalvo(),confirmar:sim('retirar')},'Dados em conferência retirados. Revise a nova versão.',atual.ref);
      case 'producao':{
        if(!valor('espessura'))throw new Error('Informe a espessura observada em milímetros.');
        const espessura=Number(valor('espessura'));
        const c={tipo:'producao',...conferirSalvo(),espessura,os:f('os')?.value};
        for(const campo of ['itens','condicoes','autorizado','arte','releitura','revisado'])c[campo]=!!f(campo)?.checked;
        return gravar(c,espessura===3?'OS conferida. Registro interno salvo.':'Produção bloqueada por divergência de espessura.',atual.ref);
      }
      case 'item':if(d.open)conferirSalvo();return editarItem(k);
      case 'salvarItem':return gravar(montarItem(k),'Item atualizado.');
      case 'arquivos':return arquivos();
      case 'baixar':{
        const [t,x]=k.split(':');
        const bytes=await gerarArquivo(t,exportarLinhas(estado,t),x);
        if(!ativo())return;
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([bytes],{type:x==='csv'?'text/csv;charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
        a.download=(t==='crm'?'05-CRM-modelo':'06-Itens-por-pedido')+'.'+x;
        d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        break;
      }
      case 'validarArquivo':{
        const file=f('arquivo').files[0],tabela=valor('modelo');
        if(!file||file.size>8388608)throw new Error('Escolha um arquivo de até 8 MiB.');
        const linhas=await lerArquivo(tabela,new Uint8Array(await file.arrayBuffer()));
        if(!ativo()||!d.open||file!==f('arquivo')?.files[0]||tabela!==valor('modelo'))return;
        const c={tipo:'importar',tabela,linhas};
        aplicar(estado,c);
        importacao=c;
        $('#conferencia').innerHTML=`<p class="note">${linhas.length} linha(s) válidas. ${tabela==='crm'?'Novos atendimentos, sem validar pagamentos ou OS.':'Itens em conferência. Confirme o pagamento de cada pedido na origem.'}</p>${btn('importar','Confirmar importação','primary')}`;
        break;
      }
      case 'importar':if(importacao)return gravar(importacao,'Importação registrada. Confira as pendências na ficha de cada atendimento.');
    }
  }
  root.addEventListener('input',ev=>{
    const alvo=ev.target;
    if(!ativo())return;
    if(!d.open){
      if(alvo.matches('input,select')){filtro[alvo.name==='busca'?'busca':alvo.name.slice(1)]=alvo.value;listar()}
      return;
    }
    if($('#msg'))$('#msg').textContent='';
    if($('#conferencia')){importacao=null;$('#conferencia').replaceChildren();return}
    if($('#contrib')){
      const sku=$('[data-cmd="salvarItem"]').dataset.key;
      try{
        const item=aplicar(estado,montarItem(sku)).itens_por_pedido.find(i=>i.ref===atual.ref&&i.sku===sku);
        $('#contrib').textContent='Contribuição · '+preco(item.contribuicao);
      }catch{$('#contrib').textContent='Contribuição · Confira os campos'}
      return;
    }
    if(alvo.name==='origem'&&!atual)f('canal').value=alvo.value;
    if(alvo.name==='palavra'&&!valor('segmento'))f('segmento').value=segmentos[palavras.indexOf(alvo.value)]||'';
    if(alvo.name==='fase')$('#perda').hidden=valor('fase')!==fases[9];
    if(alvo.name==='entrega')$('#entrega').hidden=!sim('entrega');
    if(atual&&['canal','referenciaCanal'].includes(alvo.name)){
      $('#vinculo').hidden=valor('canal')===atual.canal&&valor('referenciaCanal')===atual.referenciaCanal;
      f('vincular').checked=false;
      if(!$('#vinculo').hidden&&valor('evento')===atual.evento)f('evento').value=codigo('EV');
    }
    if(alvo.matches('.sku,.qtd,[name="destino"],[name="entrega"],[name="revisar"],[name="pedido"],[name="fechamento"]'))previa();
  });
  root.addEventListener('click',async ev=>{
    const b=ev.target.closest('button[data-cmd]');
    if(!b||ocupado||!ativo())return;
    ocupado=true;b.disabled=true;
    try{await acao(b)}catch(erro){aviso(erro.message||'Revise os dados.',true)}
    finally{ocupado=false;b.disabled=false}
  });
  d.addEventListener('cancel',e=>{e.preventDefault();if(!ocupado)fechar()});
  await ler();
  if(ativo()&&estado&&op.codigo!==undefined)editar('',op.codigo);
}
