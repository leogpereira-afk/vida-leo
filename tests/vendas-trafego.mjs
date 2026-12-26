import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {analisar} from '../publico/placas/vendas-metricas.mjs';
import {montarTrafego} from '../publico/placas/vendas-trafego.mjs';

const canais = ['Mercado Livre','Shopee','Amazon Brasil','Magalu','TikTok Shop'];
function base() {
  const e = {crm_oportunidades:[],itens_por_pedido:[]};
  function gerar(fechamento,dias,receita,contribuicao) {
    dias.forEach((dia,i) => {
      const ref = 'AT-'+(e.crm_oportunidades.length+1);
      const op = {ref,pedido:'PD-'+ref,versao:1,fechamento};
      e.crm_oportunidades.push({...op,pago:true});
      e.itens_por_pedido.push({...op,sku:'KIT09-40',pagas:2,devolvidas:1,
        dataPagamento:'2024-02-'+dia,receita:Array.isArray(receita) ? receita[i] : receita,contribuicao});
    });
  }
  gerar(canais[0],['02','03','09','17','18'],12345,2500);
  gerar(canais[1],['02','09','15','18','20','25'],[100,100,100,100,100,101],-15);
  gerar(canais[2],['02','03','09','12','13'],5000,3000);
  gerar(canais[3],['02','09','16','23'],7000,1000);
  gerar('Nuvemshop',['02','03','09','17','18'],100000,100000);
  return e;
}

function tela({estado=base(),lista=canais,dias=28,horizonte=60,exportar=true}={}) {
  const {document} = parseHTML('<html><body><details open><div></div></details></body></html>');
  const el = document.querySelector('div'), consultas=[], arquivos=[];
  const analisarCanal = canal => {
    consultas.push(canal);
    return analisar(estado,{hoje:'2024-02-29',dias,horizonte,canal});
  };
  const montar = () => montarTrafego(el,{canais:lista,analisarCanal,dias,horizonte,
    baixar:exportar ? (...args)=>arquivos.push(args) : undefined});
  montar();
  const campo = (i,k) => el.querySelectorAll('.pd-tr-canal')[i].querySelector('[data-'+k+']');
  const texto = (i,k) => campo(i,k).textContent.replace(/\s+/g,' ').trim();
  const alterar = (i,k,v) => {const c=campo(i,k); c.value=String(v); c.oninput()};
  const preencher = (i,a,b) => {alterar(i,'observadas',a);alterar(i,'futuras',b)};
  return {el,consultas,arquivos,montar,campo,texto,alterar,preencher};
}

test('Cinco marketplaces independentes, sem transferir histórico da Nuvemshop ou registrar visitas', () => {
  const estado = base(), antes = structuredClone(estado);
  const {el,consultas,arquivos,campo,texto,alterar,preencher,montar} = tela({estado});
  assert.deepEqual(consultas,canais);
  assert.equal(el.querySelectorAll('input').length,10);
  for (const campo of el.querySelectorAll('input')) {
    assert.equal(campo.value,'');
    assert.equal(campo.inputMode ?? campo.getAttribute('inputmode'),'numeric');
    assert.ok(campo.closest('label'));
    assert.ok(campo.getAttribute('aria-label').includes('Visitas'));
  }
  assert.equal(el.querySelector('form,a,img,script,iframe'),null);
  assert.equal(texto(0,'base'),'5 pedidos líquidos');
  assert.equal(texto(4,'base'),'0 pedidos líquidos');
  assert.equal(texto(0,'ticket'),'R$ 123,45');
  for (const k of ['conversao','pedidos','receita','contribuicao']) assert.equal(texto(0,k),'—');
  alterar(0,'observadas',100);
  assert.equal(texto(0,'conversao'),'5,00%');
  assert.equal(texto(0,'receita'),'—');
  alterar(1,'futuras',200);
  assert.equal(texto(1,'receita'),'—');
  preencher(0,100,200);
  assert.equal(texto(0,'pedidos'),'10');
  assert.equal(texto(0,'receita'),'R$ 1.234,50');
  assert.equal(texto(0,'contribuicao'),'R$ 250,00');
  assert.equal(texto(1,'conversao'),'—');
  assert.equal(campo(1,'observadas').value,'');
  assert.deepEqual(consultas,canais);
  assert.deepEqual(estado,antes);
  assert.deepEqual(arquivos,[]);
  montar();
  assert.ok([...el.querySelectorAll('input')].every(c=>c.value===''));
  assert.equal(texto(0,'receita'),'—');
});

