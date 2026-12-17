import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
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
    a.run(readFileSync(new URL('../publico/'+nome,import.meta.url),'utf8'));
  }
  assert.equal(typeof a.ctx.PDApp?.abrir,'function');
  assert.equal(a.ctx.PDConteudo,undefined);
  // Resolver o catálogo em memória, sem acesso ao serviço nem a imagens reais.
  a.ctx.PDConteudo=placasFixture(a.ctx.PDModelo);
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
  d.pedidos.push(structuredClone(pedido));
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
  op.salvar({...d,itens:{'PDP04-15':item}});
  assert.equal(a.run("emp.placasDemonstrativas.itens['PDP04-15'].preco"),2550);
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

test('a Central aceita 22 modelos, 12 kits e 102 SKUs sem imagens ou catálogo públicos',()=>{
  const {ctx,M}=app(),{modelos,kits,imagens}=ctx.PDConteudo;
  assert.equal(modelos.length,22);
  assert.equal(new Set(modelos.map(m=>m.codigo)).size,22);
  assert.equal(new Set(modelos.map(m=>m.categoria)).size,8);
  assert.equal(new Set(modelos.flatMap(m=>m.variantes.map(v=>v.sku))).size,66);
  assert.equal(kits.length,12);
  const produtos=[...modelos,...kits],skus=produtos.flatMap(m=>m.variantes.map(v=>v.sku));
  assert.equal(produtos.length,34);
  assert.equal(new Set(skus).size,102);
  for(const codigo of ['KIT09','KIT10','KIT11','KIT12'])assert.ok(skus.includes(codigo+'-40'));
  assert.throws(()=>M.validar({...M.inicial(),itens:{'KIT13-15':item}}));
  for(const m of produtos) {
    assert.deepEqual(structuredClone(m.variantes),[15,30,40].map(ladoCm=>({sku:m.codigo+'-'+ladoCm,ladoCm})));
    assert.ok(imagens[m.imagem]);
  }
  for(const k of kits)for(const codigo of k.codigos)assert.ok(modelos.some(m=>m.codigo===codigo));
  delete ctx.PDConteudo;
  assert.doesNotThrow(()=>M.validar({...M.inicial(),pedidos:[{...pedido,linhas:skus.map(sku=>({sku,qtd:1}))}]}));
  assert.throws(()=>ctx.gerarCsvNuvemshop([modelos[0],modelos[0]]));
  assert.throws(()=>ctx.gerarCsvNuvemshop([{...modelos[0],descricao:'=1+1'}]));
});

