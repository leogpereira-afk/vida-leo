import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers/dom.mjs';

function app(){
  const a=setup();
  a.run(`E=structuredClone(SEED); atual='fortemais';
    var host=document.getElementById('main');
    E.obras=[{id:'o',nome:'Residência',endereco:'Rua A',lote:'14',area:200,status:'Em andamento',
      fmPrevisao:{venda:800000,construcao:410000,terreno:180000,outras:5000,comissaoPct:5,impostoPct:3}}];
    E.empreend=[{id:'b',nome:'Casa B',vgv:1230000}];
    var antes=JSON.stringify([E.obras,E.empreend]);
    tela=()=>{host.replaceChildren();fmExecutivoPainel(host)};tela()`);
  const q=k=>a.document.querySelector('#main '+k);
  const campo=(k,i=0)=>a.document.querySelectorAll('#main [name='+k+']')[i];
  const enviar=()=>q('.fmp-form').onsubmit({preventDefault(){}});
  return {...a,q,campo,enviar};
}

test('Obras lê endereço e VGV antigos, pesquisa sem acentos e não deduz disponibilidade',()=>{
  const a=app();
  assert.equal(a.q('.fmp-endereco').textContent,'Rua A · Lote 14');
  const busca=a.campo('buscaPortfolio');
  busca.value='residencia';busca.oninput();
  assert.equal(a.document.querySelectorAll('.fmp-cartao').length,1);
  a.q('[data-exec-aba=vendas]').click();
  assert.match(a.q('.fmp-indicadores').textContent,/À venda0/);
  assert.ok(a.q('.fmp-grade').textContent.includes('1.230.000'));
  assert.equal(a.run('JSON.stringify([E.obras,E.empreend])===antes'),true);
  assert.equal(a.run('E.fortemaisExecutivo'),undefined);
});

test('O orçamento por área alimenta a mesma ficha, sem somar o gasto outra vez nem apagar VGV ou fluxos',async()=>{
  const a=app();
  a.run("fmExecIr('obra','obra:o')");
  assert.equal(a.campo('orcado').value,'180.000,00');
  a.campo('realizado').value='180.000,00';
  a.campo('realizado',1).value='4.099,90';
  a.campo('precoAnuncio').value='925.000';
  a.campo('executado').value='32,5';
  a.campo('comercial').querySelectorAll('option')[1].selected=true;
  a.q('.fmp-form').oninput();
  assert.equal(a.run('fmPodeNavegar()'),false);
  await a.enviar();
  assert.equal(a.run('filtro.fmExecAba'),'obras');
  assert.equal(a.run('JSON.stringify([E.obras,E.empreend])===antes'),true);
  a.run("fmExecM().validarEstado(E);var fichaSalva=E.fortemaisExecutivo.fichas['obra:o']");
  assert.equal(a.run('fichaSalva.realizado'),184099.9);
  assert.equal(a.run('fichaSalva.executado'),32.5);
  assert.equal(a.run('fichaSalva.status'),'Em andamento');
  assert.equal(a.run('fichaSalva.vgv'),800000);
  assert.equal(a.run('fmExecM().calcular(fichaSalva).custo'),659000);
  a.q('[data-exec-aba=vendas]').click();
  assert.match(a.q('.fmp-grade').textContent,/925.000/);
  assert.equal(a.document.querySelectorAll('.fmp-cartao').length,1);
  a.q('[data-exec-aba=ficha]').click();
  assert.equal(a.campo('realizado').readOnly,true);
  assert.equal(a.campo('vgv').value,'800.000,00');
  a.run("fmExecIr('obra','obra:o')");
  a.campo('realizado',1).value='4.500,00';
  await a.enviar();
  assert.equal(a.run("E.fortemaisExecutivo.fichas['obra:o'].realizado"),184500);
  assert.equal(a.run("E.fortemaisExecutivo.fichas['obra:o'].historico[0].realizado"),184099.9);
});

test('Obra nova cria um cadastro único, com cálculo por área, aceita zero e rejeita link indevido',async()=>{
  const a=app();a.run("fmExecIr('obra','novo')");
  a.campo('nome').value='Casa C';
  a.campo('vobi').value='javascript:alert(1)';
  await a.enviar();
  assert.equal(a.run('E.empreend.length'),1);
  a.campo('vobi').value='https://app.vobi.com.br/';
  a.campo('orcado').value='0';
  a.campo('orcado',1).value='5.000,50';
  a.campo('orcado',2).value='15.000,50';
  a.campo('realizado',1).value='0';
  await a.enviar();
  assert.equal(a.run('E.empreend.length'),2);
  assert.equal(a.run('fmExecM().projetos(E).length'),3);
  a.run("var f=E.fortemaisExecutivo.fichas[filtro.fmExecProjeto];fmExecM().validarEstado(E)");
  assert.equal(a.run('f.obra'),20001);
  assert.equal(a.run('f.terreno'),0);
  assert.equal(a.run('f.realizado'),0);
  assert.equal(a.run('f.precoAnuncio'),null);
});

