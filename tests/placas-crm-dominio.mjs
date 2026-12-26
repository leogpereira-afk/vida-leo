import test from 'node:test';
import assert from 'node:assert/strict';
import {aplicar, inicial} from '../publico/placas/crm-dominio.mjs';

const alvo = {ref:'AT-1', versao:1};
const proposta = {
  ...alvo, entrada:'2025-11-01', origem:'Instagram Direct', canal:'Instagram Direct',
  referenciaCanal:'IG-1', evento:'EV-1', segmento:'Pisos', palavra:'PISO', aplicacao:'Balcão',
  fase:'Conferência financeira', responsavel:'Financeiro', proximo:'Validar pagamento na origem',
  retorno:'2025-11-03', pedido:'PED-1', fechamento:'WhatsApp', aceita:true,
  linhas:[{sku:'KIT09-30',qtd:2},{sku:'PDP04-40',qtd:1}]
};
const trocar = {...alvo, tipo:'canal', canal:'WhatsApp', referenciaCanal:'WA-1', evento:'EV-2', confirmarVinculo:true};
const pagar = {...alvo, tipo:'financeiro', dataPagamento:'2025-11-02', confirmar:true};
const produzir = {
  ...alvo, tipo:'producao', espessura:3, arte:true, itens:true, condicoes:true,
  releitura:true, autorizado:true, os:'65001'
};
const item = dados => ({...alvo, tipo:'item', sku:'KIT09-30', dados});
const criar = (dados={}) => ({tipo:'salvar', dados:{...proposta,...dados}});
const abrir = () => aplicar(inicial(),criar());
const ficha = estado => estado.crm_oportunidades[0];
const editar = (estado,dados) => ({
  tipo:'salvar', ref:ficha(estado).ref, dados:{...ficha(estado), pago:false, os:'', ...dados}
});
function recusar(estado, comando, motivo) {
  const antes = structuredClone(estado);
  assert.throws(()=>aplicar(estado,comando),motivo);
  assert.deepEqual(estado,antes,'O comando recusado não pode alterar a ficha nem reservar o evento.');
}

test('Instagram → WhatsApp → Instagram conserva uma oportunidade, a origem e os vínculos anteriores',()=>{
  const e = abrir();
  recusar(e,{...trocar,confirmarVinculo:false},/Confirme/);
  const w = aplicar(e,trocar);
  assert.equal(ficha(e).canal,'Instagram Direct');
  assert.equal(ficha(w).canal,'WhatsApp');
  assert.equal(ficha(w).origem,'Instagram Direct');
  assert.equal(ficha(w).referenciaCanal,'WA-1');
  recusar(w,trocar,/Evento/);
  recusar(w,{...trocar,canal:'Instagram Direct',referenciaCanal:'IG-1',evento:'EV-1'},/Evento/);
  const volta = aplicar(w,{...trocar,canal:'Instagram Direct',referenciaCanal:'IG-1',evento:'EV-3'});
  assert.equal(volta.crm_oportunidades.length,1);
  assert.equal(ficha(volta).ref,'AT-1');
  assert.equal(volta.revisao,3);
  assert.deepEqual(volta.eventos.map(v=>v.id),['EV-1','EV-2','EV-3']);
  const outro = {ref:'AT-2',pedido:'PED-2',evento:'EV-4',canal:'WhatsApp',referenciaCanal:'WA-1'};
  recusar(volta,criar(outro),/Conversa/);
  recusar(volta,criar({...outro,referenciaCanal:'WA-2',evento:'EV-2'}),/Evento/);
  recusar(volta,criar({...outro,referenciaCanal:'WA-2',pedido:'PED-1'}),/Pedido/);
  recusar(volta,criar(),/existente/);
});

test('Campos livres do cliente e CEP não persistem, mesmo se vierem junto de um comando válido',()=>{
  const pessoais = {nome:'Pessoa de Teste', cpf:'000.000.000-00', telefone:'00000000000',
    email:'cliente@example.invalid', endereco:'Rua de Teste 00', cep:'00000001', mensagem:'paguei'};
  const e = aplicar(inicial(),criar({...pessoais,entrega:true,cepDisponivel:true}));
  assert.equal(ficha(e).cepDisponivel,true);
  assert.equal(ficha(e).pago,false);
  for (const valor of Object.values(pessoais)) assert.ok(!JSON.stringify(e).includes(valor));
  for (const dados of [
    {ref:pessoais.cpf},{referenciaCanal:pessoais.telefone},{evento:pessoais.email},
    {responsavel:pessoais.nome},{proximo:pessoais.endereco},{pedido:'PED-00000000000'},
    {aplicacao:pessoais.telefone},{palavra:pessoais.nome}
  ]) recusar(inicial(),criar(dados));
  recusar(aplicar(e,pagar),item({observacao:pessoais.nome}));
});

test('A ficha recusa linhas fora do catálogo, medidas antigas e frações sem reservar o evento',()=>{
  const linha = {sku:'KIT09-30',qtd:2};
  for (const variacao of [{sku:'KIT09-15'},{sku:'KIT99-40'},{espessura:2},{lado:40},
    {qtd:0},{qtd:-1},{qtd:0.5},{qtd:'1,5'}]) {
    recusar(inicial(),criar({linhas:[{...linha,...variacao}]}));
  }
  recusar(inicial(),criar({linhas:[linha,linha]}),/repetido/);
  recusar(inicial(),criar({linhas:[]}),/itens/);
  recusar(inicial(),criar({retorno:'2025-10-31'}),/Retorno/);
  recusar(inicial(),criar({fase:'Perdido',perda:''}),/perda/);
});

