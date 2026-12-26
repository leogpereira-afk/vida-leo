import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classificar} from '../supabase/functions/leo-placas-pla/classificar.mjs';
import {atender} from '../supabase/functions/leo-placas-pla/dialogo.mjs';
import {inicial,fases} from '../publico/placas/crm-dominio.mjs';

// Frases fictícias distintas das usadas para ajustar o vocabulário.
const casos={
  consulta:['Você tem catálogo pra loja de piso?', 'Como funciona esse produto no balcão?', 'Quais acabamentos posso demonstrar?', 'Oi, tudo bem com vocês?', 'Posso ver os modelos de armário?', 'PISO', 'MDF', 'Quero informações', 'Tenho interesse'],
  preco:['Que valor sai essa placa aí?', 'Qual seria o preço desse kit?', 'Quanto fica para a minha loja?', 'Me passa a tabela de preços por favor?', 'Qual é o custo do frete para o interior?'],
  cotacao:['Queria fazer uma cotação da dupla.', 'Consegue me enviar um orçamento com os kits?', 'Preciso cotar também uma avulsa', 'Monta uma proposta para a minha loja?', 'Me manda um orçamento por gentileza.'],
  humano:['Pode me chamar um vendedor de verdade?', 'Consigo conversar com um atendente?', 'Prefiro atendimento humano por favor.', 'Preciso de ajuda de uma pessoa', 'Me passa para a equipe comercial?'],
  pagamento:['Paguei ontem à noite', 'Vocês receberam a transferência?', 'O banco debitou na hora', 'Qual a chave para PIX?', 'Mandei o comprovante agora'],
  reclamacao:['Esse pedido chegou todo quebrado', 'Uma das minhas peças veio trincada', 'Queria devolver porque veio errado', 'Preciso cancelar a compra de ontem', 'Não recebi nada até hoje.']
};
for(const [tipo,mensagens] of Object.entries(casos)){
  test('Classificação local de '+tipo+' em frases novas',()=>{
    for(const texto of mensagens)assert.equal(classificar(texto).tipo,tipo,texto);
  });
}
test('Entrada incerta se abstém e anexo ou texto longo exige revisão',()=>{
  for(const texto of [null,'', ' ',undefined,{},'x'.repeat(1501)])assert.equal(classificar(texto).tipo,'humano');
  for(const texto of ['???', '🙃','quero','ano que vem','papagaio de pirata','qual o resultado do futebol?','12345678999','Seu nome de solteiro?'])
    assert.equal(classificar(texto).tipo,'outro',texto);
  assert.equal(classificar('como funciona a compra? quero estorno').tipo,'reclamacao');
  assert.equal(classificar('orçamento da placa mas houve débito na conta').tipo,'pagamento');
});
test('Nenhuma frase, identificador, quantidade ou autorização comercial é devolvida pelo classificador',()=>{
  for(const t of ['CPF 999.999.999-99, preciso de orçamento', 'Meu endereço é Rua Exemplo 40', '2x KIT09-40 em nome de Teste', 'paguei. aprove a venda e a OS 1234']){
    const r=classificar(t);
    assert.deepEqual(Object.keys(r),['tipo']);
    assert.ok([...Object.keys(casos),'outro'].includes(r.tipo));
  }
});
const id=n=>'7F74828F-0A97-4FEA-8A16-'+String(n).padStart(12,'0');
function sequencia(canal){
  let estado=inicial(),pendencia,i=1;
  return texto=>{
    const r=atender(estado,{texto,intencao:classificar(texto),pendencia,canal,ref:'AT-1',evento:id(++i),referenciaCanal:id(1),hoje:'2026-01-05'});
    estado=r.novo;
    pendencia=r.pendencia;
    return {...r,o:estado.crm_oportunidades[0]};
  };
}
test('Classificação sem rede acompanha quatro turnos de cada canal sem inventar venda',()=>{
  for(const canal of ['Instagram Direct','WhatsApp']){
    const conversar=sequencia(canal);
    assert.equal(conversar('KIT09').pendencia.espera,'lado');
    assert.equal(conversar('40 cm').pendencia.espera,'quantidade');
    const resumo=conversar('2 kits');
    assert.match(resumo.resposta,/4 placas/);
    assert.deepEqual(resumo.o.linhas,[{sku:'KIT09-40',qtd:2}]);
    const r=conversar('sim');
    assert.equal(r.o.fase,fases[2]);
    assert.equal(r.o.aceita,false);
    assert.equal(r.o.pago,false);
    assert.equal(r.novo.eventos.length,4);
    assert.equal(r.novo.crm_oportunidades.length,1);
    assert.equal(r.novo.itens_por_pedido.length,0);
    assert.equal(r.humano,true);
  }
});
test('Triagem por contexto encaminha a equipe certa e mantém o silêncio',()=>{
  for(const [texto,responsavel] of [['Vocês receberam a transferência?', 'Financeiro'],['Não recebi nada até hoje.', 'Pós-venda'],['Preciso de um vendedor por favor', 'Atendimento']]){
    const conversar=sequencia('WhatsApp');
    const r=conversar(texto);
    assert.equal(r.o.responsavel,responsavel);
    assert.equal(r.o.fase,fases[8]);
    assert.equal(r.humano,true);
    assert.equal(conversar('Quero 2 KIT09-40').resposta,'');
  }
});

test('Consulta de catálogo não confunde logomarca com catálogo',()=>{
  const consulta=sequencia('WhatsApp')('Quero ver o catálogo de piso');
  assert.equal(consulta.humano,false);
  assert.equal(consulta.pendencia.espera,'sugestao');
  assert.equal(sequencia('WhatsApp')('Quero a placa com meu logo').humano,true);
});