test('Dados incompletos e falha de salvamento não apagam a base nem o rascunho',async()=>{
  const a=app();a.run("fmExecIr('obra','obra:o')");
  a.campo('realizado').value='-1';
  a.q('.fmp-form').oninput();await a.enviar();
  assert.equal(a.run('E.fortemaisExecutivo'),undefined);
  a.campo('realizado').value='123,45';
  a.ctx.localStorage.setItem=()=>{throw Error('quota')};
  await a.enviar();
  assert.equal(a.run('E.fortemaisExecutivo'),undefined);
  assert.equal(a.campo('realizado').value,'123,45');
  assert.match(a.q('.fme-erro').textContent,/salvar/);
  a.run('E={...E}');await a.enviar();
  assert.match(a.q('.fme-erro').textContent,/atualizados/);
  assert.equal(a.run('fmPodeNavegar()'),false);
});

test('Detalhar o total anterior reduz o saldo e preserva os custos na reabertura',async()=>{
  const a=app();
  a.run(`const ficha=fmExecM().ficha(E,fmExecM().projetos(E)[0]);
    E.fortemaisExecutivo={schema:1,vinculos:{},demandas:[],fichas:{'obra:o':{...ficha,realizado:70000}}};
    fmExecIr('obra','obra:o')`);
  function preencher(k,i,v){
    const target=a.campo(k,i);target.value=v;a.q('.fmp-form').oninput({target});
  }
  preencher('orcado',1,'25.000');
  preencher('realizado',2,'20.000');
  assert.equal(a.q('[data-distribuir=orcado] [name=orcado]').value,'385.000,00');
  assert.equal(a.q('[data-distribuir=realizado] [name=realizado]').value,'50.000,00');
  await a.enviar();
  assert.equal(a.run("E.fortemaisExecutivo.fichas['obra:o'].realizado"),70000);
  a.run("fmExecIr('obra','obra:o')");
  preencher('realizado',1,'54.000');
  await a.enviar();
  assert.equal(a.run("E.fortemaisExecutivo.fichas['obra:o'].realizado"),74000);
  assert.equal(a.run("fmPortfolioDados(fmExecM().projetos(E)[0]).orcado"),590000);
});

test('Endereço no topo e no mapa sem dados internos, lote separado da área construída',async()=>{
  const a=app();
  a.run("fmExecIr('obra','obra:o')");
  const local=a.q('.fmp-local');
  assert.equal(local.querySelector('strong').textContent,'Rua A · Lote 14');
  assert.equal(new URL(local.querySelector('a').href).searchParams.get('query'),'Rua A · Lote 14');
  a.campo('tipoImovel').querySelectorAll('option')[2].selected=true;
  a.campo('areaTerreno').value='330';
  await a.enviar();
  const lote=a.q('[data-projeto="obra:o"]');
  assert.match(lote.textContent,/330 m²/);
  assert.doesNotMatch(lote.textContent,/Execução/);
  a.run("fmExecIr('obra','obra:o')");
  assert.match(a.q('.fmp-local').textContent,/330 m² de terreno/);
  assert.doesNotMatch(a.q('.fmp-local').textContent,/200 m² construídos/);
});

test('A capa privada reaproveita a URL somente na mesma sessão, com índice da própria obra e por tempo limitado',async()=>{
  const a=app();
  a.run("var requisicoes=0;arqUrlDe=async()=> 'https://example.test/foto-'+(++requisicoes);var itemCapa={id:'a',nome:'foto.jpg'}");
  const get=(ref='fm3d:obra:o',agora=1)=>a.run("fmPortfolioUrlCapa('"+ref+"',itemCapa,"+agora+")");
  assert.equal(await get(),await get());
  assert.equal(a.run("requisicoes"),1);
  await get('fm3d:obra:b');assert.equal(a.run("requisicoes"),2);
  await get('fm3d:obra:o',190000);assert.equal(a.run("requisicoes"),3);
  a.run('E={...E}');await get();assert.equal(a.run('requisicoes'),4);
  assert.doesNotMatch(a.run('JSON.stringify(E)'),/example.test/);
  a.run("arqUrlDe=async()=> 'blob:teste-'+(++requisicoes)");
  assert.notEqual(await get('fm3d:obra:c'),await get('fm3d:obra:c'));
});