test('restaurar a ficha e validar pedidos de kits independe do download do catálogo',()=>{
  const a=app(),d=a.M.inicial();
  d.pedidos.push({...pedido,linhas:[{sku:'KIT07-30',qtd:2}]});
  a.abrir().salvar(d);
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
  assert.equal(a.painel.querySelectorAll('nav button').length,11);
  assert.equal(q('h1').textContent,'Da amostra ao ambiente.');
  assert.equal(q('header img').getAttribute('alt'),'Placas Demonstrativas');
  assert.equal(q('.pd-capa').getAttribute('src'),a.ctx.PDConteudo.capa);
  assert.match(q('.indicadores').textContent,/34 produtos.*22 avulsas · 12 kits.*0 \/ 102/s);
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
  assert.match(q('.pd-manual').textContent,/Plano Começo.*PDP04-15.*PDP04-30.*PDP04-40/s);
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

test('um orçamento pode reunir todos os SKUs distintos até o limite do catálogo',t=>{
  const a=abrirPainel(t,a=>{
    const linhas=a.M.codigos.flatMap(c=>[15,30,40].map(n=>({sku:c+'-'+n,qtd:1})));
    a.ctx.dadosTeste={...a.M.inicial(),pedidos:[{...pedido,linhas:linhas.slice(0,-1)}]};
    a.run('emp.placasDemonstrativas=dadosTeste');
  });
  const q=s=>a.painel.querySelector(s);
  q('nav [data-valor="2"]').click();
  q('.linha').click();
  const botao=q('[data-acao=somar]');
  assert.equal(botao.disabled,false);
  botao.click();
  const linhas=[...a.painel.querySelectorAll('.item select')];
  assert.equal(linhas.length,102);
  assert.equal(linhas.at(-1).value,'');
  assert.ok(linhas.at(-1).querySelector('option[value="KIT12-40"]'));
  assert.equal(botao.disabled,true);
  a.sair();
});

test('os doze kits aparecem com as respectivas placas e a exportação dos kits usa o conteúdo recebido',async t=>{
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
  assert.equal(await arquivos[0].text(),a.ctx.PDConteudo.csvKits);
  a.painel.querySelector('nav [data-valor="7"]').click();
  assert.match(a.painel.querySelector('.pd-resultados').textContent,/Ainda não há dados/);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  a.sair();
});

test('na interface, somente o recebimento confirmado autoriza marcar produção',t=>{
  const a=abrirPainel(t);
  const envio=new URLSearchParams({
    ref:'COT-010',origem:'Instagram',etapa:'Produção',retorno:'',
    total:'51,00',sku:'PDP04-15',qtd:'2'
  });
  a.ctx.crypto={randomUUID:()=>'pedido-de-teste'};
  a.ctx.FormData=class { constructor(){return envio} };
  a.painel.querySelector('nav [data-valor="2"]').click();
  a.painel.querySelector('[data-acao=novo]').click();
  const form=a.painel.querySelector('.editor form');
  const submeter=()=>form.onsubmit({preventDefault(){},target:form});
  submeter();
  assert.match(a.painel.querySelector('.aviso').textContent,/pagamento/i);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  envio.set('conferido','on');
  submeter();
  assert.match(a.painel.querySelector('.aviso').textContent,/medida/i);
  assert.equal(a.run('emp.placasDemonstrativas'),undefined);
  envio.set('aprovado','on');
  submeter();
  assert.equal(a.run('emp.placasDemonstrativas.pedidos.length'),1);
  assert.equal(a.run('emp.placasDemonstrativas.pedidos[0].etapa'),'Produção');
  assert.equal(a.run('emp.placasDemonstrativas.pedidos[0].total'),5100);
  a.sair();
});

test('os botões da Nuvemshop geram somente pré-cadastros ocultos, separados em 3 e 63 linhas',async t=>{
  const a=abrirPainel(t),{painel,sair}=a,arquivos=[];
  a.ctx.URL=class extends URL {
    static createObjectURL(blob){arquivos.push(blob);return 'blob:teste'}
  };
  painel.querySelector('nav [data-valor="1"]').click();
  assert.equal(painel.querySelectorAll('.produto').length,22);
  painel.querySelector('[data-acao=csv]').click();
  const botoes=painel.querySelectorAll('[data-acao=lote]');
  assert.equal(botoes.length,2);
  for(const botao of botoes) botao.click();
  assert.equal(arquivos.length,2);
  const modelos=a.ctx.PDConteudo.modelos,skus=[];
  for(const [i,blob] of arquivos.entries()){
    const csv=await blob.text();
    const [cabecalho,...linhas]=csv.trim().split(/\r?\n/);
    const colunas=cabecalho.split(',');
    assert.equal(linhas.length,i===0?3:63);
    for(const linha of linhas){
      // Ler também os campos entre aspas que contêm vírgulas na descrição e nas tags.
      const valores=linha.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      assert.equal(valores.length,colunas.length);
      const row=Object.fromEntries(colunas.map((c,k)=>[c,valores[k]]));
      assert.equal(row['Identificador URL'],'');
      assert.equal(row['Exibir na loja'],'NÃO');
      assert.equal(row.Estoque,'0');
      assert.equal(row['Preço'],'0.00');
      assert.equal(row['Preço promocional'],'0.00');
      assert.equal(row.SKU.startsWith('PDP04-'),i===0);
      skus.push(row.SKU);
    }
  }
  assert.deepEqual(skus,structuredClone(modelos.flatMap(m=>m.variantes.map(v=>v.sku))));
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
test('comando separa avulsas e kits por lado, identifica pendências e não transmite conversas',t=>{
  const a=abrirPainel(t,a=>{
    a.ctx.dadosTeste={...a.M.inicial(),pedidos:[{...pedido,retorno:'2020-01-01'}]};
    a.run('emp.placasDemonstrativas=dadosTeste');
  });
  const q=s=>a.painel.querySelector(s), O=a.ctx.PDOperacao,c=a.ctx.PDConteudo,prods=[...c.modelos,...c.kits];
  assert.match(q('.pd-numeros').textContent,/Retornos até hoje1/);
  assert.equal(q('a[href^="https://wa.me"]').getAttribute('href'),'https://wa.me/5538998647971');
  const t1=O.montar([{sku:'KIT01-30',qtd:2},{sku:'PDP04-30',qtd:1},{sku:'PDP04-40',qtd:1}],prods);
  assert.equal(t1.total,6);assert.equal(t1.pecas[0].quantidade,3);
  assert.equal(t1.pecas.at(-1).largura_mm,400);assert.equal(t1.pecas[0].espessura_mm,2);
  assert.equal(t1.area_m2,0.61);
  for(const sku of ['PDP04-20','KIT01-15-30','PDM02','PDP12-015','XXX-30'])assert.throws(()=>O.montar([{sku,qtd:1}],prods));
  assert.match(O.orientar('MDF',prods),/PDA03/);
  assert.match(O.orientar('PDP12 30x40 cm',prods),/confirmar a medida/);
  q('[data-acao=ficha]').click();
  assert.equal(q('[data-acao=exportar]'),null);
  assert.match(q('.editor').textContent,/150 × 150 × 2 mm/);
  assert.equal(q('#abrir-conversa a'),null);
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
  await new Promise(r=>setTimeout(r,30));
  assert.equal(pedidos.length,1);
  assert.match(pedidos[0].url.pathname,/[/]leo-placas-comercial$/);
  assert.equal(pedidos[0].op.headers.Authorization,'Bearer sessao-ficticia');
  assert.equal(q('iframe'),null);
  assert.match(q('main').textContent,/Tentar novamente/);
});
