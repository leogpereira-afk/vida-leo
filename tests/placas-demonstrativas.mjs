import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
import {catalogo_skus} from '../publico/placas/crm-catalogo.mjs';
import {inicial,aplicar} from '../publico/placas/crm-dominio.mjs';
import {atenderPlacasCrm} from '../supabase/functions/leo-sync/placas-crm.mjs';
import {setup} from './helpers/dom.mjs';
import {placasFixture} from './helpers/placas-fixture.mjs';

// O helper da Central carrega o script principal. Os módulos defer vêm do mesmo
// index publicado e são executados aqui na ordem em que o navegador os recebe.
function app({sessao=true, painelReal=false}={}) {
  const a=setup({hostname:'central.test'});
  const cache=new Map();
  if (sessao) cache.set('cl_token','sessao-ficticia');
  a.ctx.localStorage={
    getItem:k=>cache.get(k)??null, setItem:(k,v)=>cache.set(k,v), removeItem:k=>cache.delete(k)
  };
  assert.equal(a.document.querySelector('script[src*="placas/conteudo.js"]'),null);
  for (const tag of a.document.querySelectorAll('script[src*="placas/"]')) {
    const nome=tag.getAttribute('src').split('?')[0];
    const fonte=readFileSync(new URL('../publico/'+nome,import.meta.url),'utf8');
    assert.equal(new URL(tag.src,'https://central.test').searchParams.get('v'),createHash('sha256').update(fonte).digest('hex').slice(0,12));
    // O contexto vm não possui carregador ES. Substituir apenas a fronteira de importação da interface.
    a.run(fonte.replace(/import\('\.\/crm-ui\.mjs(?:\?v=[a-f0-9]{12})?'\)/,"carregarInterfaceCRM()").replace("import('./crm-comercial.mjs')","carregarComercialCRM()"));
  }
  assert.equal(typeof a.ctx.PDApp?.abrir,'function');
  assert.equal(a.ctx.PDConteudo,undefined);
  // Resolver o catálogo em memória, sem acesso ao serviço nem a imagens reais.
  a.ctx.PDConteudo=a.ctx.PDOperacao.catalogo(placasFixture(a.ctx.PDModelo),catalogo_skus);
  a.obterOriginal=a.ctx.PDArquivos.obter;
  a.ctx.PDArquivos.obter=()=>({then:fn=>fn(a.ctx.PDConteudo)});
  if (!painelReal) a.ctx.PDApp.abrir=op=>(a.op=op);
  a.run(`
    E=structuredClone(SEED);
    E.empresasPJ=[{id:'a',nome:'Impresilk'},{id:'b',nome:'Empresa Exemplo'}];
    E.liderancas=[];E.planejamentoEmpresas=[];E._mt=1;
    normalizarEmpresas(E);atual='empresas';filtro.empresaId='a';
    globalThis.emp=empresaPorId('a');
  `);
  return {...a, cache, abrir:()=>a.run('PDCentral.abrir(emp)'), operacao:()=>a.op, M:a.ctx.PDModelo};
}

const linha={sku:'PDP04-15',qtd:2};
const pedido={
  id:'pedido-1',criado:1797500000000,ref:'COT-001',origem:'WhatsApp',etapa:'Consulta',
  total:null,linhas:[linha],retorno:'2028-02-29'
};
const item={preco:2550,custo:1200,taxas:500,peso:10,prazo:3,embalagem:'Teste',material:'Exemplo'};

