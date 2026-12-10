/* A lista solicita ações por identificador. O cadastro privado resolve a
   origem novamente; nenhum vínculo recebido do iframe é usado para gravar. */
function gastosOrigemCentral(gasto) {
  const vinculos=[gasto.aviaoTipo||gasto.aviaoRegistroId,gasto.viagemCustoId,
    gasto.holdingImovelId||gasto.holdingParcelaId||gasto.holdingPagamentoId||gasto.holdingDespesaId,gasto.origemRef].filter(Boolean);
  if(vinculos.length>1)return {nome:'Cadastros vinculados',motivo:'Este lançamento está vinculado a mais de um cadastro. Confira a conciliação na origem antes de alterá-lo.'};
  if(gasto.aviaoTipo||gasto.aviaoRegistroId){
    const lista=['aportes','mensalidades','despesas'].includes(gasto.aviaoTipo)?E.aviao?.[gasto.aviaoTipo]||[]:[];
    const itens=lista.filter(x=>x.id===gasto.aviaoRegistroId);
    if(itens.length!==1)return {nome:'Avião',motivo:'O registro do avião não foi localizado de forma única. Confira o cadastro da aeronave.'};
    return {nome:'Avião',tipo:'aviao',item:itens[0],grupo:gasto.aviaoTipo};
  }
  if(gasto.viagemId||gasto.viagemCustoId){
    const viagens=(E.viagens||[]).filter(v=>v.id===gasto.viagemId),viagem=viagens[0];
    const itens=(viagem?.custos||[]).filter(x=>x.id===gasto.viagemCustoId);
    if(viagens.length!==1||itens.length!==1)return {nome:'Viagem',motivo:'O gasto da viagem não foi localizado de forma única. Confira a viagem vinculada.'};
    return {nome:'Viagem',tipo:'viagem',viagem,item:itens[0]};
  }
  if(gasto.holdingImovelId||gasto.holdingParcelaId||gasto.holdingPagamentoId||gasto.holdingDespesaId){
    const imoveis=(E.holdingImoveis||[]).filter(i=>i.id===gasto.holdingImovelId),imovel=imoveis[0];
    if(imoveis.length!==1)return {nome:'Imóvel',motivo:'O imóvel não foi localizado de forma única. Confira a carteira de imóveis.'};
    if(gasto.holdingDespesaId&&(gasto.holdingParcelaId||gasto.holdingPagamentoId)){
      return {nome:'Imóvel',motivo:'Este pagamento está conciliado com a aquisição e uma despesa. Confira a operação no imóvel antes de alterá-la.'};
    }
    if(gasto.holdingDespesaId){
      const itens=(imovel.despesas||[]).filter(d=>d.id===gasto.holdingDespesaId);
      if(itens.length===1)return {nome:'Imóvel',tipo:'despesa-imovel',imovel,item:itens[0],
        motivo:'Esta despesa quitada preserva os dados de pagamento. Você pode apagar o registro, mantendo os dados e comprovantes no histórico do imóvel.'};
    }else{
      const itens=(imovel.pagamentos||[]).filter(p=>gasto.holdingParcelaId?p.parcelaId===gasto.holdingParcelaId:p.id===gasto.holdingPagamentoId);
      if(itens.length===1)return {nome:'Imóvel',tipo:'pagamento-imovel',imovel,item:itens[0],
        motivo:'Este pagamento calcula o saldo de aquisição do imóvel. Corrija seus dados ou a data; a exclusão não está disponível neste cadastro.'};
    }
    return {nome:'Imóvel',motivo:'O pagamento não foi localizado de forma única. Confira os lançamentos do imóvel.'};
  }
  if(gasto.origemRef){
    if(/^saude:(compra|consulta):/.test(gasto.origemRef))return {nome:'Saúde',tipo:'financeiro',
      motivo:gasto.origemRef.startsWith('saude:compra:')
        ?'Para desfazer a compra vinculada, use Voltar a pendente na lista de compras de Saúde; o estoque é conferido junto com o vínculo.'
        :'A consulta continua vinculada a este lançamento. Corrija o valor e as datas no formulário; a exclusão não está disponível neste vínculo.'};
    return {nome:'Cadastro vinculado',motivo:'Abra o cadastro que criou este lançamento para corrigir ou retirar seu vínculo.'};
  }
  if(gasto.idImportacaoFatura)return {nome:'Fatura conferida',tipo:'financeiro'};
  if(gasto.escopoGasto==='obra'&&gasto.projetoObra)return {nome:'Obra',tipo:'financeiro'};
  return null;
}

function gastosAcoesCentral(gasto) {
  const origem=gastosOrigemCentral(gasto);
  if(!origem)return {};
  const acoes={origem:origem.nome,...(origem.motivo?{motivo:origem.motivo}:{})};
  if(['aviao','viagem','financeiro','pagamento-imovel'].includes(origem.tipo))Object.assign(acoes,{editar:'origem',data:'origem'});
  if(['aviao','viagem','despesa-imovel'].includes(origem.tipo))acoes.excluir='origem';
  return acoes;
}

function atualizarListaGastosCentral() {
  document.querySelector('iframe[data-gastos-app]')?.contentWindow?.atualizarGastosDaCentral?.();
}