test('Revisar peças ou entrega invalida o aceite. A versão antiga não pode ser paga',()=>{
  const e = abrir();
  const reordenada = aplicar(e,editar(e,{linhas:[...proposta.linhas].reverse()}));
  assert.equal(ficha(reordenada).versao,1);
  for (const dados of [{linhas:[{sku:'KIT09-40',qtd:2}]},{entrega:true}]) {
    const revisada = aplicar(e,editar(e,dados));
    assert.equal(ficha(revisada).versao,2);
    assert.equal(ficha(revisada).aceita,false);
    recusar(revisada,pagar,/versão/);
    recusar(revisada,{...pagar,versao:2},/proposta/);
    const aceita = aplicar(revisada,editar(revisada,{aceita:true,fase:'Conferência financeira'}));
    const paga = aplicar(aceita,{...pagar,versao:2});
    assert.ok(paga.itens_por_pedido.every(i=>i.versao===2));
    recusar(paga,editar(paga,{linhas:[]}),/vinculado/);
  }
});

test('Somente o financeiro confirmado cria linhas pagas, uma por SKU comercial, sem estimar valores',()=>{
  const e = abrir();
  for (const dados of [{pago:true},{os:'65001'},{fase:'Produção'},{fase:'Fechado'}]) {
    recusar(e,editar(e,dados));
  }
  recusar(e,produzir);
  recusar(e,item({receita:'100'}));
  for (const confirmar of [undefined,false,'paguei','sim',1]) recusar(e,{...pagar,confirmar,mensagem:'paguei'});
  for (const dataPagamento of ['2025-10-30','2025-11-31','2999-01-01']) recusar(e,{...pagar,dataPagamento});
  const pago = aplicar(e,pagar);
  assert.equal(ficha(pago).pago,true);
  assert.equal(ficha(pago).os,'');
  assert.deepEqual(pago.itens_por_pedido.map(i=>[i.sku,i.pagas]),[['KIT09-30',2],['PDP04-40',1]]);
  for (const i of pago.itens_por_pedido) {
    assert.equal(i.pedido,'PED-1');
    assert.equal(i.ref,'AT-1');
    assert.equal(i.dataPagamento,pagar.dataPagamento);
    assert.equal(i.fechamento,'WhatsApp');
    for (const campo of ['receita','custos','taxas','frete','contribuicao']) assert.equal(i[campo],null);
  }
  recusar(pago,pagar,/já validado/);
});

test('Espessura divergente exige revisão humana. Arte, itens, condições, releitura e autorização são obrigatórios',()=>{
  const pago = aplicar(abrir(),pagar);
  for (const chave of ['arte','itens','condicoes','releitura','autorizado']) recusar(pago,{...produzir,[chave]:false});
  recusar(pago,{...produzir,os:'24195'},/piloto/);
  for (const espessura of [2,4,undefined]) {
    const bloqueado = aplicar(pago,{...produzir,espessura});
    assert.equal(ficha(bloqueado).fase,'Atendimento humano');
    assert.match(ficha(bloqueado).bloqueio,/3 mm/);
    assert.equal(ficha(bloqueado).os,'');
    recusar(bloqueado,produzir,/revisão humana/);
    const liberado = aplicar(bloqueado,{...produzir,revisado:true});
    assert.equal(ficha(liberado).fase,'Produção');
    assert.equal(ficha(liberado).os,produzir.os);
    recusar(liberado,{...produzir,os:'65002'});
  }
});

test('A contribuição aguarda todos os valores, admite prejuízo e rejeita receita gratuita ou divergente',()=>{
  const e = aplicar(abrir(),pagar);
  const dados = {receita:'10,12',custos:'14,30',taxas:'1,00'};
  const incompleto = aplicar(e,item(dados));
  assert.equal(incompleto.itens_por_pedido[0].contribuicao,null);
  const completo = aplicar(incompleto,item({...dados,frete:'0,00'}));
  assert.equal(completo.itens_por_pedido[0].contribuicao,-518);
  assert.equal(completo.itens_por_pedido[1].contribuicao,null);
  for (const outros of [{receita:'0'},{custos:'-1'},{taxas:'0,001'},{frete:'0',contribuicao:'10'}]) {
    recusar(e,item({...dados,...outros}));
  }
});

test('Devolução após a OS bloqueia nova produção e exige cancelamento de todas as linhas para encerrar',()=>{
  const e = aplicar(aplicar(abrir(),pagar),produzir);
  for (const devolvidas of [-1,0.5,3]) recusar(e,item({devolvidas}));
  const parcial = aplicar(e,item({devolvidas:1,observacao:'Devolução parcial'}));
  assert.equal(ficha(parcial).os,'');
  assert.equal(ficha(parcial).osAnterior,produzir.os);
  assert.equal(ficha(parcial).fase,'Atendimento humano');
  recusar(parcial,item({devolvidas:0}));
  recusar(parcial,{...produzir,revisado:true});
  recusar(parcial,editar(parcial,{fase:'Cancelado'}));
  const kits = aplicar(parcial,item({devolvidas:2,receita:'0'}));
  recusar(kits,editar(kits,{fase:'Cancelado'}));
  const tudo = aplicar(kits,{...item({devolvidas:1}),sku:'PDP04-40'});
  const fim = aplicar(tudo,editar(tudo,{fase:'Cancelado'}));
  assert.equal(ficha(fim).fase,'Cancelado');
  recusar(fim,editar(fim,{fase:'Produção'}));
  recusar(fim,{...produzir,revisado:true});
});
