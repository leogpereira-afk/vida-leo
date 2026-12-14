import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {setup} from './helpers/dom.mjs';

const html=readFileSync(new URL('../publico/index.html',import.meta.url),'utf8');
const trecho=readFileSync(new URL('../publico/entrada-google.js',import.meta.url),'utf8');
const AVISO='Não consegui carregar o botão do Google. Entre com usuário e senha.';
const CLIENT='123456789012-publico.apps.googleusercontent.com';

function flush(){return Promise.resolve().then(()=>Promise.resolve()).then(()=>Promise.resolve()).then(()=>Promise.resolve()).then(()=>Promise.resolve())}
async function esperar(vezes=8){for(let i=0;i<vezes;i++) await flush()}

function memoria(){
  const local=new Map(),sessao=new Map();
  const caixa=mapa=>({getItem:k=>mapa.has(k)?mapa.get(k):null,setItem:(k,v)=>mapa.set(k,String(v)),removeItem:k=>mapa.delete(k)});
  return {local,sessao,localStorage:caixa(local),sessionStorage:caixa(sessao)};
}

function carregarTrecho({storage,fetch,google,setTimeout,clearTimeout,document}={}){
  const window={google:google||null};
  const ctx=vm.createContext({
    window,localStorage:storage,fetch,setTimeout:setTimeout||(()=>0),clearTimeout:clearTimeout||(()=>{}),
    document:document||{createElement(){throw new Error('script')},head:{appendChild(){}}},
    Promise,JSON,Error,Object,console,
  });
  vm.runInContext(trecho,ctx);
  return window.EntradaGoogle;
}

test('trecho: crachá já gravado não chama a rede',async()=>{
  let rede=0;
  const storage=memoria().localStorage;storage.setItem('cl_token','ja-entrou');
  const api=carregarTrecho({storage,fetch(){rede++;throw new Error('rede')}});
  const ja=await api.entrarSistema('central','cl_token');
  assert.equal(ja.token,'ja-entrou');
  assert.equal(ja.motivo,undefined);
  assert.equal(rede,0);
});

test('trecho: sair desliga a entrada automática',async()=>{
  let desligou=0;
  const storage=memoria().localStorage;
  const api=carregarTrecho({storage,google:{accounts:{id:{disableAutoSelect(){desligou++}}}}});
  api.aoSair();
  assert.equal(storage.getItem('impresilk_google_sem_auto'),'1');
  assert.equal(desligou,1);
  const sem=await api.entrarSistema('central','cl_token');
  assert.equal(sem.motivo,'sem-auto');
  assert.equal(sem.token,undefined);
});

test('trecho: aoSair segue se o Google não estiver na página',()=>{
  const storage=memoria().localStorage;
  const api=carregarTrecho({storage,google:{accounts:{id:{disableAutoSelect(){throw new Error('sem script')}}}}});
  assert.doesNotThrow(()=>api.aoSair());
  assert.equal(storage.getItem('impresilk_google_sem_auto'),'1');
});

test('trecho: grava só o crachá do sistema pedido',async()=>{
  const box=memoria();
  const chamadas=[];
  const api=carregarTrecho({
    storage:box.localStorage,
    google:{accounts:{id:{
      initialize(cfg){cfg.callback({credential:'id-token'})},
      prompt(){},
    }}},
    fetch:async(_url,opts)=>{
      const body=JSON.parse(opts.body);chamadas.push(body);
      if(body.action==='configGoogle') return {ok:true,status:200,json:async()=>({clientId:CLIENT})};
      return {ok:true,status:200,json:async()=>({crachas:{central:{token:'cracha-central'},painel:{token:'outro-sistema'}}})};
    },
  });
  const r=await api.entrarSistema('central','cl_token');
  assert.equal(r.token,'cracha-central');
  assert.equal(box.local.get('cl_token'),'cracha-central');
  assert.equal(box.local.has('outro-sistema'),false);
  assert.equal(box.local.get('impresilk_google_sem_auto'),undefined);
  assert.deepEqual(chamadas[1],{action:'entrarGoogle',idToken:'id-token'});
  assert.equal(chamadas[0].action,'configGoogle');
});

test('trecho: vínculo pendente não grava crachá',async()=>{
  const box=memoria();
  const api=carregarTrecho({
    storage:box.localStorage,
    google:{accounts:{id:{initialize(cfg){cfg.callback({credential:'id'})},prompt(){}}}},
    fetch:async(_url,opts)=>{
      const body=JSON.parse(opts.body);
      if(body.action==='configGoogle') return {ok:true,status:200,json:async()=>({clientId:CLIENT})};
      return {ok:false,status:403,json:async()=>({erro:'Aguarde a direção.',motivo:'pendente'})};
    },
  });
  const r=await api.entrarSistema('central','cl_token');
  assert.equal(r.motivo,'pendente');
  assert.equal(r.erro,'Aguarde a direção.');
  assert.equal(box.local.has('cl_token'),false);
});