test('Empresas exibe o atalho somente na Impresilk e não grava dados ao abrir',()=>{
  const a=app(),antes=a.run('JSON.stringify(E)');
  const seletor='.empresa-contexto [data-placas="abrir"]';
  a.run('tela()');
  const botoes=a.document.querySelectorAll(seletor);
  assert.equal(botoes.length,1);
  assert.equal(botoes[0].textContent,'Placas Demonstrativas');
  botoes[0].click();
  assert.equal(a.operacao().autorizado(),true);
  assert.equal(a.operacao().inicial,undefined);
  assert.equal(a.operacao().conteudo,a.ctx.PDConteudo);
  a.run("filtro.empresaId='b';tela()");
  assert.equal(a.document.querySelector(seletor),null);
  assert.equal(a.operacao().autorizado(),false);
  assert.throws(()=>a.run("PDCentral.abrir(empresaPorId('b'))"));
  assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('CNPJ da Impresilk prevalece sobre nome e aliases de fichas antigas',()=>{
  const {alvo}=app().ctx.PDCentral;
  assert.equal(alvo({nome:'Impresilk',cnpj:'12.345.678/0001-95'}),false);
  assert.ok(alvo({razaoSocial:' IMPRESILK  COMUNICAÇÃO VISUAL LTDA. '}));
  assert.ok(alvo({nome:'Impresilk Soluções Visuais'}));
  for(const e of [null,{}, {nome:'Outra Impresilk'}, {nome:'Impresilk 2'},
    {nome:'Impresilk',cnpj:'11.111.111/1111-11'}, {razaoSocial:'Impresilk',cnpj:'inválido'}])
    assert.equal(alvo(e),false);
});

test('fora do modo local, negar a abertura sem sessão ou com ficha não selecionada',()=>{
  const a=app({sessao:false});
  let leituras=0;
  a.ctx.PDArquivos.obter=()=>{leituras++;throw Error('acesso indevido')};
  assert.equal(a.run('temSessao()'),false);
  assert.throws(a.abrir);
  a.cache.set('cl_token','outra-sessao-ficticia');
  assert.throws(()=>a.run('PDCentral.abrir(structuredClone(emp))'));
  a.run("filtro.empresaId='b'");
  assert.throws(a.abrir);
  assert.equal(a.operacao(),undefined);
  assert.equal(leituras,0);
});

test('a resposta do catálogo não abre o painel se a sessão mudar durante o download',async()=>{
  const a=app();
  const antes=a.run('JSON.stringify(E)');
  let concluir;
  a.ctx.PDArquivos.obter=token=>{
    assert.equal(token,'sessao-ficticia');
    return new Promise(resolve=>{concluir=resolve});
  };
  const abertura=a.abrir();
  a.cache.set('cl_token','sessao-trocada');
  concluir(a.ctx.PDConteudo);
  await assert.rejects(abertura,/sessão ou a ficha mudou/i);
  assert.equal(a.operacao(),undefined);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('o carregador mantém a sessão fora da URL e recusa respostas sem acesso, falhas e conteúdo alterado',async()=>{
  const a=app(),requisicoes=[];
  a.ctx.AbortSignal=AbortSignal;
  a.ctx.crypto=webcrypto;
  a.ctx.PDArquivos.obter=a.obterOriginal;
  let resposta;
  a.ctx.fetch=async(url,op)=>{
    requisicoes.push({url,op});
    if(!resposta)throw Error('falha simulada');
    return resposta;
  };
  await assert.rejects(a.obterOriginal(''),/entre novamente/i);
  assert.equal(requisicoes.length,0);
  await assert.rejects(a.abrir(),/conexão/i);
  resposta={status:401,ok:false};
  await assert.rejects(a.abrir(),/sessão expirou/i);
  resposta={status:500,ok:false};
  await assert.rejects(a.abrir(),/indisponível/i);
  resposta={status:200,ok:true,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
  await assert.rejects(a.abrir(),/catálogo mudou/i);
  assert.equal(requisicoes.length,4);
  for(const {url,op} of requisicoes){
    assert.match(url.pathname,/\/leo-placas-conteudo-2$/);
    assert.doesNotMatch(String(url),/sessao-ficticia/);
    assert.equal(op.headers.Authorization,'Bearer sessao-ficticia');
    assert.equal(op.cache,'no-store');
    assert.equal(op.redirect,'error');
    assert.equal(op.credentials,'omit');
  }
  assert.equal(a.operacao(),undefined);
  assert.equal(a.cache.has('centralLeo.v1'),false);
});

test('gravações sucessivas persistem na ficha selecionada e mantêm o restante da Central',()=>{
  const a=app(),op=a.abrir(),d=a.M.inicial(),outra=a.run('JSON.stringify(empresaPorId("b"))');
  d.tarefas.linha=true;
  op.salvar(d);
  d.tarefas.fiscal=true;
  assert.equal(a.run('emp.placasDemonstrativas.tarefas.fiscal'),undefined);
  op.salvar(d);
  assert.equal(op.autorizado(),true);
  assert.equal(a.run('lerEstadoLocal().empresasPJ[0].placasDemonstrativas.tarefas.fiscal'),true);
  assert.equal(a.run('JSON.stringify(empresaPorId("b"))'),outra);
  a.run('E=carregar();emp=empresaPorId("a")');
  assert.equal(op.autorizado(),false);
  assert.deepEqual(structuredClone(a.abrir().inicial),structuredClone(d));
  assert.equal(a.run('empresaPorId("b").placasDemonstrativas'),undefined);
  assert.equal(a.run('emp.placasDemonstrativas.modelos'),undefined);
});

test('fecha a permissão de gravação ao trocar sessão, estado, ficha, empresa ou versão dos dados',()=>{
  const a=app();
  for (const alterar of [
    "localStorage.removeItem(T_CHAVE)", "localStorage.setItem(T_CHAVE,'sessao-trocada')",
    "E=structuredClone(E)", "E.empresasPJ[0]=structuredClone(emp)", "filtro.empresaId='b'",
    "emp.cnpj='outra'", "emp.placasDemonstrativas=PDModelo.inicial()"
  ]) {
    a.run("emp=empresaPorId('a');filtro.empresaId='a';delete emp.cnpj;delete emp.placasDemonstrativas");
    a.cache.set('cl_token','sessao-ficticia');
    const op=a.abrir();
    a.run(alterar);
    const antes=a.run('JSON.stringify(E)');
    assert.equal(op.autorizado(),false,alterar);
    assert.throws(()=>op.salvar(a.M.inicial()),undefined,alterar);
    assert.equal(a.run('JSON.stringify(E)'),antes,alterar);
    assert.equal(a.cache.has('centralLeo.v1'),false);
  }
});

test('em falha de gravação conserva tanto ficha sem operação quanto a última versão válida',()=>{
  const a=app(),op=a.abrir(),dados=a.M.inicial(),storage=a.ctx.localStorage;
  const gravar=storage.setItem;
  for(const fiscal of [false,true]) {
    const antes=a.run('JSON.stringify(E)'),salvo=a.cache.get('centralLeo.v1');
    storage.setItem=()=>{throw Error('sem espaço')};
    dados.tarefas.fiscal=fiscal;
    assert.throws(()=>op.salvar(dados),/gravar/);
    assert.equal(a.run('JSON.stringify(E)'),antes);
    assert.equal(a.cache.get('centralLeo.v1'),salvo);
    assert.equal(op.autorizado(),true);
    storage.setItem=gravar;
    op.salvar(dados);
    assert.equal(a.run('emp.placasDemonstrativas.tarefas.fiscal'),fiscal);
  }
});

test('backup e cadastro protegem a operação contra perda de vínculo e dados corrompidos',async()=>{
  const a=app();
  assert.doesNotThrow(()=>a.run('validarBackup(E)'));
  a.abrir().salvar(a.M.inicial());
  assert.doesNotThrow(()=>a.run('validarBackup(JSON.parse(JSON.stringify(E)))'));
  assert.ok(a.run("empresaDependencias(emp).some(x=>x.titulo.includes('Placas Demonstrativas'))"));
  const antes=a.run('JSON.stringify(E)');
  await assert.rejects(a.run('empresaExcluir(emp,empresaAssinatura(emp))'),/vínculos/);
  assert.throws(()=>a.run("empresaSalvarFicha(emp,false,{nome:'Mudou'})"),/vínculo/);
  for(const expr of [
    'copia.empresasPJ[1].placasDemonstrativas=copia.empresasPJ[0].placasDemonstrativas',
    "copia.empresasPJ[0].cnpj='11111111111111'",
    'copia.empresasPJ[0].placasDemonstrativas.versao=200',
    'copia.empresasPJ[0].placasDemonstrativas.pedidos={}'
  ]) assert.throws(()=>a.run('{const copia=structuredClone(E);'+expr+';validarBackup(copia)}'),undefined,expr);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('Configurações também preserva o vínculo da ficha antiga reconhecida só pelo nome',()=>{
  const a=app();
  a.abrir().salvar(a.M.inicial());
  assert.equal(a.run("renomeiaEmpresa('Impresilk','Outra marca')"),false);
  assert.equal(a.run('emp.nome'),'Impresilk');
  assert.doesNotThrow(()=>a.run('validarBackup(E)'));
});

test('campos de controle, SKUs e valores inválidos não alteram o estado',()=>{
  const a=app(),d=a.M.inicial(),op=a.abrir(),antes=a.run('JSON.stringify(E)');
  for(const patch of [
    {versao:0},{extra:true},{tarefas:{fiscal:'sim'}},{tarefas:{desconhecida:false}},
    {canais:{instagram:'teste'}},{itens:{'PDP04-10':item}},{pedidos:null},
    ...[{preco:0},{preco:1.5},{preco:1000000000},{custo:-1},{taxas:10001},{peso:0},
        {prazo:366},{prazo:-1},{material:'x'.repeat(111)},{embalagem:'a\nb'}]
      .map(erro=>({itens:{'PDP04-15':{...item,...erro}}}))
  ]) assert.throws(()=>op.salvar({...d,...patch}),undefined,JSON.stringify(patch));
  assert.equal(a.run('JSON.stringify(E)'),antes);
  for(const sku of ['PDP04-15','PDP04-30','KIT01-40'])
    assert.throws(()=>op.salvar({...d,itens:{[sku]:item}}),/histórico/);
  assert.throws(()=>op.salvar({...d,pedidos:[pedido]}),/histórico/);
  assert.equal(a.run('JSON.stringify(E)'),antes);
});

test('canais aceitam celular dedicado, perfil e HTTPS válido sem credenciais nem parâmetros',()=>{
  const {M}=app(),d=M.inicial();
  const canais={instagram:'loja_teste.br',telefone:'11900000000',loja:'https://loja.example/placas'};
  const conferir=patch=>M.validar({...d,canais:{...canais,...patch}});
  assert.doesNotThrow(()=>conferir({}));
  for(const loja of [
    'https://u:p@loja.example','http://loja.example','javascript:alert(1)','https://localhost',
    'https://loja.example:8010','https://loja.example/?q=1','https://loja.example/#perfil'
  ]) assert.throws(()=>conferir({loja}),undefined,loja);
  for(const telefone of ['1190','11800000000','31900000000','(11) 90000-0000']) assert.throws(()=>conferir({telefone}));
  for(const instagram of ['@perfil','a/b','perfil.','.perfil','a..b','dois nomes']) assert.throws(()=>conferir({instagram}));
});

test('pedidos exigem etapa, total quando aplicável, canal e quantidades inteiras por SKU único',()=>{
  const {M}=app(),d=M.inicial();
  const validar=(...pedidos)=>M.validar({...d,pedidos});
  for(const etapa of ['Consulta','Cancelado']) assert.doesNotThrow(()=>validar({...pedido,etapa}));
  for(const etapa of ['Cotação enviada','Aguardando pagamento','Pagamento conferido','Produção','Expedição','Entregue']){
    assert.throws(()=>validar({...pedido,etapa}));
    assert.doesNotThrow(()=>validar({...pedido,etapa,total:5100}));
  }
  for(const patch of [
    {id:''},{criado:-1},{ref:' '},{origem:'Qualquer'},{etapa:'Inventada'},{total:-1},{total:0},
    {total:'5100'},{total:1.1},{linhas:[]},{linhas:[linha,linha]},{linhas:[{sku:'PDP04-99',qtd:1}]},
    ...[0,1.5,100000,-1,'2'].map(qtd=>({linhas:[{...linha,qtd}]}))
  ]) assert.throws(()=>validar({...pedido,...patch}),undefined,JSON.stringify(patch));
  assert.throws(()=>validar(pedido,{...pedido,ref:'COT-002'}));
});

test('backup rejeita retorno inexistente',()=>{
  const {M}=app(),d=M.inicial();
  assert.throws(()=>M.validar({...d,pedidos:[{...pedido,retorno:'2026-02-31'}]}),'data impossível');
});

test('backup rejeita referência de orçamento repetida, inclusive com caixa diferente',()=>{
  const {M}=app(),d=M.inicial();
  assert.throws(()=>M.validar({...d,pedidos:[pedido,{...pedido,id:'outro',ref:'cot-001'}]}),'mesma referência');
});

test('valores em centavos e simulador de IA distinguem ausência, zero, centavos e mensalidade',()=>{
  const {M}=app();
  for (const [valor,esperado] of [['',null],['0',0],['12,34',1234],['0.01',1],['9999999,99',999999999]])
    assert.equal(M.centavos(valor),esperado);
  for (const valor of ['-1','1,001','1.000,00','NaN','1e3','10000000']) assert.throws(()=>M.centavos(valor));
  for(const [plano,base,unitario] of [['Começo',0,65],['Essencial',7900,55],['Impulso',18900,45],['Escala',49900,35]]) {
    assert.equal(M.custos(plano,0),base);
    assert.equal(M.custos(plano,100),base+100*unitario);
  }
  for (const n of [1.5,-1,1000001]) assert.throws(()=>M.custos('Começo',n));
  assert.throws(()=>M.custos('Plano inválido',0));
});

test('a operação só oferece os 68 SKUs oficiais, preservando 102 referências para o histórico',()=>{
  const {ctx,M}=app(),{modelos,kits,imagens}=ctx.PDConteudo;
  assert.equal(modelos.length,22);
  assert.equal(new Set(modelos.map(m=>m.codigo)).size,22);
  assert.equal(new Set(modelos.map(m=>m.categoria)).size,8);
  assert.equal(new Set(modelos.flatMap(m=>m.variantes.map(v=>v.sku))).size,44);
  assert.equal(kits.length,12);
  const produtos=[...modelos,...kits],skus=produtos.flatMap(m=>m.variantes.map(v=>v.sku));
  assert.equal(produtos.length,34);
  assert.deepEqual(new Set(skus),new Set(catalogo_skus.map(v=>v.sku)));
  assert.equal(new Set(ctx.PDConteudo.historico.flatMap(m=>m.variantes.map(v=>v.sku))).size,102);
  for(const codigo of ['KIT09','KIT10','KIT11','KIT12'])assert.ok(skus.includes(codigo+'-40'));
  assert.throws(()=>M.validar({...M.inicial(),itens:{'KIT13-15':item}}));
  for(const m of produtos) {
    assert.deepEqual(structuredClone(m.variantes),[30,40].map(ladoCm=>({sku:m.codigo+'-'+ladoCm,ladoCm})));
    assert.ok(imagens[m.imagem]);
  }
  for(const k of kits)for(const codigo of k.codigos)assert.ok(modelos.some(m=>m.codigo===codigo));
  delete ctx.PDConteudo;
  assert.doesNotThrow(()=>M.validar({...M.inicial(),pedidos:[{...pedido,linhas:skus.map(sku=>({sku,qtd:1}))}]}));
  assert.equal(ctx.gerarCsvNuvemshop,undefined);
});

test('restaurar a ficha e validar pedidos de kits independe do download do catálogo',()=>{
  const a=app(),d=a.M.inicial();
  d.pedidos.push({...pedido,linhas:[{sku:'KIT07-30',qtd:2}]});
  a.ctx.legado=d;
  a.run('emp.placasDemonstrativas=structuredClone(legado)');
  const op=a.abrir();
  const alterado=op.inicial;
  alterado.pedidos.length=0;
  assert.throws(()=>op.salvar(alterado),/histórico/);
  assert.equal(a.run('emp.placasDemonstrativas.pedidos.length'),1);
  op.salvar({...d,tarefas:{fiscal:true}});
  delete a.ctx.PDConteudo;
  a.ctx.PDArquivos.obter=()=>{throw Error('sem conexão')};
  assert.doesNotThrow(()=>a.run('validarBackup(lerEstadoLocal())'));
  assert.throws(()=>a.run("emp.placasDemonstrativas.pedidos[0].linhas[0].sku='KIT99-30';validarBackup(E)"));
});

// O linkedom não exibe janelas nativas e aqui não precisamos de um temporizador real.
function abrirPainel(t,preparar) {
  const a=app({painelReal:true});
  const proto=Object.getPrototypeOf(a.document.createElement('dialog'));
  for(const [nome,fn] of Object.entries({showModal(){this.open=true},close(){this.open=false}})){
    const anterior=Object.getOwnPropertyDescriptor(proto,nome);
    t.after(()=>anterior?Object.defineProperty(proto,nome,anterior):delete proto[nome]);
    Object.defineProperty(proto,nome,{value:fn,configurable:true});
  }
  a.ctx.setInterval=()=>0;
  a.ctx.clearInterval=()=>{};
  preparar?.(a);
  const sair=a.abrir();
  return {...a,sair,painel:a.document.querySelector('#pd-painel').shadowRoot};
}

function capturarArquivos(a){
  const arquivos=[];
  a.ctx.URL=class extends URL {
    static createObjectURL(blob){arquivos.push(blob);return 'blob:teste'}
  };
  return arquivos;
}

test('a marca aprovada prevalece sobre a preferência antiga sem modificar os dados salvos',async t=>{
  const a=abrirPainel(t,a=>a.run("emp.placasDemonstrativas={...PDModelo.inicial(),marca:'opcao2',tarefas:{catalogo:true}}"));
  const arquivos=capturarArquivos(a),antes=a.run('JSON.stringify(emp.placasDemonstrativas)');
  const q=s=>a.painel.querySelector(s);
  assert.equal(a.painel.querySelectorAll('nav button').length,12);
  assert.equal(q('nav [data-valor="11"]').textContent,'Vendas e previsão');
  assert.equal(q('h1').textContent,'Da amostra ao ambiente.');
  assert.equal(q('header img').getAttribute('alt'),'Placas Demonstrativas');
  assert.equal(q('.pd-capa').getAttribute('src'),a.ctx.PDConteudo.capa);
  assert.match(q('.indicadores').textContent,/34 produtos.*22 avulsas · 12 kits.*68 SKUs.*sob consulta/s);
  assert.ok(q('[data-tarefa=conta]').hasAttribute('checked'));
  assert.ok(q('[data-tarefa=conta]').hasAttribute('disabled'));
  q('nav [data-valor="5"]').click();
  assert.equal(a.painel.querySelectorAll('.pd-arte').length,4);
  assert.equal(q('[data-acao=favorita]'),null);
  for(const button of a.painel.querySelectorAll('[data-acao=arte]'))button.click();
  assert.deepEqual(arquivos.map(b=>b.type),['image/svg+xml','image/svg+xml','image/png','image/jpeg']);
  assert.equal(await arquivos[2].text(),'perfil');
  assert.equal(a.run('JSON.stringify(emp.placasDemonstrativas)'),antes);
  const salvo=JSON.parse(antes);
  assert.throws(()=>a.M.validar({...salvo,marca:'opção inválida'}));
  assert.throws(()=>a.M.validar({...salvo,imagens:{}}));
  assert.doesNotThrow(()=>a.run('validarBackup(E)'));
  a.sair();
});

test('o Instagram apresenta e baixa cada tela e legenda na ordem recebida, incluindo textos alternativos',async t=>{
  const a=abrirPainel(t),arquivos=capturarArquivos(a),{painel}=a;
  painel.querySelector('nav [data-valor="8"]').click();
  assert.equal(painel.querySelectorAll('.pd-slide').length,8);
  assert.equal(painel.querySelectorAll('.pd-post').length,3);
  assert.equal(painel.querySelector('main teste'),null);
  assert.equal(painel.querySelectorAll('main a[href^="https://www.instagram.com/placasdemonstrativas.shop/p/"]').length,8);
  const destinos=[...painel.querySelectorAll('.pd-post a')];
  assert.equal(destinos.length,3);
  assert.deepEqual(destinos.map(a=>new URL(a.getAttribute('href')).origin),Array(3).fill('https://loja.invalid'));
  assert.match(destinos[1].getAttribute('href'),/\/produtos\/kit-.*-kit01-/);
  assert.match(destinos[2].getAttribute('href'),/\/produtos\/kit-.*-kit07-/);
  for(const [i,p] of a.ctx.PDConteudo.posts.entries()){
    const post=painel.querySelectorAll('.pd-post')[i];
    assert.equal(post.querySelector('h3').textContent,p.titulo);
    post.querySelector('[data-acao=legenda]').click();
    const legenda=await arquivos.pop().text();
    assert.ok(legenda.startsWith(p.legenda));
    for(const [j,s] of p.slides.entries()){
      const tela=post.querySelectorAll('.pd-slide')[j];
      assert.ok(legenda.includes(s.arquivo)&&legenda.includes(s.alt));
      assert.equal(tela.querySelector('img').getAttribute('alt'),s.alt);
      assert.equal(tela.querySelector('details p').textContent,s.alt);
      tela.querySelector('[data-acao=slide]').click();
      const blob=arquivos.pop();
      assert.equal(blob.type,'image/jpeg');
      assert.equal(await blob.text(),'tela'+i+'-'+j);
    }
  }
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('Mercado filtra fontes e perfis válidos sem expor dados sem fonte societária ou fazer requisições',t=>{
  const a=abrirPainel(t),q=s=>a.painel.querySelector(s),lista=()=>a.painel.querySelectorAll('.pd-concorrente');
  let acessos=0;
  a.ctx.fetch=()=>acessos++;
  q('nav [data-valor="9"]').click();
  assert.equal(lista().length,3);
  assert.equal(q('main script,main iframe,main img'),null);
  assert.doesNotMatch(q('main').innerHTML,/Dado excluído|privado|javascript:|inseguro|exemplo.invalid/);
  for(const link of a.painel.querySelectorAll('main a')){
    assert.equal(new URL(link.getAttribute('href')).protocol,'https:');
    assert.equal(link.getAttribute('rel'),'noopener noreferrer');
  }
  const busca=q('[name=buscaMercado]'),tipo=q('[name=tipoMercado]'),perfil=q('[name=comPerfil]');
  busca.value='arvore';busca.oninput();
  assert.equal(lista().length,1);
  busca.value='@teste_ficticio';busca.oninput();
  assert.equal(lista().length,1);
  busca.value='';perfil.checked=true;perfil.onchange();
  assert.equal(lista().length,1);
  assert.equal(lista()[0].querySelectorAll('a').length,3);
  tipo.querySelector('[value=Indireto]').selected=true;tipo.onchange();
  assert.equal(lista().length,0);
  perfil.checked=false;perfil.onchange();
  assert.equal(lista().length,1);
  assert.equal(lista()[0].querySelector('h3').textContent,'Exemplo B');
  assert.equal(acessos,0);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('a loja já cadastrada usa o painel oficial e preserva o endereço público configurado',t=>{
  const a=abrirPainel(t,a=>a.run("emp.placasDemonstrativas=PDModelo.inicial();emp.placasDemonstrativas.canais.loja='https://meudominio.invalid/'"));
  const q=s=>a.painel.querySelector(s);
  q('nav [data-valor="4"]').click();
  assert.ok(q('main a[href="https://loja.invalid/admin/dashboard"]'));
  assert.ok(q('main a[href="https://meudominio.invalid/"]'));
  assert.equal(q('[name=loja]').value,'https://meudominio.invalid/');
  assert.match(q('main').textContent,/Começo · R\$ 0/);
  assert.doesNotMatch(q('main').innerHTML,/Criar loja|monte-sua-loja/);
  a.sair();
});

test('a simulação inicia sem respostas pagas e permite comparar planos sem contratação',t=>{
  const a=abrirPainel(t),q=s=>a.painel.querySelector(s);
  q('nav [data-valor="3"]').click();
  const n=q('[name=mensagens]');
  assert.equal(n.value,'0');
  assert.match(q('#custo strong').textContent,/0,00/);
  assert.equal(a.painel.querySelectorAll('.pd-custo').length,4);
  n.value='100';n.oninput();
  assert.match(q('#custo strong').textContent,/65,00/);
  assert.match(q('#comparativo').textContent,/134,00/);
  n.value='-1';n.oninput();
  assert.equal(q('#comparativo').textContent,'');
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('o plano gratuito oferece cadastro manual, imagens individuais e atalhos da loja cadastrada',async t=>{
  const a=abrirPainel(t),arquivos=capturarArquivos(a),q=s=>a.painel.querySelector(s);
  q('nav [data-valor="4"]').click();
  assert.equal(q('[name=loja]').value,a.ctx.PDConteudo.lojaUrl);
  assert.ok(q('main a[href="https://loja.invalid/"]'));
  q('nav [data-valor="1"]').click();
  q('.produto').click();
  assert.match(q('.pd-manual').textContent,/Plano Começo.*PDP04-30.*PDP04-40/s);
  assert.doesNotMatch(q('.editor').textContent,/PDP04-15|2 mm/);
  assert.equal(q('.editor input'),null);
  q('.editor [data-acao=foto]').click();
  assert.equal(arquivos.pop().type,'image/svg+xml');
  q('[data-acao=fechar]').click();
  q('nav [data-valor="6"]').click();
  q('[data-acao=produto][data-valor=KIT12]').click();
  const imagens=[...a.painel.querySelectorAll('.pd-manual [data-acao=foto]')];
  assert.deepEqual(imagens.map(b=>b.dataset.valor),a.ctx.PDConteudo.kits.at(-1).codigos);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('atalhos da Central montam o CRM em seção vazia com o código escolhido e sem herdar o formulário antigo',async t=>{
  const a=abrirPainel(t),q=s=>a.painel.querySelector(s),chamadas=[];
  a.ctx.carregarInterfaceCRM=async()=>({montar(elemento,op){
    chamadas.push({elemento,op,vazio:!elemento.childNodes.length});
    elemento.innerHTML='<button data-acao="novo">Evento interno</button>';
  }});
  const conferir=async(codigo)=>{
    await new Promise(r=>setImmediate(r));
    const {elemento,op,vazio}=chamadas.at(-1);
    assert.equal(vazio,true);
    assert.equal(elemento,q('main > section[data-pd-crm]'));
    assert.equal(op.codigo,codigo);
    assert.equal(op.autorizado(),true);
    assert.equal(typeof op.transacao,'function');
    assert.notEqual(q('.editor').open,true);
  };
  q('main [data-acao=novo]').click();
  await conferir('');
  q('main button').click();
  q('nav [data-valor="2"]').click();
  await conferir(undefined);
  q('nav [data-valor="1"]').click();
  q('.produto').click();
  q('.editor [data-acao=novo]').click();
  await conferir('PDP04');
  q('nav [data-valor="6"]').click();
  q('main [data-acao=novo][data-valor=KIT09]').click();
  await conferir('KIT09');
  assert.equal(chamadas.length,4);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  assert.equal(a.cache.has('centralLeo.v1'),false);
  a.sair();
});

test('troca de aba ou sessão cancela a montagem atrasada do CRM',async t=>{
  const a=abrirPainel(t),q=s=>a.painel.querySelector(s);
  let montagens=0;
  a.ctx.carregarInterfaceCRM=async()=>({montar(){montagens++}});
  q('nav [data-valor="2"]').click();
  q('nav [data-valor="1"]').click();
  await new Promise(r=>setImmediate(r));
  assert.equal(montagens,0);
  assert.ok(q('main .produto'));
  q('nav [data-valor="2"]').click();
  a.cache.delete('cl_token');
  await new Promise(r=>setImmediate(r));
  assert.equal(montagens,0);
  a.sair();
});

test('os doze kits usam a composição oficial por tamanho, sem reaproveitar o CSV anterior',async t=>{
  const a=abrirPainel(t),arquivos=[];
  a.ctx.URL=class extends URL {
    static createObjectURL(blob){arquivos.push(blob);return 'blob:teste'}
  };
  a.painel.querySelector('nav [data-valor="6"]').click();
  const conjuntos=a.painel.querySelectorAll('.pd-componentes');
  assert.equal(conjuntos.length,12);
  for(const [i,k] of a.ctx.PDConteudo.kits.entries()){
    const codigos=[...conjuntos[i].querySelectorAll('figcaption')].map(f=>f.textContent);
    assert.deepEqual(codigos,k.codigos);
  }
  a.painel.querySelector('[data-acao=kitsCSV]').click();
  assert.equal(arquivos.length,1);
  const csv=await arquivos[0].text();
  assert.equal(csv.trim().split(/\r?\n/).length,25);
  assert.doesNotMatch(csv,/-15|2 mm|0[,.]00/);
  for(const v of catalogo_skus.filter(v=>v.codigo.startsWith('KIT'))){
    const linha=csv.split(/\r?\n/).find(l=>l.startsWith('"'+v.sku+'"'));
    assert.ok(linha.includes(v.componentes.join(' + ')));
    assert.ok(linha.includes('3 mm'));
  }
  a.painel.querySelector('nav [data-valor="7"]').click();
  assert.match(a.painel.querySelector('.pd-resultados').textContent,/Ainda não há dados/);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('integração com leo-sync envia só o comando e a revisão, rejeita pagamento por mensagem e não grava na ficha antiga',async()=>{
  const a=app(),op=a.abrir(),chamadas=[];
  a.ctx.AbortSignal=AbortSignal;
  let estado=inicial();
  const banco={async rpc(nome,dados){
    if(nome==='leo_placas_crm_ler')return {data:structuredClone(estado)};
    assert.equal(nome,'leo_placas_crm_salvar');
    assert.equal(dados.p_revisao,estado.revisao);
    estado=dados.p_estado;
    return {data:true};
  }};
  a.ctx.fetch=async(url,config)=>{
    const corpo=JSON.parse(config.body);
    chamadas.push({url,config,corpo});
    return atenderPlacasCrm(corpo,{sub:'dono',papel:'dono',uso:''},'dono',banco,aplicar,{});
  };
  assert.deepEqual(await op.transacao(),inicial());
  const comando={tipo:'salvar',dados:{
    ref:'AT-1',entrada:'2025-01-01',origem:'Instagram Direct',canal:'Instagram Direct',
    referenciaCanal:'IG-1',evento:'EV-1',fase:'Consulta recebida',responsavel:'Comercial',
    proximo:'Responder à consulta',linhas:[{sku:'KIT09-30',qtd:1}]
  }};
  const gravado=await op.transacao(comando,0);
  assert.equal(gravado.revisao,1);
  assert.deepEqual(chamadas[0].corpo,{acao:'placasCrm'});
  assert.deepEqual(chamadas[1].corpo,{acao:'placasCrm',comando,revisao:0});
  await assert.rejects(op.transacao(comando,0),e=>e.status===409);
  await assert.rejects(op.transacao({tipo:'financeiro',ref:'AT-1',versao:1,confirmar:'paguei'},1),e=>e.status===422);
  assert.equal(estado.crm_oportunidades[0].pago,false);
  assert.equal(estado.revisao,1);
  assert.equal(chamadas.length,4);
  for(const {url,config} of chamadas){
    assert.equal(url,a.run('API_SYNC'));
    assert.equal(config.method,'POST');
    assert.equal(config.headers.Authorization,'Bearer sessao-ficticia');
    assert.equal(config.headers['Content-Type'],'application/json');
    assert.equal(config.redirect,'error');
    assert.equal(config.cache,'no-store');
    assert.equal(config.credentials,'omit');
  }
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  assert.equal(a.cache.has('centralLeo.v1'),false);
});

test('CRM sem sessão, sem rede ou com resposta inválida nunca recorre ao armazenamento local',async()=>{
  const a=app(),op=a.abrir();
  a.ctx.AbortSignal=AbortSignal;
  let chamadas=0;
  a.ctx.fetch=async()=>{chamadas++;throw Error('offline')};
  await assert.rejects(op.transacao({},-1),/revisão/);
  assert.equal(chamadas,0);
  await assert.rejects(op.transacao(),/confirmação/);
  assert.equal(chamadas,1);
  a.ctx.fetch=async()=>Response.json({erro:'Entre com a conta do proprietário da Central.'},{status:401});
  await assert.rejects(op.transacao(),e=>e.status===401);
  for(const corpo of [null,{}, {estado:inicial()},{...inicial(),eventos:null},{...inicial(),extra:true}]){
    a.ctx.fetch=async()=>Response.json(corpo);
    await assert.rejects(op.transacao(),/inválida/);
  }
  a.ctx.fetch=async()=>Response.json(inicial());
  await assert.rejects(op.transacao({tipo:'salvar'},1),/inválida/);
  a.ctx.fetch=async()=>{chamadas++;a.cache.delete('cl_token');return Response.json(inicial())};
  await assert.rejects(op.transacao(),/sessão/);
  await assert.rejects(op.transacao(),/sessão/);
  assert.equal(chamadas,2);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  assert.equal(a.cache.has('centralLeo.v1'),false);
});

test('referências para cadastro manual incluem somente os 44 SKUs avulsos de 3 mm, sem preços ou fretes',async t=>{
  const a=abrirPainel(t),{painel,sair}=a,arquivos=capturarArquivos(a);
  painel.querySelector('nav [data-valor="1"]').click();
  assert.equal(painel.querySelectorAll('.produto').length,22);
  painel.querySelector('[data-acao=csv]').click();
  const botoes=painel.querySelectorAll('[data-acao=lote]');
  assert.equal(botoes.length,2);
  for(const botao of botoes) botao.click();
  assert.equal(arquivos.length,2);
  const skus=[];
  for(const [i,blob] of arquivos.entries()){
    const csv=await blob.text();
    assert.doesNotMatch(csv,/2 mm|-15|Preço|Frete|0[,.]00/);
    const [, ...linhas]=csv.trim().split(/\r?\n/);
    assert.equal(linhas.length,i===0?2:42);
    for(const linha of linhas){
      assert.match(linha,/3 mm/);
      skus.push(linha.split('"')[1]);
    }
  }
  assert.deepEqual(new Set(skus),new Set(catalogo_skus.filter(v=>v.codigo.startsWith('PD')).map(v=>v.sku)));
  sair();
  assert.equal(a.document.querySelector('#pd-painel'),null);
});

test('todas as fichas da vitrine têm link público próprio sem gravação e sem abrir o painel administrativo',t=>{
  const a=abrirPainel(t),q=s=>a.painel.querySelector(s),links=new Set();
  assert.ok(q('[data-tarefa=importar]').hasAttribute('checked'));
  assert.ok(q('[data-tarefa=importar]').hasAttribute('disabled'));
  for (const [aba,grupo] of [[1,a.ctx.PDConteudo.modelos],[6,a.ctx.PDConteudo.kits]]){
    q('nav [data-valor="'+aba+'"]').click();
    for(const p of grupo){
      q('main [data-acao=produto][data-valor="'+p.codigo+'"]').click();
      const ancora=q('.editor .ficha a');
      const url=new URL(ancora.getAttribute('href'));
      assert.equal(ancora.getAttribute('rel'),'noopener noreferrer');
      assert.equal(url.origin,'https://loja.invalid');
      assert.ok(url.pathname.startsWith('/produtos/') && url.pathname.includes('-'+p.codigo.toLowerCase()+'-'));
      links.add(url.href);
      q('[data-acao=fechar]').click();
    }
  }
  assert.equal(links.size,34);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});
test('histórico legível e preservado sem ficha, OS, preço ou exportação operacional antiga',async t=>{
  const a=abrirPainel(t,a=>{
    a.ctx.dadosTeste={...a.M.inicial(),itens:{'PDP04-15':item},pedidos:[{...pedido,retorno:'2020-01-01'}]};
    a.run('emp.placasDemonstrativas=structuredClone(dadosTeste)');
  });
  const q=s=>a.painel.querySelector(s),O=a.ctx.PDOperacao,c=a.ctx.PDConteudo,prods=[...c.modelos,...c.kits];
  assert.match(q('main').textContent,/Histórico1/);
  assert.doesNotMatch(q('main').textContent,/três tamanhos|15 × 15|2 mm/);
  assert.equal(q('a[href^="https://wa.me"]').getAttribute('href'),'https://wa.me/5538998647971');
  assert.equal(O.montar,undefined);
  assert.equal(O.pedido,undefined);
  assert.match(O.orientar('MDF',prods),/PDA03/);
  assert.match(O.orientar('PDP12 30x40 cm',prods),/confirmar a medida/);
  assert.match(O.orientar('PDP12-15',prods),/confirmar a medida/);
  assert.match(O.orientar('PDP12-30 2mm',prods),/conferir essa diferença/);
  assert.match(O.orientar('PDP12-30',prods),/30 × 30 cm/);
  assert.doesNotMatch(O.prompt,/2 mm|15 × 15/);
  assert.match(O.prompt,/3 mm/);
  assert.equal(q('[data-acao=ficha],[data-acao=pedido],[data-acao=exportar],[data-acao=conversar]'),null);
  q('nav [data-valor="7"]').click();
  assert.match(q('.pd-vendas').textContent,/Histórico de vendas/);
  assert.equal(q('.pd-vendas [data-acao=novo]'),null);
  const arquivos=capturarArquivos(a);
  q('[data-acao=backup]').click();
  assert.deepEqual(JSON.parse(await arquivos.pop().text()),structuredClone(a.ctx.dadosTeste));
  assert.deepEqual(structuredClone(a.run('emp.placasDemonstrativas')),structuredClone(a.ctx.dadosTeste));
  a.sair();
});
test('a Central permite o atalho na Impresilk e preserva o estado anterior do CRM',()=>{
  const a=app();a.run('menu()');assert.ok(a.document.querySelector('[data-pd-comando]'));
  const crm={os:'120',aprovado:true,responsavel:'Equipe',nota:'Voltar amanhã'};
  const d={...a.M.inicial(),pedidos:[{...pedido,crm}]};a.M.validar(d);
  assert.throws(()=>a.M.validar({...d,pedidos:[...d.pedidos,{...pedido,id:'a2',ref:'2',crm}]}),/vinculada/);
  assert.throws(()=>a.M.validar({...d,pedidos:[{...pedido,etapa:'Produção',total:100,crm:{...crm,aprovado:false}}]}));
});
test('consulta ainda sem tamanho não vira venda nem entra em produção',()=>{
  const {M}=app(),p={...pedido,linhas:[],crm:{aprovado:false,os:'',responsavel:'Equipe',nota:'Perguntar o tamanho'}};
  const conferir=p=>M.validar({...M.inicial(),pedidos:[p]});
  assert.doesNotThrow(()=>conferir(p));
  assert.throws(()=>conferir({...p,etapa:'Produção',total:200}));
  assert.throws(()=>conferir({...p,total:200}));
});

test('área comercial só carrega ao abrir e recusa um pacote alterado', async t=>{
  const a=abrirPainel(t);
  const q=s=>a.painel.querySelector(s);
  const abrir=()=>q('nav [data-valor="10"]').click();
  a.ctx.AbortSignal=AbortSignal;
  a.ctx.crypto=webcrypto;
  const pedidos=[];
  a.ctx.fetch=async (url,op)=>{
    pedidos.push({url,op});
    return {ok:true,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
  };
  assert.equal(pedidos.length,0);
  abrir();
  // A conferência do pacote depende de WebCrypto. Aguarde a tela resolver,
  // mesmo com o executor concorrendo com a suíte inteira.
  await t.waitFor(()=>assert.doesNotMatch(q('main').textContent,/Carregando/),{timeout:5000,interval:10});
  assert.equal(pedidos.length,1);
  assert.match(pedidos[0].url.pathname,/[/]leo-placas-plano-3mm$/);
  assert.equal(pedidos[0].op.headers.Authorization,'Bearer sessao-ficticia');
  assert.equal(q('iframe'),null);
  assert.match(q('main').textContent,/Tentar novamente/);
});

test('a aba CRM monta o funil real dentro da Central com o retorno privado de leo-sync',async t=>{
  const a=abrirPainel(t);
  const ui=await import('../publico/placas/crm-ui.mjs');
  a.ctx.carregarInterfaceCRM=async()=>ui;
  a.ctx.AbortSignal=AbortSignal;
  let leituras=0;
  const e=aplicar(inicial(),{tipo:'salvar',dados:{
    ref:'AT-303',entrada:'2025-01-01',origem:'WhatsApp',canal:'WhatsApp',
    referenciaCanal:'WA-303',evento:'EV-303',fase:'Consulta recebida',responsavel:'Comercial',
    proximo:'Responder à consulta',linhas:[{sku:'KIT09-30',qtd:1}]
  }});
  a.ctx.fetch=async(url,config)=>{
    assert.equal(url,a.run('API_SYNC'));
    assert.deepEqual(JSON.parse(config.body),{acao:'placasCrm'});
    leituras++;
    return Response.json(e);
  };
  a.painel.querySelector('nav [data-valor="2"]').click();
  await new Promise(resolve=>setImmediate(resolve));
  const crm=a.painel.querySelector('main [data-pd-crm]').shadowRoot;
  assert.equal(leituras,1);
  assert.match(crm.querySelector('.card').textContent,/AT-303/);
  crm.querySelector('[data-key="Tabela"]').click();
  assert.match(crm.querySelector('tbody').textContent,/WA-303/);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  assert.equal(a.cache.has('centralLeo.v1'),false);
  a.sair();
});

test('link direto de CRM e comandos mostram indicadores da mesma base privada',async t=>{
  const ui=await import('../publico/placas/crm-ui.mjs');
  const e=aplicar(inicial(),{tipo:'salvar',dados:{
    ref:'AT-01',entrada:'2025-01-01',origem:'WhatsApp',canal:'WhatsApp',
    referenciaCanal:'WA-01',evento:'EV-01',fase:'Atendimento humano',responsavel:'Comercial',
    proximo:'Revisar divergência',retorno:'2025-01-02'
  }});
  const a=abrirPainel(t,ctx=>{
    ctx.ctx.location.search='?painel=placas&area=crm';
    ctx.ctx.carregarInterfaceCRM=async()=>ui;
    ctx.ctx.AbortSignal=AbortSignal;
    ctx.ctx.fetch=async(url,config)=>{
      assert.deepEqual(JSON.parse(config.body),{acao:'placasCrm'});
      return Response.json(e);
    };
  });
  await new Promise(r=>setImmediate(r));
  const q=s=>a.painel.querySelector(s);
  assert.match(q('[data-pd-crm]').shadowRoot.querySelector('.card').textContent,/AT-01/);
  q('nav [data-valor="0"]').click();
  await new Promise(r=>setImmediate(r));
  assert.deepEqual([...q('[data-resumo-crm]').querySelectorAll('b')].map(el=>el.textContent),['1','1','1','0']);
  a.sair();
});

test('o simulador abre o CRM com o tamanho selecionado sem criar pedido nem transferir preço',async t=>{
  const ui=await import('../publico/placas/crm-ui.mjs');
  const modulo=await import('../publico/placas/crm-comercial.mjs');
  const a=abrirPainel(t,ctx=>{
    ctx.ctx.location.search='?painel=placas&area=comercial';
    ctx.ctx.carregarInterfaceCRM=async()=>ui;
    ctx.ctx.carregarComercialCRM=async()=>modulo;
    const abrir=ctx.ctx.PDApp.abrir;
    ctx.ctx.PDApp.abrir=op=>abrir({...op,transacao:async c=>{assert.equal(c,undefined);return inicial()},comercial:async()=>({
      edicao:'3mm-20261225',metas:{avulsa:35,kit:26},missao:'Teste',visao:'Teste',valores:'Teste',
      canais:[],expansao:[],pilotos:['KIT09','KIT10','KIT06'].map(c=>[c,'Segmento','Texto'])
    })});
  });
  const q=s=>a.painel.querySelector(s);
  await new Promise(r=>setImmediate(r));
  assert.match(q('main').textContent,/Simulador de margem/);
  const sku=q('[name=sku]');
  sku.querySelector('[value="KIT09-40"]').selected=true;
  sku.onchange();
  q('[data-cotar]').click();
  await new Promise(r=>setImmediate(r));
  const crm=q('[data-pd-crm]').shadowRoot;
  assert.equal(crm.querySelector('dialog select.sku').value,'KIT09-40');
  assert.match(crm.querySelector('#pecas').textContent,/2 placas/);
  assert.equal(crm.querySelector('input[name=receita]'),null);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('Projeto especial inclui Placas entre Universe Imports e Portal dos Bosques, com entrada pela Impresilk',()=>{
  const a=app();
  a.run("atual='inicio';filtro.empresaId='b';menu()");
  const nav=a.document.querySelector('#nav');
  const pd=nav.querySelector('[data-pd-comando]');
  assert.equal(nav.querySelectorAll('[data-pd-comando]').length,1);
  assert.equal(pd.previousElementSibling.querySelector('.tx').textContent,'Universe Imports');
  assert.equal(pd.nextElementSibling.querySelector('.tx').textContent,'Portal dos Bosques');
  const blocos=[...nav.children];
  const grupo=blocos.slice(0,blocos.indexOf(pd)).filter(el=>el.classList.contains('sep')).at(-1);
  assert.equal(grupo.textContent,'Projeto especial');
  pd.click();
  assert.equal(a.run('filtro.empresaId'),'a');
  assert.equal(a.operacao().autorizado(),true);
  assert.equal(a.operacao().abrirCRM,false);
  assert.equal(a.operacao().abrirComercial,false);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
});

test('Fila por prioridade, canal rápido e busca global abrem o destino certo sem gravar',async t=>{
  const ui=await import('../publico/placas/crm-ui.mjs');
  let estado=inicial(),gravacoes=0;
  for(const [ref,fase,retorno] of [['AT-25','Em definição','2025-01-07'],['AT-32','Consulta recebida',''],['AT-27','Atendimento humano','']]){
    estado=aplicar(estado,{tipo:'salvar',dados:{ref,entrada:'2025-01-01',origem:'WhatsApp',canal:'WhatsApp',
      referenciaCanal:'WA-'+ref,evento:'EV-'+ref,fase,responsavel:'Comercial',proximo:'Responder à consulta',retorno}});
  }
  const a=abrirPainel(t,ctx=>{
    ctx.ctx.carregarInterfaceCRM=async()=>ui;
    const abrir=ctx.ctx.PDApp.abrir;
    ctx.ctx.PDApp.abrir=op=>abrir({...op,transacao:async c=>{if(c)gravacoes++;return structuredClone(estado)}});
  });
  const q=s=>a.painel.querySelector(s),esperar=()=>new Promise(r=>setImmediate(r));
  const ficha=()=>q('[data-pd-crm]').shadowRoot.querySelector('dialog');
  const campo=nome=>ficha().querySelector('[name="'+nome+'"]');
  await esperar();
  assert.equal(q('.pd-reg').dataset.valor,'AT-27');
  q('[data-acao="fila"][data-valor="retornos"]').click();
  assert.equal(q('.pd-reg').dataset.valor,'AT-25');
  assert.equal(a.painel.querySelectorAll('.pd-reg').length,1);
  q('.pd-reg').click();
  await esperar();
  assert.equal(campo('ref').value,'AT-25');
  q('nav [data-valor="0"]').click();
  await esperar();
  q('[data-acao=entrada][data-valor=WhatsApp]').click();
  await esperar();
  assert.equal(campo('canal').value,'WhatsApp');
  assert.equal(campo('origem').value,'WhatsApp');
  const busca=q('[name=atalhoBusca]');
  busca.value='WA-AT-27';busca.oninput();
  q('#pd-encontrados [data-acao=retomar]').click();
  await esperar();
  assert.equal(campo('ref').value,'AT-27');
  busca.value='kit09-40';busca.oninput();
  q('#pd-encontrados [data-acao=novo]').click();
  await esperar();
  assert.equal(ficha().querySelector('.sku').value,'KIT09-40');
  assert.match(ficha().querySelector('#pecas').textContent,/2 placas/);
  assert.equal(gravacoes,0);
  a.sair();
});