function modalPagamentoImovelGastosCentral(origem) {
  const imovel=structuredClone(origem.imovel),base=structuredClone(origem.item);
  const dados={data:base.data,valor:base.valorCentavos/100,descricao:base.descricao||''};
  let salvando=false;
  abrirModal('Corrigir pagamento do imóvel',esc(imovel.nome),(c,fechar)=>{
    const defs=[{k:'data',t:'Data do pagamento',tipo:'date'},{k:'valor',t:'Valor pago (R$)',tipo:'moeda'},
      {k:'descricao',t:'Descrição',full:true}];
    const fs=campos(dados,defs.map(x=>({...x,rascunho:true}))),erro=el('<p class="form-erro" role="alert"></p>');
    fs.querySelectorAll('input').forEach((x,i)=>x.dataset.k=defs[i].k);
    const acoes=el('<div class="secao modal-acoes"></div>');
    acoes.append(acao('Cancelar',fechar,'ghost'),acao('Salvar pagamento',async()=>{
      if(salvando)return;
      for(const x of fs.querySelectorAll('input'))if(x.gravarEntrada?.()===false)return;
      salvando=true;
      const controles=[...c.querySelectorAll('input,button')].filter(x=>!x.disabled);controles.forEach(x=>x.disabled=true);
      erro.textContent='Salvando…';
      try{
        await holdingGravarPagamento(imovel.id,{...base,data:dados.data,descricao:dados.descricao,valorCentavos:Math.round(dados.valor*100)},base,imovel);
        salvando=false;fechar();
      }catch(e){erro.textContent=e.message||'Não foi possível salvar.';salvando=false;controles.forEach(x=>x.disabled=false);}
    }));
    c.append(fs,el('<p class="ff-note">O mesmo pagamento é atualizado no imóvel e em Gastos. Os valores anteriores permanecem no histórico.</p>'),erro,acoes);
  },atualizarListaGastosCentral,{recarregar:false,antesFechar:()=>!salvando});
}

function modalExcluirDespesaImovelGastosCentral(origem) {
  const imovel=structuredClone(origem.imovel),base=structuredClone(origem.item);
  let salvando=false;
  abrirModal('Apagar despesa do imóvel',esc(imovel.nome),(c,fechar)=>{
    const erro=el('<p class="form-erro" role="alert"></p>');
    const acoes=el('<div class="secao modal-acoes"></div>');
    acoes.append(acao('Cancelar',fechar,'ghost'),acao('Apagar registro',async()=>{
      if(salvando||!confirm('Apagar esta despesa e seu lançamento em Gastos? Os dados e comprovantes ficam preservados no histórico do imóvel.'))return;
      salvando=true;
      const controles=[...c.querySelectorAll('button')].filter(x=>!x.disabled);controles.forEach(x=>x.disabled=true);erro.textContent='Salvando…';
      try{await holdingExcluirDespesa(imovel.id,base.id,base,imovel);salvando=false;fechar();}
      catch(e){erro.textContent=e.message||'Não foi possível apagar.';salvando=false;controles.forEach(x=>x.disabled=false);}
    },'ghost'));
    c.append(el('<p><b>'+esc(base.descricao||'Despesa')+'</b> · '+esc(brl((base.valorCentavos||0)/100))+'</p>'),
      el('<p class="ff-note">O registro sai dos totais de Gastos e das despesas ativas do imóvel. O histórico e os comprovantes são mantidos.</p>'),erro,acoes);
  },atualizarListaGastosCentral,{recarregar:false,antesFechar:()=>!salvando});
}

function abrirOrigemGastosCentral(id,acaoSolicitada='editar') {
  if(!naNuvem()||atual!=='gastos')throw Error('Entre na conta e abra Gastos para alterar este pagamento.');
  const registros=(E.gastos||[]).filter(g=>g.id===id);
  if(registros.length!==1)throw Error('O lançamento não possui uma origem única. Atualize a lista.');
  const gasto=registros[0],acoes=gastosAcoesCentral(gasto),origem=gastosOrigemCentral(gasto);
  if(!['editar','data','excluir'].includes(acaoSolicitada)||acoes[acaoSolicitada]!=='origem')throw Error(acoes.motivo||'Esta ação não está disponível no cadastro de origem.');
  const opcoes={recarregar:false};
  if(origem.tipo==='aviao')modalRegistroAviao(origem.grupo,origem.item,origem.item.natureza||'viagem',atualizarListaGastosCentral,opcoes);
  else if(origem.tipo==='viagem')modalEditarCustoViagem(origem.viagem,origem.item,atualizarListaGastosCentral,opcoes);
  else if(origem.tipo==='financeiro')modalLancamentoGasto(gasto,false,atualizarListaGastosCentral,opcoes);
  else if(origem.tipo==='pagamento-imovel')modalPagamentoImovelGastosCentral(origem);
  else if(origem.tipo==='despesa-imovel')modalExcluirDespesaImovelGastosCentral(origem);
  const modal=document.querySelector('#modais .fundo:last-child');
  let foco;
  if(acaoSolicitada==='data'){
    const seletor=origem.tipo==='financeiro'?(gasto.data?'[name=data]':'[name=mes]'):
      origem.tipo==='pagamento-imovel'||origem.grupo==='aportes'?'[data-k=data]':'[data-k=pagoEm]';
    foco=modal?.querySelector(seletor);
  }else if(acaoSolicitada==='excluir')foco=[...(modal?.querySelectorAll('button')||[])].find(b=>b.textContent==='Apagar registro');
  foco?.focus();foco?.scrollIntoView({block:'nearest'});
}