test('trecho: sem client id não abre o Google',async()=>{
  let gis=0;
  const api=carregarTrecho({
    storage:memoria().localStorage,
    google:{accounts:{id:{initialize(){gis++},prompt(){gis++}}}},
    fetch:async()=>({ok:true,status:200,json:async()=>({})}),
  });
  assert.equal((await api.entrarSistema('central','cl_token')).motivo,'sem-client-id');
  assert.equal(gis,0);
});

test('trecho: o silêncio desiste em 8 segundos',async()=>{
  let timer;
  const api=carregarTrecho({
    storage:memoria().localStorage,
    google:{accounts:{id:{initialize(){},prompt(){}}}},
    setTimeout(fn,ms){timer={fn,ms};return 1},
    fetch:async()=>({ok:true,status:200,json:async()=>({clientId:CLIENT})}),
  });
  const p=api.entrarSistema('central','cl_token');
  await esperar();
  assert.equal(timer.ms,8000);
  timer.fn();
  assert.equal((await p).motivo,'silencio');
});

test('trecho: prompt que não aparece cai na tela sem crachá',async()=>{
  const box=memoria();
  const api=carregarTrecho({
    storage:box.localStorage,
    google:{accounts:{id:{
      initialize(){},
      prompt(fn){fn({isNotDisplayed(){return true},getNotDisplayedReason(){return 'suppressed_by_user'}})},
      cancel(){},
    }}},
    fetch:async()=>({ok:true,status:200,json:async()=>({clientId:CLIENT})}),
  });
  assert.equal((await api.entrarSistema('central','cl_token')).motivo,'silencio');
  assert.equal(box.local.has('cl_token'),false);
});