test('Ampliar a capa preserva o arquivo original e a preferência segue a imagem',()=>{
  const a=app();
  a.run("var g=fmExecGaleria({imagens3d:[{id:'c',nome:'Capa.jpg'}]},'obra:o',()=>{});host.appendChild(g.sec)");
  const btn=a.q('.fme-fotos [aria-pressed]');
  assert.ok(btn);btn.click();
  assert.deepEqual(JSON.parse(a.run('JSON.stringify(g.refs())')),[{id:'c',nome:'Capa.jpg',ampliar:true}]);
  a.run("var g2=fmExecGaleria({imagens3d:g.refs()},'obra:o',()=>{})");
  assert.equal(a.run('g2.refs()[0].ampliar'),true);
  btn.click();assert.deepEqual(JSON.parse(a.run('JSON.stringify(g.refs())')),[{id:'c',nome:'Capa.jpg'}]);
});

test('Portfólio explícito separa os registros financeiros e inclui novas obras',async()=>{
  const a=app();
  a.run(`E.empreend.push({id:'o',nome:'Só financeiro',vgv:50000});
    E.fortemaisExecutivo={schema:1,portfolio:['obra:o','emp:b'],fichas:{},vinculos:{},demandas:[]};
    var totalAntes=contasVGV().vgv;
    tela()`);
  assert.equal(a.document.querySelectorAll('.fmp-cartao').length,2);
  assert.doesNotMatch(a.q('.fmp-grade').textContent,/Só financeiro/);
  assert.equal(a.run('fmExecM().carteira(E).linhas.length'),2);
  assert.equal(a.run('fmExecCaixaEmpreendimentos().length'),3);
  assert.equal(a.run('totalAntes'),2080000);
  a.q('[data-exec-aba=vendas]').click();
  assert.doesNotMatch(a.q('.fmp-grade').textContent,/Só financeiro/);
  a.q('[data-exec-aba=ficha]').click();
  assert.doesNotMatch(a.campo('projetoSelecionado').textContent,/Só financeiro/);
  assert.doesNotMatch(a.campo('vinculo').textContent,/Só financeiro/);
  a.run("fmExecIr('obra','novo')");
  a.campo('nome').value='Casa nova';
  await a.enviar();
  assert.equal(a.document.querySelectorAll('.fmp-cartao').length,3);
  assert.match(a.q('.fmp-grade').textContent,/Casa nova/);
  assert.equal(a.run('fmExecM().validarEstado(E);contasVGV().vgv'),a.run('totalAntes'));
  a.run('E.fortemaisExecutivo.portfolio=[];tela()');
  assert.equal(a.document.querySelectorAll('.fmp-cartao').length,0);
  assert.equal(a.run('fmExecCaixaEmpreendimentos().length'),4);
});

test('Caixa edita seu próprio registro sem restaurá-lo no portfólio ou abrir outra obra',async()=>{
  const a=app();
  a.run(`E.fortemaisExecutivo={schema:1,portfolio:['obra:o'],fichas:{},vinculos:{},demandas:[]};
    irTela=id=>{atual=id;tela()};
    host.replaceChildren(fmExecCaixaCadastro())`);
  a.q('[data-ff-empreendimento="emp:b"] button').click();
  assert.equal(a.campo('nome').value,'Casa B');
  assert.equal(Boolean(a.campo('projetoSelecionado')),false);
  a.campo('vgv').value='900.000';
  await a.q('.fme-ficha').onsubmit({preventDefault(){}});
  assert.equal(a.run("fmExecCaixaEmpreendimentos().find(x=>x.id==='emp:b').vgv"),900000);
  a.q('[data-exec-aba=obras]').click();
  assert.equal(a.document.querySelectorAll('.fmp-cartao').length,1);
  a.q('[data-exec-aba=ficha]').click();
  assert.equal(a.campo('nome').value,'Residência');
  a.run("fmExecIr('ficha','novo')");
  a.campo('nome').value='Outra casa';
  a.campo('vgv').value='200.000';
  await a.q('.fme-ficha').onsubmit({preventDefault(){}});
  assert.equal(a.run('fmExecM().projetos(E).length'),2);
  assert.match(a.campo('projetoSelecionado').textContent,/Outra casa/);
  assert.doesNotMatch(a.campo('projetoSelecionado').textContent,/Casa B/);
});
