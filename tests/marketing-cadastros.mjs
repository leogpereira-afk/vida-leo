import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {memoria} from './helpers/marketing-cache.mjs';
import {cadastrosMarketing,salvarAdminSeguro} from '../supabase/functions/leo-sync/marketing-cadastros.mjs';

const chave='leo_marketing_cadastros_v1';
const conta={empresa:'diamond',canal:'site',url:'https://example.test/',ativo:true,versao:0};
const src=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/leo-sync/index.ts',import.meta.url),'utf8'));
const janela=(inicio,fim)=>src.slice(src.indexOf(inicio),src.indexOf(fim));
const trecho=janela('    if (acao === "marketingCadastros"','    if (acao === "marketingConteudo"')
  +janela('    if (acao === "marketingAdministracao")','    if (acao === "marketingPainel")');
const executar=new Function('req','crachaPayload','DONO','json','cadastrosMarketing','salvarAdminFortemais','sb','corpo','acao','return (async()=>{'+trecho+'})()');
const acessar=(sb,p,corpo)=>executar(new Request('https://example.test',{method:'POST'}),async()=>p,'dono',
  (obj,status=200)=>new Response(JSON.stringify(obj),{status}),cadastrosMarketing,salvarAdminSeguro,sb,corpo,corpo.acao);
const dono={sub:'dono',papel:'dono',uso:''};

test('Marketing · cadastros e administração usam somente sessão normal do dono',async()=>{
  const sb=memoria();
  assert.match(src,/salvarAdminSeguro as salvarAdminFortemais/);
  for(const corpo of [
    {acao:'marketingCadastros'},{acao:'marketingCadastroSalvar',...conta},
    {acao:'marketingAdministracao',empresa:'domo',administracao:{fontes:{}}}
  ]){
    const n=sb.log.length;
    for(const p of [null,{...dono,uso:'oauth'},{...dono,sub:'outra'},{...dono,papel:'equipe'}]){
      assert.equal((await acessar(sb,p,corpo)).status,401);
    }
    assert.equal(sb.log.length,n);
    const r=await acessar(sb,dono,corpo);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('Cache-Control'),'no-store');
    assert.equal((await r.json()).ok,true);
  }
});

test('Marketing · cadastro aceita apenas Diamond e Portal nos canais e domínios permitidos',async()=>{
  const sb=memoria();
  for(const invalido of [
    {empresa:'domo'},{empresa:'leo'},{canal:'constructor'},{canal:'__proto__'},{canal:['site']},{canal:'email'},
    {ativo:'true'},{url:'http://example.test/'},{url:'javascript:void(0)'},{url:'https://example.test:444/'},
    {url:'https://example.test/?parametro=1'},{url:'https://example.test/#fragmento'},{url:'https://nome@example.test'},
    {canal:'instagram',url:'https://instagram.com/'},{canal:'instagram',url:'https://instagram.com.example.test/perfil'},
    {canal:'linkedin',url:'https://facebook.com/linkedin'}
  ]){
    const r=await acessar(sb,dono,{acao:'marketingCadastroSalvar',...conta,...invalido});
    assert.equal(r.status,400,JSON.stringify(invalido));
  }
  assert.equal(sb.linhas.size,0);
  for(const [i,canal] of ['instagram','facebook','youtube','linkedin'].entries()){
    const url='https://www.'+canal+'.com/perfil';
    const r=await cadastrosMarketing(sb,{...conta,canal,url,versao:i});
    assert.deepEqual(r.dados.diamond[canal],{ativo:true,url});
  }
});

test('Marketing · cadastro preserva as duas empresas, confere a cópia e recusa uma edição antiga',async()=>{
  const sb=memoria();
  assert.deepEqual(await cadastrosMarketing(sb),{ok:true,versao:0,dados:{}});
  assert.equal(sb.linhas.size,0);
  const original=await cadastrosMarketing(sb,conta);
  const antes=structuredClone(sb.linhas.get(chave));
  sb.log.length=0;
  const alterado=await cadastrosMarketing(sb,{...conta,empresa:'bosques',ativo:false,versao:1});
  const copia=sb.log[1][1];
  assert.deepEqual(sb.log,[['select',chave],['insert',copia],['select',copia],['update',chave],['select',chave]]);
  assert.deepEqual(sb.linhas.get(copia).valor,{chave,antes});
  assert.equal(alterado.versao,2);
  assert.deepEqual(alterado.dados.diamond,original.dados.diamond);
  assert.deepEqual(alterado.dados.bosques.site,{url:conta.url,ativo:false});
  assert.equal((await acessar(sb,dono,{...conta,acao:'marketingCadastroSalvar',versao:1})).status,409);
  assert.deepEqual(await cadastrosMarketing(sb),alterado);
});

test('Marketing · cadastro inválido ou com versão esgotada não é sobrescrito',async()=>{
  for(const valor of [
    {versao:1,dados:{diamond:[]}},
    {versao:1,dados:{bosques:null}},
    {versao:1,dados:{outra:{}}},
    {versao:Number.MAX_SAFE_INTEGER,dados:{}}
  ]){
    const sb=memoria();
    sb.linhas.set(chave,{chave,valor,atualizado_em:null});
    const r=await acessar(sb,dono,{acao:'marketingCadastroSalvar',...conta,versao:valor.versao});
    assert.equal(r.status,valor.versao===Number.MAX_SAFE_INTEGER?409:503);
    assert.deepEqual(sb.log,[['select',chave]]);
  }
});

test('Marketing · administração sanitiza a entrada, usa chaves por empresa e para se não confirmar o backup',async()=>{
  const sb=memoria();
  for(const empresa of ['fortemais','domo','minaslab','impresilk']){
    const k='leo_marketing_'+empresa+'_admin';
    sb.log.length=0;
    const r=await salvarAdminSeguro(sb,{fontes:{ga4:{responsavel:'Teste',foraDaLista:'descartar'},foraDaLista:{}}},empresa);
    const copia=sb.log[1][1];
    assert.deepEqual(sb.log,[['select',k],['insert',copia],['select',copia],['insert',k],['select',k]]);
    assert.deepEqual(sb.linhas.get(copia).valor,{chave:k,antes:null});
    assert.deepEqual(sb.linhas.get(k).valor,r.administracao);
    assert.equal(r.administracao.fontes.ga4.responsavel,'Teste');
    assert.doesNotMatch(JSON.stringify(r),/foraDaLista|descartar/);
  }
  const antes=structuredClone(sb.linhas);
  sb.antes=(metodo,k)=>{if(metodo==='insert'&&k.startsWith('leo_marketing_backup_'))throw Error('interno')};
  const erro=await acessar(sb,dono,{acao:'marketingAdministracao',empresa:'fortemais',administracao:{}});
  assert.equal(erro.status,503);
  assert.doesNotMatch(await erro.text(),/interno/);
  assert.deepEqual(sb.linhas,antes);
});