test('página: o script, o sistema central e o Sair estão ligados',()=>{
  assert.match(html,/src="\.\/entrada-google\.js\?v=[0-9a-f]{12}"/);
  assert.match(html,/window\.EntradaGoogle\.entrarSistema\('central', T_CHAVE\)/);
  assert.match(html,/window\.EntradaGoogle\?\.aoSair\(\)/);
  assert.match(html,/Não tem Google\? Entrar com usuário e senha/);
  assert.match(html,/aria-expanded="false" aria-controls="login-senha"/);
  assert.match(html,/setTimeout\(\(\)=>cair\(\{motivo:'silencio'\}\),8000\)/);
  assert.match(html,/action:'entrar'/);
  assert.match(html,/action:'entrarGoogle'/);
  assert.match(html,/initTokenClient\(\{client_id:GMAIL_CLIENT_ID/);
  const login=html.slice(html.indexOf('function montarBotaoGoogle'),html.indexOf('document.body.appendChild(f)'));
  assert.match(login,/client_id:id/);
  assert.doesNotMatch(login,/GMAIL_CLIENT_ID|41350662840/);
});

function appGoogle(extra={}){
  const app=setup({hostname:'localhost'});
  const caixas=memoria();
  app.ctx.localStorage=caixas.localStorage;
  app.ctx.sessionStorage=caixas.sessionStorage;
  app.ctx.confirm=()=>true;
  app.ctx.location.reload=()=>{};
  Object.assign(app,caixas,extra);
  return app;
}

test('login: Google em destaque e senha recolhida',async()=>{
  const {run,document,ctx}=appGoogle();
  let clientId;
  ctx.window.google={accounts:{id:{
    initialize(cfg){clientId=cfg.client_id},
    renderButton(el){el.dataset.botao='google'},
    cancel(){},
  }}};
  ctx.window.EntradaGoogle={clientId:async()=>CLIENT};
  run('telaLogin()');
  await esperar();
  const toggle=document.getElementById('abrir-senha');
  const form=document.getElementById('login-senha');
  assert.equal(toggle.tagName,'BUTTON');
  assert.equal(toggle.type,'button');
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(toggle.getAttribute('aria-controls'),'login-senha');
  assert.equal(toggle.textContent,'Não tem Google? Entrar com usuário e senha');
  assert.equal(form.hasAttribute('hidden'),true);
  assert.equal(document.querySelector('#login-google-botao').dataset.botao,'google');
  assert.equal(clientId,CLIENT);
  assert.notEqual(clientId,run('GMAIL_CLIENT_ID'));
  assert.equal(document.querySelector('.erro').getAttribute('role'),'alert');
  assert.equal(document.querySelector('.erro').textContent,'');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert.equal(form.hasAttribute('hidden'),false);
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(form.hasAttribute('hidden'),true);
});

test('login: botão do Google que não carrega abre a senha',async()=>{
  const {run,document,ctx}=appGoogle();
  ctx.window.EntradaGoogle={clientId:async()=>''};
  run('telaLogin()');
  await esperar();
  assert.equal(document.getElementById('login-senha').hasAttribute('hidden'),false);
  assert.equal(document.getElementById('abrir-senha').getAttribute('aria-expanded'),'true');
  assert.equal(document.getElementById('login-google').hasAttribute('hidden'),true);
  assert.equal(document.querySelector('.erro').textContent,AVISO);
});

test('login: initialize que falha abre a senha',async()=>{
  const {run,document,ctx}=appGoogle();
  ctx.window.google={accounts:{id:{initialize(){throw new Error('origem')},renderButton(){}}}};
  ctx.window.EntradaGoogle={clientId:async()=>CLIENT};
  run('telaLogin()');
  await esperar();
  assert.equal(document.getElementById('login-senha').hasAttribute('hidden'),false);
  assert.match(document.querySelector('.erro').textContent,/usuário e senha/);
});

test('login: senha continua gravando só o crachá da Central',async()=>{
  const {run,document,ctx,local,sessao}=appGoogle();
  const chamadas=[];
  ctx.fetch=async(_url,opts)=>{chamadas.push(JSON.parse(opts.body));return {ok:true,status:200,json:async()=>({crachas:{central:{token:'cracha-senha'},painel:{token:'nao'}}})}};
  run('telaLogin()');
  const form=document.getElementById('login-senha');
  form.querySelector('.usr').value='leonardo';
  form.querySelector('input[type=password]').value='segredo';
  form.querySelector('input[type=checkbox]').checked=true;
  await run('document.getElementById("login-senha").onsubmit({preventDefault(){}})');
  assert.deepEqual(chamadas,[{action:'entrar',usuario:'leonardo',senha:'segredo'}]);
  assert.equal(local.get('cl_token'),'cracha-senha');
  assert.equal(sessao.has('cl_token'),false);
  run('telaLogin()');
  document.getElementById('login-senha').querySelector('input[type=checkbox]').checked=false;
  document.getElementById('login-senha').querySelector('input[type=password]').value='segredo';
  local.delete('cl_token');
  await run('document.getElementById("login-senha").onsubmit({preventDefault(){}})');
  assert.equal(local.has('cl_token'),false);
  assert.equal(sessao.get('cl_token'),'cracha-senha');
});

test('login: senha errada não grava crachá e não chama o Google',async()=>{
  const {run,document,ctx,local}=appGoogle();
  ctx.fetch=async()=>({ok:false,status:401,json:async()=>({erro:'nao'})});
  run('telaLogin()');
  document.getElementById('login-senha').querySelector('input[type=password]').value='errada';
  await run('document.getElementById("login-senha").onsubmit({preventDefault(){}})');
  assert.equal(document.querySelector('.erro').textContent,'Usuário ou senha incorretos.');
  assert.equal(local.has('cl_token'),false);
  assert.equal(document.getElementById('login-senha').querySelector('button').textContent,'Entrar');
});

test('login: botão do Google grava o crachá e apaga a trava do Sair',async()=>{
  const {run,document,ctx,local,sessao}=appGoogle();
  local.set('impresilk_google_sem_auto','1');
  let callback;
  const chamadas=[];
  ctx.window.google={accounts:{id:{
    initialize(cfg){callback=cfg.callback;assert.equal(cfg.auto_select,false);assert.equal(cfg.client_id,CLIENT)},
    renderButton(){},
  }}};
  ctx.window.EntradaGoogle={clientId:async()=>CLIENT};
  ctx.fetch=async(_url,opts)=>{chamadas.push(JSON.parse(opts.body));return {ok:true,status:200,json:async()=>({crachas:{central:{token:'cracha-google'},brief:{token:'nao'}}})}};
  run('telaLogin()');
  await esperar();
  callback({credential:'token-do-google'});
  await run('Promise.resolve()');
  await esperar();
  assert.deepEqual(chamadas[0],{action:'entrarGoogle',idToken:'token-do-google'});
  assert.equal(local.get('cl_token'),'cracha-google');
  assert.equal(sessao.has('cl_token'),false);
  assert.equal(local.has('impresilk_google_sem_auto'),false);
  assert.equal(document.getElementById('login-tela'),null);
});

test('login: conta pendente mostra a recusa, abre a senha e não grava',async()=>{
  const {run,document,ctx,local}=appGoogle();
  let callback;
  ctx.window.google={accounts:{id:{initialize(cfg){callback=cfg.callback},renderButton(){}}}};
  ctx.window.EntradaGoogle={clientId:async()=>CLIENT};
  ctx.fetch=async()=>({ok:false,status:403,json:async()=>({erro:'Aguarde a direção.',motivo:'pendente'})});
  run('telaLogin()');
  await esperar();
  callback({credential:'token-do-google'});
  await esperar();
  assert.equal(document.querySelector('.erro').textContent,'Aguarde a direção.');
  assert.equal(document.getElementById('login-senha').hasAttribute('hidden'),false);
  assert.equal(document.getElementById('abrir-senha').getAttribute('aria-expanded'),'true');
  assert.equal(local.has('cl_token'),false);
});

test('abertura: sessão Google entra sem mostrar o login',async()=>{
  const {run,document,ctx,local}=appGoogle();
  ctx.window.EntradaGoogle={entrarSistema(sistema,chave){
    assert.equal(sistema,'central');assert.equal(chave,'cl_token');
    local.set('cl_token','cracha-auto');
    return Promise.resolve({token:'cracha-auto'});
  }};
  run('iniciarEntradaGoogle()');
  await esperar();
  assert.equal(document.getElementById('login-entrando'),null);
  assert.equal(document.getElementById('login-tela'),null);
  assert.equal(document.querySelector('.app').style.display,'');
  assert.equal(local.get('cl_token'),'cracha-auto');
});

test('abertura: sem sessão mostra Entrando e, no teto, a senha recolhida',async()=>{
  const {run,document,ctx}=appGoogle();
  const timers=[];
  ctx.setTimeout=(fn,ms)=>{timers.push({fn,ms});return timers.length};
  ctx.clearTimeout=id=>{if(timers[id-1]) timers[id-1].limpo=true};
  ctx.window.EntradaGoogle={
    entrarSistema:()=>new Promise(()=>{}),
    clientId:()=>new Promise(()=>{}),
  };
  run('iniciarEntradaGoogle()');
  assert.equal(document.getElementById('login-entrando').getAttribute('role'),'status');
  assert.match(document.getElementById('login-entrando').textContent,/Entrando…/);
  assert.equal(document.getElementById('login-tela'),null);
  assert.equal(timers[0].ms,8000);
  timers[0].fn();
  assert.equal(document.getElementById('login-entrando'),null);
  assert.equal(document.getElementById('login-senha').hasAttribute('hidden'),true);
  assert.equal(document.getElementById('abrir-senha').getAttribute('aria-expanded'),'false');
  assert.equal(document.querySelector('.erro').textContent,'');
  const botao=timers.find(t=>t.ms===8000&&t!==timers[0]);
  botao.fn();
  await esperar();
  assert.equal(document.getElementById('login-senha').hasAttribute('hidden'),false);
  assert.equal(document.querySelector('.erro').textContent,AVISO);
});

test('abertura: sem o trecho, a senha abre na hora com o aviso',()=>{
  const {run,document}=appGoogle();
  run('iniciarEntradaGoogle()');
  assert.equal(document.getElementById('login-entrando'),null);
  assert.equal(document.getElementById('login-senha').hasAttribute('hidden'),false);
  assert.equal(document.querySelector('.erro').textContent,AVISO);
  assert.equal(document.getElementById('login-google').hasAttribute('hidden'),true);
});

test('Sair chama aoSair e só apaga a cópia local se a nuvem já conferiu',()=>{
  const {run,ctx,local}=appGoogle();
  let saiu=0;
  ctx.window.EntradaGoogle={aoSair(){saiu++;local.set('impresilk_google_sem_auto','1')}};
  local.set('cl_token','t');local.set('centralLeo.v1','copia');
  run('_tabConteudo=conteudoSync(E);sairApp()');
  assert.equal(saiu,1);
  assert.equal(local.has('cl_token'),false);
  assert.equal(local.has('centralLeo.v1'),false);
  assert.equal(local.get('impresilk_google_sem_auto'),'1');
  local.set('cl_token','t');local.set('centralLeo.v1','copia-pendente');
  run('_tabConteudo="diferente";sairApp()');
  assert.equal(local.get('centralLeo.v1'),'copia-pendente');
  assert.equal(local.has('cl_token'),false);
  ctx.confirm=()=>false;
  local.set('cl_token','fica');
  const antes=saiu;
  run('sairApp()');
  assert.equal(saiu,antes);
  assert.equal(local.get('cl_token'),'fica');
});

test('crachá vencido não desliga a entrada automática',async()=>{
  const {run,ctx}=appGoogle();
  let saiu=0;
  ctx.window.EntradaGoogle={aoSair(){saiu++}};
  ctx.fetch=async()=>({status:401});
  await assert.rejects(()=>run('apiSync("GET")'),/sessão expirou/);
  assert.equal(saiu,0);
});