test('Mínimo de 5 pedidos e 3 semanas por canal, mesmo que as visitas estejam disponíveis', () => {
  const {texto,preencher} = tela();
  for (const i of [2,3,4]) {
    preencher(i,100,300);
    for (const k of ['ticket','conversao','pedidos','receita','contribuicao']) assert.equal(texto(i,k),'—');
  }
});

test('Não arredonda o ticket antes da projeção, admite prejuízo e diferencia zero futuro de campo vazio', () => {
  const {texto,preencher,alterar} = tela();
  preencher(1,100,1000);
  assert.equal(texto(1,'ticket'),'R$ 1,00');
  assert.equal(texto(1,'conversao'),'6,00%');
  assert.equal(texto(1,'pedidos'),'60');
  assert.equal(texto(1,'receita'),'R$ 60,10');
  assert.equal(texto(1,'contribuicao'),'-R$ 9,00');
  alterar(1,'futuras',0);
  assert.equal(texto(1,'pedidos'),'0');
  assert.equal(texto(1,'receita'),'R$ 0,00');
  alterar(1,'futuras','');
  assert.equal(texto(1,'pedidos'),'—');
  assert.equal(texto(1,'receita'),'—');
});

test('Valores inválidos e conversão acima de 100% apagam projeções e impedem exportação', () => {
  const {el,campo,preencher,alterar,texto} = tela();
  for (const [chave,v] of [['observadas',4],['observadas',0],['observadas','-5'],['observadas','1e3'],
    ['futuras','2.3'],['futuras','0,5'],['futuras','9007199254740992'],['futuras','<script>']]) {
    preencher(0,5,120);
    assert.equal(texto(0,'conversao'),'100,00%');
    alterar(0,chave,v);
    assert.equal(campo(0,chave).getAttribute('aria-invalid'),'true');
    assert.equal(texto(0,'pedidos'),'—');
    assert.equal(texto(0,'receita'),'—');
    assert.equal(el.querySelector('[data-csv-trafego]').disabled,true);
    assert.ok(el.querySelector('[role=alert]').textContent);
  }
  assert.equal(el.querySelector('script'),null);
  assert.doesNotMatch(el.textContent,/NaN|Infinity|undefined/);
});

test('Receita e contribuição faltantes ficam em branco no CSV local e na tela', () => {
  const estado = base();
  estado.itens_por_pedido[0].contribuicao = null;
  estado.itens_por_pedido[5].receita = null;
  estado.itens_por_pedido[5].contribuicao = null;
  const {el,preencher,texto,arquivos} = tela({estado});
  preencher(0,100,200);
  preencher(1,100,1000);
  preencher(2,1000,5000);
  assert.equal(texto(0,'receita'),'R$ 1.234,50');
  assert.equal(texto(0,'contribuicao'),'—');
  assert.equal(texto(1,'ticket'),'—');
  assert.equal(texto(1,'receita'),'—');
  assert.equal(texto(1,'pedidos'),'60');
  assert.equal(arquivos.length,0);
  el.querySelector('[data-csv-trafego]').click();
  assert.equal(arquivos.length,1);
  const [nome,csv,tipo] = arquivos[0];
  assert.match(nome,/60d\.csv$/);
  assert.equal(tipo,'text/csv;charset=utf-8');
  const linhas = csv.split('\r\n');
  assert.equal(linhas.length,3);
  assert.equal(linhas[1],'"Mercado Livre";28;5;100;5,00;123,45;60;200;10,00;1234,50;');
  assert.equal(linhas[2],'"Shopee";28;6;100;6,00;;60;1000;60,00;;');
  assert.doesNotMatch(csv,/PD-|AT-|Nuvemshop|Amazon/);
});

test('Nomes de canais em texto, prazo validado e exportação opcional', () => {
  const {el} = tela({lista:[...canais.slice(0,4),'<img src=x>'],exportar:false});
  assert.equal(el.querySelector('img,script,button'),null);
  assert.throws(()=>tela({dias:27}),/período/);
  assert.throws(()=>tela({horizonte:'<script>'}),/período/);
});
